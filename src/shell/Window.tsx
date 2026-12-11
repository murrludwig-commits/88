import { AppLockGate } from './AppLockGate';
import { useAppLock } from '../stores/appLock';
import { useStages } from '../stores/stages';
import { Component, Suspense, createContext, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, Minimize2 } from 'lucide-react';
import type { WindowState } from '../os/types';
import { APPS } from '../os/registry';
import { MENUBAR_H, useWindows } from '../stores/windows';
import { useSettings } from '../stores/settings';
import { useUI } from '../stores/ui';
import { useSplitView, useViewport, screenSize, safeArea } from '../os/hooks';

interface WindowCtx {
  id: string;
  setTitle: (t: string) => void;
  close: () => void;
}
const Ctx = createContext<WindowCtx | null>(null);
export const useWindowCtx = () => useContext(Ctx)!;

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-3xl">⚠️</div>
          <div className="font-semibold">Die App wurde unerwartet beendet.</div>
          <div className="muted max-w-sm text-xs">{this.state.error.message}</div>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Erneut öffnen
          </button>
        </div>
      );
    return this.props.children;
  }
}

function Spinner() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="h-6 w-6 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" style={{ animation: 'spin-slow .8s linear infinite' }} />
    </div>
  );
}

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
// Touch-sized resize zones (iPad): wide edges and large corners
const EDGES: { edge: Edge; cls: string; cursor: string }[] = [
  { edge: 'n', cls: 'top-[-7px] left-6 right-6 h-[14px]', cursor: 'ns-resize' },
  { edge: 's', cls: 'bottom-[-9px] left-6 right-6 h-[18px]', cursor: 'ns-resize' },
  { edge: 'e', cls: 'right-[-9px] top-6 bottom-6 w-[18px]', cursor: 'ew-resize' },
  { edge: 'w', cls: 'left-[-9px] top-6 bottom-6 w-[18px]', cursor: 'ew-resize' },
  { edge: 'ne', cls: 'right-[-10px] top-[-10px] h-7 w-7', cursor: 'nesw-resize' },
  { edge: 'nw', cls: 'left-[-10px] top-[-10px] h-7 w-7', cursor: 'nwse-resize' },
  { edge: 'se', cls: 'right-[-12px] bottom-[-12px] h-9 w-9', cursor: 'nwse-resize' },
  { edge: 'sw', cls: 'left-[-10px] bottom-[-10px] h-7 w-7', cursor: 'nesw-resize' },
];

function TrafficLights({ win, focused }: { win: WindowState; focused: boolean }) {
  const { close, minimize, toggleMaximize, toggleFullscreen, update } = useWindows.getState();
  const dot = 'flex h-[14px] w-[14px] items-center justify-center rounded-full text-[9px] font-black leading-none';
  const off = !focused ? 'bg-[var(--border-strong)]' : '';
  // iPad has no hover: symbols stay faintly visible on the focused window
  const glyph = focused ? 'opacity-60' : 'opacity-0';
  const tileMenu = (x: number, y: number) => {
    const dockReserve = useSettings.getState().dockSize + 22;
    useUI.getState().openContextMenu(x, y, [
      { label: win.fullscreen ? 'Vollbild beenden' : 'Vollbild', shortcut: '⌥F', onClick: () => toggleFullscreen(win.id) },
      { separator: true },
      { label: 'Links anordnen', onClick: () => update(win.id, { ...snapRect('left', dockReserve), maximized: false, fullscreen: false }) },
      { label: 'Rechts anordnen', onClick: () => update(win.id, { ...snapRect('right', dockReserve), maximized: false, fullscreen: false }) },
      { label: win.maximized ? 'Verkleinern' : 'Maximieren', onClick: () => toggleMaximize(win.id) },
      ...(useStages.getState().enabled
        ? [{ separator: true as const }, { label: 'Aus der Fenstergruppe lösen', onClick: () => useStages.getState().detach(win.id) }]
        : []),
    ]);
  };
  // Small macOS dots, but each one sits in a 28 px touch target
  return (
    <div className="-ml-1.5 flex items-center" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button aria-label="Schließen" className="flex h-7 w-7 items-center justify-center" onClick={() => close(win.id)}>
        <span className={`${dot} ${off || 'bg-[#ff5f57]'}`}>
          <span className={`text-[#7a0c06] ${glyph}`}>×</span>
        </span>
      </button>
      <button aria-label="Minimieren" className="flex h-7 w-7 items-center justify-center" onClick={() => minimize(win.id)}>
        <span className={`${dot} ${off || 'bg-[#febc2e]'}`}>
          <span className={`text-[#8a5a00] ${glyph}`}>−</span>
        </span>
      </button>
      <button
        aria-label="Maximieren (lange drücken für mehr)"
        className="flex h-7 w-7 items-center justify-center"
        onClick={() => toggleMaximize(win.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          tileMenu(e.clientX, e.clientY);
        }}
      >
        <span className={`${dot} ${off || 'bg-[#28c840]'}`}>
          <span className={`text-[#0b5e17] ${glyph}`}>{win.maximized ? '‹›' : '+'}</span>
        </span>
      </button>
    </div>
  );
}

export function snapRect(zone: 'left' | 'right' | 'top', bottomReserve: number) {
  const { w: vw, h: vh } = screenSize();
  const h = vh - MENUBAR_H - bottomReserve;
  if (zone === 'left') return { x: 0, y: MENUBAR_H, w: Math.round(vw / 2), h };
  if (zone === 'right') return { x: Math.round(vw / 2), y: MENUBAR_H, w: Math.round(vw / 2), h };
  return { x: 0, y: MENUBAR_H, w: vw, h };
}

function dockTarget(appId: string) {
  const el = document.querySelector(`[data-dock-app="${appId}"]`) ?? document.querySelector('[data-dock]');
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight };
  const r = el.getBoundingClientRect();
  // windows live inside the safe-area container → convert to its coordinates
  return { x: r.left + r.width / 2 - safeArea().left, y: r.top + r.height / 2 - safeArea().top };
}

export const Window = memo(function Window({ win, expose }: { win: WindowState; expose?: { index: number; count: number } | null }) {
  const app = APPS[win.appId];
  const focused = useWindows((s) => s.focusedId === win.id);
  const { focus, update, toggleMaximize, close } = useWindows.getState();
  const animations = useSettings((s) => s.animations);
  const dockSize = useSettings((s) => s.dockSize);
  const autohide = useSettings((s) => s.dockAutohide);
  const mobile = useSplitView();
  const vp = useViewport();
  const [interacting, setInteracting] = useState(false);
  const raf = useRef(0);

  // While dragging/resizing, iframes (e.g. Signalpult) must not swallow pointer events
  useEffect(() => {
    document.body.classList.toggle('aurora-dragging', interacting);
  }, [interacting]);

  const full = !!win.fullscreen;
  const maximized = win.maximized || mobile || full;
  const bottomReserve = autohide && !mobile ? 6 : dockSize + 22;
  const frame = full
    ? { x: 0, y: 0, w: vp.w, h: vp.h }
    : maximized
      ? { x: 0, y: MENUBAR_H, w: vp.w, h: vp.h - MENUBAR_H - bottomReserve }
      : { x: win.x, y: win.y, w: win.w, h: win.h };

  // iPad rotation / Split View: fit windows into the new screen size and keep them reachable.
  useEffect(() => {
    if (maximized) return;
    const w = Math.max(Math.min(app.minSize.w, vp.w - 16), Math.min(win.w, vp.w - 16));
    const h = Math.max(Math.min(app.minSize.h, vp.h - MENUBAR_H - bottomReserve - 8), Math.min(win.h, vp.h - MENUBAR_H - bottomReserve - 8));
    const x = Math.max(0, Math.min(win.x, vp.w - w));
    const y = Math.max(MENUBAR_H, Math.min(win.y, vp.h - bottomReserve - h));
    if (w !== win.w || h !== win.h || x !== win.x || y !== win.y) update(win.id, { x, y, w, h });
  }, [vp.w, vp.h]); // eslint-disable-line react-hooks/exhaustive-deps

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || mobile) return;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    let startX = e.clientX;
    let startY = e.clientY;
    let origin = { x: frame.x, y: frame.y };
    let unmaxPending = win.maximized;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      if (!moved) setInteracting(true);
      moved = true;
      if (unmaxPending) {
        // Restore size and keep the window under the cursor
        unmaxPending = false;
        const ratio = (ev.clientX - frame.x) / frame.w;
        origin = { x: ev.clientX - win.w * ratio, y: MENUBAR_H };
        startX = ev.clientX;
        startY = ev.clientY;
        update(win.id, { maximized: false, x: origin.x, y: origin.y });
        return;
      }
      const zone = ev.clientX <= 12 ? 'left' : ev.clientX >= window.innerWidth - 12 ? 'right' : ev.clientY <= MENUBAR_H + safeArea().top + 4 ? 'top' : null;
      if (zone !== useWindows.getState().snapPreview) useWindows.getState().setSnapPreview(zone);
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => {
        update(win.id, {
          x: Math.min(Math.max(origin.x + dx, -win.w + 100), screenSize().w - 100),
          y: Math.min(Math.max(origin.y + dy, MENUBAR_H), screenSize().h - 60),
        });
      });
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      setInteracting(false);
      const zone = useWindows.getState().snapPreview;
      if (zone) {
        useWindows.getState().setSnapPreview(null);
        cancelAnimationFrame(raf.current);
        const r = snapRect(zone, bottomReserve);
        if (zone === 'top') update(win.id, { maximized: true });
        else update(win.id, { ...r, maximized: false });
      }
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const startResize = (edge: Edge) => (e: React.PointerEvent) => {
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    focus(win.id);
    setInteracting(true);
    const start = { mx: e.clientX, my: e.clientY, ...frame };
    const { w: minW, h: minH } = app.minSize;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - start.mx;
      const dy = ev.clientY - start.my;
      let { x, y, w, h } = start;
      if (edge.includes('e')) w = Math.max(minW, start.w + dx);
      if (edge.includes('s')) h = Math.max(minH, start.h + dy);
      if (edge.includes('w')) {
        w = Math.max(minW, start.w - dx);
        x = start.x + start.w - w;
      }
      if (edge.includes('n')) {
        const maxH = start.y + start.h - MENUBAR_H;
        h = Math.min(maxH, Math.max(minH, start.h - dy));
        y = start.y + start.h - h;
      }
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => update(win.id, { x, y, w, h, maximized: false }));
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      setInteracting(false);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
  };

  // Exposé: the real window glides into a grid cell, scaled down (macOS Mission Control style)
  let exposeTarget: { x: number; y: number; scale: number } | null = null;
  if (expose) {
    const cols = Math.ceil(Math.sqrt(expose.count * (vp.w / Math.max(1, vp.h))));
    const rows = Math.ceil(expose.count / cols);
    const top = MENUBAR_H + 50;
    const areaH = vp.h - top - (dockSize + 40);
    const cellW = (vp.w - 60) / cols;
    const cellH = areaH / rows;
    const col = expose.index % cols;
    const row = Math.floor(expose.index / cols);
    const scale = Math.min(1, (cellW * 0.86) / frame.w, (cellH * 0.78) / frame.h);
    const cx = 30 + cellW * col + cellW / 2;
    const cy = top + cellH * row + cellH * 0.45;
    exposeTarget = { x: cx - (frame.x + frame.w / 2), y: cy - (frame.y + frame.h / 2), scale };
  }

  // Genie-like minimize: shrink towards the dock icon
  const minTarget = win.minimized && !expose ? dockTarget(win.appId) : null;
  const animateTo = exposeTarget
    ? { opacity: 1, ...exposeTarget }
    : minTarget
      ? {
          opacity: 0,
          scale: 0.12,
          x: minTarget.x - (frame.x + frame.w / 2),
          y: minTarget.y - (frame.y + frame.h / 2),
        }
      : { opacity: 1, scale: 1, x: 0, y: 0 };

  const Comp = app.component;
  // protected apps render nothing of their own until Face ID / the PIN unlocks this window
  const isProtectedApp = useSettings((s) => s.protectedApps.includes(win.appId));
  const isUnlocked = useAppLock((l) => !!l.unlocked[win.id]);
  const hasPin = useSettings((s) => !!s.user.passwordHash);
  const locked = isProtectedApp && hasPin && !isUnlocked;
  const ctx = useMemo<WindowCtx>(
    () => ({
      id: win.id,
      setTitle: (title) => {
        const cur = useWindows.getState().windows.find((w) => w.id === win.id);
        if (cur && cur.title !== title) useWindows.getState().update(win.id, { title });
      },
      close: () => useWindows.getState().close(win.id),
    }),
    [win.id],
  );

  return (
    <motion.div
      role="dialog"
      aria-label={win.title}
      data-window-app={win.appId}
      data-window-id={win.id}
      className="absolute flex flex-col"
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        zIndex: expose ? 8600 + win.z : full ? 6800 + win.z : win.z,
        pointerEvents: win.minimized && !expose ? 'none' : 'auto',
        borderRadius: full ? 0 : maximized ? (mobile ? 0 : 12) : 14,
        background: 'var(--window-bg)',
        WebkitBackdropFilter: 'var(--blur)',
        backdropFilter: 'var(--blur)',
        boxShadow: focused ? 'var(--shadow-window)' : 'var(--shadow-window-inactive)',
        transition: interacting || !animations ? 'box-shadow .2s' : 'left .28s cubic-bezier(.2,.8,.2,1), top .28s cubic-bezier(.2,.8,.2,1), width .28s cubic-bezier(.2,.8,.2,1), height .28s cubic-bezier(.2,.8,.2,1), box-shadow .2s',
        transformOrigin: 'center center',
      }}
      initial={animations ? { opacity: 0, scale: 0.9, y: 12 } : false}
      animate={animateTo}
      exit={animations ? { opacity: 0, scale: 0.92, transition: { duration: 0.16 } } : { opacity: 0, transition: { duration: 0 } }}
      transition={animations ? { type: 'spring', stiffness: 380, damping: 32, mass: 0.7 } : { duration: 0 }}
      onPointerDownCapture={() => !expose && focus(win.id)}
    >
      {/* Exposé: whole window is one tap target; label underneath */}
      {expose && (
        <button
          aria-label={`${win.title} anzeigen`}
          className="absolute inset-0 z-30 cursor-pointer rounded-[inherit] ring-[var(--accent)] hover:ring-4"
          style={{ borderRadius: 'inherit' }}
          onClick={(e) => {
            e.stopPropagation();
            useUI.getState().set({ exposeOpen: false });
            focus(win.id);
          }}
        >
          <span
            className="glass absolute left-1/2 top-full mt-3 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[15px] font-semibold shadow-lg"
            style={{ transform: `translateX(-50%) scale(${1 / (exposeTarget?.scale ?? 1)})`, transformOrigin: 'top center' }}
          >
            {win.title}
            {win.minimized ? ' · minimiert' : ''}
          </span>
        </button>
      )}
      <div className="relative flex h-full flex-col overflow-hidden" style={{ borderRadius: 'inherit' }}>
        {/* Title bar (hidden in app full-screen mode) */}
        <div
          className={`toolbar relative flex h-[44px] shrink-0 items-center px-3 ${full ? 'hidden' : ''}`}
          style={{ touchAction: 'none' }}
          onPointerDown={startDrag}
          onDoubleClick={() => !mobile && toggleMaximize(win.id)}
        >
          {mobile ? (
            <button className="flex items-center gap-0.5 text-[15px] text-[var(--accent)]" onClick={() => close(win.id)}>
              <ChevronLeft size={20} /> Schließen
            </button>
          ) : (
            <TrafficLights win={win} focused={focused} />
          )}
          <div
            className={`pointer-events-none absolute inset-x-24 truncate text-center text-[13px] font-semibold ${focused ? '' : 'opacity-50'}`}
          >
            {win.title}
          </div>
        </div>
        <div className="relative min-h-0 flex-1">
          <Ctx.Provider value={ctx}>
            <ErrorBoundary>
              {locked ? (
                <AppLockGate appId={win.appId} windowId={win.id} />
              ) : (
                <Suspense fallback={<Spinner />}>
                  <Comp windowId={win.id} params={win.params} focused={focused} minimized={win.minimized} />
                </Suspense>
              )}
            </ErrorBoundary>
          </Ctx.Provider>
        </div>
      </div>
      {!maximized &&
        EDGES.map(({ edge, cls, cursor }) => (
          <div key={edge} className={`absolute ${cls}`} style={{ cursor, touchAction: 'none' }} onPointerDown={startResize(edge)} />
        ))}
      {/* Visible resize grip for touch (bottom-right) */}
      {!maximized && focused && (
        <svg className="pointer-events-none absolute bottom-[3px] right-[3px] opacity-40" width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <path d="M14 4 L4 14 M14 9 L9 14" stroke="var(--text)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
      {/* App full screen: floating exit control */}
      {full && !win.minimized && (
        <button
          aria-label="Vollbild beenden"
          className="glass absolute left-3 top-3 z-10 flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium opacity-70 shadow-lg transition hover:opacity-100 active:opacity-100"
          onClick={() => useWindows.getState().toggleFullscreen(win.id)}
        >
          <Minimize2 size={14} /> Vollbild beenden
        </button>
      )}
    </motion.div>
  );
});
