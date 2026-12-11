/**
 * Pomodoro (Fokus-Timer) state. Lives outside the app window so a running session keeps counting,
 * shows in the Dynamic Island and rings even when the window is closed (checked by the scheduler).
 */
import { userLocalStorage } from '../os/accounts';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useSettings } from './settings';
import { notify } from './notifications';
import { chime } from '../os/scheduler';
import type { FocusMode } from '../os/events';

export type Phase = 'work' | 'short' | 'long';
interface PomoState {
  phase: Phase;
  endAt: number | null; // running
  remaining: number; // paused (ms)
  done: number; // finished work sessions today
  day: string;
  lengths: Record<Phase, number>; // minutes
  prevFocus: FocusMode | null;
  set: (p: Partial<PomoState>) => void;
}
export const POMO_LABEL: Record<Phase, string> = { work: 'Fokus', short: 'Kurze Pause', long: 'Lange Pause' };
export const POMO_COLOR: Record<Phase, string> = { work: '#ff453a', short: '#30d158', long: '#0a84ff' };
const today = () => new Date().toDateString();

export const usePomodoro = create<PomoState>()(
  persist(
    (set) => ({ phase: 'work', endAt: null, remaining: 25 * 60_000, done: 0, day: today(), lengths: { work: 25, short: 5, long: 15 }, prevFocus: null, set: (p) => set(p) }),
    { name: 'aurora.pomodoro', storage: createJSONStorage(() => userLocalStorage), partialize: ({ set: _s, ...rest }) => rest },
  ),
);

export const pomodoroLeft = (s: PomoState) => (s.endAt ? Math.max(0, s.endAt - Date.now()) : s.remaining);

/** Switch Aurora's focus mode while a work session runs, restore it afterwards. */
export function applyFocus(on: boolean) {
  const st = usePomodoro.getState();
  const s = useSettings.getState();
  if (on && st.prevFocus === null) {
    st.set({ prevFocus: s.focus });
    s.set({ focus: 'work' });
  } else if (!on && st.prevFocus !== null) {
    s.set({ focus: st.prevFocus });
    st.set({ prevFocus: null });
  }
}

export function finishPhase() {
  const st = usePomodoro.getState();
  chime();
  if (st.phase === 'work') {
    const done = (st.day === today() ? st.done : 0) + 1;
    const next: Phase = done % 4 === 0 ? 'long' : 'short';
    applyFocus(false);
    st.set({ done, day: today(), phase: next, endAt: null, remaining: st.lengths[next] * 60_000 });
    notify({ title: 'Fokus-Runde geschafft 🍅', body: `${POMO_LABEL[next]}: ${st.lengths[next]} Minuten`, appId: 'pomodoro', priority: 'high' });
  } else {
    st.set({ phase: 'work', endAt: null, remaining: st.lengths.work * 60_000 });
    notify({ title: 'Pause vorbei', body: 'Bereit für die nächste Fokus-Runde?', appId: 'pomodoro', priority: 'high' });
  }
}


/** Called every second by the scheduler. */
export function pomodoroTick() {
  const st = usePomodoro.getState();
  if (st.endAt && st.endAt <= Date.now()) finishPhase();
}
