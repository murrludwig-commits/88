import { useEffect } from 'react';
import { useUI } from '../stores/ui';
import { useWindows } from '../stores/windows';
import { useIsland } from '../stores/island';

/**
 * iPad gestures for the whole OS:
 *  • swipe down from the top edge, right third → Kontrollzentrum
 *  • swipe down from the top edge, left third  → Mitteilungszentrale
 *  • swipe down from the top edge, middle      → Dynamic Island Vollansicht
 *  • swipe up from the bottom edge             → Home (alle Fenster ausblenden, Overlays schließen)
 *  • long press anywhere                       → Kontextmenü (iPad Safari fires no contextmenu event)
 *
 * Touch events are used on purpose: with touch-action "manipulation" the browser may take over a
 * vertical swipe and cancel pointer events (pointercancel) – touchmove keeps firing on iPad Safari.
 */
export function useIPadGestures(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let start: { x: number; y: number; edge: 'top' | 'bottom' | null } | null = null;
    let longTimer: number | undefined;
    let suppressClick = false;
    let nativeContextMenu = false;
    /*
     * Interactive panels: the Control Center (top right) and Notification Center (top left) follow
     * the finger while it drags them open – or, once open, up/away to close – and snap by distance
     * and speed when it lets go.
     */
    type Pull = { panel: 'cc' | 'nc'; opening: boolean; active: boolean; lastY: number; lastX: number; lastT: number; v: number };
    let pull: Pull | null = null;
    const PULL_DIST = 220;

    const isEditable = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable="true"], canvas, iframe, [data-no-longpress]');
    const onIsland = (el: Element | null) => !!el?.closest('[aria-label="Dynamic Island"]');
    const isSlider = (el: Element | null) => !!el?.closest('input[type="range"], [data-no-pull]');

    const onStart = (e: TouchEvent) => {
      pull = null;
      if (e.touches.length !== 1) {
        start = null;
        clearTimeout(longTimer);
        return;
      }
      const t = e.touches[0];
      const target = e.target as Element | null;
      const h = window.innerHeight;
      const ui = useUI.getState();
      // top edge = the menu bar strip (a little taller than the bar for fingers)
      const edge = onIsland(target) ? null : t.clientY < 40 ? 'top' : t.clientY > h - 26 ? 'bottom' : null;
      start = { x: t.clientX, y: t.clientY, edge };
      const third = window.innerWidth / 3;
      const base = { active: false, lastY: t.clientY, lastX: t.clientX, lastT: e.timeStamp, v: 0 };
      if (ui.controlCenterOpen && !isSlider(target)) pull = { panel: 'cc', opening: false, ...base };
      else if (ui.notificationCenterOpen && !isSlider(target)) pull = { panel: 'nc', opening: false, ...base };
      else if (edge === 'top' && t.clientX > third * 2) pull = { panel: 'cc', opening: true, ...base };
      else if (edge === 'top' && t.clientX < third) pull = { panel: 'nc', opening: true, ...base };
      nativeContextMenu = false;
      // only the click that belongs to a long press is swallowed: a new touch starts fresh
      // (otherwise a long press that ended without a click would eat the next, unrelated tap)
      suppressClick = false;
      clearTimeout(longTimer);
      if (!edge && !isEditable(target)) {
        longTimer = window.setTimeout(() => {
          if (!start || !target || nativeContextMenu || pull?.active) return;
          suppressClick = true;
          navigator.vibrate?.(10);
          target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y }));
        }, 550);
      }
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 10) clearTimeout(longTimer);
      const ui = useUI.getState();

      if (pull) {
        // progress 0…1: opening grows with a downward drag; closing shrinks with an upward one
        // (the Notification Center, sliding in from the right, also closes with a swipe to the right)
        const away = pull.panel === 'nc' ? Math.max(-dy, dx) : -dy;
        const p = pull.opening ? dy / PULL_DIST : 1 - away / PULL_DIST;
        if (!pull.active) {
          const intent = pull.opening ? dy > 10 && dy > Math.abs(dx) : away > 12 && (Math.abs(dy) > Math.abs(dx) || (pull.panel === 'nc' && dx > 0));
          if (!intent) {
            // a sideways or opposite move on an open panel is just a normal touch (buttons, scrolling)
            if (Math.abs(dx) + Math.abs(dy) > 14 && !pull.opening) pull = null;
            return;
          }
          pull.active = true;
          suppressClick = true; // the finger lifting after a drag must not also "tap" something
        }
        if (e.cancelable) e.preventDefault(); // keep Safari from scrolling / pull-to-refresh
        const dt = Math.max(1, e.timeStamp - pull.lastT);
        const step = pull.panel === 'nc' && !pull.opening ? Math.max(-(t.clientY - pull.lastY), t.clientX - pull.lastX) : pull.opening ? t.clientY - pull.lastY : -(t.clientY - pull.lastY);
        pull.v = pull.v * 0.6 + (step / dt) * 0.4; // px/ms towards the gesture's direction, smoothed
        pull.lastY = t.clientY;
        pull.lastX = t.clientX;
        pull.lastT = e.timeStamp;
        ui.set({ pull: { panel: pull.panel, p: Math.min(1, Math.max(0, p)) } });
        return;
      }

      if (start.edge === 'top' && dy > 50) {
        useIsland.getState().setMode('search');
        start = null;
      } else if (start.edge === 'bottom' && dy < -60) {
        ui.closeAllOverlays();
        useWindows.getState().minimizeAll();
        start = null;
      }
    };
    const onEnd = () => {
      clearTimeout(longTimer);
      start = null;
      if (!pull) return;
      const pl = pull;
      pull = null;
      if (!pl.active) return;
      const ui = useUI.getState();
      const p = ui.pull?.p ?? (pl.opening ? 0 : 1);
      // a flick decides on its own; otherwise the distance does
      const flick = pl.v > 0.45;
      const key = pl.panel === 'cc' ? 'controlCenterOpen' : 'notificationCenterOpen';
      const other = pl.panel === 'cc' ? 'notificationCenterOpen' : 'controlCenterOpen';
      if (pl.opening) {
        const open = flick || p > 0.35;
        if (open) navigator.vibrate?.(8);
        ui.set({ pull: null, [key]: open, ...(open ? { [other]: false } : {}) });
      } else {
        const close = flick || p < 0.7;
        ui.set({ pull: null, [key]: !close });
      }
    };
    const onContext = (e: MouseEvent) => {
      // some browsers already fire a native contextmenu on long press → don't open a second one
      if (e.isTrusted) nativeContextMenu = true;
    };
    const onClick = (e: MouseEvent) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
        suppressClick = false;
      }
    };
    window.addEventListener('touchstart', onStart, { capture: true, passive: true });
    window.addEventListener('touchmove', onMove, { capture: true, passive: false });
    window.addEventListener('touchend', onEnd, { capture: true, passive: true });
    window.addEventListener('touchcancel', onEnd, { capture: true, passive: true });
    window.addEventListener('contextmenu', onContext, true);
    window.addEventListener('click', onClick, true);
    return () => {
      clearTimeout(longTimer);
      window.removeEventListener('touchstart', onStart, true);
      window.removeEventListener('touchmove', onMove, true);
      window.removeEventListener('touchend', onEnd, true);
      window.removeEventListener('touchcancel', onEnd, true);
      window.removeEventListener('contextmenu', onContext, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [active]);
}
