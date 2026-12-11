import { useSyncExternalStore } from 'react';
import { dialogs } from '../stores/ui';

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

/** Running as iPad home-screen web app (no Safari UI at all)? */
export const isStandalone = () =>
  window.matchMedia('(display-mode: fullscreen)').matches ||
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const fsElement = () => (document as FsDoc).fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null;

export const browserFullscreenSupported = () => {
  const el = document.documentElement as FsEl;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen) && (document.fullscreenEnabled ?? true);
};

const subscribe = (cb: () => void) => {
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  window.addEventListener('resize', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
    window.removeEventListener('resize', cb);
  };
};
export const useBrowserFullscreen = () => useSyncExternalStore(subscribe, () => !!fsElement() || isStandalone());

/** Toggle Safari's fullscreen on iPad; explains the home-screen alternative when it isn't available. */
export async function toggleBrowserFullscreen() {
  if (isStandalone()) {
    await dialogs.alert('Bereits im Vollbild', 'Aurora OS läuft als Web-App vom Home-Bildschirm und nutzt den ganzen iPad-Bildschirm.');
    return;
  }
  try {
    if (fsElement()) {
      const d = document as FsDoc;
      await (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
      return;
    }
    const el = document.documentElement as FsEl;
    if (!browserFullscreenSupported()) throw new Error('unsupported');
    await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
  } catch {
    await dialogs.alert(
      'Vollbild hier nicht verfügbar',
      'Für echtes Vollbild auf dem iPad: In Safari auf „Teilen“ tippen → „Zum Home-Bildschirm“. Danach startet Aurora OS ohne Safari-Leisten über den ganzen Bildschirm. Alternativ blendet der App-Vollbildmodus (⌥F) Menüleiste und Dock aus.',
    );
  }
}
