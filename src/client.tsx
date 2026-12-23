import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-api-remotes/client";
import type {} from "@deepseek-ai/dsh-api-session-controller/client";
import type {} from "@deepseek-ai/dsh-client-ui-session/client";
import type {} from "@deepseek-ai/dsh-client-ui-conversation/client";
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client";
import type {} from "@deepseek-ai/dsh-client-ui-commands/client";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";
import { useLayoutEffect, useRef } from "react";
import { watchComposer } from "./composer.ts";
import { remote, type Request, type Prediction } from "./remote.ts";

declare module "@deepseek-ai/dsh-typert-protocol" {
  interface TypertRemoteNamespaceMap {
    nextPrompt: { predict: (request: Request, signal?: AbortSignal) => Promise<RemoteResult<Prediction>> };
  }
}

export const inject = ["remote", "slots", "commandUi"];
const preference = "dsh-next-prompt.mode";
type Watcher = ReturnType<typeof watchComposer>;

function Ghost({ matched }: { matched: { text: string } }) {
  return <span data-dsh-next-prompt="" style={{ display: "flex", alignItems: "baseline", gap: "0.6em" }}>
    <span dir="auto" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{matched.text}</span>
    <kbd style={{ flex: "none", fontSize: "0.85em", fontFamily: "inherit" }}>Tab / →</kbd>
  </span>;
}

function register(ctx: Context) {
  let enabled = true;
  try { enabled = localStorage.getItem(preference) !== "off"; } catch { /* private browsing */ }
  const watchers = new Map<string, Watcher>();
  function setMode(active: boolean) {
    enabled = active;
    for (const watcher of watchers.values()) watcher.cancel();
  }
  ctx.effect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === preference || event.key === null) setMode(event.newValue !== "off");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  });
  const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
  const t = (cn: string, en: string) => zh() ? cn : en;
  const statuses = {
    waiting: () => t("等待下一轮回复", "Waiting for a reply"),
    pending: () => t("正在预测", "Generating a suggestion"),
    ready: () => t("已生成建议", "Suggestion generated"),
    skipped: () => t("上轮未生成建议", "No suggestion for the last reply"),
    context: () => t("缺少可用问答或包含敏感信息", "No usable exchange or sensitive text detected"),
    decision: () => t("上轮需要你决定", "Waiting for your decision"),
    format: () => t("预测模型未按格式返回", "Unexpected prediction format"),
    filtered: () => t("已跳过重复或不合适的建议", "Duplicate or unsuitable suggestion skipped"),
    truncated: () => t("预测输出被截断", "Prediction was truncated"),
    disabled: () => t("宿主已关闭预测", "Disabled by host"),
    timeout: () => t("上轮预测超时", "Prediction timed out"),
    unavailable: () => t("预测不可用，请检查模型配置", "Unavailable. Check the model configuration."),
  };

  function Observer({ sessionId, useSession, useInput, inputActions }: PropsRuntime<"conversation.input.overlay">) {
    const node = useRef<HTMLSpanElement>(null);
    const ref = useRef<Watcher | null>(null);
    const running = useSession(s => s.running);
    const available = useSession(s => s.openState === "open" && !s.removed && !s.subagent &&
      !s.lastAgentError && !s.promptError && !s.pendingSubmissions.length && !s.awaitingFirstTurn);
    const empty = useInput(s => s.phase === "plain" && !s.draft && !s.attachmentIds.length &&
      !s.occurrences.length && !s.queue.length);
    const closingMenu = useInput(s => !s.attachmentIds.length && !s.queue.length && !s.occurrences.length &&
      s.phase !== "sending" && "/predict".startsWith(s.draft.trim()));
    const revision = useInput(s => s.draftRev);
    useLayoutEffect(() => {
      const card = node.current?.closest<HTMLElement>("[data-composer-card]");
      if (!card) return;
      const watcher = watchComposer({
        card, editor: inputActions, enabled: () => enabled,
        async predict(signal) {
          const reply = await ctx.remote.nextPrompt.predict({ sessionId }, signal);
          if (!reply.ok) throw new Error("Prediction unavailable");
          return reply.value;
        },
        show(text) {
          return ctx.slots.register({
            name: "conversation.input.placeholder", priority: 50,
            select: owner => owner.sessionId === sessionId ? { text } : null,
          }, Ghost);
        },
      });
      ref.current = watcher;
      watchers.set(sessionId, watcher);
      return () => {
        if (watchers.get(sessionId) === watcher) watchers.delete(sessionId);
        ref.current = null;
        watcher.dispose();
      };
    }, [sessionId, inputActions]);
    useLayoutEffect(() => {
      ref.current?.update({ running, eligible: available && empty, revision, closingMenu: available && closingMenu });
    }, [sessionId, inputActions, running, available, empty, revision, closingMenu]);
    return <span ref={node} hidden />;
  }

  ctx.effect(() => ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
    name: "conversation.input.overlay", id: "dsh-next-prompt", order: 50,
  }, Observer)));
  ctx.effect(() => ctx.commandUi.register({
    name: "predict", available: () => true,
    label: () => t("下一句预测", "Next prompt"),
    description: () => t("开启、关闭或预览输入框建议", "Enable, disable or preview prompt suggestions"),
    ui: {
      kind: "popupSelect",
      async options(session) {
        const status = watchers.get(session.sessionId)?.status() ?? "waiting";
        return [
          { id: "smart", label: t("智能预测", "Smart"), active: enabled,
            detail: t("回复后额外请求一次模型", "One extra model request after a reply") +
              (enabled ? " · " + statuses[status]() : "") },
          { id: "off", label: t("关闭预测", "Off"), active: !enabled,
            detail: t("此浏览器不再请求建议", "Stop requesting suggestions in this browser") },
          { id: "test", label: t("预览快捷键", "Test shortcuts"),
            detail: t("仅本地示例，不调用模型", "Local example with no model request") },
        ];
      },
      onSelect(option, session) {
        if (option.id === "test") {
          watchers.get(session.sessionId)?.preview(t("再补一个回归测试", "Add a regression test for this."));
          return;
        }
        setMode(option.id === "smart");
        try { localStorage.setItem(preference, enabled ? "smart" : "off"); } catch { /* tab only */ }
      },
    },
  }));
}

export async function apply(ctx: Context) {
  const release = await ctx.remote.$mount(remote);
  const ui = ctx.inject(["remote.nextPrompt", "slots", "commandUi"], register);
  try { await ui; } catch (error) { await ui.dispose(); await release(); throw error; }
  return async () => { await ui.dispose(); await release(); };
}
