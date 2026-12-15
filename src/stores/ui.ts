import { create } from 'zustand';

export interface MenuItem {
  label?: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  separator?: boolean;
  submenu?: MenuItem[];
}

export type SessionPhase = 'boot' | 'locked' | 'desktop' | 'shutdown';

interface UIState {
  phase: SessionPhase;
  /** the user locked by hand: Face ID waits for a touch instead of starting by itself */
  manualLock: boolean;
  launchpadOpen: boolean;
  spotlightOpen: boolean;
  notificationCenterOpen: boolean;
  controlCenterOpen: boolean;
  /** a finger is dragging a panel open/closed: which one and how far (0 closed … 1 open) */
  pull: { panel: 'cc' | 'nc'; p: number } | null;
  contextMenu: { x: number; y: number; items: MenuItem[] } | null;
  aboutOpen: boolean;
  /** Exposé: overview of all open windows */
  exposeOpen: boolean;
  /** keyboard shortcut overlay (hold ⌘ on an external keyboard) */
  shortcutsOpen: boolean;
  setPhase: (p: SessionPhase) => void;
  set: (patch: Partial<Omit<UIState, 'set' | 'setPhase' | 'openContextMenu' | 'closeAllOverlays'>>) => void;
  openContextMenu: (x: number, y: number, items: MenuItem[]) => void;
  closeAllOverlays: () => void;
}

export const useUI = create<UIState>()((set) => ({
  // after switching accounts the page reloads straight to the new account's lock screen
  manualLock: false,
  phase: (() => {
    try {
      if (sessionStorage.getItem('aurora.skipBoot')) {
        sessionStorage.removeItem('aurora.skipBoot');
        return 'locked';
      }
    } catch {
      /* ignore */
    }
    return 'boot';
  })() as SessionPhase,
  launchpadOpen: false,
  spotlightOpen: false,
  notificationCenterOpen: false,
  pull: null,
  controlCenterOpen: false,
  contextMenu: null,
  aboutOpen: false,
  exposeOpen: false,
  shortcutsOpen: false,
  setPhase: (phase) => set({ phase }),
  set: (patch) => set(patch),
  // events without a position (keyboard, assistive tech) open the menu in the middle of the screen
  openContextMenu: (x, y, items) =>
    set({ contextMenu: { x: Number.isFinite(x) ? x : window.innerWidth / 2, y: Number.isFinite(y) ? y : window.innerHeight / 2, items } }),
  closeAllOverlays: () =>
    set({ launchpadOpen: false, spotlightOpen: false, notificationCenterOpen: false, controlCenterOpen: false, contextMenu: null, exposeOpen: false }),
}));

/* ---------- Dialog service (prompt / confirm / alert) ---------- */
export interface DialogRequest {
  id: number;
  kind: 'prompt' | 'confirm' | 'alert';
  title: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  /** prompt: hide the typed characters (PINs) */
  secure?: boolean;
  /** prompt: digits only, numeric keypad on iPad/iPhone */
  numeric?: boolean;
  resolve: (v: string | boolean | null) => void;
}

interface DialogState {
  current: DialogRequest | null;
  queue: DialogRequest[];
  push: (d: DialogRequest) => void;
  finish: (v: string | boolean | null) => void;
}

export const useDialogs = create<DialogState>()((set, get) => ({
  current: null,
  queue: [],
  push: (d) => set((s) => (s.current ? { queue: [...s.queue, d] } : { current: d })),
  finish: (v) => {
    const cur = get().current;
    cur?.resolve(v);
    const [next, ...rest] = get().queue;
    set({ current: next ?? null, queue: rest });
  },
}));

let dialogId = 0;
export const dialogs = {
  prompt: (title: string, opts: { message?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string; secure?: boolean; numeric?: boolean } = {}) =>
    new Promise<string | null>((resolve) =>
      useDialogs.getState().push({ id: ++dialogId, kind: 'prompt', title, ...opts, resolve: (v) => resolve(typeof v === 'string' ? v : null) }),
    ),
  confirm: (title: string, opts: { message?: string; confirmLabel?: string; danger?: boolean } = {}) =>
    new Promise<boolean>((resolve) =>
      useDialogs.getState().push({ id: ++dialogId, kind: 'confirm', title, ...opts, resolve: (v) => resolve(v === true) }),
    ),
  alert: (title: string, message?: string) =>
    new Promise<void>((resolve) => useDialogs.getState().push({ id: ++dialogId, kind: 'alert', title, message, resolve: () => resolve() })),
};
