import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage, STORAGE_KEYS } from '../os/storage';
import { uid } from '../os/utils';

export interface NoteFolder {
  id: string;
  name: string;
}
export interface Note {
  id: string;
  folderId: string;
  body: string;
  created: number;
  updated: number;
  pinned: boolean;
}

export const ALL_NOTES = '__all';
const now = Date.now();

interface NotesState {
  folders: NoteFolder[];
  notes: Note[];
  addFolder: (name: string) => string;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  addNote: (folderId: string) => string;
  updateNote: (id: string, body: string) => void;
  togglePin: (id: string) => void;
  moveNote: (id: string, folderId: string) => void;
  deleteNote: (id: string) => void;
}

export const noteTitle = (n: Note) => n.body.split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '').slice(0, 60) || 'Neue Notiz';
export const notePreview = (n: Note) =>
  n.body
    .split('\n')
    .filter((l) => l.trim())
    .slice(1)
    .join(' ')
    .slice(0, 80) || 'Kein weiterer Text';

export const useNotes = create<NotesState>()(
  persist(
    (set) => ({
      folders: [
        { id: 'notes', name: 'Notizen' },
        { id: 'personal', name: 'Persönlich' },
      ],
      notes: [
        {
          id: uid('n'),
          folderId: 'notes',
          body: 'Willkommen in Notizen ✍️\n\nAlle Änderungen werden automatisch lokal gespeichert. Erstelle Ordner in der Seitenleiste, pinne wichtige Notizen an und durchsuche alles mit dem Suchfeld.',
          created: now,
          updated: now,
          pinned: true,
        },
        {
          id: uid('n'),
          folderId: 'personal',
          body: 'Desktop Quest Ziele\n\n☐ Alle 5 Level schaffen\n☐ 200 Münzen sammeln\n☐ Kernel-Aurora Hintergrund freischalten',
          created: now - 3600_000,
          updated: now - 3600_000,
          pinned: false,
        },
      ],
      addFolder: (name) => {
        const id = uid('nf');
        set((s) => ({ folders: [...s.folders, { id, name }] }));
        return id;
      },
      renameFolder: (id, name) => set((s) => ({ folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)) })),
      deleteFolder: (id) =>
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          notes: s.notes.map((n) => (n.folderId === id ? { ...n, folderId: 'notes' } : n)),
        })),
      addNote: (folderId) => {
        const id = uid('n');
        const t = Date.now();
        set((s) => ({ notes: [{ id, folderId: folderId === ALL_NOTES ? 'notes' : folderId, body: '', created: t, updated: t, pinned: false }, ...s.notes] }));
        return id;
      },
      updateNote: (id, body) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, body, updated: Date.now() } : n)) })),
      togglePin: (id) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)) })),
      moveNote: (id, folderId) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, folderId } : n)) })),
      deleteNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),
    }),
    { name: STORAGE_KEYS.notes, storage: idbStorage, version: 1 },
  ),
);
