/**
 * Finger drag & drop of files between apps (iPad).
 * Hold a file briefly, then move: a "lifted" copy follows the finger. Drop it on
 *  - a folder (Finder rows, Finder sidebar, desktop folders) → move
 *  - the trash → move to trash
 *  - an app window or a dock icon → the app takes the file (open, insert, attach)
 *  - the desktop → move to the Desktop folder
 * Touch events are used (not pointer events) so the drag can stop the page from scrolling.
 */
import { useFs, isImage, DESKTOP, type FsNode } from '../stores/fs';
import { openApp } from '../stores/windows';
import { APPS } from './registry';
import type { AppId } from './types';
import { bus } from './events';
import { useUI } from '../stores/ui';
import { useNotes } from '../stores/notes';
import { useMessages, AURORA_THREAD } from '../stores/messages';

export type DropTarget =
  | { type: 'folder'; folderId: string; el: HTMLElement }
  | { type: 'trash'; el: HTMLElement }
  | { type: 'app'; appId: AppId; windowId?: string; el: HTMLElement };

const sys = (icon: string, title: string, body?: string) => bus.emit('system:message', { icon, title, body });

export function dropTargetAt(x: number, y: number): DropTarget | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el) return null;
  const folder = el.closest('[data-drop-folder]') as HTMLElement | null;
  if (folder) return { type: 'folder', folderId: folder.dataset.dropFolder!, el: folder };
  const trash = el.closest('[data-drop-trash]') as HTMLElement | null;
  if (trash) return { type: 'trash', el: trash };
  const dock = el.closest('[data-dock-app]') as HTMLElement | null;
  if (dock?.dataset.dockApp && dock.dataset.dockApp in APPS) return { type: 'app', appId: dock.dataset.dockApp as AppId, el: dock };
  const win = el.closest('[data-window-app]') as HTMLElement | null;
  if (win) return { type: 'app', appId: win.dataset.windowApp as AppId, windowId: win.dataset.windowId, el: win };
  const desk = el.closest('[data-desktop-surface]') as HTMLElement | null;
  if (desk) return { type: 'folder', folderId: DESKTOP, el: desk };
  return null;
}

const isText = (n: FsNode) => n.kind === 'file' && !isImage(n);

/** Perform the drop. Returns true when something happened. */
export function deliverFile(fileId: string, t: DropTarget): boolean {
  const fs = useFs.getState();
  const n = fs.nodes[fileId];
  if (!n) return false;
  if (t.type === 'trash') {
    fs.trash(fileId);
    sys('🗑️', 'In den Papierkorb gelegt', n.name);
    return true;
  }
  if (t.type === 'folder') {
    if (t.folderId === fileId || n.parentId === t.folderId) return false;
    const ok = fs.move(fileId, t.folderId);
    if (ok) sys('📁', `Nach „${fs.nodes[t.folderId]?.name ?? 'Ordner'}“ bewegt`, n.name);
    return ok;
  }
  if (n.kind !== 'file') {
    if (t.appId === 'finder') return (openApp('finder', { folderId: fileId }), true);
    sys('⚠️', `${APPS[t.appId].name} kann keine Ordner öffnen`);
    return false;
  }
  const name = APPS[t.appId].name;
  switch (t.appId) {
    case 'notes':
      if (!isText(n)) break;
      {
        const notes = useNotes.getState();
        const id = notes.addNote('notes');
        notes.updateNote(id, `${n.name.replace(/\.[^.]+$/, '')}\n\n${n.content ?? ''}`);
        openApp('notes');
        sys('📝', 'Als Notiz eingefügt', n.name);
      }
      return true;
    case 'textedit':
      if (!isText(n)) break;
      openApp('textedit', { fileId });
      return true;
    case 'photos':
    case 'draw':
      if (!isImage(n)) break;
      openApp(t.appId, { fileId });
      return true;
    case 'messages': {
      const m = useMessages.getState();
      const thread = m.active ?? AURORA_THREAD;
      if (thread === AURORA_THREAD) {
        if (!isText(n)) break;
        void m.askAurora(`Hier ist die Datei „${n.name}“:\n\n${(n.content ?? '').slice(0, 6000)}`);
      } else m.post(thread, { from: 'me', text: isText(n) ? `📄 ${n.name}\n${(n.content ?? '').slice(0, 2000)}` : `🖼️ ${n.name}` });
      openApp('messages', thread === AURORA_THREAD ? {} : { contactId: thread });
      sys('💬', 'In Nachrichten eingefügt', n.name);
      return true;
    }
    case 'finder':
      return false; // Finder windows mark their folders as drop targets themselves
    default:
      break;
  }
  sys('⚠️', `${name} kann „${n.name}“ nicht öffnen`);
  return false;
}

/* ------------------------------------------------------------------ live drag session */

export interface DragSession {
  move: (x: number, y: number) => void;
  end: (x: number, y: number) => boolean;
  cancel: () => void;
}

export function startFileDrag(fileId: string, x: number, y: number): DragSession {
  useUI.getState().set({ contextMenu: null }); // a long-press menu that opened meanwhile gives way to the drag
  const n = useFs.getState().nodes[fileId];
  const ghost = document.createElement('div');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.cssText =
    'position:fixed;z-index:9900;pointer-events:none;left:0;top:0;display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:12px;' +
    'background:rgba(30,30,34,.82);color:#fff;font:600 12px var(--font-sans);box-shadow:0 12px 30px rgba(0,0,0,.35);backdrop-filter:blur(12px);' +
    'transform:translate(-50%,-130%) scale(.9);transition:transform .15s;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  ghost.textContent = `${n?.kind === 'folder' ? '📁' : n && isImage(n) ? '🖼️' : '📄'} ${n?.name ?? ''}`;
  document.body.appendChild(ghost);
  document.documentElement.classList.add('aurora-dragging');
  requestAnimationFrame(() => (ghost.style.transform = 'translate(-50%,-130%) scale(1.05)'));
  let lit: HTMLElement | null = null;
  const light = (el: HTMLElement | null) => {
    if (lit === el) return;
    lit?.classList.remove('aurora-drop-hover');
    el?.classList.add('aurora-drop-hover');
    lit = el;
  };
  const place = (px: number, py: number) => {
    ghost.style.left = `${px}px`;
    ghost.style.top = `${py}px`;
  };
  place(x, y);
  const cleanup = () => {
    light(null);
    ghost.remove();
    document.documentElement.classList.remove('aurora-dragging');
  };
  return {
    move: (px, py) => {
      place(px, py);
      light(dropTargetAt(px, py)?.el ?? null);
    },
    end: (px, py) => {
      const t = dropTargetAt(px, py);
      cleanup();
      return t ? deliverFile(fileId, t) : false;
    },
    cancel: cleanup,
  };
}

/**
 * Touch handler for list/grid items (Finder): hold ~0.3 s, then move to drag.
 * A quick swipe still scrolls; holding without moving still opens the context menu.
 */
export function touchDragStart(e: React.TouchEvent, fileId: string) {
  if (e.touches.length !== 1) return;
  const t0 = e.touches[0];
  const sx = t0.clientX;
  const sy = t0.clientY;
  // the hold is measured with the events' own timestamps: a busy page may deliver touch moves
  // before a timer would fire, which must not turn "hold, then drag" into "swipe"
  const startStamp = e.timeStamp;
  let armed = false;
  let session: DragSession | null = null;
  const move = (ev: TouchEvent) => {
    const t = ev.touches[0];
    if (!t) return;
    const dist = Math.hypot(t.clientX - sx, t.clientY - sy);
    if (!armed && ev.timeStamp - startStamp >= 300) armed = true;
    if (!armed && !session) {
      if (dist > 10) finish(); // a normal swipe: let the page scroll
      return;
    }
    if (ev.cancelable) ev.preventDefault();
    if (!session && dist > 8) session = startFileDrag(fileId, t.clientX, t.clientY);
    session?.move(t.clientX, t.clientY);
  };
  const end = (ev: TouchEvent) => {
    const t = ev.changedTouches[0];
    if (session && t) session.end(t.clientX, t.clientY);
    finish();
  };
  const finish = () => {
    window.removeEventListener('touchmove', move);
    window.removeEventListener('touchend', end);
    window.removeEventListener('touchcancel', cancel);
  };
  const cancel = () => {
    session?.cancel();
    finish();
  };
  window.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', end);
  window.addEventListener('touchcancel', cancel);
}
