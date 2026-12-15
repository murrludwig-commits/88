/**
 * Google Gemini through its native API (generativelanguage.googleapis.com/v1beta).
 * Why native and not the OpenAI-compatible address: the new Gemini keys ("AQ.…", since 2026)
 * work reliably on the native API with the x-goog-api-key header.
 * Models change often (e.g. gemini-2.5-flash was shut down on 1 Dec 2026), so the model is
 * never hard-coded: Aurora asks Google which models the key may use and takes the newest Flash.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

/** Preferred model: used whenever Google offers it for the key, otherwise the newest Flash. */
export const PREFERRED_GEMINI = 'gemini-4-flash-lite';

/**
 * How to reach Gemini: directly with the user's key, or through the user's own server
 * (server/gemini-proxy) – then the Google key stays on the server and the iPad only holds
 * a separate access code for that server.
 */
export interface GeminiConn {
  key: string;
  /** address of the own server, e.g. https://aurora-gemini.example.workers.dev */
  proxy?: string;
}
const baseOf = (c: GeminiConn) => (c.proxy ? `${c.proxy.replace(/\/+$/, '')}/v1beta` : BASE);
const authOf = (c: GeminiConn): Record<string, string> => (c.proxy ? (c.key ? { 'x-aurora-token': c.key } : {}) : { 'x-goog-api-key': c.key });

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
export async function listGeminiModels(conn: GeminiConn, signal?: AbortSignal): Promise<string[]> {
  const timer = timeoutSignal(15_000, signal);
  let res: Response;
  try {
    res = await fetch(`${baseOf(conn)}/models?pageSize=1000`, { headers: authOf(conn), signal: timer.signal });
  } catch (e) {
    if (timer.timedOut()) throw new GeminiError(408, 'Google hat die Modellliste nach 15 Sekunden nicht geliefert.');
    if (signal?.aborted) throw e;
    throw new GeminiError(0, 'Keine Verbindung zu Google (generativelanguage.googleapis.com).');
  } finally {
    timer.done();
  }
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
  const pref = (id: string) => (id === PREFERRED_GEMINI ? 0 : 1);
  const version = (id: string) => parseFloat(/^gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? '0');
  const kind = (id: string) => (/flash-lite/.test(id) ? 1 : /flash/.test(id) ? 0 : /pro/.test(id) ? 2 : 3);
  const unstable = (id: string) => (/preview|exp|latest|-\d{2}-\d{2}|-\d{3,}/.test(id) ? 1 : 0);
  return [...new Set(ids)].sort((a, b) => pref(a) - pref(b) || unstable(a) - unstable(b) || version(b) - version(a) || kind(a) - kind(b) || a.localeCompare(b));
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

/** Abort after `ms` or when `outer` aborts – whichever comes first. */
export function timeoutSignal(ms: number, outer?: AbortSignal) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(new DOMException('timeout', 'TimeoutError')), ms);
  const onOuter = () => ctl.abort(outer?.reason);
  if (outer) outer.aborted ? onOuter() : outer.addEventListener('abort', onOuter, { once: true });
  return { signal: ctl.signal, done: () => (clearTimeout(t), outer?.removeEventListener('abort', onOuter)), timedOut: () => ctl.signal.aborted && !outer?.aborted };
}

/**
 * Newer Gemini models think before answering, which can take a long time. For Aurora's short
 * spoken answers little thinking is enough: Gemini 3+ gets thinkingLevel "low", 2.5 Flash a
 * small budget. Models without thinking get no thinkingConfig at all.
 */
function thinkingFor(model: string): Record<string, unknown> | undefined {
  const v = parseFloat(/^gemini-(\d+(?:\.\d+)?)/.exec(model)?.[1] ?? '0');
  if (v >= 3) return { thinkingLevel: 'low' };
  if (v >= 2.5 && /flash/.test(model)) return { thinkingBudget: 0 };
  if (v >= 2.5) return { thinkingBudget: 512 };
  return undefined;
}

export const GEMINI_TIMEOUT_MS = 30_000;

export async function geminiGenerate(
  conn: GeminiConn,
  model: string,
  body: { system?: string; contents: GeminiContent[]; tools?: { name: string; description: string; parameters: unknown }[]; maxTokens?: number },
  signal?: AbortSignal,
  withThinkingConfig = true,
): Promise<GeminiContent> {
  const thinking = withThinkingConfig ? thinkingFor(model) : undefined;
  const timer = timeoutSignal(GEMINI_TIMEOUT_MS, signal);
  let res: Response;
  try {
    res = await fetch(`${baseOf(conn)}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal: timer.signal,
      headers: { 'Content-Type': 'application/json', ...authOf(conn) },
      body: JSON.stringify({
        ...(body.system ? { systemInstruction: { parts: [{ text: body.system }] } } : {}),
        contents: body.contents,
        ...(body.tools?.length ? { tools: [{ functionDeclarations: body.tools.map((t) => ({ ...t, parameters: toGeminiSchema(t.parameters) })) }] } : {}),
        generationConfig: { maxOutputTokens: body.maxTokens ?? 2048, ...(thinking ? { thinkingConfig: thinking } : {}) },
      }),
    });
  } catch (e) {
    if (timer.timedOut()) throw new GeminiError(408, `Google hat nach ${GEMINI_TIMEOUT_MS / 1000} Sekunden nicht geantwortet (Modell ${model}).`);
    if (signal?.aborted) throw e;
    throw new GeminiError(0, 'Keine Verbindung zu Google (generativelanguage.googleapis.com).');
  } finally {
    timer.done();
  }
  if (!res.ok) {
    const err = await toError(res);
    // a model that does not know the thinking settings: ask once more without them
    if (thinking && err.status === 400 && /thinking/i.test(err.message)) return geminiGenerate(conn, model, body, signal, false);
    throw err;
  }
  const j = await res.json();
  const cand = j?.candidates?.[0];
  if (!cand?.content?.parts) {
    const reason = cand?.finishReason ?? j?.promptFeedback?.blockReason;
    throw new GeminiError(200, reason ? `Keine Antwort (${reason})` : 'Keine Antwort');
  }
  return { role: 'model', parts: cand.content.parts as GeminiPart[] };
}
