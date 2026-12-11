import { useEffect } from 'react';
import { useUI } from '../stores/ui';
import { useWindows } from '../stores/windows';
import { useIsland } from '../stores/island';

/**
 * iPad gestures for the whole OS:
 *  • swipe down from the top edge, right third → Kontrollzentrum
 *  • swipe down from the top edge, left third  → Mitteilungszentrale
 *  • swipe up from the bottom edge              → Home (alle Fenster minimieren, Overlays schließen)
 *  • long press anywhere                        → Kontextmenü (iPad Safari fires no contextmenu event)
 */
export function useIPadGestures(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let start: { x: number; y: number; t: number; edge: 'top' | 'bottom' | null } | null = null;
    let longTimer: number | undefined;
    let suppressClick = false;

    const isEditable = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable="true"], canvas, iframe, [data-no-longpress]');

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const h = window.innerHeight;
      const edge = e.clientY < 28 ? 'top' : e.clientY > h - 24 ? 'bottom' : null;
      start = { x: e.clientX, y: e.clientY, t: Date.now(), edge };
      clearTimeout(longTimer);
      const target = e.target as Element | null;
      if (!edge && !isEditable(target)) {
        longTimer = window.setTimeout(() => {
          if (!start || !target) return;
          suppressClick = true;
          navigator.vibrate?.(10);
          target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y }));
        }, 550);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerType !== 'touch') return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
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
    const onUp = () => {
      clearTimeout(longTimer);
      start = null;
    };
    const onClick = (e: MouseEvent) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
        suppressClick = false;
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    window.addEventListener('click', onClick, true);
    return () => {
      clearTimeout(longTimer);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [active]);
}
