/**
 * App protection: apps the user marked as protected ask for Face ID (or the PIN) before showing
 * their content. Unlocked windows stay open until the window closes or the iPad locks.
 */
import { create } from 'zustand';
import { useSettings } from './settings';
import { useUI } from './ui';
import { useWindows } from './windows';
import type { AppId } from '../os/types';

interface AppLockState {
  unlocked: Record<string, true>; // window ids
  unlock: (windowId: string) => void;
  relockAll: () => void;
}

export const useAppLock = create<AppLockState>()((set) => ({
  unlocked: {},
  unlock: (id) => set((s) => ({ unlocked: { ...s.unlocked, [id]: true } })),
  relockAll: () => set({ unlocked: {} }),
}));

export const isProtected = (appId: AppId) => useSettings.getState().protectedApps.includes(appId);
/** Protection only works with a PIN (Face ID always falls back to it). */
export const canProtect = () => !!useSettings.getState().user.passwordHash;

export function toggleProtected(appId: AppId) {
  const s = useSettings.getState();
  const on = s.protectedApps.includes(appId);
  s.set({ protectedApps: on ? s.protectedApps.filter((a) => a !== appId) : [...s.protectedApps, appId] });
  return !on;
}

// relock everything when the iPad locks; forget closed windows
useUI.subscribe((st, prev) => st.phase === 'locked' && prev.phase !== 'locked' && useAppLock.getState().relockAll());
useWindows.subscribe((wm) => {
  const open = new Set(wm.windows.map((w) => w.id));
  const u = useAppLock.getState().unlocked;
  if (Object.keys(u).some((id) => !open.has(id))) useAppLock.setState({ unlocked: Object.fromEntries(Object.keys(u).filter((id) => open.has(id)).map((id) => [id, true])) });
});

/** For Aurora: a protected app's data is only available while one of its windows is unlocked. */
export function assertAppOpen(appId: AppId, name: string) {
  if (!isProtected(appId)) return;
  const unlocked = useAppLock.getState().unlocked;
  if (useWindows.getState().windows.some((w) => w.appId === appId && unlocked[w.id])) return;
  throw new Error(`${name} ist mit Face ID geschützt. Öffne die App zuerst und entsperre sie.`);
}
