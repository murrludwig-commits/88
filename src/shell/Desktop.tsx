import { dropTargetAt, deliverFile } from '../os/dragdrop';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useSettings, isInstalled } from '../stores/settings';
import { childrenOf, DESKTOP, TRASH, useFs, type FsNode } from '../stores/fs';
import { APPS } from '../os/registry';
import { AppIcon, FileIcon, FolderIcon } from '../os/AppIcon';
import { openApp, MENUBAR_H } from '../stores/windows';
import { useUI, type MenuItem } from '../stores/ui';
import { newFolder, newTextFile, openNode, renameNode } from '../os/actions';
import { useSplitView, useViewport } from '../os/hooks';
import type { AppId } from '../os/types';
import { currentWallpaper } from './Wallpaper';

interface DesktopItem {
  key: string;
  label: string;
  kind: 'app' | 'folder' | 'file';
  appId?: AppId;
  node?: FsNode;
}

export function Desktop() {
  const s = useSettings();
  const nodes = useFs((st) => st.nodes);
  const mobile = useSplitView();
  const vp = useViewport();
  const [selected, setSelected] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const openMenu = useUI((u) => u.openContextMenu);
  const darkWall = currentWallpaper(s.wallpaper).dark;

  const items: DesktopItem[] = useMemo(() => {
    const apps: DesktopItem[] = s.desktopApps.filter((id) => isInstalled(id, s.installedApps)).map((id) => ({ key: `app:${id}`, label: APPS[id].name, kind: 'app', appId: id }));
    const files: DesktopItem[] = childrenOf(nodes, DESKTOP).map((n) => ({ key: n.id, label: n.name, kind: n.kind, node: n }));
    let all = [...apps, ...files];
    if (s.desktopSort === 'name') all = all.sort((a, b) => a.label.localeCompare(b.label, 'de'));
    if (s.desktopSort === 'type') all = all.sort((a, b) => a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label, 'de'));
    return all;
  }, [s.desktopApps, s.installedApps, nodes, s.desktopSort]);

  const cellW = s.desktopIconSize + 40;
  const cellH = s.desktopIconSize + 44;
  const top = MENUBAR_H + 12;
  const usableH = vp.h - top - (mobile ? 100 : s.dockSize + 40);
  const rows = Math.max(1, Math.floor(usableH / cellH));

  const autoPos = (i: number) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    return mobile ? { x: 12 + (i % 4) * ((vp.w - 24) / 4), y: top + Math.floor(i / 4) * cellH } : { x: vp.w - 16 - cellW * (col + 1), y: top + row * cellH };
  };

  const posOf = (it: DesktopItem, i: number) => {
    const p = s.desktopSort === 'manual' && !mobile ? s.iconPositions[it.key] : undefined;
    if (!p) return autoPos(i);
    return { x: Math.min(p.x, vp.w - cellW), y: Math.min(Math.max(top, p.y), vp.h - cellH - 60) };
  };

  const open = (it: DesktopItem) => {
    if (it.appId) openApp(it.appId);
    else if (it.node) openNode(it.node);
  };

  const itemMenu = (it: DesktopItem): MenuItem[] => {
    if (it.kind === 'app')
      return [
        { label: 'Öffnen', onClick: () => open(it) },
        { separator: true },
        { label: 'Vom Schreibtisch entfernen', onClick: () => s.set({ desktopApps: s.desktopApps.filter((a) => a !== it.appId) }) },
        {
          label: s.pinnedApps.includes(it.appId!) ? 'Aus dem Dock entfernen' : 'Im Dock behalten',
          onClick: () => (s.pinnedApps.includes(it.appId!) ? s.unpinApp(it.appId!) : s.pinApp(it.appId!)),
        },
      ];
    return [
      { label: 'Öffnen', onClick: () => open(it) },
      { label: 'Umbenennen …', onClick: () => renameNode(it.node!) },
      { label: 'Im Finder zeigen', onClick: () => openApp('finder', { folderId: DESKTOP, select: it.node!.id }) },
      { separator: true },
      { label: 'In den Papierkorb legen', danger: true, onClick: () => useFs.getState().trash(it.node!.id) },
    ];
  };

  const desktopMenu = (): MenuItem[] => [
    { label: 'Neuer Ordner', onClick: () => newFolder(DESKTOP) },
    { label: 'Neues Textdokument', onClick: () => newTextFile(DESKTOP) },
    { separator: true },
    {
      label: 'Sortieren nach',
      submenu: [
        { label: 'Manuell', checked: s.desktopSort === 'manual', onClick: () => s.set({ desktopSort: 'manual' }) },
        { label: 'Name', checked: s.desktopSort === 'name', onClick: () => s.set({ desktopSort: 'name' }) },
        { label: 'Art', checked: s.desktopSort === 'type', onClick: () => s.set({ desktopSort: 'type' }) },
      ],
    },
    {
      label: 'Symbolgröße',
      submenu: [
        { label: 'Klein', checked: s.desktopIconSize === 48, onClick: () => s.set({ desktopIconSize: 48 }) },
        { label: 'Mittel', checked: s.desktopIconSize === 64, onClick: () => s.set({ desktopIconSize: 64 }) },
        { label: 'Groß', checked: s.desktopIconSize === 80, onClick: () => s.set({ desktopIconSize: 80 }) },
      ],
    },
    { label: 'Aufräumen', onClick: () => s.set({ iconPositions: {}, desktopSort: 'manual' }) },
    { separator: true },
    { label: 'Hintergrundbild ändern …', onClick: () => openApp('settings', { pane: 'wallpaper' }) },
    { label: 'Schreibtisch anpassen …', onClick: () => openApp('settings', { pane: 'desktop' }) },
  ];

  // Long press on iPad arrives as a synthesized contextmenu event (see os/gestures.ts)
  return (
    <div
      className="absolute inset-0"
      data-desktop-surface
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setSelected(null);
      }}
      onContextMenu={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        openMenu(e.clientX, e.clientY, desktopMenu());
      }}
    >
      {items.map((it, i) => (
        <DesktopIcon
          key={it.key}
          item={it}
          pos={posOf(it, i)}
          size={s.desktopIconSize}
          width={cellW}
          selected={selected === it.key}
          dropTarget={dragOver === it.key}
          darkWall={darkWall}
          mobile={mobile}
          onSelect={() => setSelected(it.key)}
          onOpen={() => open(it)}
          onMenu={(x, y) => {
            setSelected(it.key);
            openMenu(x, y, itemMenu(it));
          }}
          onHover={setDragOver}
          onDrop={(pos, overKey, overTrash) => {
            setDragOver(null);
            const over = items.find((x) => x.key === overKey);
            if (it.node && overTrash) return useFs.getState().trash(it.node.id);
            if (it.node && over?.node?.kind === 'folder' && over.key !== it.key) return useFs.getState().move(it.node.id, over.node.id);
            if (it.appId && overTrash) return s.set({ desktopApps: s.desktopApps.filter((a) => a !== it.appId) });
            // snap to grid & persist
            const snapped = {
              x: Math.round(pos.x / 8) * 8,
              y: Math.round(pos.y / 8) * 8,
            };
            if (s.desktopSort !== 'manual') {
              // freeze current layout so other icons stay put
              const frozen: Record<string, { x: number; y: number }> = {};
              items.forEach((x, idx) => (frozen[x.key] = posOf(x, idx)));
              s.set({ desktopSort: 'manual', iconPositions: { ...frozen, [it.key]: snapped } });
            } else s.setIconPosition(it.key, snapped);
          }}
        />
      ))}
    </div>
  );
}

function DesktopIcon(props: {
  item: DesktopItem;
  pos: { x: number; y: number };
  size: number;
  width: number;
  selected: boolean;
  dropTarget: boolean;
  darkWall: boolean;
  mobile: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onMenu: (x: number, y: number) => void;
  onHover: (key: string | null) => void;
  onDrop: (pos: { x: number; y: number }, overKey: string | null, overTrash: boolean) => void;
}) {
  const { item, pos, size, width, selected, darkWall, mobile } = props;
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);

  const findTargets = (x: number, y: number, self: HTMLElement) => {
    self.style.pointerEvents = 'none';
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    self.style.pointerEvents = '';
    const icon = el?.closest('[data-desktop-key]') as HTMLElement | null;
    const trash = !!el?.closest('[data-drop-trash]');
    return { key: icon?.dataset.desktopKey ?? null, trash };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    props.onSelect();
    const touch = e.pointerType !== 'mouse';
    const downAt = Date.now();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let last = pos;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 8) return;
      if (mobile) return; // Split View: icons stay in their grid
      moved = true;
      last = { x: pos.x + dx, y: pos.y + dy };
      setDrag(last);
      const t = findTargets(ev.clientX, ev.clientY, el);
      props.onHover(t.key && t.key !== item.key ? t.key : null);
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      if (moved) {
        const t = findTargets(ev.clientX, ev.clientY, el);
        // dropped onto an app window, a dock icon or a Finder folder: hand the file over
        el.style.pointerEvents = 'none';
        const target = item.node && !t.key && !t.trash ? dropTargetAt(ev.clientX, ev.clientY) : null;
        el.style.pointerEvents = '';
        if (item.node && target && (target.type === 'app' || (target.type === 'folder' && target.folderId !== DESKTOP))) {
          deliverFile(item.node.id, target);
          setDrag(null);
          return;
        }
        props.onDrop(last, t.key && t.key !== item.key ? t.key : null, t.trash);
      } else if (touch && Date.now() - downAt < 500) {
        // iPad: a single tap opens (a long press opens the context menu instead)
        props.onOpen();
      }
      setDrag(null);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const p = drag ?? pos;
  const labelCls = darkWall ? 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,.7)]' : 'text-[#1d1d1f] [text-shadow:0_1px_2px_rgba(255,255,255,.7)]';

  return (
    <motion.div
      data-desktop-key={item.key}
      className="absolute flex flex-col items-center gap-1 select-none"
      style={{ left: p.x, top: p.y, width, zIndex: drag ? 5 : 1, touchAction: mobile ? 'auto' : 'none', transition: drag ? 'none' : 'left .25s, top .25s' }}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: drag ? 0.85 : 1, scale: 1 }}
      onPointerDown={onPointerDown}
      onDoubleClick={props.onOpen}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        props.onMenu(e.clientX, e.clientY);
      }}
    >
      <div
        className="flex items-center justify-center rounded-[10px] p-1"
        style={{
          width: size + 8,
          height: size + 8,
          background: selected || props.dropTarget ? 'rgba(0,0,0,.22)' : 'transparent',
          outline: props.dropTarget ? '2px solid var(--accent)' : 'none',
        }}
      >
        {item.kind === 'app' && <AppIcon spec={APPS[item.appId!].icon} size={size * 0.92} />}
        {item.kind === 'folder' && <FolderIcon size={size} />}
        {item.kind === 'file' && <FileIcon name={item.label} size={size * 0.9} content={item.node?.content} />}
      </div>
      <span
        className={`max-w-full rounded-[4px] px-1.5 text-center text-[12px] leading-tight font-medium break-words line-clamp-2 ${selected ? 'bg-[var(--accent)] !text-white [text-shadow:none]' : labelCls}`}
      >
        {item.label}
      </span>
    </motion.div>
  );
}

export { TRASH };
