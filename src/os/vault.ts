/**
 * Encrypted local storage for sensitive app data (Passwörter, Tagebuch).
 * AES-GCM with a NON-EXTRACTABLE WebCrypto key kept in IndexedDB: page code can use the key, but
 * its bytes can never be read out or exported. Data never leaves the device.
 */
import { kvGet as get, kvSet as set, kvDel as del } from './accounts';

const KEY_ID = 'aurora.vault.aes';

async function key(): Promise<CryptoKey> {
  const k = await get<CryptoKey>(KEY_ID);
  if (k) return k;
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await set(KEY_ID, fresh);
  return fresh;
}

export async function saveEncrypted(id: string, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(value)));
  await set(id, { iv, data: new Uint8Array(data) });
}

export async function loadEncrypted<T>(id: string, fallback: T): Promise<T> {
  const rec = await get<{ iv: Uint8Array<ArrayBuffer>; data: Uint8Array<ArrayBuffer> }>(id);
  if (!rec) return fallback;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, await key(), rec.data);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return fallback;
  }
}

export const deleteEncrypted = (id: string) => del(id);

import { useCallback, useEffect, useRef, useState } from 'react';

/** React state that is loaded from and saved to the encrypted vault (debounced). */
export function useVault<T>(id: string, fallback: T): [T, (update: T | ((prev: T) => T)) => void, boolean] {
  const [data, setData] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(data);
  useEffect(() => {
    let alive = true;
    void loadEncrypted(id, fallback).then((v) => {
      if (!alive) return;
      latest.current = v;
      setData(v);
      setLoaded(true);
    });
    return () => {
      alive = false;
      // flush a pending save when the window closes
      if (timer.current) {
        clearTimeout(timer.current);
        void saveEncrypted(id, latest.current);
      }
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = useCallback(
    (u: T | ((prev: T) => T)) => {
      setData((prev) => {
        const next = typeof u === 'function' ? (u as (p: T) => T)(prev) : u;
        latest.current = next;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          timer.current = undefined;
          void saveEncrypted(id, latest.current);
        }, 400);
        return next;
      });
    },
    [id],
  );
  return [data, update, loaded];
}
