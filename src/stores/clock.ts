import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from '../os/storage';
import { uid } from '../os/utils';

export interface Alarm {
  id: string;
  time: string; // HH:MM
  label: string;
  days: number[]; // 0=So … 6=Sa; empty = einmalig
  enabled: boolean;
  lastFired?: string; // YYYY-MM-DD HH:MM, prevents double firing
}

export interface TimerState {
  id: string;
  duration: number; // ms
  endAt: number | null; // running → timestamp
  remaining: number; // ms, valid while paused
  label: string;
}

export interface StopwatchState {
  startedAt: number | null;
  elapsed: number; // ms accumulated before startedAt
  laps: number[]; // lap durations in ms
}

interface ClockState {
  cities: string[]; // IANA zones
  alarms: Alarm[];
  timers: TimerState[];
  stopwatch: StopwatchState;
  addCity: (tz: string) => void;
  removeCity: (tz: string) => void;
  saveAlarm: (a: Omit<Alarm, 'id'> & { id?: string }) => void;
  removeAlarm: (id: string) => void;
  toggleAlarm: (id: string) => void;
  markFired: (id: string, key: string) => void;
  startTimer: (ms: number, label?: string) => string;
  pauseTimer: (id: string) => void;
  resumeTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  addTime: (id: string, ms: number) => void;
  cancelTimer: (id: string) => void;
  swStart: () => void;
  swStop: () => void;
  swLap: () => void;
  swReset: () => void;
}

export const swElapsed = (s: StopwatchState, now = Date.now()) => s.elapsed + (s.startedAt ? now - s.startedAt : 0);
export const timerRemaining = (t: TimerState, now = Date.now()) => (t.endAt ? Math.max(0, t.endAt - now) : t.remaining);

export const useClock = create<ClockState>()(
  persist(
    (set) => ({
      cities: ['Europe/Berlin', 'America/New_York', 'Asia/Tokyo', 'Australia/Sydney'],
      alarms: [{ id: uid('a'), time: '07:00', label: 'Aufstehen', days: [1, 2, 3, 4, 5], enabled: false }],
      timers: [],
      stopwatch: { startedAt: null, elapsed: 0, laps: [] },
      addCity: (tz) => set((s) => (s.cities.includes(tz) ? s : { cities: [...s.cities, tz] })),
      removeCity: (tz) => set((s) => ({ cities: s.cities.filter((c) => c !== tz) })),
      saveAlarm: (a) =>
        set((s) => {
          const id = a.id ?? uid('a');
          const alarm = { ...a, id, lastFired: undefined } as Alarm;
          return { alarms: s.alarms.some((x) => x.id === id) ? s.alarms.map((x) => (x.id === id ? alarm : x)) : [...s.alarms, alarm] };
        }),
      removeAlarm: (id) => set((s) => ({ alarms: s.alarms.filter((a) => a.id !== id) })),
      toggleAlarm: (id) => set((s) => ({ alarms: s.alarms.map((a) => (a.id === id ? { ...a, enabled: !a.enabled, lastFired: undefined } : a)) })),
      markFired: (id, key) =>
        set((s) => ({ alarms: s.alarms.map((a) => (a.id === id ? { ...a, lastFired: key, enabled: a.days.length ? a.enabled : false } : a)) })),
      startTimer: (ms, label = 'Timer') => {
        const id = uid('t');
        set((s) => ({ timers: [...s.timers, { id, duration: ms, endAt: Date.now() + ms, remaining: ms, label }] }));
        return id;
      },
      pauseTimer: (id) => set((s) => ({ timers: s.timers.map((t) => (t.id === id && t.endAt ? { ...t, remaining: timerRemaining(t), endAt: null } : t)) })),
      resumeTimer: (id) => set((s) => ({ timers: s.timers.map((t) => (t.id === id && !t.endAt && t.remaining > 0 ? { ...t, endAt: Date.now() + t.remaining } : t)) })),
      resetTimer: (id) => set((s) => ({ timers: s.timers.map((t) => (t.id === id ? { ...t, endAt: null, remaining: t.duration } : t)) })),
      addTime: (id, ms) =>
        set((s) => ({
          timers: s.timers.map((t) => (t.id === id ? (t.endAt ? { ...t, endAt: t.endAt + ms, duration: t.duration + ms } : { ...t, remaining: t.remaining + ms, duration: t.duration + ms }) : t)),
        })),
      cancelTimer: (id) => set((s) => ({ timers: s.timers.filter((t) => t.id !== id) })),
      swStart: () => set((s) => (s.stopwatch.startedAt ? s : { stopwatch: { ...s.stopwatch, startedAt: Date.now() } })),
      swStop: () => set((s) => ({ stopwatch: { ...s.stopwatch, elapsed: swElapsed(s.stopwatch), startedAt: null } })),
      swLap: () =>
        set((s) => {
          const total = swElapsed(s.stopwatch);
          const prev = s.stopwatch.laps.reduce((a, b) => a + b, 0);
          return { stopwatch: { ...s.stopwatch, laps: [...s.stopwatch.laps, total - prev] } };
        }),
      swReset: () => set({ stopwatch: { startedAt: null, elapsed: 0, laps: [] } }),
    }),
    {
      name: 'aurora.clock',
      storage: idbStorage,
      version: 2,
      migrate: (p) => {
        const s = p as Partial<ClockState> & { timer?: unknown };
        delete s.timer;
        s.timers ??= [];
        return s as ClockState;
      },
    },
  ),
);

export const fmtDuration = (ms: number, withHundredths = false) => {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const base = `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`;
  return withHundredths ? `${base},${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}` : base;
};
