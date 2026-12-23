window.__ModuleLoader__.load({id:"dsh-next-prompt",factory:require=>{var module={exports:{}},exports=module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var import_react = require("react");

// src/composer.ts
function watchComposer({ card, editor, enabled, predict, show, delay = 180 }) {
  const doc = card.ownerDocument;
  let frame;
  let status = "waiting";
  let pending;
  let hide;
  let timer;
  let accept;
  let previewAfterMenu;
  let disposed = false;
  function cancel() {
    clearTimeout(timer);
    previewAfterMenu = void 0;
    pending?.abort();
    pending = void 0;
    if (status === "pending") status = "waiting";
    accept = void 0;
    const withdraw = hide;
    hide = void 0;
    withdraw?.();
  }
  function valid() {
    return !disposed && doc.visibilityState !== "hidden" && card.isConnected && card.checkVisibility?.() !== false && frame?.eligible && !frame.running;
  }
  function start(demo) {
    cancel();
    if (!valid() || !demo && !enabled()) return;
    const span = editor.captureInsertion();
    if (span.start !== 0 || span.end !== 0 || span.draftRev !== frame?.revision) return;
    const job = new AbortController();
    pending = job;
    const current = () => pending === job && !job.signal.aborted && valid() && (demo !== void 0 || enabled()) && editor.captureInsertion().draftRev === span.draftRev;
    status = "pending";
    timer = setTimeout(async () => {
      try {
        if (!current()) return;
        const result = demo ? { text: demo, status: "ready" } : await predict(job.signal);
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
  function keydown(event) {
    if (previewAfterMenu && event.key === "Escape") cancel();
    if (!pending || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const input2 = card.querySelector("[data-composer-input]");
    if (!input2 || !input2.contains(event.target) || input2.hasAttribute("data-composer-composing")) return;
    const ghost = card.querySelector("[data-composer-placeholder] [data-dsh-next-prompt]");
    const visible = accept && ghost && ghost.getClientRects().length && input2.getAttribute("aria-disabled") !== "true";
    let consumed = false;
    if (event.key === "Escape") {
      consumed = Boolean(visible);
    } else if (event.key === "Tab" || event.key === "ArrowRight") {
      if (!visible || event.repeat) return;
      consumed = accept();
    } else if (event.key.length !== 1 && !["Enter", "Backspace", "Delete"].includes(event.key)) {
      return;
    }
    cancel();
    if (consumed) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  const edits = ["beforeinput", "compositionstart", "paste", "drop"];
  for (const event of edits) card.addEventListener(event, cancel, true);
  card.addEventListener("keydown", keydown, true);
  doc.addEventListener("visibilitychange", cancel);
  return {
    update(next) {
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
    preview(text) {
      if (valid()) return start(text);
      if (disposed || frame?.running || !frame?.closingMenu) return;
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
    }
  };
}

// src/remote.ts
var import_zod = require("zod");

// node_modules/@deepseek-ai/dsh-typert-protocol/lib/types/remote-info.js
function createTypertRemoteInfo(spec, zod) {
  return new RemoteInfo(spec, zod);
}
var RemoteInfo = class {
  spec;
  zod;
  index;
  constructor(spec, zod) {
    this.spec = spec;
    this.zod = zod;
  }
  get package() {
    return this.spec.package;
  }
  get descriptors() {
    return this.resolve().descriptors;
  }
  get methods() {
    return this.resolve().methods;
  }
  resolve() {
    if (this.index !== void 0)
      return this.index;
    const zod = this.zod;
    const descriptors = [];
    const methods = /* @__PURE__ */ Object.create(null);
    for (const [endpoint, definition] of Object.entries(this.spec.methods)) {
      const separator = endpoint.indexOf("/");
      const namespace = endpoint.slice(0, separator);
      const method = endpoint.slice(separator + 1);
      const parameters = definition.parameters.map((parameter) => ({ ...parameter, wire: parameter.wire ?? parameter.name }));
      const descriptor = {
        ...definition,
        id: `${this.spec.package}#${endpoint}`,
        namespace,
        method,
        parameters,
        result: definition.result.description === void 0 ? definition.result : new ResultValue(definition.result)
      };
      if (definition.invocation.kind === "direct") {
        const inputs = [];
        const direct = Object.assign(descriptor, {
          input(options) {
            const strict = options?.strict === true;
            return inputs[strict ? 1 : 0] ??= new NamedInput(parameters, strict, zod);
          },
          invoke(remote2, input2, signal) {
            const named = input2;
            const values = parameters.map((parameter) => named[parameter.wire]);
            if (definition.cancellation !== void 0)
              values.push(signal);
            const receiver = Reflect.get(remote2, namespace);
            const call = Reflect.get(receiver, method);
            return call.apply(receiver, values);
          }
        });
        methods[endpoint] = direct;
      }
      descriptors.push(descriptor);
    }
    return this.index = { descriptors, methods };
  }
};
function optional(parameter) {
  return parameter.source === "json" && parameter.acceptsUndefined === true;
}
var NamedInput = class {
  parameters;
  strict;
  zod;
  schema;
  projection;
  constructor(parameters, strict, zod) {
    this.parameters = parameters;
    this.strict = strict;
    this.zod = zod;
  }
  codec(parameter) {
    return this.strict ? parameter.strictCodec : parameter.codec;
  }
  create = () => this.schema ??= this.zod.strictObject(Object.fromEntries(this.parameters.map((parameter) => {
    const value = this.codec(parameter).create();
    return [parameter.wire, optional(parameter) ? value.optional() : value.nonoptional()];
  })));
  get jsonSchema() {
    return this.project().jsonSchema;
  }
  get jsonSchemaError() {
    return this.project().jsonSchemaError;
  }
  project() {
    if (this.projection !== void 0)
      return this.projection;
    const unavailable = this.parameters.find((parameter) => this.codec(parameter).jsonSchema === void 0);
    if (unavailable !== void 0) {
      return this.projection = { jsonSchemaError: this.codec(unavailable).jsonSchemaError ?? `No JSON Schema for parameter ${unavailable.wire}` };
    }
    return this.projection = {
      jsonSchema: {
        type: "object",
        properties: Object.fromEntries(this.parameters.map((parameter) => [parameter.wire, {
          ...this.codec(parameter).jsonSchema,
          ...parameter.description === void 0 ? {} : { description: parameter.description }
        }])),
        required: this.parameters.filter((parameter) => !optional(parameter)).map((parameter) => parameter.wire),
        additionalProperties: false
      }
    };
  }
};
var ResultValue = class {
  spec;
  projection;
  constructor(spec) {
    this.spec = spec;
  }
  get mode() {
    return this.spec.mode;
  }
  get typeSymbol() {
    return this.spec.typeSymbol;
  }
  get create() {
    return this.spec.create;
  }
  get decode() {
    return this.spec.decode;
  }
  get encode() {
    return this.spec.encode;
  }
  get description() {
    return this.spec.description;
  }
  get jsonSchemaError() {
    return this.spec.jsonSchemaError;
  }
  get jsonSchema() {
    if (this.projection === void 0) {
      const schema = this.spec.jsonSchema;
      this.projection = { value: schema === void 0 ? void 0 : { ...schema, description: this.spec.description } };
    }
    return this.projection.value;
  }
};

// src/remote.ts
var name = "dsh-next-prompt";
var request = import_zod.z.strictObject({ sessionId: import_zod.z.string().min(1).max(256) });
var response = import_zod.z.strictObject({
  text: import_zod.z.string().max(320).nullable(),
  status: import_zod.z.enum([
    "ready",
    "skipped",
    "disabled",
    "timeout",
    "unavailable",
    "context",
    "decision",
    "format",
    "filtered",
    "truncated"
  ])
});
function codec(symbol, schema) {
  return { mode: "strict", typeSymbol: name + "#" + symbol, create: () => schema };
}
var input = codec("Request", request);
var remote = createTypertRemoteInfo({
  package: name,
  methods: {
    "nextPrompt/predict": {
      service: "nextPrompt",
      invocation: { kind: "direct" },
      parameters: [{ name: "request", source: "json", codec: input, strictCodec: input }],
      cancellation: { parameter: "signal" },
      result: codec("Prediction", response)
    }
  }
}, import_zod.z);

// src/client.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var inject = ["remote", "slots", "commandUi"];
var preference = "dsh-next-prompt.mode";
function Ghost({ matched }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { "data-dsh-next-prompt": "", style: { display: "flex", alignItems: "baseline", gap: "0.6em" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { dir: "auto", style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: matched.text }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", { style: { flex: "none", fontSize: "0.85em", fontFamily: "inherit" }, children: "Tab / →" })
  ] });
}
function register(ctx) {
  let enabled = true;
  try {
    enabled = localStorage.getItem(preference) !== "off";
  } catch {
  }
  const watchers = /* @__PURE__ */ new Map();
  function setMode(active) {
    enabled = active;
    for (const watcher of watchers.values()) watcher.cancel();
  }
  ctx.effect(() => {
    const sync = (event) => {
      if (event.key === preference || event.key === null) setMode(event.newValue !== "off");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  });
  const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith("zh");
  const t = (cn, en) => zh() ? cn : en;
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
    unavailable: () => t("预测不可用，请检查模型配置", "Unavailable. Check the model configuration.")
  };
  function Observer({ sessionId, useSession, useInput, inputActions }) {
    const node = (0, import_react.useRef)(null);
    const ref = (0, import_react.useRef)(null);
    const running = useSession((s) => s.running);
    const available = useSession((s) => s.openState === "open" && !s.removed && !s.subagent && !s.lastAgentError && !s.promptError && !s.pendingSubmissions.length && !s.awaitingFirstTurn);
    const empty = useInput((s) => s.phase === "plain" && !s.draft && !s.attachmentIds.length && !s.occurrences.length && !s.queue.length);
    const closingMenu = useInput((s) => !s.attachmentIds.length && !s.queue.length && !s.occurrences.length && s.phase !== "sending" && "/predict".startsWith(s.draft.trim()));
    const revision = useInput((s) => s.draftRev);
    (0, import_react.useLayoutEffect)(() => {
      const card = node.current?.closest("[data-composer-card]");
      if (!card) return;
      const watcher = watchComposer({
        card,
        editor: inputActions,
        enabled: () => enabled,
        async predict(signal) {
          const reply = await ctx.remote.nextPrompt.predict({ sessionId }, signal);
          if (!reply.ok) throw new Error("Prediction unavailable");
          return reply.value;
        },
        show(text) {
          return ctx.slots.register({
            name: "conversation.input.placeholder",
            priority: 50,
            select: (owner) => owner.sessionId === sessionId ? { text } : null
          }, Ghost);
        }
      });
      ref.current = watcher;
      watchers.set(sessionId, watcher);
      return () => {
        if (watchers.get(sessionId) === watcher) watchers.delete(sessionId);
        ref.current = null;
        watcher.dispose();
      };
    }, [sessionId, inputActions]);
    (0, import_react.useLayoutEffect)(() => {
      ref.current?.update({ running, eligible: available && empty, revision, closingMenu: available && closingMenu });
    }, [sessionId, inputActions, running, available, empty, revision, closingMenu]);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { ref: node, hidden: true });
  }
  ctx.effect(() => ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
    name: "conversation.input.overlay",
    id: "dsh-next-prompt",
    order: 50
  }, Observer)));
  ctx.effect(() => ctx.commandUi.register({
    name: "predict",
    available: () => true,
    label: () => t("下一句预测", "Next prompt"),
    description: () => t("开启、关闭或预览输入框建议", "Enable, disable or preview prompt suggestions"),
    ui: {
      kind: "popupSelect",
      async options(session) {
        const status = watchers.get(session.sessionId)?.status() ?? "waiting";
        return [
          {
            id: "smart",
            label: t("智能预测", "Smart"),
            active: enabled,
            detail: t("回复后额外请求一次模型", "One extra model request after a reply") + (enabled ? " · " + statuses[status]() : "")
          },
          {
            id: "off",
            label: t("关闭预测", "Off"),
            active: !enabled,
            detail: t("此浏览器不再请求建议", "Stop requesting suggestions in this browser")
          },
          {
            id: "test",
            label: t("预览快捷键", "Test shortcuts"),
            detail: t("仅本地示例，不调用模型", "Local example with no model request")
          }
        ];
      },
      onSelect(option, session) {
        if (option.id === "test") {
          watchers.get(session.sessionId)?.preview(t("再补一个回归测试", "Add a regression test for this."));
          return;
        }
        setMode(option.id === "smart");
        try {
          localStorage.setItem(preference, enabled ? "smart" : "off");
        } catch {
        }
      }
    }
  }));
}
async function apply(ctx) {
  const release = await ctx.remote.$mount(remote);
  const ui = ctx.inject(["remote.nextPrompt", "slots", "commandUi"], register);
  try {
    await ui;
  } catch (error) {
    await ui.dispose();
    await release();
    throw error;
  }
  return async () => {
    await ui.dispose();
    await release();
  };
}
return module.exports},meta:()=>({stylesheets:{}})});
