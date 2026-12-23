import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { watchComposer } from "../src/composer.ts";

const text = "再跑一次测试。";
const tick = () => new Promise(r => setTimeout(r, 10));
const result = { text, status: "ready" };
function setup(t, predict = async () => result, delay = 0) {
  const dom = new JSDOM('<div id="card"><div data-composer-input contenteditable></div><div data-composer-placeholder></div><button>Send</button></div>', { pretendToBeVisual: true });
  const { document } = dom.window;
  const card = document.querySelector("#card");
  const input = card.firstElementChild;
  const placeholder = input.nextElementSibling;
  const state = { revision: 0, enabled: true, calls: [], drafts: [], insert: true, visible: true };
  const watcher = watchComposer({
    card, delay,
    editor: {
      captureInsertion() { return { start: 0, end: 0, draftRev: state.revision }; },
      insertText(value, span) {
        if (!state.insert || span.draftRev !== state.revision) return false;
        state.drafts.push(value);
        return true;
      },
    },
    enabled: () => state.enabled,
    async predict(signal) { state.calls.push(signal); return predict(signal); },
    show(value) {
      const label = document.createElement("span");
      label.dataset.dshNextPrompt = "";
      label.textContent = value;
      label.getClientRects = () => state.visible ? [{}] : [];
      placeholder.append(label);
      return () => label.remove();
    },
  });
  t.after(() => { watcher.dispose(); dom.window.close(); });
  function frame(running, eligible = !running) {
    watcher.update({ running, eligible, revision: state.revision });
  }
  function key(key, options = {}, source = input) {
    const event = new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
    source.dispatchEvent(event);
    return event.defaultPrevented;
  }
  const fire = (type, source = input) => source.dispatchEvent(new dom.window.Event(type, { bubbles: true }));
  function turn() { frame(true); frame(false); }
  return { watcher, state, key, fire, document, turn, frame, card, input, placeholder };
}

for (const key of ["Tab", "ArrowRight"]) {
  test(key + " inserts exactly one editable draft when the ghost is visible", async t => {
    const f = setup(t);
    assert.equal(f.key(key), false);
    f.turn();
    await tick();
    assert.equal(f.placeholder.textContent, text);
    assert.deepEqual(f.state.drafts, []);
    assert.equal(f.key(key), true);
    assert.equal(f.key(key), false);
    assert.equal(f.placeholder.textContent, "");
    assert.deepEqual(f.state.drafts, [text]);
    assert.equal(f.state.calls.length, 1);
  });
}
test("history, emptying typed text, pending queue and disabled mode never start a request", async t => {
  const f = setup(t);
  f.frame(false);
  f.frame(true);
  f.frame(false, false);
  f.state.revision++;
  f.frame(false);
  f.state.enabled = false;
  f.turn();
  await tick();
  assert.equal(f.state.calls.length, 0);
  f.watcher.preview(text);
  await tick();
  assert.equal(f.placeholder.textContent, text);
  assert.equal(f.state.calls.length, 0);
});

test("Escape cancels a visible hint once, then delegates to Harness", async t => {
  const f = setup(t);
  f.turn();
  await tick();
  assert.equal(f.key("Escape"), true);
  assert.equal(f.key("Escape"), false);
  assert.equal(f.key("Tab"), false);
  assert.deepEqual(f.state.drafts, []);
});

test("do not take modified keys, IME keys, auto-repeat, hidden text or another control's event", async t => {
  const f = setup(t);
  f.turn();
  await tick();
  for (const modifier of ["ctrlKey", "shiftKey", "metaKey", "altKey", "isComposing", "repeat"]) {
    assert.equal(f.key("Tab", { [modifier]: true }), false);
  }
  assert.equal(f.key("ArrowRight", { keyCode: 229 }), false);
  assert.equal(f.key("Tab", {}, f.card.lastElementChild), false);
  f.state.visible = false;
  assert.equal(f.key("Tab"), false);
  f.state.visible = true;
  assert.equal(f.key("ArrowRight"), true);
  assert.deepEqual(f.state.drafts, [text]);
});

test("DSH draft revision mismatch cannot be overwritten, even before React updates", async t => {
  const f = setup(t);
  f.turn();
  await tick();
  ++f.state.revision;
  assert.equal(f.key("Tab"), false);
  assert.deepEqual(f.state.drafts, []);
  assert.equal(f.placeholder.textContent, "");
});

test("native editor refusal preserves the default shortcut", async t => {
  const f = setup(t);
  f.turn();
  await tick();
  f.state.insert = false;
  assert.equal(f.key("ArrowRight"), false);
  assert.deepEqual(f.state.drafts, []);
});

for (const event of ["compositionstart", "beforeinput", "paste", "drop", "visibilitychange", "keydown", "dispose", "next turn", "new draft"]) {
  test("late suggestions stay suppressed after " + event, async t => {
    const pending = Promise.withResolvers();
    const f = setup(t, () => pending.promise);
    f.turn();
    await tick();
    assert.equal(f.state.calls.length, 1);
    if (event === "visibilitychange") f.fire(event, f.document);
    else if (event === "keydown") assert.equal(f.key("x"), false);
    else if (event === "dispose") f.watcher.dispose();
    else if (event === "next turn") f.frame(true);
    else if (event === "new draft") {
      ++f.state.revision;
      f.frame(false, false);
      ++f.state.revision;
      f.frame(false);
    } else f.fire(event);
    assert.equal(f.state.calls[0].aborted, true);
    pending.resolve(result);
    await tick();
    assert.equal(f.state.calls.length, 1);
    assert.equal(f.placeholder.textContent, "");
    assert.equal(f.key("Tab"), false);
  });
}

test("typing during debounce consumes no model request", async t => {
  const f = setup(t, undefined, 5);
  f.turn();
  f.key("x");
  await tick();
  assert.equal(f.state.calls.length, 0);
});
test("Enter never accepts a hint or sends it", async t => {
  const f = setup(t);
  f.turn();
  await tick();
  assert.equal(f.key("Enter"), false);
  assert.deepEqual(f.state.drafts, []);
  assert.equal(f.placeholder.textContent, "");
});
test("a failed model call leaves the editor usable with a diagnostic", async t => {
  const f = setup(t, () => { throw new Error("offline"); });
  f.turn();
  await tick();
  assert.equal(f.watcher.status(), "unavailable");
  assert.equal(f.placeholder.textContent, "");
  assert.equal(f.key("Tab"), false);
});

test("a mounted but hidden composer never requests or consumes a prediction", async t => {
  const f = setup(t);
  f.card.checkVisibility = () => false;
  f.turn();
  await tick();
  assert.equal(f.state.calls.length, 0);
  assert.equal(f.key("Tab"), false);
});


test("local preview can precede DSH consuming the slash command, independent of rendering speed", async t => {
  const f = setup(t);
  f.watcher.update({ running: false, eligible: false, revision: 0, closingMenu: true });
  f.watcher.preview(text);
  await tick();
  assert.equal(f.placeholder.textContent, "");
  ++f.state.revision;
  f.frame(false);
  await tick();
  assert.equal(f.placeholder.textContent, text);
  assert.equal(f.key("Tab"), true);
  assert.deepEqual(f.state.drafts, [text]);
  assert.equal(f.state.calls.length, 0);
});
