import { Component, Suspense, createContext, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import type { WindowState } from '../os/types';
import { APPS } from '../os/registry';
import { MENUBAR_H, useWindows } from '../stores/windows';
import { useSettings } from '../stores/settings';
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
const EDGES: { edge: Edge; cls: string; cursor: string }[] = [
  { edge: 'n', cls: 'top-[-4px] left-2 right-2 h-2', cursor: 'ns-resize' },
  { edge: 's', cls: 'bottom-[-4px] left-2 right-2 h-2', cursor: 'ns-resize' },
  { edge: 'e', cls: 'right-[-4px] top-2 bottom-2 w-2', cursor: 'ew-resize' },
  { edge: 'w', cls: 'left-[-4px] top-2 bottom-2 w-2', cursor: 'ew-resize' },
  { edge: 'ne', cls: 'right-[-5px] top-[-5px] h-3 w-3', cursor: 'nesw-resize' },
  { edge: 'nw', cls: 'left-[-5px] top-[-5px] h-3 w-3', cursor: 'nwse-resize' },
  { edge: 'se', cls: 'right-[-5px] bottom-[-5px] h-3 w-3', cursor: 'nwse-resize' },
  { edge: 'sw', cls: 'left-[-5px] bottom-[-5px] h-3 w-3', cursor: 'nesw-resize' },
];

function TrafficLights({ win, focused }: { win: WindowState; focused: boolean }) {
  const { close, minimize, toggleMaximize } = useWindows.getState();
  const base = 'group/tl flex h-3 w-3 items-center justify-center rounded-full text-[8px] font-black leading-none';
  const off = !focused ? 'bg-[var(--border-strong)]' : '';
  return (
    <div className="group/tls flex items-center gap-2" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button aria-label="Schließen" className={`${base} ${off || 'bg-[#ff5f57]'} group-hover/tls:bg-[#ff5f57]`} onClick={() => close(win.id)}>
        <span className="text-[#7a0c06] opacity-0 group-hover/tls:opacity-100">×</span>
      </button>
      <button aria-label="Minimieren" className={`${base} ${off || 'bg-[#febc2e]'} group-hover/tls:bg-[#febc2e]`} onClick={() => minimize(win.id)}>
        <span className="text-[#8a5a00] opacity-0 group-hover/tls:opacity-100">−</span>
      </button>
      <button aria-label="Maximieren" className={`${base} ${off || 'bg-[#28c840]'} group-hover/tls:bg-[#28c840]`} onClick={() => toggleMaximize(win.id)}>
        <span className="text-[#0b5e17] opacity-0 group-hover/tls:opacity-100">{win.maximized ? '‹›' : '+'}</span>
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

export const Window = memo(function Window({ win }: { win: WindowState }) {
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

  const maximized = win.maximized || mobile;
  const bottomReserve = mobile ? 84 : autohide ? 6 : dockSize + 22;
  const frame = maximized
    ? { x: 0, y: MENUBAR_H, w: vp.w, h: vp.h - MENUBAR_H - bottomReserve }
    : { x: win.x, y: win.y, w: win.w, h: win.h };

  // Keep windows reachable when the viewport shrinks.
  useEffect(() => {
    if (maximized) return;
    const nx = Math.min(win.x, vp.w - 80);
    const ny = Math.min(win.y, vp.h - 80);
    if (nx !== win.x || ny !== win.y) update(win.id, { x: Math.max(0, nx), y: Math.max(MENUBAR_H, ny) });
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

  // Genie-like minimize: shrink towards the dock icon
  const minTarget = win.minimized ? dockTarget(win.appId) : null;
  const animateTo = minTarget
    ? {
        opacity: 0,
        scale: 0.12,
        x: minTarget.x - (frame.x + frame.w / 2),
        y: minTarget.y - (frame.y + frame.h / 2),
      }
    : { opacity: 1, scale: 1, x: 0, y: 0 };

  const Comp = app.component;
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
      className="absolute flex flex-col"
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        zIndex: win.z,
        pointerEvents: win.minimized ? 'none' : 'auto',
        borderRadius: maximized ? (mobile ? 0 : 10) : 12,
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
      onPointerDownCapture={() => focus(win.id)}
    >
      <div className="relative flex h-full flex-col overflow-hidden" style={{ borderRadius: 'inherit' }}>
        {/* Title bar */}
        <div
          className="toolbar relative flex h-[38px] shrink-0 items-center px-3"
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
              <Suspense fallback={<Spinner />}>
                <Comp windowId={win.id} params={win.params} focused={focused} minimized={win.minimized} />
              </Suspense>
            </ErrorBoundary>
          </Ctx.Provider>
        </div>
      </div>
      {!maximized &&
        EDGES.map(({ edge, cls, cursor }) => (
          <div key={edge} className={`absolute ${cls}`} style={{ cursor, touchAction: 'none' }} onPointerDown={startResize(edge)} />
        ))}
    </motion.div>
  );
});
