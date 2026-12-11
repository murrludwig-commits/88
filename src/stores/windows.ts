import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localStore } from '../os/storage';
import type { AppId, WindowState } from '../os/types';
import { APPS } from '../os/registry';
import { uid } from '../os/utils';
import { islandPush } from './island';
import { bus } from '../os/events';
import { screenSize } from '../os/hooks';
import { isInstalled } from './settings';

export type SnapZone = 'left' | 'right' | 'top' | null;

export const MENUBAR_H = 30;

interface WindowStore {
  windows: WindowState[];
  focusedId: string | null;
  topZ: number;
  snapPreview: SnapZone;
  setSnapPreview: (z: SnapZone) => void;
  open: (appId: AppId, params?: Record<string, unknown>) => string;
  close: (id: string) => void;
  closeApp: (appId: AppId) => void;
  focus: (id: string) => void;
  minimize: (id: string) => void;
  restore: (id: string) => void;
  toggleMaximize: (id: string) => void;
  toggleFullscreen: (id: string) => void;
  /** recently used apps (newest first) – shown in the iPad dock */
  recent: AppId[];
  update: (id: string, patch: Partial<WindowState>) => void;
  minimizeAll: () => void;
  /** Clicking a dock icon: open, restore or cycle the app's windows. */
  activateApp: (appId: AppId) => void;
}

const topVisible = (windows: WindowState[]) =>
  windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]?.id ?? null;

export const useWindows = create<WindowStore>()(
  persist(
  (set, get) => ({
  windows: [],
  focusedId: null,
  topZ: 10,
  snapPreview: null,
  recent: [],
  setSnapPreview: (snapPreview) => set({ snapPreview }),

  open: (appId, params) => {
    const app = APPS[appId];
    if (!isInstalled(appId)) {
      islandPush({ kind: 'system', icon: '📦', title: `${app.name} ist nicht installiert`, body: 'Im Navigator unter „App-Galerie“ installieren' });
      return '';
    }
    const { windows, topZ } = get();
    if (app.single) {
      const existing = windows.find((w) => w.appId === appId);
      if (existing) {
        islandPush({ kind: 'launch', appId, label: app.name });
        set((s) => ({
          windows: s.windows.map((w) =>
            w.id === existing.id ? { ...w, minimized: false, z: s.topZ + 1, params: params ?? w.params } : w,
          ),
          topZ: s.topZ + 1,
          focusedId: existing.id,
        }));
        return existing.id;
      }
    }
    const { w: vw, h: vh } = screenSize();
    const w = Math.min(app.defaultSize.w, vw - 40);
    const h = Math.min(app.defaultSize.h, vh - MENUBAR_H - 110);
    const cascade = (windows.length % 6) * 28;
    const x = Math.max(10, Math.round((vw - w) / 2 - 60 + cascade));
    const y = Math.max(MENUBAR_H + 10, Math.round((vh - h) / 2 - 50 + cascade));
    const id = uid('w');
    const win: WindowState = {
      id,
      appId,
      title: app.name,
      x,
      y,
      w,
      h,
      z: topZ + 1,
      minimized: false,
      maximized: vw < 700, // iPad Split View / Slide Over: windows fill the narrow pane
      params,
    };
    set((s) => ({ windows: [...windows, win], topZ: topZ + 1, focusedId: id, recent: [appId, ...s.recent.filter((a) => a !== appId)].slice(0, 6) }));
    islandPush({ kind: 'launch', appId, label: app.name });
    bus.emit('app:launch', { appId });
    return id;
  },

  close: (id) =>
    set((s) => {
      const closing = s.windows.find((w) => w.id === id);
      if (closing && !s.windows.some((w) => w.id !== id && w.appId === closing.appId))
        (islandPush({ kind: 'close', appId: closing.appId, label: APPS[closing.appId].name }), bus.emit('app:close', { appId: closing.appId }));
      const windows = s.windows.filter((w) => w.id !== id);
      return { windows, focusedId: s.focusedId === id ? topVisible(windows) : s.focusedId };
    }),

  closeApp: (appId) =>
    set((s) => {
      if (s.windows.some((w) => w.appId === appId)) islandPush({ kind: 'close', appId, label: APPS[appId].name });
      const windows = s.windows.filter((w) => w.appId !== appId);
      return { windows, focusedId: topVisible(windows) };
    }),

  focus: (id) =>
    set((s) => {
      const win = s.windows.find((w) => w.id === id);
      if (!win) return s;
      if (s.focusedId === id && win.z === s.topZ && !win.minimized) return s;
      return {
        windows: s.windows.map((w) => (w.id === id ? { ...w, z: s.topZ + 1, minimized: false } : w)),
        topZ: s.topZ + 1,
        focusedId: id,
      };
    }),

  minimize: (id) =>
    set((s) => {
      const windows = s.windows.map((w) => (w.id === id ? { ...w, minimized: true, fullscreen: false } : w));
      return { windows, focusedId: s.focusedId === id ? topVisible(windows) : s.focusedId };
    }),

  restore: (id) => get().focus(id),

  toggleMaximize: (id) =>
    set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, maximized: !w.maximized, fullscreen: false } : w)) })),

  toggleFullscreen: (id) =>
    set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, fullscreen: !w.fullscreen, minimized: false } : w)), focusedId: id })),

  update: (id, patch) => set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),

  minimizeAll: () => set((s) => ({ windows: s.windows.map((w) => ({ ...w, minimized: true, fullscreen: false })), focusedId: null })),

  activateApp: (appId) => {
    const { windows, focusedId } = get();
    const own = windows.filter((w) => w.appId === appId).sort((a, b) => b.z - a.z);
    if (own.length === 0) {
      get().open(appId);
      return;
    }
    const focused = own.find((w) => w.id === focusedId);
    if (focused && own.length === 1) {
      get().minimize(focused.id);
      return;
    }
    if (focused && own.length > 1) {
      // cycle to the lowest window of the app
      get().focus(own[own.length - 1].id);
      return;
    }
    const minimizedAll = own.every((w) => w.minimized);
    if (minimizedAll) own.forEach((w, i) => i === own.length - 1 || get().update(w.id, { minimized: false }));
    get().focus(own[0].id);
  },
  }),
  {
    // Window state survives a reload / restart of the iPad web app (positions, sizes, minimized, full screen)
    name: 'aurora.windows',
    storage: localStore,
    version: 1,
    partialize: (s) =>
      ({
        windows: s.windows.filter((w) => isInstalled(w.appId)),
        topZ: s.topZ,
        focusedId: s.focusedId,
        recent: s.recent,
      }) as unknown as WindowStore,
    merge: (persisted, current) => {
      const p = (persisted ?? {}) as Partial<WindowStore>;
      const windows = (p.windows ?? []).filter((w) => w && APPS[w.appId]);
      return { ...current, ...p, windows, snapPreview: null };
    },
  },
  ),
);

export const openApp = (appId: AppId, params?: Record<string, unknown>) => useWindows.getState().open(appId, params);

/** The focused window is in app full-screen mode → menu bar and dock hide. */
export const useAppFullscreen = () =>
  useWindows((s) => {
    const f = s.windows.find((w) => w.id === s.focusedId);
    return !!f && !!f.fullscreen && !f.minimized;
  });
