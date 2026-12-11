import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage, STORAGE_KEYS } from '../os/storage';
import { uid } from '../os/utils';

export type NodeKind = 'folder' | 'file';

export interface FsNode {
  id: string;
  name: string;
  kind: NodeKind;
  parentId: string | null;
  content?: string;
  created: number;
  modified: number;
  trashedFrom?: string;
  /** Protected system folders cannot be renamed, moved or deleted. */
  system?: boolean;
}

export const ROOT = 'root';
export const DESKTOP = 'desktop';
export const DOCUMENTS = 'documents';
export const DOWNLOADS = 'downloads';
export const PICTURES = 'pictures';
export const MUSIC = 'music';
export const TRASH = 'trash';

export const DISK_CAPACITY = 256 * 1024 ** 3;
export const SYSTEM_USAGE = 21.4 * 1024 ** 3;

const now = Date.now();
const folder = (id: string, name: string, parentId: string | null, system = true): FsNode => ({
  id,
  name,
  kind: 'folder',
  parentId,
  created: now,
  modified: now,
  system,
});
const file = (name: string, parentId: string, content: string): FsNode => ({
  id: uid('f'),
  name,
  kind: 'file',
  parentId,
  content,
  created: now,
  modified: now,
});

const svgPic = (a: string, b: string, shape: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="260" fill="url(#g)"/>${shape}</svg>`;

function seed(): Record<string, FsNode> {
  const list: FsNode[] = [
    folder(ROOT, 'Aurora HD', null),
    folder(DESKTOP, 'Schreibtisch', ROOT),
    folder(DOCUMENTS, 'Dokumente', ROOT),
    folder(DOWNLOADS, 'Downloads', ROOT),
    folder(PICTURES, 'Bilder', ROOT),
    folder(MUSIC, 'Musik', ROOT),
    folder(TRASH, 'Papierkorb', null),
  ];
  const projects = folder(uid('d'), 'Projekte', DOCUMENTS, false);
  list.push(projects);
  list.push(
    file(
      'Willkommen.txt',
      DESKTOP,
      'Willkommen bei Aurora OS!\n\nTipps:\n• Tippe Symbole an, um sie zu öffnen.\n• Lange drücken öffnet das Kontextmenü.\n• Vom oberen Rand rechts nach unten wischen: Kontrollzentrum.\n• Mit Tastatur: ⌥ Leertaste öffnet die Suche, ⌘ halten zeigt alle Kürzel.\n• Spiele Desktop Quest, um neue Hintergründe und Dock-Themes freizuschalten.\n\nViel Spaß!',
    ),
    file('Einkaufsliste.txt', DOCUMENTS, '- Äpfel\n- Hafermilch\n- Kaffeebohnen\n- Brot'),
    file('Ideen.md', projects.id, '# Projektideen\n\n1. Eigene Wetter-App\n2. Pixel-Art-Editor\n3. Desktop Quest Level-Editor'),
    file('Roadmap.txt', projects.id, 'Q1: Prototyp\nQ2: Beta\nQ3: Release'),
    file('Sonnenuntergang.svg', PICTURES, svgPic('#ff9a5a', '#7a3fa0', '<circle cx="200" cy="170" r="60" fill="#ffd27a"/><rect y="190" width="400" height="70" fill="#3b1d4a" opacity=".85"/>')),
    file('Berge.svg', PICTURES, svgPic('#9fd3ff', '#3a6fd1', '<path d="M0 260 L120 110 L200 200 L280 90 L400 260Z" fill="#1d3f7a"/><path d="M265 110 L280 90 L295 110Z" fill="#fff"/>')),
    file('Pixel-Roboter.svg', PICTURES, svgPic('#0b1033', '#1c2b6b', '<rect x="160" y="80" width="80" height="70" rx="12" fill="#c9d3e6"/><rect x="172" y="98" width="56" height="22" rx="8" fill="#0b1033"/><rect x="182" y="104" width="12" height="10" fill="#5cf2ff"/><rect x="206" y="104" width="12" height="10" fill="#5cf2ff"/><rect x="196" y="60" width="8" height="20" fill="#c9d3e6"/><circle cx="200" cy="58" r="7" fill="#ff5fa2"/><rect x="170" y="150" width="60" height="45" rx="8" fill="#8fa2c4"/>')),
    file('Playlist.txt', MUSIC, 'Lieblingssongs:\n1. Synthwave Sunrise\n2. Lo-Fi Regen\n3. Pixel Dreams'),
    file('Handbuch.txt', DOWNLOADS, 'Aurora OS Handbuch\n\nDas Dateisystem ist virtuell und wird lokal in deinem Browser (IndexedDB) gespeichert. Es werden keine echten Dateien deines Computers verändert.'),
  );
  return Object.fromEntries(list.map((n) => [n.id, n]));
}

interface FsState {
  nodes: Record<string, FsNode>;
  createFolder: (parentId: string, name?: string) => string;
  createFile: (parentId: string, name?: string, content?: string) => string;
  rename: (id: string, name: string) => boolean;
  move: (id: string, parentId: string) => boolean;
  writeFile: (id: string, content: string) => void;
  trash: (id: string) => void;
  restore: (id: string) => void;
  deleteForever: (id: string) => void;
  emptyTrash: () => void;
  reset: () => void;
}

export const childrenOf = (nodes: Record<string, FsNode>, parentId: string) =>
  Object.values(nodes)
    .filter((n) => n.parentId === parentId)
    .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'de') : a.kind === 'folder' ? -1 : 1));

export function uniqueName(nodes: Record<string, FsNode>, parentId: string, name: string, ignoreId?: string) {
  const siblings = new Set(childrenOf(nodes, parentId).filter((n) => n.id !== ignoreId).map((n) => n.name.toLowerCase()));
  if (!siblings.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let i = 2;
  while (siblings.has(`${base} ${i}${ext}`.toLowerCase())) i++;
  return `${base} ${i}${ext}`;
}

export function pathOf(nodes: Record<string, FsNode>, id: string): FsNode[] {
  const out: FsNode[] = [];
  let cur: FsNode | undefined = nodes[id];
  while (cur) {
    out.unshift(cur);
    cur = cur.parentId ? nodes[cur.parentId] : undefined;
  }
  return out;
}

export function isDescendant(nodes: Record<string, FsNode>, id: string, ancestorId: string) {
  let cur: FsNode | undefined = nodes[id];
  while (cur) {
    if (cur.id === ancestorId) return true;
    cur = cur.parentId ? nodes[cur.parentId] : undefined;
  }
  return false;
}

export function nodeSize(nodes: Record<string, FsNode>, id: string): number {
  const n = nodes[id];
  if (!n) return 0;
  if (n.kind === 'file') return new Blob([n.content ?? '']).size;
  return childrenOf(nodes, id).reduce((acc, c) => acc + nodeSize(nodes, c.id), 0);
}

export const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

export const IMAGE_EXTS = ['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif'];
export const isImage = (n: FsNode) => n.kind === 'file' && IMAGE_EXTS.includes(extOf(n.name));

/** Returns a safe <img> src for an image file, or null. Raster images are stored as data: URLs. */
export function imageSrc(n: FsNode | undefined): string | null {
  if (!n || !isImage(n) || !n.content) return null;
  if (extOf(n.name) === 'svg') return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(n.content)}`;
  return /^data:image\/(png|jpe?g|webp|gif);base64,/.test(n.content) ? n.content : null;
}

export const fileKind = (n: FsNode) => {
  if (n.kind === 'folder') return 'Ordner';
  const ext = extOf(n.name);
  if (ext === 'svg') return 'Vektorbild';
  if (IMAGE_EXTS.includes(ext)) return `${ext.toUpperCase()}-Bild`;
  if (ext === 'md') return 'Markdown-Dokument';
  if (ext === 'txt') return 'Textdokument';
  return ext ? `${ext.toUpperCase()}-Datei` : 'Dokument';
};

export const useFs = create<FsState>()(
  persist(
    (set, get) => ({
      nodes: seed(),
      createFolder: (parentId, name = 'Neuer Ordner') => {
        const id = uid('d');
        set((s) => ({
          nodes: { ...s.nodes, [id]: { ...folder(id, uniqueName(s.nodes, parentId, name), parentId, false), created: Date.now(), modified: Date.now() } },
        }));
        return id;
      },
      createFile: (parentId, name = 'Unbenannt.txt', content = '') => {
        const id = uid('f');
        set((s) => ({
          nodes: {
            ...s.nodes,
            [id]: { id, name: uniqueName(s.nodes, parentId, name), kind: 'file', parentId, content, created: Date.now(), modified: Date.now() },
          },
        }));
        return id;
      },
      rename: (id, name) => {
        const n = get().nodes[id];
        const clean = name.trim().replace(/[/\\]/g, '-');
        if (!n || n.system || !clean || !n.parentId) return false;
        set((s) => ({ nodes: { ...s.nodes, [id]: { ...n, name: uniqueName(s.nodes, n.parentId!, clean, id), modified: Date.now() } } }));
        return true;
      },
      move: (id, parentId) => {
        const { nodes } = get();
        const n = nodes[id];
        if (!n || n.system || n.parentId === parentId || !nodes[parentId] || nodes[parentId].kind !== 'folder') return false;
        if (isDescendant(nodes, parentId, id)) return false;
        if (parentId === TRASH) {
          get().trash(id);
          return true;
        }
        set((s) => ({
          nodes: { ...s.nodes, [id]: { ...n, parentId, name: uniqueName(s.nodes, parentId, n.name, id), trashedFrom: undefined, modified: Date.now() } },
        }));
        return true;
      },
      writeFile: (id, content) =>
        set((s) => (s.nodes[id] ? { nodes: { ...s.nodes, [id]: { ...s.nodes[id], content, modified: Date.now() } } } : s)),
      trash: (id) => {
        const n = get().nodes[id];
        if (!n || n.system || n.parentId === TRASH) return;
        set((s) => ({
          nodes: { ...s.nodes, [id]: { ...n, parentId: TRASH, trashedFrom: n.parentId!, name: uniqueName(s.nodes, TRASH, n.name, id) } },
        }));
      },
      restore: (id) => {
        const { nodes } = get();
        const n = nodes[id];
        if (!n || n.parentId !== TRASH) return;
        const target = n.trashedFrom && nodes[n.trashedFrom] && !isDescendant(nodes, n.trashedFrom, TRASH) ? n.trashedFrom : DESKTOP;
        set((s) => ({ nodes: { ...s.nodes, [id]: { ...n, parentId: target, trashedFrom: undefined, name: uniqueName(s.nodes, target, n.name, id) } } }));
      },
      deleteForever: (id) =>
        set((s) => {
          if (s.nodes[id]?.system) return s;
          const next = { ...s.nodes };
          const rm = (nid: string) => {
            Object.values(next)
              .filter((c) => c.parentId === nid)
              .forEach((c) => rm(c.id));
            delete next[nid];
          };
          rm(id);
          return { nodes: next };
        }),
      emptyTrash: () => childrenOf(get().nodes, TRASH).forEach((n) => get().deleteForever(n.id)),
      reset: () => set({ nodes: seed() }),
    }),
    { name: STORAGE_KEYS.fs, storage: idbStorage, version: 1 },
  ),
);
