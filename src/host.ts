import type { Context } from "@deepseek-ai/cordis";
import type { Agent } from "@deepseek-ai/dsh-agent";
import type { Session, SessionId } from "@deepseek-ai/dsh-session";
import { BlockAssembler, createUserMessage, type ContextFormed } from "@deepseek-ai/dsh-llm";
import { principalOf, Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { readPrediction, exchanges, guidance, promptFor } from "./predict.ts";
import type { Request, Prediction } from "./remote.ts";

declare module "@deepseek-ai/dsh-llm/types" {
  interface LlmRequestPurposeMap { "dsh-next-prompt": true }
}
declare module "@deepseek-ai/dsh-llm" {
  interface MessageSourceMap { "dsh-next-prompt": { kind: "dsh-next-prompt" } & ContextFormed }
}

const skip: Prediction = { text: null, status: "skipped" };
type Ready = { turn: number; revision: number; abort: AbortController; used: boolean };

function idle(agent: Agent) {
  return agent.status === "idle" && !agent.inbox.nextTurn.length && !agent.inbox.nextStep.length;
}

function routeFor(agent: Agent) {
  const override = process.env.DSH_NEXT_PROMPT_MODEL?.trim();
  if (override && override !== "current") {
    const split = override.indexOf("/");
    if (split < 1 || split === override.length - 1 || /\s/.test(override)) return;
    return { provider: override.slice(0, split), model: override.slice(split + 1) };
  }
  const route = agent.model.current();
  if (route) return { provider: route.provider, model: route.model };
}

export default class NextPrompt extends TypertRemoteService {
  static inject = ["llm", "agents"];
  private readonly ready = new WeakMap<Session, Ready>();
  private readonly shutdown = new AbortController();

  constructor(ctx: Context) {
    super(ctx, "nextPrompt");
    const clear = (session: Session) => {
      this.ready.get(session)?.abort.abort();
      this.ready.delete(session);
    };
    ctx.on("session/disposed", clear);
    ctx.on("session/event", (session, event) => {
      if (!["turn/start", "turn/end", "user/message", "model/selection"].includes(event.type)) return;
      clear(session);
      if (event.type === "turn/end" && event.data.reason.kind === "completed") {
        this.ready.set(session, {
          turn: event.data.turn, revision: session.surface.contentGeneration,
          abort: new AbortController(), used: false,
        });
      }
    });
    ctx.effect(() => () => this.shutdown.abort());
  }

  @Remote
  async predict(request: Request, signal: AbortSignal): Promise<Prediction> {
    // Never act as a prompt relay for remote viewers or accept a client-supplied model.
    if (principalOf(this.ctx.invocation) || signal.aborted || this.shutdown.signal.aborted) return skip;
    if (process.env.DSH_NEXT_PROMPT_MODE === "off") return { text: null, status: "disabled" };
    const agent = this.ctx.agents.get(request.sessionId as SessionId);
    if (!agent || !idle(agent)) return skip;
    const { session } = agent;
    const latest = this.ready.get(session);
    if (!latest || latest.used || session.surface.contentGeneration !== latest.revision) return skip;
    latest.used = true; // One attempt per completed live turn, even across multiple tabs.
    const route = routeFor(agent);
    if (!route) return { text: null, status: "unavailable" };
    const pairs = exchanges(session, latest.turn);
    const last = pairs.at(-1);
    if (!last) return { text: null, status: "context" };

    const configured = Number(process.env.DSH_NEXT_PROMPT_TIMEOUT_MS);
    const timeout = AbortSignal.timeout(Number.isSafeInteger(configured) && configured >= 1000 &&
      configured <= 120000 ? configured : 15000);
    const cancel = AbortSignal.any([signal, timeout, latest.abort.signal, this.shutdown.signal]);
    try {
      const call = await this.ctx.llm.prepareCall({ ...route, maxTokens: 192 }, cancel, (controls, model) => {
        // DSH lists supported reasoning levels from least to most expensive.
        const effort = model.reasoning?.efforts[0]?.id;
        return effort === undefined ? controls : { ...controls, reasoningEffort: effort };
      });
      cancel.throwIfAborted();
      const assembler = new BlockAssembler();
      for await (const chunk of call.stream({
        ...call.config, system: guidance(last.user), signal: cancel, purpose: "dsh-next-prompt",
        messages: [createUserMessage({
          source: { kind: "dsh-next-prompt" }, content: [{ type: "text", text: promptFor(pairs) }],
        })],
      })) {
        cancel.throwIfAborted();
        assembler.push(chunk);
      }
      cancel.throwIfAborted();
      if (this.ready.get(session) !== latest || !idle(agent) ||
          session.surface.contentGeneration !== latest.revision) return skip;
      if (assembler.finish.kind === "error") return { text: null, status: "unavailable" };
      if (assembler.finish.kind === "max-tokens") return { text: null, status: "truncated" };
      if (assembler.finish.kind !== "stop") return skip;
      const blocks = assembler.blocks();
      if (blocks.some(b => b.type === "tool-call")) return skip;
      return readPrediction(blocks.map(b => b.type === "text" ? b.text : "").join(""), last);
    } catch {
      if (timeout.aborted) return { text: null, status: "timeout" };
      return cancel.aborted ? skip : { text: null, status: "unavailable" };
    }
  }
}
