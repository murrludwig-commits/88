/**
 * AI providers Aurora can use with the user's own key (self-hosted mode).
 * Claude goes through the official Anthropic SDK; all others speak the widely used
 * OpenAI-compatible "chat completions" format, so one client covers them all.
 * Model names change over time – the default is only a suggestion and can be edited.
 */
export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'mistral' | 'groq' | 'openrouter' | 'custom';

export interface Provider {
  id: ProviderId;
  name: string;
  /** OpenAI-compatible base address (…/v1), not used for Anthropic */
  baseUrl: string;
  defaultModel: string;
  keyHint: string;
  keyPattern?: RegExp;
  getKey: string;
  /** server-side web search available */
  webSearch: boolean;
}

export const PROVIDERS: Provider[] = [
  { id: 'anthropic', name: 'Claude (Anthropic)', baseUrl: 'https://api.anthropic.com', defaultModel: 'claude-opus-5-5', keyHint: 'sk-ant-…', keyPattern: /^sk-ant-[A-Za-z0-9_-]{20,}$/, getKey: 'console.anthropic.com → API Keys', webSearch: true },
  { id: 'openai', name: 'OpenAI (ChatGPT)', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini', keyHint: 'sk-…', keyPattern: /^sk-[A-Za-z0-9_-]{20,}$/, getKey: 'platform.openai.com → API keys', webSearch: false },
  // native Gemini API (see gemini.ts); the model is picked from Google's own list, never fixed
  { id: 'gemini', name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', defaultModel: '', keyHint: 'AQ.… (neu) oder AIza… (alt)', keyPattern: /^(AQ\.[A-Za-z0-9._-]{20,}|AIza[A-Za-z0-9_-]{30,})$/, getKey: 'aistudio.google.com → Get API key', webSearch: false },
  { id: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', defaultModel: 'mistral-small-latest', keyHint: 'Mistral-Schlüssel', keyPattern: /^[A-Za-z0-9]{20,}$/, getKey: 'console.mistral.ai → API Keys', webSearch: false },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', keyHint: 'gsk_…', keyPattern: /^gsk_[A-Za-z0-9]{20,}$/, getKey: 'console.groq.com → API Keys', webSearch: false },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini', keyHint: 'sk-or-…', keyPattern: /^sk-or-[A-Za-z0-9_-]{20,}$/, getKey: 'openrouter.ai → Keys', webSearch: false },
  { id: 'custom', name: 'Eigener Anbieter', baseUrl: '', defaultModel: '', keyHint: 'optional', getKey: 'z. B. Ollama oder LM Studio auf deinem Computer (OpenAI-kompatibel)', webSearch: false },
];

export const providerById = (id: ProviderId) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];

/** Recognise the provider from the key's fixed prefix (the key itself holds no model). */
export function detectProvider(key: string): ProviderId | null {
  const k = key.trim();
  if (k.startsWith('sk-ant-')) return 'anthropic';
  if (k.startsWith('sk-or-')) return 'openrouter';
  if (k.startsWith('gsk_')) return 'groq';
  if (k.startsWith('AIza') || k.startsWith('AQ.')) return 'gemini';
  if (k.startsWith('sk-')) return 'openai';
  return null;
}

/** Preferred models per provider, best first; the first one the key can use is taken. */
const PREFERRED: Partial<Record<ProviderId, RegExp[]>> = {
  openai: [/^gpt-4o-mini$/, /^gpt-4\.1-mini/, /^gpt-4o$/, /^gpt-[45].*mini/, /^gpt-/],
  gemini: [/^gemini-2\.0-flash$/, /^gemini-[\d.]+-flash$/, /^gemini-.*flash(?!.*(image|tts|audio|live))/, /^gemini-/],
  mistral: [/^mistral-small-latest$/, /^mistral-medium-latest$/, /^mistral-large-latest$/, /^mistral-/],
  groq: [/^llama-3\.3-70b-versatile$/, /^llama-3\.\d+-70b/, /^llama/, /./],
  openrouter: [/^openai\/gpt-4o-mini$/, /^openai\/gpt-/, /./],
  custom: [/./],
};
const NOT_CHAT = /embed|whisper|tts|dall-e|image|audio|moderation|realtime|transcribe|search|vision-preview|guard/i;

/** Ask the provider which models this key may use (OpenAI-compatible GET /models). */
export async function listModels(base: string, key: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(`${base.replace(/\/+$/, '')}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal });
  if (!res.ok) throw new Error(String(res.status));
  const j = await res.json();
  const ids: string[] = (j?.data ?? j?.models ?? []).map((m: { id?: string; name?: string }) => String(m.id ?? m.name ?? '').replace(/^models\//, '')).filter(Boolean);
  return ids.filter((id) => !NOT_CHAT.test(id)).sort();
}

/** Pick the most suitable model from what the key offers. */
export function pickModel(provider: ProviderId, available: string[]): string | null {
  for (const re of PREFERRED[provider] ?? [/./]) {
    const hit = available.find((m) => re.test(m));
    if (hit) return hit;
  }
  return available[0] ?? null;
}
