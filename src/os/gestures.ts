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

    const isEditable = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable="true"], canvas, iframe, [data-no-longpress]');
    const onIsland = (el: Element | null) => !!el?.closest('[aria-label="Dynamic Island"]');

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        start = null;
        clearTimeout(longTimer);
        return;
      }
      const t = e.touches[0];
      const target = e.target as Element | null;
      const h = window.innerHeight;
      const edge = onIsland(target) ? null : t.clientY < 28 ? 'top' : t.clientY > h - 26 ? 'bottom' : null;
      start = { x: t.clientX, y: t.clientY, edge };
      nativeContextMenu = false;
      // only the click that belongs to a long press is swallowed: a new touch starts fresh
      // (otherwise a long press that ended without a click would eat the next, unrelated tap)
      suppressClick = false;
      clearTimeout(longTimer);
      if (!edge && !isEditable(target)) {
        longTimer = window.setTimeout(() => {
          if (!start || !target || nativeContextMenu) return;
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
      if (start.edge === 'top' && dy > 50) {
        const third = window.innerWidth / 3;
        if (start.x > third * 2) ui.set({ controlCenterOpen: true, notificationCenterOpen: false });
        else if (start.x < third) ui.set({ notificationCenterOpen: true, controlCenterOpen: false });
        else useIsland.getState().setMode('full');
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
    window.addEventListener('touchmove', onMove, { capture: true, passive: true });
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
