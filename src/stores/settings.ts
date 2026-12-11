import { activeUserId, currentAccount, listAccounts, upsertAccount, GUEST_ID, userLocalStorage } from '../os/accounts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localStore, STORAGE_KEYS } from '../os/storage';
import type { AppId } from '../os/types';
import type { ActivityType } from './activities';
import type { FocusMode } from '../os/events';

export interface IslandSettings {
  size: 's' | 'm' | 'l';
  speed: 'slow' | 'normal' | 'fast';
  /** 'extended' shows the title of the main activity in the compact pill */
  display: 'compact' | 'extended';
  show: Record<ActivityType, boolean>;
  colors: Record<ActivityType, string>;
  notifications: { enabled: boolean; duration: number; preview: boolean; group: boolean };
  /** activity types, most important first */
  priorities: ActivityType[];
  hoverPeek: boolean;
}

export const DEFAULT_ISLAND: IslandSettings = {
  size: 'm',
  speed: 'normal',
  display: 'compact',
  show: { music: true, timer: true, stopwatch: true, download: true, game: true, calendar: true, web: true },
  colors: { music: '#ff375f', timer: '#ff9f0a', stopwatch: '#ffd60a', download: '#0a84ff', game: '#5cf2ff', calendar: '#30d158', web: '#64d2ff' },
  notifications: { enabled: true, duration: 4, preview: true, group: true },
  priorities: ['timer', 'game', 'download', 'music', 'web', 'stopwatch', 'calendar'],
  hoverPeek: true,
};

export type ThemeMode = 'light' | 'dark' | 'auto';

export interface UserProfile {
  name: string;
  avatar: string; // emoji
  avatarColor: string;
  passwordHash: string | null;
  /** Face ID-like unlock enabled (descriptor lives in IndexedDB, see os/faceid.ts) */
  faceId?: boolean;
  salt: string | null;
}

export interface SettingsState {
  theme: ThemeMode;
  accent: string;
  wallpaper: string;
  /** File id of a picture from the virtual file system used as wallpaper ('custom'). */
  customWallpaperFileId: string | null;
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
  focus: FocusMode;
  island: IslandSettings;
  /** apps currently installed (optional apps can be removed / reinstalled via the App-Galerie) */
  installedApps: AppId[];
  /** apps that ask for Face ID / PIN before showing their content */
  protectedApps: AppId[];
  /** Face ID demo: without camera / enrolment the scan is simulated and unlocks (PIN is no longer a barrier) */
  faceIdDemo: boolean;
  setIsland: (patch: Partial<IslandSettings>) => void;
  set: (patch: Partial<SettingsState>) => void;
  setUser: (patch: Partial<UserProfile>) => void;
  pinApp: (id: AppId) => void;
  unpinApp: (id: AppId) => void;
  setIconPosition: (key: string, pos: { x: number; y: number } | null) => void;
  reset: () => void;
}

export const DEFAULT_PINNED: AppId[] = ['finder', 'safari', 'messages', 'notes', 'calendar', 'music', 'photos', 'signalpult', 'quest', 'settings'];

/** true when this account has never saved settings (new account, fresh guest) */
const freshAccount = userLocalStorage.getItem('aurora.settings') === null;

export const defaults = {
  theme: 'auto' as ThemeMode,
  accent: '#0a84ff',
  wallpaper: 'dynamic',
  customWallpaperFileId: null as string | null,
  dockSize: 60,
  dockMagnification: true,
  dockAutohide: false,
  dockTheme: 'glass',
  pinnedApps: DEFAULT_PINNED,
  animations: true,
  reduceTransparency: false,
  desktopIconSize: 64,
  desktopApps: ['finder', 'signalpult', 'quest', 'gamecenter'] as AppId[],
  desktopSort: 'manual' as const,
  iconPositions: {},
  user: { name: 'Benutzer', avatar: '🧑‍💻', avatarColor: '#0a84ff', passwordHash: null, salt: null },
  wifiOn: true,
  bluetoothOn: true,
  volume: 60,
  brightness: 100,
  doNotDisturb: false,
  focus: 'normal' as FocusMode,
  island: DEFAULT_ISLAND,
  installedApps: ['draw', 'terminal', 'clock', 'reminders'] as AppId[],
  protectedApps: [] as AppId[],
  faceIdDemo: true,
};

/** Apps that can be uninstalled and installed again from the App-Galerie. */
export const OPTIONAL_APPS: AppId[] = ['draw', 'terminal', 'clock', 'reminders'];
export const isInstalled = (id: AppId, installed = useSettings.getState().installedApps) => !OPTIONAL_APPS.includes(id) || installed.includes(id);

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      setIsland: (patch) => set((s) => ({ island: { ...s.island, ...patch } })),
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
      reset: () => set((s) => ({ ...defaults, user: s.user, installedApps: s.installedApps, protectedApps: s.protectedApps })),
    }),
    {
      name: STORAGE_KEYS.settings,
      storage: localStore,
      version: 3,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        return { ...current, ...p, island: { ...DEFAULT_ISLAND, ...(p.island ?? {}), show: { ...DEFAULT_ISLAND.show, ...(p.island?.show ?? {}) }, colors: { ...DEFAULT_ISLAND.colors, ...(p.island?.colors ?? {}) }, notifications: { ...DEFAULT_ISLAND.notifications, ...(p.island?.notifications ?? {}) } } };
      },
      // v1 → v2: new apps (Signalpult, Musik, Fotos …). Existing users keep their dock, Signalpult is added once.
      migrate: (persisted, version) => {
        const s = persisted as Partial<SettingsState>;
        if (version < 2) {
          const pinned = s.pinnedApps ?? DEFAULT_PINNED;
          s.pinnedApps = pinned.includes('signalpult') ? pinned : [...pinned.filter((a) => a !== 'settings'), 'signalpult', ...(pinned.includes('settings') ? (['settings'] as AppId[]) : [])];
          const desk = s.desktopApps ?? [];
          s.desktopApps = desk.includes('signalpult') ? desk : [...desk, 'signalpult'];
          s.customWallpaperFileId = null;
        }
        // v2 → v3: Nachrichten joins the dock once (Kontakte, Karten, Wetter live in the Launchpad)
        if (version < 3) {
          const pinned = s.pinnedApps ?? DEFAULT_PINNED;
          if (!pinned.includes('messages')) {
            const at = pinned.indexOf('safari');
            s.pinnedApps = at >= 0 ? [...pinned.slice(0, at + 1), 'messages', ...pinned.slice(at + 1)] : [...pinned, 'messages'];
          }
        }
        return s as SettingsState;
      },
    },
  ),
);

/* Keep this account's entry in the account list (name, picture, PIN hash) in step with the profile. */
function syncAccount() {
  const u = useSettings.getState().user;
  const existing = currentAccount();
  upsertAccount({
    id: activeUserId,
    name: u.name,
    avatar: u.avatar,
    avatarColor: u.avatarColor,
    salt: u.salt,
    passwordHash: u.passwordHash,
    faceId: !!u.faceId,
    role: existing?.role ?? (activeUserId === GUEST_ID ? 'guest' : listAccounts().some((a) => a.role === 'admin') ? 'standard' : 'admin'),
    created: existing?.created ?? Date.now(),
  });
}
// a new account starts with the name and picture it was created with
const registered = currentAccount();
if (freshAccount && registered) {
  useSettings.getState().setUser({ name: registered.name, avatar: registered.avatar, avatarColor: registered.avatarColor, passwordHash: registered.passwordHash, salt: registered.salt, faceId: false });
}
syncAccount();
useSettings.subscribe((s, p) => s.user !== p.user && syncAccount());
