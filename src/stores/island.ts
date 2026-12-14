import { create } from 'zustand';
import type { AppId } from '../os/types';
import { uid } from '../os/utils';
import { bus, type NotificationPriority } from '../os/events';
import { useSettings } from './settings';
import { useUI } from './ui';

/** Short-lived messages that temporarily expand the island (notifications, app launches, system messages). */
export type IslandTransient =
  | { id: string; kind: 'launch'; appId: AppId; label: string }
  | { id: string; kind: 'close'; appId: AppId; label: string }
  | { id: string; kind: 'notification'; title: string; body: string; appId?: AppId; icon?: string; priority: NotificationPriority; count: number }
  | { id: string; kind: 'system'; icon: string; title: string; body?: string; progress?: boolean }
  | { id: string; kind: 'game'; icon: string; title: string; body?: string; appId?: AppId }
  /** padlock opening (unlock) – the lock animation lives in the island */
  | { id: string; kind: 'lock'; locked: boolean; label: string }
  /** short system HUD: volume, brightness, focus, Wi-Fi, charging … (replaced, never queued) */
  | { id: string; kind: 'hud'; hud: HudType; value?: number; on?: boolean; label: string };

export type HudType = 'volume' | 'brightness' | 'focus' | 'dnd' | 'wifi' | 'bluetooth' | 'charging' | 'theme';

/** Backwards compatible alias */
export type IslandActivity = IslandTransient;

type NewTransient = IslandTransient extends infer T ? (T extends IslandTransient ? Omit<T, 'id'> : never) : never;

/**
 * Island states:
 * compact (pill / live activities) · peek (hover info) · interactive (tap: everything in one view)
 * · search (swipe down: global search). Notifications are transient overlays.
 * ('full' is kept for older callers and behaves like interactive.)
 */
export type IslandMode = 'compact' | 'peek' | 'interactive' | 'full' | 'search';

interface IslandState {
  current: IslandTransient | null;
  queue: IslandTransient[];
  mode: IslandMode;
  push: (a: NewTransient) => void;
  next: () => void;
  dismiss: () => void;
  setMode: (m: IslandMode) => void;
  hud: (h: Omit<Extract<IslandTransient, { kind: 'hud' }>, 'id' | 'kind'>) => void;
}

function duration(a: IslandTransient) {
  const notif = useSettings.getState().island.notifications.duration * 1000;
  switch (a.kind) {
    case 'launch':
      return 1400;
    case 'close':
      return 1000;
    case 'notification':
      return a.priority === 'critical' ? Math.max(8000, notif * 2) : a.priority === 'low' ? Math.max(1800, notif * 0.6) : notif;
    case 'system':
      return 2200;
    case 'game':
      return 2600;
    case 'lock':
      return 1500;
    case 'hud':
      return 1500;
  }
}

let timer: number | undefined;

export const useIsland = create<IslandState>()((set, get) => ({
  current: null,
  queue: [],
  mode: 'compact',
  push: (a) => {
    const act = { ...a, id: uid('i') } as IslandTransient;
    const { current, queue } = get();
    if (!current) {
      set({ current: act });
      clearTimeout(timer);
      timer = window.setTimeout(() => get().next(), duration(act));
      return;
    }
    let q = queue;
    if (act.kind === 'launch' || act.kind === 'close') q = q.filter((x) => x.kind !== 'launch' && x.kind !== 'close');
    // Group several waiting notifications of the same app into one entry
    if (act.kind === 'notification' && useSettings.getState().island.notifications.group) {
      const same = q.find((x) => x.kind === 'notification' && x.appId === act.appId && act.appId) as Extract<IslandTransient, { kind: 'notification' }> | undefined;
      if (same) {
        const merged = { ...act, count: same.count + 1, priority: same.priority === 'critical' ? same.priority : act.priority };
        set({ queue: q.map((x) => (x === same ? merged : x)) });
        return;
      }
    }
    // critical messages jump the queue
    const next = act.kind === 'notification' && act.priority === 'critical' ? [act, ...q] : [...q, act];
    set({ queue: next.slice(-8) });
  },
  next: () => {
    const [head, ...rest] = get().queue;
    clearTimeout(timer);
    set({ current: head ?? null, queue: rest });
    if (head) timer = window.setTimeout(() => get().next(), duration(head));
  },
  dismiss: () => get().next(),
  setMode: (mode) => set({ mode: mode === 'full' ? 'interactive' : mode }),
  hud: (h) => {
    const { current } = get();
    // a HUD never interrupts a real message; a running HUD is updated in place
    if (current && current.kind !== 'hud') return;
    const id = current?.kind === 'hud' && current.hud === h.hud ? current.id : uid('h');
    clearTimeout(timer);
    set({ current: { ...h, kind: 'hud', id } });
    timer = window.setTimeout(() => get().next(), 1500);
  },
}));

export const islandPush = (a: NewTransient) => useIsland.getState().push(a);

// System messages from anywhere in the OS arrive through the event bus
bus.on('system:message', (m) => islandPush({ kind: 'system', ...m }));

// The unlock animation plays in the island: padlock opens as the desktop appears
useUI.subscribe((s, p) => {
  if (p.phase === 'locked' && s.phase === 'desktop') {
    useIsland.setState({ mode: 'compact' });
    // once the desktop is sharp, the padlock opens first – other messages wait behind it
    window.setTimeout(() => {
      const { current, queue } = useIsland.getState();
      const lock = { id: uid('l'), kind: 'lock' as const, locked: false, label: 'Entsperrt' };
      clearTimeout(timer);
      useIsland.setState({ current: lock, queue: current && current.kind !== 'hud' ? [current, ...queue] : queue });
      timer = window.setTimeout(() => useIsland.getState().next(), 1500);
    }, 450);
  }
});
