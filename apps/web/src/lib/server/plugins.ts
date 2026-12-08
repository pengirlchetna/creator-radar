import { z } from "zod";

const reply = z.object({
  content: z.array(z.looseObject({ type: z.string() })),
  structuredContent: z.unknown().optional(),
});
const failure = z.object({ error: z.object({ type: z.string(), message: z.string() }) });

export class PluginError extends Error {
  constructor(message: string, readonly status: number, readonly type?: string) {
    super(message);
  }
}

export async function callPlugin(input: { plugin: string; tool: string; input: object }) {
  const response = await fetch(`${process.env.RUNABLE_PLUGINS_URL}/call`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RUNABLE_PLUGINS_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const parsed = failure.safeParse(body);
    throw new PluginError(
      parsed.success ? parsed.data.error.message : `Plugin call failed (${response.status})`,
      response.status,
      parsed.success ? parsed.data.error.type : undefined,
    );
  }
  return reply.parse(body);
}

/** A counter a job passes around so its run row records calls and cost. */
export type Meter = { calls: number; costUsd: number };
export const newMeter = (): Meter => ({ calls: 0, costUsd: 0 });

const dataReply = z.looseObject({
  status: z.string().optional(),
  costUsd: z.number().optional(),
  output: z.looseObject({ found: z.boolean().optional(), data: z.unknown().optional() }).optional(),
  error: z.unknown().optional(),
});

/** Runs one Data API (billed to the owner) and returns its data object. */
export async function runData<T = Record<string, unknown>>(
  api: string,
  input: object,
  meter?: Meter,
): Promise<T | null> {
  const res = await callPlugin({ plugin: "data", tool: "run", input: { api, input } });
  let raw: unknown = res.structuredContent;
  if (raw === undefined) {
    const text = res.content.find((c) => c.type === "text") as { text?: string } | undefined;
    raw = text?.text ? JSON.parse(text.text) : {};
  }
  const parsed = dataReply.parse(raw);
  if (meter) {
    meter.calls += 1;
    meter.costUsd += parsed.costUsd ?? 0;
  }
  if (parsed.status && parsed.status !== "done") {
    throw new PluginError(`${api} ended with status ${parsed.status}`, 502);
  }
  if (parsed.output?.found === false) return null;
  return (parsed.output?.data ?? null) as T | null;
}
