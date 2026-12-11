import { toggleProtected, canProtect } from '../stores/appLock';
import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls, useMotionValue, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { useSettings, isInstalled } from '../stores/settings';
import { useWindows, openApp, useAppFullscreen } from '../stores/windows';
import { useUI, type MenuItem } from '../stores/ui';
import { useFs, TRASH } from '../stores/fs';
import { APPS } from '../os/registry';
import { AppIcon, LaunchpadIcon, TrashIcon } from '../os/AppIcon';
import { DOCK_THEMES } from '../os/themes';
import { useSplitView } from '../os/hooks';
import { emptyTrash } from '../os/actions';
import type { AppId } from '../os/types';

function DockSlot({
  mouseX,
  base,
  magnify,
  label,
  running,
  children,
  onClick,
  onMenu,
  dataApp,
  dropTrash,
  bounceKey,
}: {
  mouseX: MotionValue<number>;
  base: number;
  magnify: boolean;
  label: string;
  running?: boolean;
  children: (size: MotionValue<number> | number) => React.ReactNode;
  onClick: () => void;
  onMenu?: (x: number, y: number) => void;
  dataApp?: string;
  dropTrash?: boolean;
  bounceKey?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const controls = useAnimationControls();
  const distance = useTransform(mouseX, (x) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || x === Infinity) return 999;
    return x - (r.left + r.width / 2);
  });
  const target = useTransform(distance, [-base * 2.6, 0, base * 2.6], [base, magnify ? base * 1.75 : base, base]);
  const size = useSpring(target, { stiffness: 380, damping: 28, mass: 0.15 });

  useEffect(() => {
    if (!bounceKey) return;
    void controls.start({ y: [0, -base * 0.45, 0, -base * 0.22, 0], transition: { duration: 0.9, ease: 'easeOut' } });
  }, [bounceKey, base, controls]);

  return (
    <motion.div
      ref={ref}
      data-dock-app={dataApp}
      data-drop-trash={dropTrash ? '' : undefined}
      className="relative flex flex-col items-center"
      style={{ width: size }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {hover && (
        <motion.div
          className="glass pointer-events-none absolute bottom-full mb-3 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium shadow-lg"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {label}
        </motion.div>
      )}
      <motion.button
        aria-label={label}
        animate={controls}
        whileTap={{ scale: 0.88, filter: 'brightness(.75)' }}
        onClick={onClick}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu?.(e.clientX, e.clientY);
        }}
        className="flex items-end"
      >
        {children(size)}
      </motion.button>
      <div className="mt-[3px] h-[4px] w-[4px] rounded-full" style={{ background: running ? 'var(--menubar-text)' : 'transparent', opacity: 0.75 }} />
    </motion.div>
  );
}

const MotionIcon = ({ size, children }: { size: MotionValue<number> | number; children: (n: number) => React.ReactNode }) => {
  const [n, setN] = useState(typeof size === 'number' ? size : size.get());
  useEffect(() => {
    if (typeof size === 'number') return setN(size);
    return size.on('change', (v) => setN(v));
  }, [size]);
  return <>{children(n)}</>;
};

export function Dock() {
  const s = useSettings();
  const windows = useWindows((w) => w.windows);
  const trashFull = useFs((f) => Object.values(f.nodes).some((n) => n.parentId === TRASH));
  const mobile = useSplitView();
  const mouseX = useMotionValue(Infinity);
  const [revealed, setRevealed] = useState(false);
  const [bounces, setBounces] = useState<Record<string, number>>({});
  const prevRunning = useRef<Set<string>>(new Set());
  const ui = useUI();

  const running = new Set(windows.map((w) => w.appId));

  // Bounce icons of apps that just started
  useEffect(() => {
    const started = [...running].filter((a) => !prevRunning.current.has(a));
    if (started.length) setBounces((b) => ({ ...b, ...Object.fromEntries(started.map((a) => [a, Date.now()])) }));
    prevRunning.current = new Set(running);
  }, [windows]); // eslint-disable-line react-hooks/exhaustive-deps

  const recentApps = useWindows((w) => w.recent);
  const appFull = useAppFullscreen();
  // iPad dock: touch-sized icons, no mouse magnification (that is a desktop-PC feature)
  const base = mobile ? 46 : Math.max(52, s.dockSize);
  const magnify = false;
  // Split View / Slide Over: only the most important pinned apps (the rest via Launchpad)
  const SPLIT_PRIORITY: AppId[] = ['finder', 'safari', 'notes', 'quest', 'settings'];
  const pinned = (
    mobile ? [...SPLIT_PRIORITY.filter((a) => s.pinnedApps.includes(a)), ...s.pinnedApps.filter((a) => !SPLIT_PRIORITY.includes(a))].slice(0, 5) : s.pinnedApps
  ).filter((a) => isInstalled(a, s.installedApps));
  // iPadOS-style "recent" section: running or recently used apps that are not pinned
  const recent = [...new Set([...[...running].filter((a) => !pinned.includes(a as AppId)), ...recentApps.filter((a) => !pinned.includes(a))])]
    .filter((a) => isInstalled(a as AppId, s.installedApps))
    .slice(0, mobile ? 1 : 3) as AppId[];
  const theme = DOCK_THEMES.find((t) => t.id === s.dockTheme) ?? DOCK_THEMES[0];
  const hidden = appFull || (s.dockAutohide && !revealed && !mobile);

  const appSlot = (id: AppId) => (
    <DockSlot
      key={id}
      mouseX={mouseX}
      base={base}
      magnify={magnify}
      label={APPS[id].name}
      running={running.has(id)}
      dataApp={id}
      bounceKey={bounces[id]}
      onClick={() => {
        ui.closeAllOverlays();
        useWindows.getState().activateApp(id);
      }}
      onMenu={(x, y) => ui.openContextMenu(x, y, appMenu(id))}
    >
      {(size) => <MotionIcon size={size}>{(n) => <AppIcon spec={APPS[id].icon} size={n} />}</MotionIcon>}
    </DockSlot>
  );

  const appMenu = (id: AppId): MenuItem[] => {
    const own = windows.filter((w) => w.appId === id);
    const pinned = s.pinnedApps.includes(id);
    return [
      ...own.map((w) => ({ label: w.title, onClick: () => useWindows.getState().focus(w.id) })),
      ...(own.length ? [{ separator: true }] : []),
      { label: APPS[id].single && own.length ? 'Anzeigen' : 'Neues Fenster', onClick: () => openApp(id) },
      { label: pinned ? 'Aus dem Dock entfernen' : 'Im Dock behalten', onClick: () => (pinned ? s.unpinApp(id) : s.pinApp(id)) },
      { label: 'Zum Schreibtisch hinzufügen', disabled: s.desktopApps.includes(id), onClick: () => s.set({ desktopApps: [...s.desktopApps, id] }) },
      { separator: true },
      s.protectedApps.includes(id)
        ? { label: 'Face-ID-Schutz aufheben', onClick: () => toggleProtected(id) }
        : { label: canProtect() ? 'Mit Face ID schützen' : 'Mit Face ID schützen (erst PIN festlegen)', disabled: !canProtect(), onClick: () => toggleProtected(id) },
      ...(own.length ? [{ separator: true }, { label: 'Beenden', onClick: () => useWindows.getState().closeApp(id) }] : []),
    ];
  };

  return (
    <>
      {s.dockAutohide && !mobile && <div className="absolute inset-x-0 bottom-0 z-[6499] h-2" onMouseEnter={() => setRevealed(true)} />}
      <motion.div
        data-dock
        className="absolute bottom-0 left-1/2 z-[6500] -translate-x-1/2 pb-[6px]"
        initial={{ y: 120 }}
        animate={{ y: hidden ? base + 40 : 0 }}
        transition={{ delay: hidden ? 0 : 0.25, type: 'spring', stiffness: 260, damping: 28 }}
        onMouseLeave={() => {
          mouseX.set(Infinity);
          setRevealed(false);
        }}
        onMouseMove={(e) => magnify && mouseX.set(e.clientX)}
      >
        <div
          className="flex items-end gap-[6px] overflow-visible rounded-[22px] px-[7px] pt-[7px] max-sm:max-w-[calc(100vw-12px)] max-sm:overflow-x-auto"
          style={{
            background: theme.style.background,
            border: `0.5px solid ${theme.style.border}`,
            boxShadow: theme.style.shadow ?? '0 10px 40px rgba(0,0,0,.25)',
            WebkitBackdropFilter: 'var(--blur)',
            backdropFilter: 'var(--blur)',
          }}
        >
          <DockSlot mouseX={mouseX} base={base} magnify={magnify} label="Launchpad" onClick={() => ui.set({ launchpadOpen: !ui.launchpadOpen })}>
            {(size) => <MotionIcon size={size}>{(n) => <LaunchpadIcon size={n} />}</MotionIcon>}
          </DockSlot>
          {pinned.map(appSlot)}
          {recent.length > 0 && <div className="mx-[3px] mb-[11px] w-px self-stretch bg-[var(--border-strong)]" aria-hidden />}
          {recent.map(appSlot)}
          <div className="mx-[3px] mb-[11px] w-px self-stretch bg-[var(--border-strong)]" />
          <DockSlot
            mouseX={mouseX}
            base={base}
            magnify={magnify}
            label="Papierkorb"
            dataApp="trash"
            dropTrash
            onClick={() => openApp('finder', { folderId: TRASH })}
            onMenu={(x, y) =>
              ui.openContextMenu(x, y, [
                { label: 'Öffnen', onClick: () => openApp('finder', { folderId: TRASH }) },
                { label: 'Papierkorb entleeren', disabled: !trashFull, onClick: emptyTrash },
              ])
            }
          >
            {(size) => <MotionIcon size={size}>{(n) => <TrashIcon full={trashFull} size={n} />}</MotionIcon>}
          </DockSlot>
        </div>
      </motion.div>
    </>
  );
}
