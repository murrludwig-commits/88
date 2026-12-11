import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage, STORAGE_KEYS } from '../os/storage';
import { toDateKey, uid } from '../os/utils';

export interface CalEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string;
  allDay: boolean;
  color: string;
  location: string;
  notes: string;
}

export const EVENT_COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff375f', '#a259ff', '#8e8e93'];

interface CalendarState {
  events: CalEvent[];
  save: (e: Omit<CalEvent, 'id'> & { id?: string }) => string;
  remove: (id: string) => void;
}

const today = new Date();
const plus = (d: number) => toDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + d));

export const useCalendar = create<CalendarState>()(
  persist(
    (set) => ({
      events: [
        { id: uid('e'), title: 'Team-Meeting', date: plus(0), start: '10:00', end: '11:00', allDay: false, color: '#0a84ff', location: 'Raum 2', notes: '' },
        { id: uid('e'), title: 'Sport', date: plus(1), start: '18:30', end: '19:30', allDay: false, color: '#30d158', location: 'Fitnessstudio', notes: '' },
        { id: uid('e'), title: 'Geburtstag Mia 🎂', date: plus(4), start: '00:00', end: '23:59', allDay: true, color: '#ff375f', location: '', notes: 'Geschenk besorgen' },
      ],
      save: (e) => {
        const id = e.id ?? uid('e');
        set((s) => {
          const ev = { ...e, id } as CalEvent;
          return { events: s.events.some((x) => x.id === id) ? s.events.map((x) => (x.id === id ? ev : x)) : [...s.events, ev] };
        });
        return id;
      },
      remove: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),
    }),
    { name: STORAGE_KEYS.calendar, storage: idbStorage, version: 1 },
  ),
);

export const eventsOn = (events: CalEvent[], date: string) =>
  events.filter((e) => e.date === date).sort((a, b) => (a.allDay === b.allDay ? a.start.localeCompare(b.start) : a.allDay ? -1 : 1));
