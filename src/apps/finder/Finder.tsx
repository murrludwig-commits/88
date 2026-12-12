import { useDisk } from '../../stores/device';
import { touchDragStart } from '../../os/dragdrop';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, List, Search, FolderPlus, FilePlus, Monitor, FileText, Download, Image as ImageIcon, Music, HardDrive, Trash2, PanelRight, ArrowUpDown } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindowCtx } from '../../shell/Window';
import {
  useFs,
  childrenOf,
  pathOf,
  nodeSize,
  fileKind,
  imageSrc,
  isImage,
  isDescendant,
  ROOT,
  DESKTOP,
  DOCUMENTS,
  DOWNLOADS,
  PICTURES,
  MUSIC,
  TRASH,
  type FsNode,
} from '../../stores/fs';
import { FileIcon, FolderIcon } from '../../os/AppIcon';
import { formatBytes, formatDateTime } from '../../os/utils';
import { openNode, renameNode, newFolder, newTextFile, emptyTrash } from '../../os/actions';
import { useUI, type MenuItem } from '../../stores/ui';
import { useSplitView } from '../../os/hooks';

type SortKey = 'name' | 'modified' | 'size' | 'kind';
const FAVORITES = [
  { id: DESKTOP, icon: Monitor },
  { id: DOCUMENTS, icon: FileText },
  { id: DOWNLOADS, icon: Download },
  { id: PICTURES, icon: ImageIcon },
  { id: MUSIC, icon: Music },
];

const DRAG_MIME = 'application/x-aurora-node';

export default function Finder({ params }: WindowProps) {
  const { setTitle } = useWindowCtx();
  const nodes = useFs((f) => f.nodes);
  const fs = useFs.getState();
  const mobile = useSplitView();
  const [history, setHistory] = useState<string[]>([(params?.folderId as string) ?? DESKTOP]);
  const [hIndex, setHIndex] = useState(0);
  const [view, setView] = useState<'icons' | 'list'>('icons');
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'name', asc: true });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>((params?.select as string) ?? null);
  const [preview, setPreview] = useState(!mobile);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const openMenu = useUI((u) => u.openContextMenu);
  // iPad: a finger tap opens items, mouse/trackpad clicks only select (like Finder)
  const lastPointer = useRef('mouse');

  const folderId = nodes[history[hIndex]] ? history[hIndex] : DESKTOP;
  const folder = nodes[folderId];
  const inTrash = folderId === TRASH;

  // React to being re-opened with a different folder (single dock click into trash etc.)
  useEffect(() => {
    const target = params?.folderId as string | undefined;
    if (target && target !== folderId) navigate(target);
    if (params?.select) setSelected(params.select as string);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTitle(query ? `Suche: „${query}“` : folder?.name ?? 'Finder');
  }, [folder?.name, query, setTitle]);

  const navigate = (id: string) => {
    const h = history.slice(0, hIndex + 1);
    h.push(id);
    setHistory(h);
    setHIndex(h.length - 1);
    setSelected(null);
    setQuery('');
  };

  const items = useMemo(() => {
    let list: FsNode[];
    if (query.trim()) {
      const q = query.toLowerCase();
      list = Object.values(nodes).filter((n) => n.parentId && !isDescendant(nodes, n.id, TRASH) && n.name.toLowerCase().includes(q));
    } else list = childrenOf(nodes, folderId);
    const dir = sort.asc ? 1 : -1;
    return [...list].sort((a, b) => {
      if (a.kind !== b.kind && sort.key === 'name') return a.kind === 'folder' ? -1 : 1;
      switch (sort.key) {
        case 'modified':
          return (a.modified - b.modified) * dir;
        case 'size':
          return (nodeSize(nodes, a.id) - nodeSize(nodes, b.id)) * dir;
        case 'kind':
          return fileKind(a).localeCompare(fileKind(b), 'de') * dir || a.name.localeCompare(b.name, 'de');
        default:
          return a.name.localeCompare(b.name, 'de', { numeric: true }) * dir;
      }
    });
  }, [nodes, folderId, query, sort]);

  const sel = selected ? nodes[selected] : null;
  const disk = useDisk();
  const DISK_CAPACITY = disk.capacity;
  const used = disk.systemTotal + nodeSize(nodes, ROOT) + nodeSize(nodes, TRASH);

  const moveTo = (id: string, target: string) => {
    if (target === TRASH) fs.trash(id);
    else fs.move(id, target);
  };

  const moveSubmenu = (n: FsNode): MenuItem[] =>
    [ROOT, ...FAVORITES.map((f) => f.id), ...Object.values(nodes).filter((x) => x.kind === 'folder' && !x.system && !isDescendant(nodes, x.id, TRASH)).map((x) => x.id)]
      .filter((id, i, arr) => arr.indexOf(id) === i && id !== n.parentId && id !== n.id && !isDescendant(nodes, id, n.id))
      .map((id) => ({ label: pathOf(nodes, id).map((p) => p.name).join(' › '), onClick: () => fs.move(n.id, id) }));

  const itemMenu = (n: FsNode): MenuItem[] =>
    n.parentId === TRASH
      ? [
          { label: 'Zurücklegen', onClick: () => fs.restore(n.id) },
          { label: 'Sofort löschen …', danger: true, onClick: () => fs.deleteForever(n.id) },
        ]
      : [
          { label: 'Öffnen', onClick: () => (n.kind === 'folder' ? navigate(n.id) : openNode(n)) },
          { label: 'In neuem Fenster öffnen', disabled: n.kind !== 'folder', onClick: () => openNode(n) },
          { separator: true },
          { label: 'Umbenennen …', disabled: n.system, onClick: () => renameNode(n) },
          {
            label: 'Duplizieren',
            disabled: n.kind === 'folder',
            onClick: () => fs.createFile(n.parentId!, n.name.replace(/(\.[^.]+)?$/, ' Kopie$1'), n.content ?? ''),
          },
          { label: 'Verschieben nach', submenu: moveSubmenu(n) },
          { separator: true },
          { label: 'In den Papierkorb legen', danger: true, disabled: n.system, onClick: () => fs.trash(n.id) },
        ];

  const backgroundMenu = (): MenuItem[] =>
    inTrash
      ? [{ label: 'Papierkorb entleeren …', danger: true, onClick: emptyTrash }]
      : [
          { label: 'Neuer Ordner', onClick: () => newFolder(folderId) },
          { label: 'Neues Textdokument', onClick: () => newTextFile(folderId) },
          { separator: true },
          { label: 'Symbole', checked: view === 'icons', onClick: () => setView('icons') },
          { label: 'Liste', checked: view === 'list', onClick: () => setView('list') },
          {
            label: 'Sortieren nach',
            submenu: (['name', 'kind', 'modified', 'size'] as SortKey[]).map((k) => ({
              label: { name: 'Name', kind: 'Art', modified: 'Änderungsdatum', size: 'Größe' }[k],
              checked: sort.key === k,
              onClick: () => setSort({ key: k, asc: k === 'name' || k === 'kind' }),
            })),
          },
        ];

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (!sel) return;
    if (e.key === 'Enter') (e.preventDefault(), renameNode(sel));
    if (e.key === 'Backspace' || e.key === 'Delete') (inTrash ? fs.deleteForever(sel.id) : fs.trash(sel.id), setSelected(null));
    if (e.key === ' ') e.preventDefault();
    const idx = items.findIndex((i) => i.id === sel.id);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') items[idx + 1] && setSelected(items[idx + 1].id);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') items[idx - 1] && setSelected(items[idx - 1].id);
  };

  const dragProps = (n: FsNode) => ({
    draggable: !n.system,
    // iPad: hold and move with a finger to drag into another app, a folder or the trash
    onTouchStart: (e: React.TouchEvent) => !n.system && touchDragStart(e, n.id),
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(DRAG_MIME, n.id);
      e.dataTransfer.effectAllowed = 'move';
    },
  });
  const dropProps = (targetId: string) => ({
    'data-drop-folder': targetId,
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
      e.preventDefault();
      setDropTarget(targetId);
    },
    onDragLeave: () => setDropTarget((d) => (d === targetId ? null : d)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDropTarget(null);
      const id = e.dataTransfer.getData(DRAG_MIME);
      if (id && id !== targetId) moveTo(id, targetId);
    },
  });

  const icon = (n: FsNode, size: number) =>
    n.kind === 'folder' ? <FolderIcon size={size} tint={n.id === TRASH ? '#8e8e93' : undefined} /> : <FileIcon name={n.name} size={size} content={n.content} />;

  const SidebarItem = ({ id, Icon }: { id: string; Icon: React.ComponentType<{ size?: number; className?: string }> }) => (
    <button
      className={`sidebar-item ${folderId === id && !query ? 'selected' : ''} ${dropTarget === id ? 'ring-2 ring-[var(--accent)]' : ''}`}
      onClick={() => navigate(id)}
      {...dropProps(id)}
    >
      <Icon size={15} className="text-[var(--accent)]" />
      <span className="truncate">{nodes[id]?.name}</span>
    </button>
  );

  return (
    <div className="flex h-full" tabIndex={0} onKeyDown={onKeyDown} style={{ outline: 'none' }}>
      {/* Sidebar */}
      {!mobile && (
        <div className="sidebar flex w-[180px] shrink-0 flex-col p-2">
          <div className="sidebar-title">Favoriten</div>
          {FAVORITES.map((f) => (
            <SidebarItem key={f.id} id={f.id} Icon={f.icon} />
          ))}
          <div className="sidebar-title mt-2">Orte</div>
          <SidebarItem id={ROOT} Icon={HardDrive} />
          <SidebarItem id={TRASH} Icon={Trash2} />
          <div className="mt-auto px-2 pb-1">
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="font-medium">Aurora HD</span>
              <span className="muted">{formatBytes(DISK_CAPACITY - used)} frei</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border-strong)]">
              <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(used / DISK_CAPACITY) * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Toolbar */}
        <div className="toolbar flex h-[44px] shrink-0 items-center gap-1 px-2">
          <button className="icon-btn" aria-label="Zurück" disabled={hIndex === 0} onClick={() => (setHIndex(hIndex - 1), setSelected(null))}>
            <ChevronLeft size={18} />
          </button>
          <button className="icon-btn" aria-label="Vorwärts" disabled={hIndex >= history.length - 1} onClick={() => (setHIndex(hIndex + 1), setSelected(null))}>
            <ChevronRight size={18} />
          </button>
          {mobile ? (
            <select className="input !h-9 max-w-[130px]" value={folderId} onChange={(e) => navigate(e.target.value)} aria-label="Ort">
              {[...FAVORITES.map((f) => f.id), ROOT, TRASH].map((id) => (
                <option key={id} value={id}>
                  {nodes[id].name}
                </option>
              ))}
            </select>
          ) : (
            <div className="ml-1 truncate text-[14px] font-semibold">{query ? 'Suchergebnisse' : folder?.name}</div>
          )}
          <div className="flex-1" />
          <div className="segmented">
            <button aria-label="Symbolansicht" className={view === 'icons' ? 'on' : ''} onClick={() => setView('icons')}>
              <LayoutGrid size={14} />
            </button>
            <button aria-label="Listenansicht" className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
              <List size={14} />
            </button>
          </div>
          <button
            className="icon-btn"
            aria-label="Sortieren"
            onClick={(e) =>
              openMenu(
                e.clientX,
                e.clientY,
                (['name', 'kind', 'modified', 'size'] as SortKey[]).flatMap((k) => [
                  {
                    label: { name: 'Name', kind: 'Art', modified: 'Änderungsdatum', size: 'Größe' }[k],
                    checked: sort.key === k,
                    onClick: () => setSort((s) => ({ key: k, asc: s.key === k ? !s.asc : k === 'name' || k === 'kind' })),
                  },
                ]),
              )
            }
          >
            <ArrowUpDown size={15} />
          </button>
          {!inTrash && (
            <>
              <button className="icon-btn" aria-label="Neuer Ordner" onClick={() => newFolder(folderId)}>
                <FolderPlus size={16} />
              </button>
              <button className="icon-btn max-sm:hidden" aria-label="Neue Datei" onClick={() => newTextFile(folderId)}>
                <FilePlus size={16} />
              </button>
            </>
          )}
          <button className={`icon-btn max-sm:hidden ${preview ? 'active' : ''}`} aria-label="Vorschau" onClick={() => setPreview(!preview)}>
            <PanelRight size={16} />
          </button>
          <div className="relative w-[150px] max-sm:w-[110px]">
            <Search size={13} className="muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input className="input !h-9 pl-7" placeholder="Suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        {inTrash && (
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-[12px]">
            <span className="muted">Objekte im Papierkorb können zurückgelegt oder endgültig gelöscht werden.</span>
            <button className="btn !h-8" disabled={items.length === 0} onClick={emptyTrash}>
              Entleeren
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1">
          {/* Content */}
          <div
            className="scroll min-w-0 flex-1"
            onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              if (e.target === e.currentTarget) openMenu(e.clientX, e.clientY, backgroundMenu());
            }}
            {...dropProps(folderId)}
          >
            {items.length === 0 && (
              <div className="muted flex h-full items-center justify-center text-[13px]" onContextMenu={(e) => (e.preventDefault(), openMenu(e.clientX, e.clientY, backgroundMenu()))}>
                {query ? 'Keine Treffer' : inTrash ? 'Der Papierkorb ist leer' : 'Dieser Ordner ist leer'}
              </div>
            )}
            {view === 'icons' ? (
              <div className="grid content-start gap-1 p-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}>
                {items.map((n) => (
                  <div
                    key={n.id}
                    className={`flex flex-col items-center gap-1 rounded-lg p-2 ${dropTarget === n.id ? 'ring-2 ring-[var(--accent)]' : ''}`}
                    onPointerDown={(e) => {
                      lastPointer.current = e.pointerType;
                      setSelected(n.id);
                    }}
                    onClick={() => lastPointer.current === 'touch' && (n.kind === 'folder' ? navigate(n.id) : openNode(n))}
                    onDoubleClick={() => (n.kind === 'folder' ? navigate(n.id) : openNode(n))}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setSelected(n.id);
                      openMenu(e.clientX, e.clientY, itemMenu(n));
                    }}
                    {...dragProps(n)}
                    {...(n.kind === 'folder' ? dropProps(n.id) : {})}
                  >
                    <div className={`flex h-[64px] w-[72px] items-center justify-center rounded-md ${selected === n.id ? 'bg-[var(--active)]' : ''}`}>{icon(n, 54)}</div>
                    <span className={`line-clamp-2 max-w-full break-words rounded px-1 text-center text-[12px] ${selected === n.id ? 'bg-[var(--accent)] text-white' : ''}`}>{n.name}</span>
                  </div>
                ))}
              </div>
            ) : (
              items.length > 0 && (
                <table className="w-full table-fixed border-collapse text-[12px]">
                  <thead className="sticky top-0 z-10 bg-[var(--window-solid)]">
                    <tr className="text-left text-[11px] text-[var(--text-2)]">
                      {(
                        [
                          ['name', 'Name', 'w-[45%]'],
                          ['modified', 'Änderungsdatum', 'w-[25%] max-sm:hidden'],
                          ['size', 'Größe', 'w-[12%]'],
                          ['kind', 'Art', 'w-[18%] max-sm:hidden'],
                        ] as [SortKey, string, string][]
                      ).map(([k, label, cls]) => (
                        <th
                          key={k}
                          className={`${cls} cursor-default border-b border-[var(--border)] px-3 py-1.5 font-medium hover:bg-[var(--hover)]`}
                          onClick={() => setSort((s) => ({ key: k, asc: s.key === k ? !s.asc : true }))}
                        >
                          {label} {sort.key === k ? (sort.asc ? '▲' : '▼') : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((n, i) => (
                      <tr
                        key={n.id}
                        className={`${selected === n.id ? 'bg-[var(--accent)] text-white' : i % 2 ? 'bg-[var(--hover)]' : ''} ${dropTarget === n.id ? 'outline outline-2 outline-[var(--accent)]' : ''}`}
                        onPointerDown={(e) => {
                          lastPointer.current = e.pointerType;
                          setSelected(n.id);
                        }}
                        onClick={() => lastPointer.current === 'touch' && (n.kind === 'folder' ? navigate(n.id) : openNode(n))}
                        onDoubleClick={() => (n.kind === 'folder' ? navigate(n.id) : openNode(n))}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSelected(n.id);
                          openMenu(e.clientX, e.clientY, itemMenu(n));
                        }}
                        {...dragProps(n)}
                        {...(n.kind === 'folder' ? dropProps(n.id) : {})}
                      >
                        <td className="truncate px-3 py-1">
                          <span className="flex items-center gap-2">
                            <span className="flex w-5 justify-center">{icon(n, 18)}</span>
                            <span className="truncate">{n.name}</span>
                          </span>
                        </td>
                        <td className="truncate px-3 py-1 opacity-75 max-sm:hidden">{formatDateTime(n.modified)}</td>
                        <td className="truncate px-3 py-1 opacity-75">{n.kind === 'folder' ? '--' : formatBytes(nodeSize(nodes, n.id))}</td>
                        <td className="truncate px-3 py-1 opacity-75 max-sm:hidden">{fileKind(n)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            )}
          </div>

          {/* Preview pane */}
          {preview && sel && (
            <div className="scroll w-[220px] shrink-0 border-l border-[var(--border)] p-4 max-sm:hidden">
              <div className="flex justify-center">
                {imageSrc(sel) ? (
                  <img alt={sel.name} className="max-h-[140px] max-w-full rounded-md shadow" src={imageSrc(sel)!} />
                ) : (
                  icon(sel, 90)
                )}
              </div>
              <div className="mt-3 break-words text-center text-[13px] font-semibold">{sel.name}</div>
              <div className="muted text-center text-[11px]">
                {fileKind(sel)} · {formatBytes(nodeSize(nodes, sel.id))}
              </div>
              {sel.kind === 'file' && !isImage(sel) && (
                <pre className="card mt-3 max-h-[160px] overflow-hidden whitespace-pre-wrap p-2 font-sans text-[11px] leading-snug">{sel.content?.slice(0, 400) || 'Leeres Dokument'}</pre>
              )}
              <div className="mt-3 space-y-1 text-[11px]">
                <div className="flex justify-between gap-2"><span className="muted">Erstellt</span><span>{formatDateTime(sel.created)}</span></div>
                <div className="flex justify-between gap-2"><span className="muted">Geändert</span><span>{formatDateTime(sel.modified)}</span></div>
                <div className="flex justify-between gap-2"><span className="muted">Ort</span><span className="truncate">{nodes[sel.parentId!]?.name}</span></div>
                {sel.kind === 'folder' && <div className="flex justify-between gap-2"><span className="muted">Inhalt</span><span>{childrenOf(nodes, sel.id).length} Objekte</span></div>}
              </div>
              <div className="mt-3 flex flex-col gap-1.5">
                {inTrash ? (
                  <button className="btn" onClick={() => fs.restore(sel.id)}>Zurücklegen</button>
                ) : (
                  <>
                    <button className="btn" onClick={() => (sel.kind === 'folder' ? navigate(sel.id) : openNode(sel))}>Öffnen</button>
                    {!sel.system && <button className="btn" onClick={() => renameNode(sel)}>Umbenennen</button>}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Path & status bar */}
        <div className="flex h-[24px] shrink-0 items-center gap-1 border-t border-[var(--border)] px-3 text-[11px] text-[var(--text-2)]">
          {pathOf(nodes, sel?.id ?? folderId).map((p, i, arr) => (
            <span key={p.id} className="flex items-center gap-1 truncate">
              <button className="hover:text-[var(--text)]" onClick={() => p.kind === 'folder' && navigate(p.id)}>
                {p.name}
              </button>
              {i < arr.length - 1 && <ChevronRight size={10} />}
            </span>
          ))}
          <span className="ml-auto shrink-0">
            {items.length} Objekt{items.length === 1 ? '' : 'e'} · {formatBytes(DISK_CAPACITY - used)} verfügbar
          </span>
        </div>
      </div>
    </div>
  );
}
