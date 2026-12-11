import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from '../os/storage';
import { uid } from '../os/utils';

export interface Contact {
  id: string;
  first: string;
  last: string;
  company: string;
  phone: string;
  email: string;
  birthday: string; // YYYY-MM-DD or ''
  address: string;
  notes: string;
  favorite: boolean;
  color: string;
  created: number;
}

export const CONTACT_COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff375f', '#a259ff', '#40c8e0', '#ff6b3d', '#8e8e93'];

export const fullName = (c: Pick<Contact, 'first' | 'last' | 'company'>) => [c.first, c.last].filter(Boolean).join(' ') || c.company || 'Ohne Namen';
export const initials = (c: Contact) => ((c.first[0] ?? '') + (c.last[0] ?? '')).toUpperCase() || (c.company[0] ?? '?').toUpperCase();
/** sort key and A–Z section letter (by last name, like the iPad) */
export const sortKey = (c: Contact) => (c.last || c.first || c.company).toLocaleLowerCase('de');
export const sectionOf = (c: Contact) => {
  const ch = sortKey(c)[0]?.toLocaleUpperCase('de') ?? '#';
  return /[A-ZÄÖÜ]/.test(ch) ? ch.replace('Ä', 'A').replace('Ö', 'O').replace('Ü', 'U') : '#';
};

const blank = (): Omit<Contact, 'id' | 'created'> => ({ first: '', last: '', company: '', phone: '', email: '', birthday: '', address: '', notes: '', favorite: false, color: CONTACT_COLORS[0] });

const seed = (p: Partial<Contact>, i: number): Contact => ({ ...blank(), id: uid('c'), created: Date.now() - i * 1000, color: CONTACT_COLORS[i % CONTACT_COLORS.length], ...p });

interface ContactsState {
  contacts: Contact[];
  add: (p?: Partial<Contact>) => string;
  update: (id: string, patch: Partial<Contact>) => void;
  remove: (id: string) => void;
}

export const useContacts = create<ContactsState>()(
  persist(
    (set, get) => ({
      contacts: [
        seed({ first: 'Lena', last: 'Hoffmann', phone: '+49 151 2345678', email: 'lena.hoffmann@beispiel.de', birthday: '1994-03-18', address: 'Kastanienallee 12, Berlin', favorite: true, notes: 'Beispielkontakt' }, 0),
        seed({ first: 'Jonas', last: 'Weber', phone: '+49 160 9876543', email: 'jonas@beispiel.de', address: 'Marienplatz 1, München', notes: 'Trainer, Turnier am Samstag' }, 1),
        seed({ first: 'Mia', last: 'Schulz', phone: '+49 172 1112233', birthday: '2001-11-02', address: 'Hafenstraße 5, Hamburg' }, 2),
        seed({ company: 'Sportverein Blau-Weiß', phone: '+49 30 123456', email: 'info@sv-beispiel.de', address: 'Sportplatzweg 3, Potsdam' }, 3),
      ],
      add: (p = {}) => {
        const id = uid('c');
        set((s) => ({ contacts: [...s.contacts, { ...blank(), color: CONTACT_COLORS[s.contacts.length % CONTACT_COLORS.length], ...p, id, created: Date.now() }] }));
        return id;
      },
      update: (id, patch) => set((s) => ({ contacts: s.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      remove: (id) => set({ contacts: get().contacts.filter((c) => c.id !== id) }),
    }),
    { name: 'aurora.contacts', storage: idbStorage, version: 1 },
  ),
);

export function findContact(q: string): Contact | undefined {
  const s = q.trim().toLocaleLowerCase('de');
  if (!s) return undefined;
  const all = useContacts.getState().contacts;
  return (
    all.find((c) => fullName(c).toLocaleLowerCase('de') === s) ??
    all.find((c) => c.first.toLocaleLowerCase('de') === s || c.last.toLocaleLowerCase('de') === s) ??
    all.find((c) => fullName(c).toLocaleLowerCase('de').includes(s) || c.company.toLocaleLowerCase('de').includes(s))
  );
}

/** Upcoming birthdays within `days` days (for widgets / Aurora). */
export function upcomingBirthdays(days = 30) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return useContacts
    .getState()
    .contacts.filter((c) => c.birthday)
    .map((c) => {
      const [, m, d] = c.birthday.split('-').map(Number);
      const next = new Date(now.getFullYear(), m - 1, d);
      if (next < now) next.setFullYear(now.getFullYear() + 1);
      return { contact: c, date: next, inDays: Math.round((next.getTime() - now.getTime()) / 86400000) };
    })
    .filter((b) => b.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays);
}
