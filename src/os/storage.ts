import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { kvGet as get, kvSet as set, kvDel as del, kvEntries as entries, userLocalStorage, deleteAccountData, activeUserId } from './accounts';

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
/** LocalStorage for small settings (the active account's area). */
export const localStore = createJSONStorage(() => userLocalStorage);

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
    for (const k of userLocalStorage.keys()) out[k] = new Blob([userLocalStorage.getItem(k) as string ?? '']).size;
  } catch {
    /* storage unavailable */
  }
  return out;
}

/** Erase the active account's data (other accounts stay untouched). */
export async function wipeAllData() {
  await deleteAccountData(activeUserId);
}
