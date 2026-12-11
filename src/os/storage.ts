import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { get, set, del, clear, entries } from 'idb-keyval';

/** IndexedDB-backed storage for larger data (files, notes, calendar, game saves). */
const idbStateStorage: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: async (name, value) => {
    await set(name, value);
  },
  removeItem: async (name) => {
    await del(name);
  },
};

export const idbStorage = createJSONStorage(() => idbStateStorage);
/** LocalStorage for small settings. */
export const localStore = createJSONStorage(() => localStorage);

export const STORAGE_KEYS = {
  settings: 'aurora.settings',
  fs: 'aurora.fs',
  notes: 'aurora.notes',
  calendar: 'aurora.calendar',
  game: 'aurora.game',
  notifications: 'aurora.notifications',
  browser: 'aurora.browser',
} as const;

/** Approximate size per store in bytes (UTF-16 → ~2 bytes per char, we report the JSON length). */
export async function storageBreakdown(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  try {
    for (const [k, v] of await entries()) out[String(k)] = typeof v === 'string' ? new Blob([v]).size : 0;
  } catch {
    /* ignore */
  }
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith('aurora.')) out[k] = new Blob([localStorage.getItem(k) ?? '']).size;
    }
  } catch {
    /* storage unavailable */
  }
  return out;
}

export async function wipeAllData() {
  await clear().catch(() => undefined);
  Object.keys(localStorage)
    .filter((k) => k.startsWith('aurora.'))
    .forEach((k) => localStorage.removeItem(k));
}
