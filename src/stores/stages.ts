/**
 * Fenstergruppen (Stage-Manager-style window groups).
 * When enabled, the visible windows form the current group; other groups wait as small stacks in a
 * strip on the left. Opening an app starts a new group, tapping a stack switches to it. A stack can
 * be merged into the current group, and a window can be taken out of its group.
 * Implemented on top of the window store: inactive groups are simply minimized windows.
 */
import { userLocalStorage } from '../os/accounts';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useWindows } from './windows';
import { uid } from '../os/utils';

export interface Stage {
  id: string;
  windowIds: string[];
  used: number;
}

interface StagesState {
  enabled: boolean;
  stages: Stage[];
  activeId: string | null;
  setEnabled: (v: boolean) => void;
  switchTo: (id: string) => void;
  mergeIntoActive: (id: string) => void;
  detach: (windowId: string) => void;
}

export const STRIP_W = 96;
let busy = false; // true while the stage manager itself changes windows

/** Run window changes without the subscription reacting to them. */
function quietly(fn: () => void) {
  busy = true;
  try {
    fn();
  } finally {
    busy = false;
  }
}

export const useStages = create<StagesState>()(
  persist(
    (set, get) => ({
      enabled: false,
      stages: [],
      activeId: null,

      setEnabled: (v) => {
        if (!v) return set({ enabled: false, stages: [], activeId: null });
        const wins = useWindows.getState().windows;
        const visible = wins.filter((w) => !w.minimized);
        const active: Stage = { id: uid('st'), windowIds: visible.map((w) => w.id), used: Date.now() };
        const others: Stage[] = wins.filter((w) => w.minimized).map((w, i) => ({ id: uid('st'), windowIds: [w.id], used: Date.now() - 1000 - i }));
        // make room for the strip
        quietly(() => visible.forEach((w) => w.x < STRIP_W + 8 && !w.maximized && useWindows.getState().update(w.id, { x: STRIP_W + 8 })));
        set({ enabled: true, stages: [...(active.windowIds.length ? [active] : []), ...others], activeId: active.windowIds.length ? active.id : null });
      },

      switchTo: (id) => {
        const { stages, activeId } = get();
        const target = stages.find((s) => s.id === id);
        if (!target || id === activeId) return;
        const cur = stages.find((s) => s.id === activeId);
        const wm = useWindows.getState();
        quietly(() => {
          cur?.windowIds.forEach((w) => wm.minimize(w));
          // restore in their old stacking order
          const order = [...target.windowIds].sort((a, b) => (wm.windows.find((w) => w.id === a)?.z ?? 0) - (wm.windows.find((w) => w.id === b)?.z ?? 0));
          order.forEach((w) => useWindows.getState().focus(w));
        });
        set({ activeId: id, stages: stages.map((s) => (s.id === id ? { ...s, used: Date.now() } : s)) });
      },

      mergeIntoActive: (id) => {
        const { stages, activeId } = get();
        const src = stages.find((s) => s.id === id);
        if (!src || id === activeId) return;
        if (!activeId) return get().switchTo(id);
        quietly(() => src.windowIds.forEach((w) => useWindows.getState().focus(w)));
        set({
          stages: stages.filter((s) => s.id !== id).map((s) => (s.id === activeId ? { ...s, windowIds: [...s.windowIds, ...src.windowIds], used: Date.now() } : s)),
        });
      },

      detach: (windowId) => {
        const { stages } = get();
        const from = stages.find((s) => s.windowIds.includes(windowId));
        if (!from || from.windowIds.length < 2) return;
        quietly(() => useWindows.getState().minimize(windowId));
        set({
          stages: [...stages.map((s) => (s.id === from.id ? { ...s, windowIds: s.windowIds.filter((w) => w !== windowId) } : s)), { id: uid('st'), windowIds: [windowId], used: Date.now() - 1 }],
        });
      },
    }),
    { name: 'aurora.stages', storage: createJSONStorage(() => userLocalStorage), partialize: ({ enabled, stages, activeId }) => ({ enabled, stages, activeId }) },
  ),
);

/* Keep groups in sync with what happens to windows (open, close, restore from the dock). */
let prev = new Map(useWindows.getState().windows.map((w) => [w.id, w.minimized]));
useWindows.subscribe((wm) => {
  const now = new Map(wm.windows.map((w) => [w.id, w.minimized]));
  const before = prev;
  prev = now;
  const st = useStages.getState();
  if (!st.enabled || busy) return;
  let stages = st.stages.map((s) => ({ ...s, windowIds: s.windowIds.filter((id) => now.has(id)) }));
  let activeId = st.activeId;

  // closed windows: drop empty groups; an emptied current group hands over to the last used one
  const activeEmptied = !!activeId && !stages.find((s) => s.id === activeId)?.windowIds.length;
  stages = stages.filter((s) => s.windowIds.length);

  // new windows start their own group and push the current one aside
  const added = wm.windows.filter((w) => !before.has(w.id));
  if (added.length) {
    const cur = stages.find((s) => s.id === activeId);
    const fresh: Stage = { id: uid('st'), windowIds: added.map((w) => w.id), used: Date.now() };
    quietly(() => cur?.windowIds.forEach((id) => useWindows.getState().minimize(id)));
    stages = [...stages, fresh];
    activeId = fresh.id;
  } else {
    // a window of another group came back (dock, Exposé, Aurora): switch to its group
    const revived = wm.windows.find((w) => before.get(w.id) === true && !w.minimized && !stages.find((s) => s.id === activeId)?.windowIds.includes(w.id));
    const group = revived && stages.find((s) => s.windowIds.includes(revived.id));
    if (group) {
      useStages.setState({ stages, activeId });
      useStages.getState().switchTo(group.id);
      return;
    }
    if (activeEmptied) {
      const next = [...stages].sort((a, b) => b.used - a.used)[0];
      useStages.setState({ stages, activeId: null });
      if (next) useStages.getState().switchTo(next.id);
      return;
    }
  }
  useStages.setState({ stages, activeId });
});

/** Groups shown in the strip: all but the current one, most recently used first. */
export const stripStages = (s: Pick<StagesState, 'stages' | 'activeId'>) => s.stages.filter((g) => g.id !== s.activeId).sort((a, b) => b.used - a.used).slice(0, 6);
