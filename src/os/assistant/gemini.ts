/**
 * Google Gemini through its native API (generativelanguage.googleapis.com/v1beta).
 * Why native and not the OpenAI-compatible address: the new Gemini keys ("AQ.…", since 2026)
 * work reliably on the native API with the x-goog-api-key header.
 * Models change often (e.g. gemini-2.5-flash was shut down on 1 Dec 2026), so the model is
 * never hard-coded: Aurora asks Google which models the key may use and takes the newest Flash.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
  functionResponse?: { name: string; response: Record<string, unknown>; id?: string };
  thoughtSignature?: string;
  thought?: boolean;
}
export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export class GeminiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const SKIP = /image|tts|audio|live|embedding|embed|robotics|computer-use|aqa|learnlm|gemma|veo|imagen|native|dialog|research|nano/i;

/** All chat models this key may use, best first (newest Flash, then Pro/Lite, previews last). */
export async function listGeminiModels(key: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(`${BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': key }, signal });
  if (!res.ok) throw await toError(res);
  const j = await res.json();
  const models: { name: string; supportedGenerationMethods?: string[] }[] = j?.models ?? [];
  const ids = models
    .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => id.startsWith('gemini-') && !SKIP.test(id));
  return rankGeminiModels(ids);
}

/** Newest version first; within a version: flash > flash-lite > pro; stable before preview/exp. */
export function rankGeminiModels(ids: string[]): string[] {
  const version = (id: string) => parseFloat(/^gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? '0');
  const kind = (id: string) => (/flash-lite/.test(id) ? 1 : /flash/.test(id) ? 0 : /pro/.test(id) ? 2 : 3);
  const unstable = (id: string) => (/preview|exp|latest|-\d{2}-\d{2}|-\d{3,}/.test(id) ? 1 : 0);
  return [...new Set(ids)].sort((a, b) => unstable(a) - unstable(b) || version(b) - version(a) || kind(a) - kind(b) || a.localeCompare(b));
}

/** Gemini accepts an OpenAPI subset: drop JSON-Schema keys it does not know. */
export function toGeminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (!schema || typeof schema !== 'object') return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
    if (k === 'additionalProperties' || k === '$schema' || k === 'default' || k === 'examples') continue;
    out[k] = k === 'properties' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, toGeminiSchema(pv)])) : toGeminiSchema(v);
  }
  return out;
}

async function toError(res: Response): Promise<GeminiError> {
  let msg = '';
  try {
    const j = await res.json();
    msg = String(j?.error?.message ?? '');
  } catch {
    /* no body */
  }
  return new GeminiError(res.status, msg);
}

export async function geminiGenerate(
  key: string,
  model: string,
  body: { system?: string; contents: GeminiContent[]; tools?: { name: string; description: string; parameters: unknown }[]; maxTokens?: number },
  signal?: AbortSignal,
): Promise<GeminiContent> {
  const res = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      ...(body.system ? { systemInstruction: { parts: [{ text: body.system }] } } : {}),
      contents: body.contents,
      ...(body.tools?.length ? { tools: [{ functionDeclarations: body.tools.map((t) => ({ ...t, parameters: toGeminiSchema(t.parameters) })) }] } : {}),
      generationConfig: { maxOutputTokens: body.maxTokens ?? 2048 },
    }),
  });
  if (!res.ok) throw await toError(res);
  const j = await res.json();
  const cand = j?.candidates?.[0];
  if (!cand?.content?.parts) {
    const reason = cand?.finishReason ?? j?.promptFeedback?.blockReason;
    throw new GeminiError(200, reason ? `Keine Antwort (${reason})` : 'Keine Antwort');
  }
  return { role: 'model', parts: cand.content.parts as GeminiPart[] };
}
