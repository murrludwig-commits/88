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
  { id: 'gemini', name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.0-flash', keyHint: 'AIza…', keyPattern: /^[A-Za-z0-9_-]{30,}$/, getKey: 'aistudio.google.com → Get API key', webSearch: false },
  { id: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', defaultModel: 'mistral-small-latest', keyHint: 'Mistral-Schlüssel', keyPattern: /^[A-Za-z0-9]{20,}$/, getKey: 'console.mistral.ai → API Keys', webSearch: false },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', keyHint: 'gsk_…', keyPattern: /^gsk_[A-Za-z0-9]{20,}$/, getKey: 'console.groq.com → API Keys', webSearch: false },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini', keyHint: 'sk-or-…', keyPattern: /^sk-or-[A-Za-z0-9_-]{20,}$/, getKey: 'openrouter.ai → Keys', webSearch: false },
  { id: 'custom', name: 'Eigener Anbieter', baseUrl: '', defaultModel: '', keyHint: 'optional', getKey: 'z. B. Ollama oder LM Studio auf deinem Computer (OpenAI-kompatibel)', webSearch: false },
];

export const providerById = (id: ProviderId) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
