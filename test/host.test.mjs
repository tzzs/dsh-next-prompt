import test from "node:test";
import assert from "node:assert/strict";
import { Context } from "@deepseek-ai/cordis";
import NextPrompt from "../lib/index.js";
import { TYPERT } from "../lib/typert.host.js";

const suggestion = { text: "Add tests for empty input.", status: "ready" };
const skipped = { text: null, status: "skipped" };

async function fixture(t, options = {}) {
  const ctx = new Context();
  const calls = [];
  const session = {
    id: "demo",
    surface: { contentGeneration: 0, nodes: [3, 5] },
    eventAt: seq => seq === 3
      ? { type: "user/message", data: { source: { kind: "user" }, content: [{ type: "text", text: "Fix validation" }] } }
      : { type: "assistant/message", data: { turn: 1, message: { content: [{ type: "text", text: "Fixed." }] } } },
  };
  const agent = {
    session, status: "idle", inbox: { nextTurn: [], nextStep: [] },
    model: { current: () => ({ provider: "demo", model: "chat" }) },
  };
  ctx.provide("agents", { get: id => id === session.id ? agent : undefined });
  ctx.provide("llm", {
    async prepareCall(config, signal, configure) {
      const controls = configure({ maxTokens: config.maxTokens }, { reasoning: { efforts: [{ id: "off" }, { id: "high" }] } });
      if (options.fail) throw new Error("unavailable");
      return {
        config: { ...config, ...controls },
        async *stream(call) {
          calls.push(call);
          if (options.wait) await options.wait(signal);
          const text = options.text ?? JSON.stringify({ reply: "result", user: suggestion.text });
          yield { type: "block-end", index: 0, block: { type: "text", text } };
          if (options.hasTool) yield { type: "block-end", index: 1, block: { type: "tool-call", name: "dummy" } };
          yield { type: "finish", reason: { kind: options.finish ?? "stop" } };
        },
      };
    },
  });
  const plugin = ctx.plugin(NextPrompt);
  await plugin;
  t.after(async () => { await plugin.dispose(); });
  function emit(type, data = {}) { ctx.emit("session/event", session, { type, data }); }
  function complete(reason = "completed") { emit("turn/end", { turn: 1, reason: { kind: reason } }); }
  function predict(signal = new AbortController().signal) {
    return ctx.nextPrompt.predict({ sessionId: session.id }, signal);
  }
  return { agent, ctx, calls, session, emit, complete, predict, plugin };
}

function env(t, key, value) {
  const previous = process.env[key];
  process.env[key] = value;
  t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
}
test.beforeEach(t => {
  env(t, "DSH_NEXT_PROMPT_MODE", "smart");
  env(t, "DSH_NEXT_PROMPT_MODEL", "current");
});

test("remote exposes only the prediction endpoint", () => {
  assert.equal(TYPERT.invocations.length, 1);
  assert.equal(TYPERT.model.services[0].key, "nextPrompt");
  assert.deepEqual(TYPERT.model.services[0].members.map(m => m.name), ["predict"]);
});

test("live turn only, isolated call, least reasoning, deduplicated across clients", async t => {
  const f = await fixture(t);
  assert.deepEqual(await f.predict(), skipped);
  f.complete();
  const [first, duplicate] = await Promise.all([f.predict(), f.predict()]);
  assert.deepEqual(first, suggestion);
  assert.deepEqual(duplicate, skipped);
  assert.equal(f.calls.length, 1);
  const [call] = f.calls;
  assert.equal(call.purpose, "dsh-next-prompt");
  assert.equal(call.model, "chat");
  assert.equal(call.maxTokens, 192);
  assert.equal(call.reasoningEffort, "off");
  assert.equal(call.tools, undefined);
  assert.equal(call.messages.length, 1);
  assert.equal(call.messages[0].role, "user");
  assert.match(call.messages[0].content[0].text, /Fix validation/);
  assert.deepEqual(f.session.surface.nodes, [3, 5]);
});

test("aborts, disabled mode, revisions, non-idle agents and queued work do not make requests", async t => {
  const f = await fixture(t);
  f.complete("interrupted");
  assert.deepEqual(await f.predict(), skipped);
  f.complete();
  assert.deepEqual(await f.predict(AbortSignal.abort()), skipped);
  f.agent.inbox.nextStep.push("another instruction");
  assert.deepEqual(await f.predict(), skipped);
  f.agent.inbox.nextStep.length = 0;
  f.agent.inbox.nextTurn.push("queued");
  assert.deepEqual(await f.predict(), skipped);
  f.agent.inbox.nextTurn.length = 0;
  f.agent.status = "running";
  assert.deepEqual(await f.predict(), skipped);
  f.agent.status = "idle";
  f.session.surface.contentGeneration++;
  assert.deepEqual(await f.predict(), skipped);
  f.complete();
  env(t, "DSH_NEXT_PROMPT_MODE", "off");
  assert.equal((await f.predict()).status, "disabled");
  assert.equal(f.calls.length, 0);
});

test("honor the host's explicit provider/model with slash-bearing model ID", async t => {
  env(t, "DSH_NEXT_PROMPT_MODEL", "local/org/small");
  const f = await fixture(t);
  f.complete();
  assert.deepEqual(await f.predict(), suggestion);
  assert.equal(f.calls[0].provider, "local");
  assert.equal(f.calls[0].model, "org/small");
});

test("a malformed override never silently calls another model", async t => {
  env(t, "DSH_NEXT_PROMPT_MODEL", "invalid");
  const f = await fixture(t);
  f.complete();
  assert.equal((await f.predict()).status, "unavailable");
  assert.equal(f.calls.length, 0);
});

for (const action of ["turn/start", "user/message", "model/selection", "session/disposed", "cancel", "unload", "revision"]) {
  test("ignore late completions after " + action, async t => {
    const entered = Promise.withResolvers();
    const wait = Promise.withResolvers();
    const controller = new AbortController();
    const f = await fixture(t, { wait(signal) { entered.resolve(signal); return wait.promise; } });
    f.complete();
    const result = f.predict(controller.signal);
    const signal = await entered.promise;
    if (action === "session/disposed") f.ctx.emit(action, f.session);
    else if (action === "cancel") controller.abort();
    else if (action === "unload") await f.plugin.dispose();
    else if (action === "revision") f.session.surface.contentGeneration++;
    else f.emit(action);
    if (action !== "revision") assert.equal(signal.aborted, true);
    wait.resolve();
    assert.deepEqual(await result, skipped);
  });
}

for (const options of [{ fail: true }, { finish: "error" }, { finish: "max-tokens" }, { hasTool: true }, { text: "not-json" }]) {
  test("a failed or unsuitable prediction is silent " + JSON.stringify(options), async t => {
    const f = await fixture(t, options);
    f.complete();
    const result = await f.predict();
    assert.equal(result.text, null);
    const expected = options.fail || options.finish === "error" ? "unavailable"
      : options.finish === "max-tokens" ? "truncated" : options.text ? "format" : "skipped";
    assert.equal(result.status, expected);
    assert.deepEqual(await f.predict(), skipped);
    assert.ok(f.calls.length <= 1);
  });
}

test("the wire schema rejects arbitrary prompts, route overrides and empty sessions", () => {
  const endpoint = TYPERT.invocations[0];
  const schema = endpoint.parameters[0].strictCodec.create();
  assert.deepEqual(schema.parse({ sessionId: "demo" }), { sessionId: "demo" });
  for (const value of [
    { sessionId: "" }, { sessionId: "demo", text: "client content" },
    { sessionId: "demo", model: "other" }, { sessionId: "demo", provider: "other" },
  ]) assert.equal(schema.safeParse(value).success, false);
});

test("Desktop's owner can request one draft and a remote guest cannot consume it", async t => {
  const f = await fixture(t);
  const predictAs = kind => {
    const invocation = { peer: { principal: { kind } } };
    const service = f.ctx.extend({ invocation }).nextPrompt;
    return service.predict({ sessionId: f.session.id }, new AbortController().signal);
  };
  f.complete();
  assert.deepEqual(await predictAs("guest"), skipped);
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await predictAs("owner"), suggestion);
  assert.deepEqual(await predictAs("owner"), skipped);
  assert.equal(f.calls.length, 1);
});

test("timeout reports a diagnostic and cancels the provider", async t => {
  env(t, "DSH_NEXT_PROMPT_TIMEOUT_MS", "1000");
  const f = await fixture(t, {
    async wait(signal) {
      const { setTimeout } = await import("node:timers/promises");
      await setTimeout(3500, null, { signal });
    },
  });
  f.complete();
  assert.deepEqual(await f.predict(), { text: null, status: "timeout" });
  assert.equal(f.calls[0].signal.aborted, true);
});
