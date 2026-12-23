// Exercise the exact Web module that ships in the archive, including the
// loader boundary, React subscriptions, slash menu and dynamic placeholder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test("Web module mounts, requests by session ID, selects the right composer and cleans up", async t => {
  const dom = new JSDOM('<div data-composer-card><div id="observer"></div><div data-composer-input></div><div id="ghost" data-composer-placeholder></div></div>',
    { pretendToBeVisual: true, url: "http://localhost/" });
  const { window } = dom;
  Object.assign(globalThis, {
    window, document: window.document, localStorage: window.localStorage, IS_REACT_ACT_ENVIRONMENT: true,
  });
  window.document.documentElement.lang = "zh-CN";
  const { createRoot } = await import("react-dom/client");
  const observer = createRoot(document.getElementById("observer"));
  const ghost = createRoot(document.getElementById("ghost"));
  t.after(() => {
    act(() => { observer.unmount(); ghost.unmount(); });
    window.close();
    for (const key of ["window", "document", "localStorage", "IS_REACT_ACT_ENVIRONMENT"]) delete globalThis[key];
  });
  let module;
  window.__ModuleLoader__ = { load(entry) { module = entry; } };
  await import("../lib/client.js");
  assert.equal(module.id, "dsh-next-prompt");
  const web = module.factory(createRequire(import.meta.url));
  const slots = new Map();
  const commands = new Map();
  const calls = [];
  const unmount = [];
  let released = false;
  const ctx = {
    effect(setup) { unmount.push(setup()); },
    slots: {
      inject(name, fn) { return fn(); },
      register(options, component) {
        slots.set(options.name, { options, component });
        return () => slots.delete(options.name);
      },
    },
    commandUi: {
      register(command) {
        commands.set(command.name, command);
        return () => commands.delete(command.name);
      },
    },
    remote: {
      async $mount(info) {
        assert.equal(info.descriptors[0].id, "dsh-next-prompt#nextPrompt/predict");
        return () => { released = true; };
      },
      nextPrompt: {
        async predict(request, signal) {
          calls.push({ request, signal });
          return { ok: true, value: { status: "ready", text: "验证边界情况" } };
        },
      },
    },
    inject(keys, fn) {
      fn(ctx);
      return { async dispose() { for (const stop of unmount.reverse()) await stop(); } };
    },
  };
  const dispose = await web.apply(ctx);
  const scope = { sessionId: "current" };
  const cmd = commands.get("predict");
  assert.equal(cmd.label(), "下一句预测");
  assert.equal((await cmd.ui.options(scope))[0].active, true);
  const inputActions = {
    captureInsertion() { return { start: 0, end: 0, draftRev: 7 }; },
    insertText() { throw new Error("Nothing should submit or insert in this test"); },
  };
  const render = (running, id = scope.sessionId) => act(() => {
    observer.render(createElement(slots.get("conversation.input.overlay").component, {
      sessionId: id,
      useSession: selector => selector({ running, openState: "open", pendingSubmissions: [] }),
      useInput: selector => selector({ draftRev: 7, draft: "", phase: "plain", attachmentIds: [], queue: [], occurrences: [] }),
      inputActions,
    }));
  });
  await render(false);
  await render(true);
  await render(false);
  await wait(230);
  assert.deepEqual(calls.map(row => row.request), [scope]);
  const placeholder = "conversation.input.placeholder";
  const row = slots.get(placeholder);
  assert.equal(row.options.select({ sessionId: "other" }), null);
  await act(() => ghost.render(createElement(row.component, { matched: row.options.select(scope) })));
  assert.match(document.getElementById("ghost").textContent, /验证边界情况Tab \/ →/);

  window.dispatchEvent(new window.StorageEvent("storage", { key: "dsh-next-prompt.mode", newValue: "off" }));
  assert.equal(slots.has(placeholder), false);
  assert.equal((await cmd.ui.options(scope))[1].active, true);
  await render(true);
  await render(false);
  await wait(230);
  assert.equal(calls.length, 1);
  cmd.ui.onSelect({ id: "test" }, scope);
  await t.waitFor(() => assert.ok(slots.has(placeholder)), { timeout: 3000, interval: 10 });
  assert.equal(slots.get(placeholder).options.select(scope).text, "再补一个回归测试");
  assert.equal(calls.length, 1);
  cmd.ui.onSelect({ id: "smart" }, scope);
  assert.equal(localStorage.getItem("dsh-next-prompt.mode"), "smart");
  assert.equal(localStorage.length, 1);
  assert.equal(slots.has(placeholder), false);
  await render(true);
  await render(false, "other");
  await wait(230);
  assert.equal(calls.length, 1);
  await act(() => { observer.render(null); });
  await dispose();
  assert.equal(slots.size, 0);
  assert.equal(commands.size, 0);
  assert.equal(released, true);
});
