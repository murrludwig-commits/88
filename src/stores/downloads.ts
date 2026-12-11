import { create } from 'zustand';
import type { AppId } from '../os/types';
import { uid } from '../os/utils';
import { useSettings, OPTIONAL_APPS } from './settings';
import { useFs, DOWNLOADS } from './fs';
import { notify } from './notifications';
import { APPS } from '../os/registry';

export type TransferStatus = 'downloading' | 'paused' | 'waiting' | 'done' | 'canceled';

export interface Transfer {
  id: string;
  kind: 'file' | 'app';
  name: string;
  size: number; // bytes (simulated)
  received: number;
  status: TransferStatus;
  speed: number; // bytes/s (simulated)
  started: number;
  /** file content for downloads, app id for installs */
  content?: string;
  appId?: AppId;
  resultFileId?: string;
}

interface DownloadState {
  transfers: Transfer[];
  download: (name: string, size: number, content: string) => string;
  install: (appId: AppId) => string | null;
  uninstall: (appId: AppId) => void;
  pause: (id: string) => void;
  resume: (id: string) => void;
  cancel: (id: string) => void;
  clearFinished: () => void;
}

const TICK = 150;
let loop: number | undefined;

function ensureLoop() {
  if (loop) return;
  loop = window.setInterval(() => {
    const st = useDownloads.getState();
    const active = st.transfers.filter((t) => t.status === 'downloading' || t.status === 'waiting');
    if (!active.length) {
      clearInterval(loop);
      loop = undefined;
      return;
    }
    const online = useSettings.getState().wifiOn;
    let changed = false;
    const next = st.transfers.map((t) => {
      if (t.status !== 'downloading' && t.status !== 'waiting') return t;
      if (!online) {
        if (t.status !== 'waiting') changed = true;
        return { ...t, status: 'waiting' as const };
      }
      changed = true;
      // simulated network: speed varies a little
      const speed = t.speed * (0.75 + Math.random() * 0.5);
      const received = Math.min(t.size, t.received + (speed * TICK) / 1000);
      return { ...t, status: 'downloading' as const, received };
    });
    if (!changed) return;
    useDownloads.setState({ transfers: next });
    for (const t of next) if (t.status === 'downloading' && t.received >= t.size) finish(t.id);
  }, TICK);
}

function finish(id: string) {
  const t = useDownloads.getState().transfers.find((x) => x.id === id);
  if (!t) return;
  let resultFileId: string | undefined;
  if (t.kind === 'file') {
    resultFileId = useFs.getState().createFile(DOWNLOADS, t.name, t.content ?? '');
    notify({ title: 'Download abgeschlossen', body: `„${t.name}“ liegt in „Downloads“.`, appId: 'finder', icon: '⬇️' });
  } else if (t.appId) {
    const s = useSettings.getState();
    if (!s.installedApps.includes(t.appId)) s.set({ installedApps: [...s.installedApps, t.appId] });
    notify({ title: 'Installation abgeschlossen', body: `${APPS[t.appId].name} ist jetzt im Launchpad.`, appId: t.appId, icon: '✅' });
  }
  useDownloads.setState((s) => ({ transfers: s.transfers.map((x) => (x.id === id ? { ...x, status: 'done', received: x.size, resultFileId } : x)) }));
  // finished transfers stay visible a moment, then leave the island
  setTimeout(() => useDownloads.setState((s) => ({ transfers: s.transfers.filter((x) => x.id !== id) })), 4000);
}

export const useDownloads = create<DownloadState>()((set, get) => ({
  transfers: [],
  download: (name, size, content) => {
    const id = uid('dl');
    set((s) => ({ transfers: [...s.transfers, { id, kind: 'file', name, size, received: 0, status: 'downloading', speed: 1.6e6 + Math.random() * 1.6e6, started: Date.now(), content }] }));
    ensureLoop();
    return id;
  },
  install: (appId) => {
    if (get().transfers.some((t) => t.appId === appId && t.status !== 'done' && t.status !== 'canceled')) return null;
    const id = uid('in');
    set((s) => ({
      transfers: [...s.transfers, { id, kind: 'app', name: APPS[appId].name, size: 18e6 + Math.random() * 12e6, received: 0, status: 'downloading', speed: 3.5e6, started: Date.now(), appId }],
    }));
    ensureLoop();
    return id;
  },
  uninstall: (appId) => {
    if (!OPTIONAL_APPS.includes(appId)) return;
    const s = useSettings.getState();
    s.set({ installedApps: s.installedApps.filter((a) => a !== appId), pinnedApps: s.pinnedApps.filter((a) => a !== appId), desktopApps: s.desktopApps.filter((a) => a !== appId) });
    notify({ title: 'App entfernt', body: `${APPS[appId].name} wurde deinstalliert.`, icon: '🗑️', priority: 'low' });
  },
  pause: (id) => set((s) => ({ transfers: s.transfers.map((t) => (t.id === id && (t.status === 'downloading' || t.status === 'waiting') ? { ...t, status: 'paused' } : t)) })),
  resume: (id) => {
    set((s) => ({ transfers: s.transfers.map((t) => (t.id === id && t.status === 'paused' ? { ...t, status: 'downloading' } : t)) }));
    ensureLoop();
  },
  cancel: (id) => set((s) => ({ transfers: s.transfers.filter((t) => t.id !== id) })),
  clearFinished: () => set((s) => ({ transfers: s.transfers.filter((t) => t.status !== 'done') })),
}));

// Resume waiting transfers as soon as WLAN comes back
useSettings.subscribe((s, p) => {
  if (s.wifiOn && !p.wifiOn) ensureLoop();
});
