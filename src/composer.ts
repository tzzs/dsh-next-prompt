import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-conversation/client";
import type { Prediction } from "./remote.ts";

type Editor = Pick<PropsRuntime<"conversation.input.overlay">["inputActions"], "captureInsertion" | "insertText">;
type Frame = { running: boolean; eligible: boolean; revision: number; closingMenu?: boolean };
type Options = {
  card: HTMLElement;
  editor: Editor;
  enabled: () => boolean;
  predict: (signal: AbortSignal) => Promise<Prediction>;
  show: (text: string) => () => void;
  delay?: number;
};

// One lifecycle per open composer. The plugin never owns, submits or clears the draft.
export function watchComposer({ card, editor, enabled, predict, show, delay = 180 }: Options) {
  const doc = card.ownerDocument;
  let frame: Frame | undefined;
  let status: Prediction["status"] | "waiting" | "pending" = "waiting";
  let pending: AbortController | undefined;
  let hide: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let accept: (() => boolean) | undefined;
  let previewAfterMenu: string | undefined;
  let disposed = false;

  function cancel() {
    clearTimeout(timer);
    previewAfterMenu = undefined;
    pending?.abort();
    pending = undefined;
    if (status === "pending") status = "waiting";
    accept = undefined;
    const withdraw = hide;
    hide = undefined;
    withdraw?.();
  }

  function valid() {
    return !disposed && doc.visibilityState !== "hidden" && card.isConnected &&
      card.checkVisibility?.() !== false && frame?.eligible && !frame.running;
  }

  function start(demo?: string) {
    cancel();
    if (!valid() || (!demo && !enabled())) return;
    const span = editor.captureInsertion();
    if (span.start !== 0 || span.end !== 0 || span.draftRev !== frame?.revision) return;
    const job = new AbortController();
    pending = job;
    const current = () => pending === job && !job.signal.aborted && valid() &&
      (demo !== undefined || enabled()) && editor.captureInsertion().draftRev === span.draftRev;
    status = "pending";
    timer = setTimeout(async () => {
      try {
        if (!current()) return;
        const result = demo ? { text: demo, status: "ready" as const } : await predict(job.signal);
        if (!current()) return;
        status = result.status;
        if (result.text && result.status === "ready") {
          const text = result.text;
          hide = show(text);
          accept = () => Boolean(current() && editor.insertText(text, span));
        }
      } catch {
        if (pending === job) status = "unavailable";
      } finally {
        if (pending === job && !accept) cancel();
      }
    }, demo ? 0 : delay);
  }

  function keydown(event: KeyboardEvent) {
    if (previewAfterMenu && event.key === "Escape") cancel();
    if (!pending || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const input = card.querySelector<HTMLElement>("[data-composer-input]");
    if (!input || !input.contains(event.target as Node) || input.hasAttribute("data-composer-composing")) return;
    const ghost = card.querySelector<HTMLElement>("[data-composer-placeholder] [data-dsh-next-prompt]");
    const visible = accept && ghost && ghost.getClientRects().length && input.getAttribute("aria-disabled") !== "true";
    let consumed = false;
    if (event.key === "Escape") {
      consumed = Boolean(visible);
    } else if (event.key === "Tab" || event.key === "ArrowRight") {
      if (!visible || event.repeat) return;
      consumed = accept!();
    } else if (event.key.length !== 1 && !["Enter", "Backspace", "Delete"].includes(event.key)) {
      return;
    }
    cancel();
    if (consumed) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  const edits = ["beforeinput", "compositionstart", "paste", "drop"] as const;
  for (const event of edits) card.addEventListener(event, cancel, true);
  card.addEventListener("keydown", keydown, true);
  doc.addEventListener("visibilitychange", cancel);
  return {
    update(next: Frame) {
      const previous = frame;
      frame = next;
      if (previewAfterMenu && valid()) {
        start(previewAfterMenu);
        return;
      }
      if (previewAfterMenu && next.closingMenu && !next.running) return;
      if (!next.eligible || next.running || next.revision !== previous?.revision) cancel();
      if (previous?.running && !next.running) start();
    },
    preview(text: string) {
      if (valid()) return start(text);
      if (disposed || frame?.running || !frame?.closingMenu) return;
      // Some versions call onSelect before removing the command token. Defer
      // until the editor publishes the empty revision, never for an arbitrary delay.
      cancel();
      previewAfterMenu = text;
      timer = setTimeout(cancel, 2500);
    },
    status: () => status,
    cancel,
    dispose() {
      disposed = true;
      cancel();
      for (const event of edits) card.removeEventListener(event, cancel, true);
      card.removeEventListener("keydown", keydown, true);
      doc.removeEventListener("visibilitychange", cancel);
    },
  };
}
