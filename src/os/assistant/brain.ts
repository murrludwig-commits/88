/**
 * The assistant's "brain": sends the conversation to Claude and lets it use the OS tools.
 *
 * Two ways to reach Claude, picked automatically:
 *  1. "artifact": the page runs inside a Claude viewer (claude.ai artifact). It uses the
 *     viewer's own Claude account via the platform's `sample` capability. No API key needed.
 *  2. "api": the page runs self-hosted (e.g. GitHub Pages / home-screen web app). It uses the
 *     user's own key (stored encrypted, see secret.ts): Claude through the official Anthropic SDK,
 *     other providers (OpenAI, Gemini, Mistral, …) through their OpenAI-compatible API.
 * If neither is available, the island explains how to set it up.
 */
import { OS_TOOLS, toolByName } from './tools';
import { loadAiAccess, saveAiAccess, hasStoredApiKey, type AiAccess } from '../secret';
import { listGeminiModels, geminiGenerate, GeminiError, timeoutSignal, type GeminiContent, type GeminiPart } from './gemini';
import { providerById } from './providers';

export type Backend = 'artifact' | 'api' | 'none';
export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}
export interface AskOptions {
  signal: AbortSignal;
  thorough: boolean;
  /** allow Anthropic's server-side web search (own API key only) */
  webSearch: boolean;
  onText: (text: string) => void;
  onTool: (label: string, ok: boolean) => void;
}
export class AssistantError extends Error {
  constructor(
    public code: string,
    message: string,
    public partial?: string,
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------ instructions */

const RULES = `Du bist „Aurora“, die Sprachassistentin von Aurora OS, einem simulierten Betriebssystem für das iPad, das im Browser läuft. Du lebst in der Dynamic Island.
- Antworte auf Deutsch, kurz und natürlich gesprochen: meist ein bis drei Sätze. Kein Markdown, keine Listen, keine Emojis, denn deine Antwort wird vorgelesen.
- Für Aktionen in Aurora OS (Apps öffnen, Timer, Notizen, Erinnerungen, Termine, Musik, Einstellungen, Dateien) benutze die Werkzeuge, statt nur zu beschreiben, wie es geht. Bestätige danach knapp, was du getan hast.
- Für Fragen nach Uhrzeit, Datum, Terminen oder dem Systemzustand nutze get_status.
- Relative Angaben wie „morgen um drei“ rechnest du anhand des aktuellen Datums aus dem Kontext in konkrete Werte um.
- Aurora OS ist eine Simulation: Du kannst nichts außerhalb dieser Web-App steuern (kein echtes WLAN, keine echten Anrufe, keine echten Nachrichten).`;

const NO_WEB = `
- Du hast hier keinen Internetzugang. Bei Wissensfragen antworte aus deinem Wissen. Wenn etwas aktuell sein müsste (Nachrichten, Wetter, Preise, Ergebnisse), sag ehrlich, dass dein Wissen veraltet sein kann und die Internetsuche nur mit eigenem Claude-Schlüssel in der selbst gehosteten Version von Aurora OS verfügbar ist.`;
const WEB = `
- Du kannst mit web_search im Internet suchen. Nutze es für alles, was aktuell sein muss (Nachrichten, Wetter, Öffnungszeiten, Preise, Sportergebnisse, neue Ereignisse) oder wenn du unsicher bist. Fasse das Ergebnis in ein bis drei gesprochenen Sätzen zusammen und nenne die wichtigste Quelle beim Namen, ohne Links vorzulesen.`;

function contextLine() {
  const now = new Date();
  return `[Kontext: Jetzt ist ${now.toLocaleString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (${now.toISOString().slice(0, 10)}).]`;
}

/** keep the last few turns only: short, cheap, and enough for follow-ups */
const recent = (turns: Turn[]) => {
  const t = turns.slice(-8);
  while (t.length && t[0].role !== 'user') t.shift();
  return t;
};

/* ----------------------------------------------------------- backend probe */

type SampleFn = ((input: unknown, opts?: Record<string, unknown>) => Promise<{ text: string; truncated: boolean }>) & {
  limits: () => Promise<{ tools?: { maxCount: number } }>;
};
interface ClaudeGlobal {
  use: (name: string) => Promise<unknown>;
}
const claudeGlobal = () => (window as unknown as { claude?: ClaudeGlobal }).claude;

let samplePromise: Promise<SampleFn | null> | null = null;
let sampleBlocked = false;
export function artifactSample(): Promise<SampleFn | null> {
  if (sampleBlocked) return Promise.resolve(null);
  const c = claudeGlobal();
  if (!c?.use) return Promise.resolve(null);
  samplePromise ??= c.use('sample').then((s) => (s as SampleFn | null) ?? null).catch(() => null);
  return samplePromise;
}

export async function detectBackend(): Promise<Backend> {
  if (await artifactSample()) return 'artifact';
  if (await loadAiAccess()) return 'api';
  return 'none';
}

const SAMPLE_ERRORS: Record<string, string> = {
  not_granted: 'Du hast Aurora OS nicht erlaubt, Claude zu benutzen. Das kannst du in Claude wieder ändern.',
  sampling_disabled: 'Claude ist für dieses Konto gerade nicht verfügbar.',
  rate_limited: 'Gerade kommen zu viele Anfragen. Versuch es gleich noch einmal.',
  session_expired: 'Bitte melde dich bei Claude neu an.',
  refused: 'Darauf kann ich leider nicht antworten. Frag mich gern etwas anderes.',
  prompt_too_large: 'Das war zu viel auf einmal. Bitte frag kürzer.',
  empty_completion: 'Ich habe keine Antwort bekommen. Versuch es bitte anders formuliert.',
};

/* ------------------------------------------------------------------ ask */

export async function ask(backend: Backend, turns: Turn[], o: AskOptions): Promise<string> {
  if (backend === 'artifact') return askArtifact(turns, o);
  if (backend === 'api') return askApi(turns, o);
  throw new AssistantError('none', 'Kein KI-Zugang eingerichtet.');
}

async function askArtifact(turns: Turn[], o: AskOptions): Promise<string> {
  const sample = await artifactSample();
  if (!sample) throw new AssistantError('none', 'Claude ist in dieser Ansicht nicht verfügbar.');
  const limits = await sample.limits().catch(() => ({}) as { tools?: { maxCount: number } });
  const canTools = !!limits.tools && limits.tools.maxCount > 0;
  // the list is ordered by importance, so a smaller tool limit keeps the most useful ones
  const tools = canTools
    ? OS_TOOLS.slice(0, limits.tools!.maxCount).map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.input_schema,
        execute: (input: Record<string, unknown>) => runTool(t.name, input, o),
      }))
    : undefined;
  const conv = recent(turns);
  const last = conv[conv.length - 1];
  const input: Turn[] = [
    { role: 'user', content: RULES + NO_WEB + (canTools ? '' : '\n- In dieser Ansicht kannst du keine Aktionen ausführen; sag das ehrlich, wenn jemand eine Aktion möchte.') },
    ...conv.slice(0, -1),
    { role: 'user', content: `${contextLine()}\n${last.content}` },
  ];
  try {
    const r = await sample(input, {
      signal: o.signal,
      cache: false,
      modelTier: o.thorough ? 'default' : 'quick',
      ...(tools ? { tools } : {}),
      onText: ({ text }: { text: string }) => o.onText(text),
    });
    return r.text;
  } catch (e) {
    const err = e as { code?: string; message?: string; text?: string };
    if (err.code === 'not_granted' || err.code === 'sampling_disabled') sampleBlocked = true;
    throw new AssistantError(err.code ?? 'upstream_error', SAMPLE_ERRORS[err.code ?? ''] ?? 'Die Verbindung zu Claude ist abgebrochen. Versuch es bitte noch einmal.', err.text);
  }
}

async function runTool(name: string, input: Record<string, unknown>, o: AskOptions) {
  const tool = toolByName(name);
  if (!tool) throw new Error(`Unbekanntes Werkzeug ${name}`);
  const label = (() => {
    try {
      return tool.label(input);
    } catch {
      return name;
    }
  })();
  try {
    const result = await tool.execute(input ?? {});
    if (name !== 'get_status') o.onTool(label, true);
    return result;
  } catch (e) {
    o.onTool(label, false);
    throw e;
  }
}

/* --------------------------------------------------- self-hosted: own key */

async function askApi(turns: Turn[], o: AskOptions): Promise<string> {
  const access = await loadAiAccess();
  if (!access) throw new AssistantError('none', 'Kein API-Schlüssel hinterlegt.');
  if (access.provider === 'gemini') return askGemini(access, turns, o);
  if (access.provider !== 'anthropic') return askCompat(access, turns, o);
  const apiKey = access.key;
  // loaded on demand so the SDK isn't part of the start-up bundle
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  type Params = Parameters<InstanceType<typeof Anthropic>['beta']['messages']['stream']>[0];
  type Msg = Params['messages'][number];
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 60_000 });

  const conv = recent(turns);
  const messages: Msg[] = conv.map((t, i) => ({
    role: t.role,
    content: i === conv.length - 1 ? `${contextLine()}\n${t.content}` : t.content,
  }));
  const tools: unknown[] = OS_TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema, eager_input_streaming: true }));
  if (o.webSearch) tools.push({ type: 'web_search_20260318', name: 'web_search', max_uses: 3 });

  let shown = '';
  for (let round = 0; round < 6; round++) {
    let roundText = '';
    const prefix = shown ? `${shown}\n\n` : '';
    let msg;
    try {
      const stream = client.beta.messages.stream(
        {
          model: 'claude-opus-5-5',
          max_tokens: 4096,
          system: RULES + (o.webSearch ? WEB : NO_WEB),
          tools: tools as Params['tools'],
          messages,
          output_config: { effort: o.thorough ? 'medium' : 'low' },
          cache_control: { type: 'ephemeral' },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        } as Params,
        { signal: o.signal },
      );
      stream.on('text', (delta: string) => {
        roundText += delta;
        o.onText(prefix + roundText);
      });
      msg = await stream.finalMessage();
    } catch (e) {
      if (o.signal.aborted) throw new AssistantError('cancelled', 'Abgebrochen', shown);
      const status = (e as { status?: number }).status;
      const text =
        status === 401
          ? 'Der API-Schlüssel wurde abgelehnt. Prüf ihn in den Einstellungen.'
          : status === 429
            ? 'Gerade kommen zu viele Anfragen. Versuch es gleich noch einmal.'
            : status === 529 || status === 503
              ? 'Claude ist gerade überlastet. Versuch es gleich noch einmal.'
              : 'Die Verbindung zu Claude ist abgebrochen. Bist du online?';
      throw new AssistantError(String(status ?? 'network'), text, shown || undefined);
    }
    if (msg.stop_reason === 'refusal') throw new AssistantError('refused', SAMPLE_ERRORS.refused);
    if (roundText.trim()) shown = prefix + roundText;
    for (const block of msg.content) {
      if (block.type === 'server_tool_use' && block.name === 'web_search') {
        const q = String((block.input as { query?: unknown })?.query ?? '').slice(0, 40);
        o.onTool(`Websuche „${q}“`, true);
      }
    }
    messages.push({ role: 'assistant', content: msg.content } as Msg);
    // a long server-side search can pause the turn: send it back unchanged so the server continues
    if (msg.stop_reason === 'pause_turn') continue;
    if (msg.stop_reason !== 'tool_use') break;
    const results = [];
    for (const block of msg.content) {
      if (block.type !== 'tool_use') continue;
      let content: string;
      let is_error = false;
      try {
        const input = block.input && typeof block.input === 'object' ? (block.input as Record<string, unknown>) : {};
        const r = await runTool(block.name, input, o);
        content = typeof r === 'string' ? r : JSON.stringify(r);
      } catch (e) {
        content = `Fehler: ${(e as Error).message}`;
        is_error = true;
      }
      results.push({ type: 'tool_result' as const, tool_use_id: block.id, content, is_error });
    }
    messages.push({ role: 'user', content: results } as Msg);
  }
  if (!shown.trim()) throw new AssistantError('empty_completion', SAMPLE_ERRORS.empty_completion);
  return shown;
}

/* ------------------------------------------------- plain request (no tools) */

/**
 * One self-contained request without OS tools – for apps like the translator.
 * Same two backends as `ask`; answers are short, so no streaming UI is needed.
 */
export async function askPlain(prompt: string, signal?: AbortSignal): Promise<string> {
  const backend = await detectBackend();
  if (backend === 'artifact') {
    const sample = (await artifactSample())!;
    try {
      const r = await sample(prompt, { modelTier: 'quick', signal });
      return r.text.trim();
    } catch (e) {
      const err = e as { code?: string };
      if (err.code === 'not_granted' || err.code === 'sampling_disabled') sampleBlocked = true;
      throw new AssistantError(err.code ?? 'upstream_error', SAMPLE_ERRORS[err.code ?? ''] ?? 'Die Verbindung zu Claude ist abgebrochen.');
    }
  }
  if (backend === 'api') {
    const access = (await loadAiAccess())!;
    if (access.provider === 'gemini') {
      const reply = await withGeminiModel(access, (model) => geminiGenerate(gconn(access), model, { contents: [{ role: 'user', parts: [{ text: prompt }] }], maxTokens: 1024 }, signal));
      return reply.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
    }
    if (access.provider !== 'anthropic') {
      const msg = await compatRequest(access, [{ role: 'user', content: prompt }], undefined, signal);
      return (msg.content ?? '').trim();
    }
    const apiKey = access.key;
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    type Params = Parameters<InstanceType<typeof Anthropic>['beta']['messages']['create']>[0];
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 60_000 });
    try {
      const msg = await client.beta.messages.create(
        {
          model: 'claude-opus-5-5',
          max_tokens: 2048,
          messages: [{ role: 'user', content: prompt }],
          output_config: { effort: 'low' },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        } as Params,
        { signal },
      );
      if (!('content' in msg)) throw new Error('stream');
      if (msg.stop_reason === 'refusal') throw new AssistantError('refused', SAMPLE_ERRORS.refused);
      return msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
    } catch (e) {
      if (e instanceof AssistantError) throw e;
      const status = (e as { status?: number }).status;
      throw new AssistantError(String(status ?? 'network'), status === 401 ? 'Der API-Schlüssel wurde abgelehnt.' : 'Die Verbindung zu Claude ist abgebrochen.');
    }
  }
  throw new AssistantError('none', 'Kein KI-Zugang eingerichtet (Einstellungen → KI-Assistent).');
}

/* ------------------------------------- other providers: OpenAI-compatible API */

interface CompatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

const compatBase = (a: AiAccess) => (a.baseUrl || providerById(a.provider).baseUrl).replace(/\/+$/, '');

async function compatRequest(a: AiAccess, messages: CompatMessage[], tools: unknown[] | undefined, signal?: AbortSignal): Promise<CompatMessage> {
  const p = providerById(a.provider);
  const base = compatBase(a);
  if (!base) throw new AssistantError('none', 'Für den eigenen Anbieter fehlt die Adresse.');
  const model = a.model || p.defaultModel;
  if (!model) throw new AssistantError('none', 'Bitte gib in den Einstellungen ein Modell an.');
  let res: Response;
  const compatTimer = timeoutSignal(45_000, signal);
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: compatTimer.signal,
      headers: { 'Content-Type': 'application/json', ...(a.key ? { Authorization: `Bearer ${a.key}` } : {}) },
      body: JSON.stringify({ model, messages, max_tokens: 1500, ...(tools?.length ? { tools, tool_choice: 'auto' } : {}) }),
    });
  } catch {
    if (compatTimer.timedOut()) throw new AssistantError('408', `${p.name} hat nach 45 Sekunden nicht geantwortet. Versuch es noch einmal oder wähle ein schnelleres Modell.`);
    if (signal?.aborted) throw new AssistantError('cancelled', 'Abgebrochen');
    throw new AssistantError('network', `${p.name} ist nicht erreichbar. Bist du online? (Manche Anbieter erlauben keine Anfragen direkt aus dem Browser.)`);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const j = await res.json();
      detail = String(j?.error?.message ?? j?.message ?? '').slice(0, 160);
    } catch {
      /* no JSON body */
    }
    const text =
      res.status === 401 || res.status === 403
        ? `Der Schlüssel wurde von ${p.name} abgelehnt. Prüf ihn in den Einstellungen.`
        : res.status === 404
          ? `Das Modell „${model}“ gibt es bei ${p.name} nicht (mehr). Trag in den Einstellungen ein anderes ein.`
          : res.status === 429
            ? `${p.name} lässt gerade keine Anfrage zu (429)${detail ? ` und meldet: „${detail}“` : ' – Kontingent oder Guthaben prüfen.'}`
            : `${p.name} meldet einen Fehler (${res.status}).${detail ? ' ' + detail : ''}`;
    throw new AssistantError(String(res.status), text);
  }
  const j = await res.json();
  const msg = j?.choices?.[0]?.message as CompatMessage | undefined;
  if (!msg) throw new AssistantError('empty_completion', SAMPLE_ERRORS.empty_completion);
  return msg;
}

async function askCompat(a: AiAccess, turns: Turn[], o: AskOptions): Promise<string> {
  const conv = recent(turns);
  const messages: CompatMessage[] = [
    { role: 'system', content: RULES + NO_WEB },
    ...conv.map((t, i) => ({ role: t.role, content: i === conv.length - 1 ? `${contextLine()}\n${t.content}` : t.content }) as CompatMessage),
  ];
  const tools = OS_TOOLS.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  let shown = '';
  for (let round = 0; round < 6; round++) {
    const msg = await compatRequest(a, messages, tools, o.signal);
    const text = (msg.content ?? '').trim();
    if (text) {
      shown = shown ? `${shown}\n\n${text}` : text;
      o.onText(shown);
    }
    if (!msg.tool_calls?.length) break;
    messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: msg.tool_calls });
    for (const call of msg.tool_calls) {
      let content: string;
      try {
        const input = call.function.arguments ? (JSON.parse(call.function.arguments) as Record<string, unknown>) : {};
        const r = await runTool(call.function.name, input && typeof input === 'object' ? input : {}, o);
        content = typeof r === 'string' ? r : JSON.stringify(r);
      } catch (e) {
        content = `Fehler: ${(e as Error).message}`;
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content });
    }
  }
  if (!shown.trim()) throw new AssistantError('empty_completion', SAMPLE_ERRORS.empty_completion);
  return shown;
}

/* ------------------------------------------------ Google Gemini (native API) */

const gconn = (a: AiAccess) => ({ key: a.key, proxy: a.baseUrl });

const geminiMessage = (e: GeminiError) => {
  const m = e.message;
  // messages of the own server (server/gemini-proxy) are already clear
  if (m.startsWith('Aurora-Server:')) return m.replace('Aurora-Server:', 'Dein Server meldet:');
  if (e.status === 400 && /api key|API_KEY/i.test(m)) return 'Google lehnt den Schlüssel ab. Prüf ihn in den Einstellungen (neue Schlüssel beginnen mit „AQ.“).';
  if (e.status === 401 || e.status === 403) return `Google lehnt den Schlüssel ab${m ? `: ${m.slice(0, 140)}` : '.'}`;
  if (e.status === 429)
    return `Google lässt gerade keine Anfrage zu (429)${m ? ` und meldet: „${m.slice(0, 260)}“` : '.'} Häufige Ursache: Das Modell hat in der kostenlosen Stufe kein Kontingent (Limit 0) – prüfe in AI Studio unter „Usage“ / „Rate limits“, welche Modelle dein Projekt nutzen darf.`;
  if (e.status === 0) return `${m || 'Google Gemini ist nicht erreichbar.'} Bist du online?`;
  if (e.status === 408) return m;
  return `Google Gemini meldet einen Fehler (${e.status})${m ? `: ${m.slice(0, 160)}` : ''}`;
};
/**
 * Worth trying another model: the model is gone or not usable with this key (404/400), its quota is
 * used up or 0 in the free tier (429 – quotas are per model), or it is overloaded right now (503).
 */
const tryOther = (e: unknown) =>
  e instanceof GeminiError &&
  (e.status === 404 || e.status === 408 || e.status === 429 || e.status === 503 || (e.status === 400 && /model|not found|not supported|deprecated|no longer/i.test(e.message) && !/api key/i.test(e.message)));

/**
 * Run a request with a working Gemini model: the stored one first; if Google says it is gone,
 * fetch the models this key may use, try them newest first and remember the one that works.
 */
async function withGeminiModel<T>(access: AiAccess, run: (model: string) => Promise<T>): Promise<T> {
  const tried = new Set<string>();
  let lastError: GeminiError | null = null;
  // never keep the user waiting forever: after 45 s no further models are tried
  const deadline = Date.now() + 45_000;
  const fail = (e: unknown): never => {
    throw new AssistantError(String((e as GeminiError).status ?? 'network'), e instanceof GeminiError ? geminiMessage(e) : 'Google Gemini ist nicht erreichbar. Bist du online?');
  };
  const attempt = async (model: string): Promise<T> => {
    tried.add(model);
    const out = await run(model);
    if (access.model !== model) {
      access.model = model;
      await saveAiAccess(access, await hasStoredApiKey());
    }
    return out;
  };
  try {
    if (access.model) return await attempt(access.model);
  } catch (e) {
    if (!tryOther(e)) fail(e);
    lastError = e as GeminiError;
  }
  let models: string[];
  try {
    models = await listGeminiModels(gconn(access));
  } catch (e) {
    return fail(lastError ?? e);
  }
  // quotas are per model: when one is exhausted (or 0 in the free tier), the next one often works
  for (const m of models.filter((x) => !tried.has(x)).slice(0, 8)) {
    if (Date.now() > deadline) break;
    try {
      return await attempt(m);
    } catch (e) {
      if (!tryOther(e)) fail(e);
      // keep the most telling error: a quota message beats "not found"
      if (!lastError || (e as GeminiError).status === 429) lastError = e as GeminiError;
    }
  }
  if (lastError) fail(lastError);
  throw new AssistantError('404', 'Google bietet für diesen Schlüssel gerade kein passendes Gemini-Modell an.');
}

async function askGemini(a: AiAccess, turns: Turn[], o: AskOptions): Promise<string> {
  const conv = recent(turns);
  const contents: GeminiContent[] = conv.map((t, i) => ({
    role: t.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: i === conv.length - 1 ? `${contextLine()}\n${t.content}` : t.content }],
  }));
  const tools = OS_TOOLS.map((t) => ({ name: t.name, description: t.description, parameters: t.input_schema }));
  let shown = '';
  for (let round = 0; round < 6; round++) {
    let reply: GeminiContent;
    try {
      reply = await withGeminiModel(a, (model) => geminiGenerate(gconn(a), model, { system: RULES + NO_WEB, contents, tools, maxTokens: 2048 }, o.signal));
    } catch (e) {
      if (o.signal.aborted) throw new AssistantError('cancelled', 'Abgebrochen', shown);
      throw e;
    }
    const text = reply.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
    if (text) {
      shown = shown ? `${shown}\n\n${text}` : text;
      o.onText(shown);
    }
    const calls = reply.parts.filter((p) => p.functionCall);
    if (!calls.length) break;
    // send the model's turn back unchanged (it may carry thought signatures)
    contents.push(reply);
    const responses: GeminiPart[] = [];
    for (const p of calls) {
      const call = p.functionCall!;
      let response: Record<string, unknown>;
      try {
        const r = await runTool(call.name, call.args && typeof call.args === 'object' ? call.args : {}, o);
        response = { result: r };
      } catch (e) {
        response = { error: (e as Error).message };
      }
      responses.push({ functionResponse: { name: call.name, response, ...(call.id ? { id: call.id } : {}) } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  if (!shown.trim()) throw new AssistantError('empty_completion', SAMPLE_ERRORS.empty_completion);
  return shown;
}
