import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, FolderPlus, Pin, PinOff, Search, SquarePen, Trash2, Folder, Inbox } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useNotes, noteTitle, notePreview, ALL_NOTES, type Note } from '../../stores/notes';
import { dialogs, useUI } from '../../stores/ui';
import { notify } from '../../stores/notifications';
import { useSplitView } from '../../os/hooks';
import { relativeTime } from '../../os/utils';

export default function Notes({ params }: WindowProps) {
  const { folders, notes, addFolder, renameFolder, deleteFolder, addNote, updateNote, togglePin, deleteNote, moveNote } = useNotes();
  const [folder, setFolder] = useState<string>(ALL_NOTES);
  const [selected, setSelected] = useState<string | null>((params?.noteId as string) ?? notes[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [mobileView, setMobileView] = useState<'folders' | 'list' | 'editor'>(params?.noteId ? 'editor' : 'list');
  const mobile = useSplitView();
  const openMenu = useUI((u) => u.openContextMenu);

  useEffect(() => {
    if (params?.noteId) {
      setSelected(params.noteId as string);
      setMobileView('editor');
    }
  }, [params]);

  const list = useMemo(() => {
    let l = folder === ALL_NOTES ? notes : notes.filter((n) => n.folderId === folder);
    if (query) l = l.filter((n) => n.body.toLowerCase().includes(query.toLowerCase()));
    return [...l].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  }, [notes, folder, query]);

  const note = notes.find((n) => n.id === selected) ?? null;

  const create = () => {
    const id = addNote(folder);
    notify({ title: 'Neue Notiz erstellt', body: 'Wird automatisch gespeichert', appId: 'notes', priority: 'low' });
    setSelected(id);
    setQuery('');
    setMobileView('editor');
  };

  const remove = async (n: Note) => {
    if (n.body.trim() && !(await dialogs.confirm('Notiz löschen?', { message: `„${noteTitle(n)}“ wird gelöscht.`, confirmLabel: 'Löschen', danger: true }))) return;
    deleteNote(n.id);
    setSelected(list.find((x) => x.id !== n.id)?.id ?? null);
    setMobileView('list');
  };

  const newFolder = async () => {
    const name = await dialogs.prompt('Neuer Ordner', { defaultValue: 'Neuer Ordner', confirmLabel: 'Erstellen' });
    if (name?.trim()) setFolder(addFolder(name.trim()));
  };

  const show = (v: typeof mobileView) => !mobile || mobileView === v;

  return (
    <div className="flex h-full">
      {show('folders') && (
        <div className={`sidebar flex shrink-0 flex-col p-2 ${mobile ? 'w-full' : 'w-[170px]'}`}>
          <div className="sidebar-title">Auf diesem Gerät</div>
          <button className={`sidebar-item ${folder === ALL_NOTES ? 'selected' : ''}`} onClick={() => (setFolder(ALL_NOTES), setMobileView('list'))}>
            <Inbox size={15} className="text-[#e6b800]" /> <span className="flex-1">Alle Notizen</span>
            <span className="muted text-[11px]">{notes.length}</span>
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              className={`sidebar-item ${folder === f.id ? 'selected' : ''}`}
              onClick={() => (setFolder(f.id), setMobileView('list'))}
              onContextMenu={(e) => {
                e.preventDefault();
                openMenu(e.clientX, e.clientY, [
                  {
                    label: 'Umbenennen …',
                    onClick: async () => {
                      const n = await dialogs.prompt('Ordner umbenennen', { defaultValue: f.name });
                      if (n?.trim()) renameFolder(f.id, n.trim());
                    },
                  },
                  {
                    label: 'Ordner löschen',
                    danger: true,
                    disabled: f.id === 'notes',
                    onClick: async () => {
                      if (await dialogs.confirm('Ordner löschen?', { message: 'Die Notizen werden in „Notizen“ verschoben.', danger: true, confirmLabel: 'Löschen' })) {
                        deleteFolder(f.id);
                        setFolder(ALL_NOTES);
                      }
                    },
                  },
                ]);
              }}
            >
              <Folder size={15} className="text-[#e6b800]" /> <span className="flex-1 truncate">{f.name}</span>
              <span className="muted text-[11px]">{notes.filter((n) => n.folderId === f.id).length}</span>
            </button>
          ))}
          <button className="sidebar-item muted mt-auto" onClick={newFolder}>
            <FolderPlus size={15} /> Neuer Ordner
          </button>
        </div>
      )}

      {show('list') && (
        <div className={`flex shrink-0 flex-col border-r border-[var(--border)] ${mobile ? 'w-full' : 'w-[240px]'}`}>
          <div className="flex items-center gap-1 p-2">
            {mobile && (
              <button className="icon-btn" aria-label="Ordner" onClick={() => setMobileView('folders')}>
                <ChevronLeft size={18} />
              </button>
            )}
            <div className="relative flex-1">
              <Search size={13} className="muted absolute left-2 top-1/2 -translate-y-1/2" />
              <input className="input !h-9 pl-7" placeholder="Suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <button className="icon-btn" aria-label="Neue Notiz" onClick={create}>
              <SquarePen size={16} />
            </button>
          </div>
          <div className="scroll flex-1 px-2 pb-2">
            {list.length === 0 && <div className="muted mt-8 text-center text-[12px]">{query ? 'Keine Treffer' : 'Keine Notizen'}</div>}
            {list.map((n, i) => (
              <div key={n.id}>
                {(i === 0 || list[i - 1].pinned !== n.pinned) && <div className="sidebar-title !px-2">{n.pinned ? 'Angepinnt' : 'Notizen'}</div>}
                <button
                  className={`w-full rounded-lg px-3 py-2 text-left ${selected === n.id ? 'bg-[#ffd84a]/80 text-black' : 'hover:bg-[var(--hover)]'}`}
                  onClick={() => (setSelected(n.id), setMobileView('editor'))}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openMenu(e.clientX, e.clientY, [
                      { label: n.pinned ? 'Loslösen' : 'Anpinnen', onClick: () => togglePin(n.id) },
                      { label: 'Bewegen nach', submenu: folders.map((f) => ({ label: f.name, checked: n.folderId === f.id, onClick: () => moveNote(n.id, f.id) })) },
                      { separator: true },
                      { label: 'Löschen', danger: true, onClick: () => remove(n) },
                    ]);
                  }}
                >
                  <div className="flex items-center gap-1 truncate text-[13px] font-semibold">
                    {n.pinned && <Pin size={11} className="shrink-0" />}
                    <span className="truncate">{noteTitle(n)}</span>
                  </div>
                  <div className="truncate text-[11px] opacity-70">
                    <span className="mr-1.5 font-medium">{relativeTime(n.updated)}</span>
                    {notePreview(n)}
                  </div>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {show('editor') && (
        <div className="flex min-w-0 flex-1 flex-col" style={{ background: 'var(--window-solid)' }}>
          {note ? (
            <>
              <div className="flex items-center gap-1 px-2 py-1.5">
                {mobile && (
                  <button className="flex items-center text-[14px] text-[#e6a800]" onClick={() => setMobileView('list')}>
                    <ChevronLeft size={18} /> Notizen
                  </button>
                )}
                <div className="muted flex-1 text-center text-[11px]">
                  {new Date(note.updated).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })} · automatisch gesichert
                </div>
                <button className="icon-btn" aria-label={note.pinned ? 'Loslösen' : 'Anpinnen'} onClick={() => togglePin(note.id)}>
                  {note.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                </button>
                <button className="icon-btn" aria-label="Löschen" onClick={() => remove(note)}>
                  <Trash2 size={15} />
                </button>
              </div>
              <textarea
                key={note.id}
                className="editor scroll flex-1 px-8 pb-6 pt-2 text-[15px]"
                value={note.body}
                onChange={(e) => updateNote(note.id, e.target.value)}
                placeholder="Neue Notiz …"
                autoFocus={!note.body}
              />
            </>
          ) : (
            <div className="muted flex h-full flex-col items-center justify-center gap-3">
              Keine Notiz ausgewählt
              <button className="btn" onClick={create}>
                <SquarePen size={14} /> Neue Notiz
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
