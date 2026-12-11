/**
 * Benutzerkonten (local, on this iPad).
 *
 * Every account has its own storage area, so notes, files, passwords, settings and game saves are
 * completely separate:
 *  - LocalStorage keys are prefixed with `u:<id>:` (the first account "main" keeps the old,
 *    unprefixed keys, so existing data simply becomes the first account),
 *  - IndexedDB uses one database per account (`aurora-user-<id>`; "main" keeps the default one).
 * The active account is chosen before any store loads; switching accounts reloads the page into the
 * other storage area. The registry (names, pictures, PIN hashes) lives outside the accounts so the
 * lock screen can show and check them. PINs are stored only as salted hashes.
 */
import { createStore, get as idbGet, set as idbSet, del as idbDel, clear as idbClear, entries as idbEntries, type UseStore } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

export type Role = 'admin' | 'standard' | 'guest';
export interface Account {
  id: string;
  name: string;
  avatar: string;
  avatarColor: string;
  role: Role;
  salt: string | null;
  passwordHash: string | null;
  faceId?: boolean;
  created: number;
}

const REGISTRY = 'aurora.accounts';
const ACTIVE = 'aurora.activeUser';
export const GUEST_ID = 'guest';

const ls = (() => {
  try {
    return window.localStorage;
  } catch {
    return null; // storage blocked: everything stays in memory
  }
})();

export const activeUserId = ls?.getItem(ACTIVE) || 'main';
const prefixOf = (id: string) => (id === 'main' ? '' : `u:${id}:`);
const PREFIX = prefixOf(activeUserId);
export const storeOf = (id: string): UseStore | undefined => (id === 'main' ? undefined : createStore(`aurora-user-${id}`, 'keyval'));
const store = storeOf(activeUserId);

/* ---------- storage of the active account ---------- */

export const kvGet = <T = unknown>(key: IDBValidKey) => idbGet<T>(key, store);
export const kvSet = (key: IDBValidKey, value: unknown) => idbSet(key, value, store);
export const kvDel = (key: IDBValidKey) => idbDel(key, store);
export const kvClear = () => idbClear(store);
export const kvEntries = () => idbEntries(store);
/** Read another account's IndexedDB entry (lock screen: that account's Face ID). */
export const kvGetOf = <T = unknown>(id: string, key: IDBValidKey) => idbGet<T>(key, storeOf(id));

/** LocalStorage view of the active account (keys are prefixed transparently). */
export const userLocalStorage: StateStorage & { keys: () => string[] } = {
  getItem: (k) => ls?.getItem(PREFIX + k) ?? null,
  setItem: (k, v) => ls?.setItem(PREFIX + k, v),
  removeItem: (k) => ls?.removeItem(PREFIX + k),
  keys: () => {
    if (!ls) return [];
    const out: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i)!;
      if (PREFIX ? k.startsWith(PREFIX) : k.startsWith('aurora.') && k !== REGISTRY && k !== ACTIVE) out.push(PREFIX ? k.slice(PREFIX.length) : k);
    }
    return out;
  },
};

/* ---------- registry ---------- */

export function listAccounts(): Account[] {
  try {
    return JSON.parse(ls?.getItem(REGISTRY) ?? '[]') as Account[];
  } catch {
    return [];
  }
}
export function saveAccounts(list: Account[]) {
  ls?.setItem(REGISTRY, JSON.stringify(list));
  window.dispatchEvent(new Event('aurora-accounts'));
}
export function upsertAccount(a: Account) {
  const list = listAccounts();
  const i = list.findIndex((x) => x.id === a.id);
  saveAccounts(i >= 0 ? list.map((x) => (x.id === a.id ? { ...x, ...a } : x)) : [...list, a]);
}
export const currentAccount = () => listAccounts().find((a) => a.id === activeUserId);
export const isAdmin = () => currentAccount()?.role === 'admin';

/** Switch to another account: reload into its storage area and show its lock screen. */
export async function switchUser(id: string) {
  if (id === activeUserId) return;
  // the guest's data is thrown away when they leave
  if (activeUserId === GUEST_ID) await deleteAccountData(GUEST_ID).catch(() => undefined);
  ls?.setItem(ACTIVE, id);
  try {
    sessionStorage.setItem('aurora.skipBoot', '1');
  } catch {
    /* ignore */
  }
  location.reload();
}

/** Remove every stored byte of one account (LocalStorage keys + its IndexedDB). */
export async function deleteAccountData(id: string) {
  if (ls) {
    const prefix = prefixOf(id);
    const doomed: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i)!;
      if (prefix ? k.startsWith(prefix) : k.startsWith('aurora.') && k !== REGISTRY && k !== ACTIVE) doomed.push(k);
    }
    doomed.forEach((k) => ls.removeItem(k));
  }
  if (id === 'main') await idbClear().catch(() => undefined);
  else
    await new Promise<void>((resolve) => {
      const r = indexedDB.deleteDatabase(`aurora-user-${id}`);
      r.onsuccess = r.onerror = r.onblocked = () => resolve();
    });
}

/** Wipe every account and the registry (whole device). */
export async function deleteAllAccounts() {
  for (const a of listAccounts()) await deleteAccountData(a.id);
  await deleteAccountData('main');
  ls?.removeItem(REGISTRY);
  ls?.removeItem(ACTIVE);
}
