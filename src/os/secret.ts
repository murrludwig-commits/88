/**
 * Encrypted storage for the user's own Anthropic API key (self-hosted mode only).
 * - The key is encrypted with AES-GCM before it touches storage.
 * - The AES key is a NON-EXTRACTABLE WebCrypto key kept in IndexedDB: page scripts can use it,
 *   but nobody can read its bytes out.
 * - "Nur diese Sitzung" keeps the API key in memory only and stores nothing.
 * The API key is sent only to api.anthropic.com.
 */
import { kvGet as get, kvSet as set, kvDel as del } from './accounts';

const KEY_ID = 'aurora.secret.aes';
const DATA_ID = 'aurora.secret.apikey';
let sessionKey: string | null = null;

async function aesKey(): Promise<CryptoKey> {
  const existing = await get<CryptoKey>(KEY_ID);
  if (existing) return existing;
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await set(KEY_ID, k);
  return k;
}

export async function saveApiKey(apiKey: string, remember: boolean) {
  sessionKey = apiKey;
  if (!remember) {
    await del(DATA_ID);
    return;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), new TextEncoder().encode(apiKey));
  await set(DATA_ID, { iv, data });
}

export async function loadApiKey(): Promise<string | null> {
  if (sessionKey) return sessionKey;
  try {
    const stored = await get<{ iv: Uint8Array; data: ArrayBuffer }>(DATA_ID);
    if (!stored) return null;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: stored.iv as BufferSource }, await aesKey(), stored.data);
    sessionKey = new TextDecoder().decode(plain);
    return sessionKey;
  } catch {
    return null;
  }
}

export async function hasStoredApiKey() {
  return !!sessionKey || !!(await get(DATA_ID).catch(() => null));
}

export async function forgetApiKey() {
  sessionKey = null;
  await del(DATA_ID);
}

/** Show only the start and end, never the whole key. */
export const maskKey = (k: string) => (k.length > 14 ? `${k.slice(0, 7)}…${k.slice(-4)}` : '••••');
