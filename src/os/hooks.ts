import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSettings } from '../stores/settings';

const mobileQuery = '(max-width: 767px)';
const subscribeResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
export const useIsMobile = () => useSyncExternalStore(subscribeResize, () => window.matchMedia(mobileQuery).matches);
export const useViewport = () => {
  const w = useSyncExternalStore(subscribeResize, () => window.innerWidth);
  const h = useSyncExternalStore(subscribeResize, () => window.innerHeight);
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
