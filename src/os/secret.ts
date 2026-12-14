/**
 * Encrypted storage for the user's own AI access: provider, API key, model and (for custom
 * providers) the address. Older versions stored only an Anthropic key – that is still read.
 * - The key is encrypted with AES-GCM before it touches storage.
 * - The AES key is a NON-EXTRACTABLE WebCrypto key kept in IndexedDB: page scripts can use it,
 *   but nobody can read its bytes out.
 * - "Nur diese Sitzung" keeps the API key in memory only and stores nothing.
 * The API key is sent only to the provider the user picked.
 */
import { kvGet as get, kvSet as set, kvDel as del } from './accounts';

const KEY_ID = 'aurora.secret.aes';
const DATA_ID = 'aurora.secret.apikey';
import type { ProviderId } from './assistant/providers';

export interface AiAccess {
  provider: ProviderId;
  key: string;
  model?: string;
  baseUrl?: string;
}
let session: AiAccess | null = null;

async function aesKey(): Promise<CryptoKey> {
  const existing = await get<CryptoKey>(KEY_ID);
  if (existing) return existing;
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await set(KEY_ID, k);
  return k;
}

export async function saveAiAccess(access: AiAccess, remember: boolean) {
  session = access;
  if (!remember) {
    await del(DATA_ID);
    return;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), new TextEncoder().encode(JSON.stringify(access)));
  await set(DATA_ID, { iv, data });
}

export async function loadAiAccess(): Promise<AiAccess | null> {
  if (session) return session;
  try {
    const stored = await get<{ iv: Uint8Array; data: ArrayBuffer }>(DATA_ID);
    if (!stored) return null;
    const plain = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: stored.iv as BufferSource }, await aesKey(), stored.data));
    // older versions stored a bare Anthropic key
    session = plain.trim().startsWith('{') ? (JSON.parse(plain) as AiAccess) : { provider: 'anthropic', key: plain };
    return session;
  } catch {
    return null;
  }
}

/** Kept for older callers: the key of the stored access. */
export async function loadApiKey(): Promise<string | null> {
  return (await loadAiAccess())?.key ?? null;
}

export async function hasStoredApiKey() {
  return !!(await get(DATA_ID).catch(() => null));
}

export async function forgetApiKey() {
  session = null;
  await del(DATA_ID);
}

/** Show only the start and end, never the whole key. */
export const maskKey = (k: string) => (!k ? 'ohne Schlüssel' : k.length > 14 ? `${k.slice(0, 7)}…${k.slice(-4)}` : '••••');
