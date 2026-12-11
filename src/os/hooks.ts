import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSettings } from '../stores/settings';

/**
 * Aurora OS targets iPad only. When Safari runs in Split View or Slide Over it can become
 * very narrow (≈320–700 px); this hook switches to the compact one-column layout for that case.
 */
const splitViewQuery = '(max-width: 699px)';
/* ---------- iPad safe areas (status bar in web-app mode, home indicator, rounded corners) ---------- */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
function readInsets() {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(el);
  const cs = getComputedStyle(el);
  insets = { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
  el.remove();
}
if (typeof window !== 'undefined') {
  window.addEventListener('resize', readInsets);
  window.addEventListener('orientationchange', () => setTimeout(readInsets, 300));
  if (document.body) readInsets();
  else window.addEventListener('DOMContentLoaded', readInsets);
}
export const safeArea = () => insets;
/** Usable OS screen size (viewport minus safe areas). */
export const screenSize = () => ({ w: window.innerWidth - insets.left - insets.right, h: window.innerHeight - insets.top - insets.bottom });

const subscribeResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
export const useSplitView = () => useSyncExternalStore(subscribeResize, () => window.matchMedia(splitViewQuery).matches);
export const useViewport = () => {
  const w = useSyncExternalStore(subscribeResize, () => screenSize().w);
  const h = useSyncExternalStore(subscribeResize, () => screenSize().h);
  return { w, h };
};

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

const darkQuery = '(prefers-color-scheme: dark)';
const subscribeDark = (cb: () => void) => {
  const mq = window.matchMedia(darkQuery);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/** Resolves the effective theme. "auto" follows the system and switches to dark between 19:00 and 7:00 otherwise. */
export function useResolvedDark() {
  const theme = useSettings((s) => s.theme);
  const systemDark = useSyncExternalStore(subscribeDark, () => window.matchMedia(darkQuery).matches);
  const hour = useNow(60_000).getHours();
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return systemDark || hour >= 19 || hour < 7;
}

/** Applies theme classes and the accent color to <html>. */
export function useApplyTheme() {
  const dark = useResolvedDark();
  const accent = useSettings((s) => s.accent);
  const animations = useSettings((s) => s.animations);
  const reduceTransparency = useSettings((s) => s.reduceTransparency);
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('dark', dark);
    el.classList.toggle('reduce-motion', !animations);
    el.classList.toggle('no-transparency', reduceTransparency);
    el.style.setProperty('--accent', accent);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0b10' : '#f2f2f5');
  }, [dark, accent, animations, reduceTransparency]);
}

/** Shared motion transition honoring the animation setting. */
export function useSpring() {
  const animations = useSettings((s) => s.animations);
  return animations ? ({ type: 'spring', stiffness: 420, damping: 34, mass: 0.8 } as const) : ({ duration: 0 } as const);
}
