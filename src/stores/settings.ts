import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localStore, STORAGE_KEYS } from '../os/storage';
import type { AppId } from '../os/types';

export type ThemeMode = 'light' | 'dark' | 'auto';

export interface UserProfile {
  name: string;
  avatar: string; // emoji
  avatarColor: string;
  passwordHash: string | null;
  salt: string | null;
}

export interface SettingsState {
  theme: ThemeMode;
  accent: string;
  wallpaper: string;
  dockSize: number;
  dockMagnification: boolean;
  dockAutohide: boolean;
  dockTheme: string;
  pinnedApps: AppId[];
  animations: boolean;
  reduceTransparency: boolean;
  desktopIconSize: number;
  desktopApps: AppId[];
  desktopSort: 'manual' | 'name' | 'type';
  iconPositions: Record<string, { x: number; y: number }>;
  user: UserProfile;
  wifiOn: boolean;
  bluetoothOn: boolean;
  volume: number;
  brightness: number;
  doNotDisturb: boolean;
  set: (patch: Partial<SettingsState>) => void;
  setUser: (patch: Partial<UserProfile>) => void;
  pinApp: (id: AppId) => void;
  unpinApp: (id: AppId) => void;
  setIconPosition: (key: string, pos: { x: number; y: number } | null) => void;
  reset: () => void;
}

export const DEFAULT_PINNED: AppId[] = ['finder', 'safari', 'notes', 'calendar', 'calculator', 'terminal', 'gamecenter', 'quest', 'settings'];

const defaults = {
  theme: 'auto' as ThemeMode,
  accent: '#0a84ff',
  wallpaper: 'dynamic',
  dockSize: 54,
  dockMagnification: true,
  dockAutohide: false,
  dockTheme: 'glass',
  pinnedApps: DEFAULT_PINNED,
  animations: true,
  reduceTransparency: false,
  desktopIconSize: 64,
  desktopApps: ['finder', 'quest', 'gamecenter'] as AppId[],
  desktopSort: 'manual' as const,
  iconPositions: {},
  user: { name: 'Gast', avatar: '🧑‍💻', avatarColor: '#0a84ff', passwordHash: null, salt: null },
  wifiOn: true,
  bluetoothOn: true,
  volume: 60,
  brightness: 100,
  doNotDisturb: false,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      setUser: (patch) => set((s) => ({ user: { ...s.user, ...patch } })),
      pinApp: (id) => set((s) => (s.pinnedApps.includes(id) ? s : { pinnedApps: [...s.pinnedApps, id] })),
      unpinApp: (id) => set((s) => ({ pinnedApps: s.pinnedApps.filter((a) => a !== id) })),
      setIconPosition: (key, pos) =>
        set((s) => {
          const next = { ...s.iconPositions };
          if (pos) next[key] = pos;
          else delete next[key];
          return { iconPositions: next };
        }),
      reset: () => set((s) => ({ ...defaults, user: s.user })),
    }),
    { name: STORAGE_KEYS.settings, storage: localStore, version: 1 },
  ),
);
