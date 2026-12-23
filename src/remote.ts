import { z } from "zod";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";
import type { TypertContribution } from "@deepseek-ai/dsh-typert-registry/types";

const name = "dsh-next-prompt";
const request = z.strictObject({ sessionId: z.string().min(1).max(256) });
const response = z.strictObject({
  text: z.string().max(320).nullable(),
  status: z.enum(["ready", "skipped", "disabled", "timeout", "unavailable",
    "context", "decision", "format", "filtered", "truncated"]),
});
export type Request = z.infer<typeof request>;
export type Prediction = z.infer<typeof response>;
function codec(symbol: string, schema: z.ZodType) {
  return { mode: "strict" as const, typeSymbol: name + "#" + symbol, create: () => schema };
}

// Only the active session's ID crosses the wire. The host chooses an existing
// route and reconstructs the exchange from its own session, never from a client prompt.
const input = codec("Request", request);
export const remote = createTypertRemoteInfo({
  package: name,
  methods: {
    "nextPrompt/predict": {
      service: "nextPrompt", invocation: { kind: "direct" },
      parameters: [{ name: "request", source: "json", codec: input, strictCodec: input }],
      cancellation: { parameter: "signal" },
      result: codec("Prediction", response),
    },
  },
}, z);

export const TYPERT: TypertContribution = {
  package: name, face: "host", schemas: [],
  get invocations() { return remote.descriptors; },
  model: { services: [{
    key: "nextPrompt", exportName: "default", tags: [], types: [],
    members: [{ kind: "method", name: "predict", signature: "predict(request: Request, signal: AbortSignal): Promise<Prediction>" }],
  }], events: [], objects: [] },
};
