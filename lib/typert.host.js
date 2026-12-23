// src/remote.ts
import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";
var name = "dsh-next-prompt";
var request = z.strictObject({ sessionId: z.string().min(1).max(256) });
var response = z.strictObject({
  text: z.string().max(320).nullable(),
  status: z.enum([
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
}, z);
var TYPERT = {
  package: name,
  face: "host",
  schemas: [],
  get invocations() {
    return remote.descriptors;
  },
  model: { services: [{
    key: "nextPrompt",
    exportName: "default",
    tags: [],
    types: [],
    members: [{ kind: "method", name: "predict", signature: "predict(request: Request, signal: AbortSignal): Promise<Prediction>" }]
  }], events: [], objects: [] }
};
export {
  TYPERT,
  remote
};
