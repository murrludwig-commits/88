import { create } from 'zustand';
import type { AppId } from '../os/types';
import { bus, type FocusMode } from '../os/events';

/** Live activity types shown in the Dynamic Island. */
export type ActivityType = 'music' | 'timer' | 'stopwatch' | 'download' | 'game' | 'calendar' | 'web';
export type ActivityStatus = 'running' | 'paused' | 'waiting' | 'done';

export interface ActivityAction {
  id: string;
  label: string;
  /** lucide icon key, see ACTION_ICONS in the island */
  icon: string;
  run: () => void;
  primary?: boolean;
}

export interface Activity {
  id: string;
  type: ActivityType;
  title: string;
  subtitle?: string;
  /** short text for the compact pill, e.g. "4:59" or "37 %" */
  badge?: string;
  icon: string; // emoji or lucide key
  appId?: AppId;
  status: ActivityStatus;
  progress?: number | null; // 0..1
  startTime: number;
  /** effective priority, computed from settings + focus mode */
  priority: number;
  actions: ActivityAction[];
  /** user may close it from the island */
  closable: boolean;
  onClose?: () => void;
}

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  music: 'Musik',
  timer: 'Timer',
  stopwatch: 'Stoppuhr',
  download: 'Downloads & Installationen',
  game: 'Desktop Quest',
  calendar: 'Nächster Termin',
  web: 'Webseite lädt',
};

/** Extra priority per focus mode – e.g. "Gaming" puts the game first, "Arbeit" timers & appointments. */
export const FOCUS_BOOST: Record<FocusMode, Partial<Record<ActivityType, number>>> = {
  normal: {},
  work: { calendar: 60, timer: 50, download: 30, stopwatch: 30, game: -40 },
  study: { timer: 60, stopwatch: 50, calendar: 30, music: 10, game: -40 },
  gaming: { game: 100, music: 20 },
  quiet: { timer: 60, calendar: 20, music: -20, game: -20 },
};

interface ActivityState {
  activities: Record<string, Activity>;
  selectedId: string | null;
  upsert: (a: Activity) => void;
  end: (id: string) => void;
  select: (id: string | null) => void;
}

const same = (a: Activity, b: Activity) =>
  a.title === b.title &&
  a.subtitle === b.subtitle &&
  a.badge === b.badge &&
  a.status === b.status &&
  a.priority === b.priority &&
  Math.round((a.progress ?? -1) * 1000) === Math.round((b.progress ?? -1) * 1000) &&
  a.actions.map((x) => x.id).join() === b.actions.map((x) => x.id).join();

export const useActivities = create<ActivityState>()((set, get) => ({
  activities: {},
  selectedId: null,
  upsert: (a) => {
    const prev = get().activities[a.id];
    if (prev && same(prev, a)) {
      // keep fresh closures (actions) without re-rendering
      get().activities[a.id] = { ...a, startTime: prev.startTime };
      return;
    }
    set((s) => ({ activities: { ...s.activities, [a.id]: { ...a, startTime: prev?.startTime ?? a.startTime } } }));
    bus.emit('activity:update', { id: a.id });
  },
  end: (id) => {
    if (!get().activities[id]) return;
    set((s) => {
      const next = { ...s.activities };
      delete next[id];
      return { activities: next, selectedId: s.selectedId === id ? null : s.selectedId };
    });
    bus.emit('activity:end', { id });
  },
  select: (selectedId) => set({ selectedId }),
}));

/** All activities, highest priority first (newer wins ties). */
export function sortedActivities(acts: Record<string, Activity>) {
  return Object.values(acts).sort((a, b) => b.priority - a.priority || b.startTime - a.startTime);
}

export function primaryActivity(acts: Record<string, Activity>, selectedId: string | null) {
  if (selectedId && acts[selectedId]) return acts[selectedId];
  return sortedActivities(acts)[0] ?? null;
}
