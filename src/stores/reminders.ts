import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from '../os/storage';
import { toDateKey, uid } from '../os/utils';

export interface ReminderList {
  id: string;
  name: string;
  color: string;
}

export interface Reminder {
  id: string;
  listId: string;
  title: string;
  notes: string;
  due: string | null; // "YYYY-MM-DDTHH:MM" local time
  priority: 0 | 1 | 2 | 3;
  flagged: boolean;
  done: boolean;
  doneAt: number | null;
  created: number;
  notified: boolean;
}

interface RemindersState {
  lists: ReminderList[];
  items: Reminder[];
  addList: (name: string, color: string) => string;
  renameList: (id: string, name: string) => void;
  deleteList: (id: string) => void;
  add: (listId: string, title: string, due?: string | null) => string;
  update: (id: string, patch: Partial<Reminder>) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  clearDone: (listId?: string) => void;
}

const d = (days: number, time = '18:00') => {
  const t = new Date();
  t.setDate(t.getDate() + days);
  return `${toDateKey(t)}T${time}`;
};

export const LIST_COLORS = ['#0a84ff', '#ff9f0a', '#30d158', '#ff375f', '#a259ff', '#8e8e93'];

export const useReminders = create<RemindersState>()(
  persist(
    (set) => ({
      lists: [
        { id: 'inbox', name: 'Erinnerungen', color: '#0a84ff' },
        { id: 'turnier', name: 'Turnier', color: '#ff9f0a' },
      ],
      items: [
        { id: uid('r'), listId: 'turnier', title: 'Signalpult: Teams eintragen', notes: 'Spielplan in Signalpult erstellen', due: d(1, '16:00'), priority: 2, flagged: true, done: false, doneAt: null, created: Date.now(), notified: false },
        { id: uid('r'), listId: 'turnier', title: 'Beamer testen', notes: '', due: d(2, '10:00'), priority: 1, flagged: false, done: false, doneAt: null, created: Date.now(), notified: false },
        { id: uid('r'), listId: 'inbox', title: 'Desktop Quest Level 2 schaffen', notes: '', due: null, priority: 0, flagged: false, done: false, doneAt: null, created: Date.now(), notified: false },
      ],
      addList: (name, color) => {
        const id = uid('l');
        set((s) => ({ lists: [...s.lists, { id, name, color }] }));
        return id;
      },
      renameList: (id, name) => set((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, name } : l)) })),
      deleteList: (id) => set((s) => ({ lists: s.lists.filter((l) => l.id !== id), items: s.items.filter((i) => i.listId !== id) })),
      add: (listId, title, due = null) => {
        const id = uid('r');
        set((s) => ({
          items: [...s.items, { id, listId, title, notes: '', due, priority: 0, flagged: false, done: false, doneAt: null, created: Date.now(), notified: false }],
        }));
        return id;
      },
      update: (id, patch) =>
        set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch, notified: patch.due !== undefined && patch.due !== i.due ? false : (patch.notified ?? i.notified) } : i)) })),
      toggle: (id) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, done: !i.done, doneAt: i.done ? null : Date.now() } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      clearDone: (listId) => set((s) => ({ items: s.items.filter((i) => !(i.done && (!listId || i.listId === listId))) })),
    }),
    { name: 'aurora.reminders', storage: idbStorage, version: 1 },
  ),
);

/** Parse a local "YYYY-MM-DDTHH:MM" string without UTC shifting. */
export function dueDate(due: string) {
  const [date, time = '00:00'] = due.split('T');
  const [y, m, dd] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(y, m - 1, dd, h, mi);
}
