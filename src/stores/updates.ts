/**
 * Softwareupdate. Real, not simulated:
 * - Every build publishes `version.json` (see vite.config.ts). Checking fetches it from the same
 *   address the app was loaded from and compares its build id with the running one.
 * - Installing downloads the new index.html and every file it references (so the restart is quick and
 *   the progress is real), then reloads with a cache-busting address so the new version starts.
 * Where version.json cannot be reached (e.g. inside the claude.ai viewer) the check says so honestly.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { userLocalStorage } from '../os/accounts';
import { APP_VERSION, BUILD_ID, BUILD_DATE } from '../os/releases';
import { notify } from './notifications';
import { islandPush } from './island';
import { useUI } from './ui';

export interface RemoteVersion {
  version: string;
  build: string;
  date: string;
}
export type UpdateStatus = 'idle' | 'checking' | 'current' | 'available' | 'unreachable' | 'downloading' | 'installing';

interface UpdateState {
  autoCheck: boolean;
  /** minutes between automatic checks */
  checkInterval: number;
  /** build we already announced, so a waiting update is reported only once */
  notifiedBuild: string | null;
  autoInstall: boolean;
  notifyOnUpdate: boolean;
  lastCheck: number | null;
  status: UpdateStatus;
  remote: RemoteVersion | null;
  progress: number; // 0…1 while downloading
  error: string;
  /** versions this device has run, newest first */
  history: { version: string; build: string; date: string; firstSeen: number }[];
  /** release the "What's new" sheet was shown for */
  seenWhatsNew: string | null;
  set: (p: Partial<UpdateState>) => void;
}

export const useUpdates = create<UpdateState>()(
  persist(
    (set) => ({
      autoCheck: true,
      checkInterval: 5,
      notifiedBuild: null,
      autoInstall: false,
      notifyOnUpdate: true,
      lastCheck: null,
      status: 'idle',
      remote: null,
      progress: 0,
      error: '',
      history: [],
      seenWhatsNew: null,
      set: (p) => set(p),
    }),
    {
      name: 'aurora.updates',
      storage: createJSONStorage(() => userLocalStorage),
      partialize: ({ autoCheck, checkInterval, notifiedBuild, autoInstall, notifyOnUpdate, lastCheck, history, seenWhatsNew }) => ({ autoCheck, checkInterval, notifiedBuild, autoInstall, notifyOnUpdate, lastCheck, history, seenWhatsNew }),
    },
  ),
);

/** Same folder the app was loaded from (works on github.io/88/ as well as in the dev server). */
const here = (file: string) => new URL(file, location.href.split('#')[0].split('?')[0]).href;

/* remember every version this device runs */
{
  const st = useUpdates.getState();
  if (!st.history.some((h) => h.build === BUILD_ID)) {
    st.set({ history: [{ version: APP_VERSION, build: BUILD_ID, date: BUILD_DATE, firstSeen: Date.now() }, ...st.history].slice(0, 30) });
  }
}

export async function checkForUpdates(opts: { silent?: boolean } = {}) {
  const st = useUpdates.getState();
  if (st.status === 'checking' || st.status === 'downloading' || st.status === 'installing') return st.status;
  st.set({ status: 'checking', error: '' });
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10000);
    const r = await fetch(`${here('version.json')}?t=${Date.now()}`, { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const remote = (await r.json()) as RemoteVersion;
    if (!remote?.build) throw new Error('ungültige Antwort');
    const newer = remote.build !== BUILD_ID && new Date(remote.date).getTime() > new Date(BUILD_DATE).getTime();
    st.set({ status: newer ? 'available' : 'current', remote, lastCheck: Date.now() });
    if (newer && !opts.silent && useUpdates.getState().notifyOnUpdate && useUpdates.getState().notifiedBuild !== remote.build) {
      st.set({ notifiedBuild: remote.build });
      notify({ title: `Aurora OS ${remote.version} ist verfügbar`, body: 'Einstellungen → Softwareupdate', appId: 'settings', priority: 'high' });
    }
    return newer ? 'available' : 'current';
  } catch (e) {
    st.set({ status: 'unreachable', lastCheck: Date.now(), error: (e as Error).name === 'AbortError' ? 'Zeitüberschreitung' : (e as Error).message });
    return 'unreachable';
  }
}

/** Download the new version (index + all referenced files), then restart into it. */
export async function installUpdate() {
  const st = useUpdates.getState();
  if (st.status === 'downloading' || st.status === 'installing') return;
  st.set({ status: 'downloading', progress: 0, error: '' });
  islandPush({ kind: 'system', icon: '⬇️', title: 'Update wird geladen …', body: st.remote ? `Aurora OS ${st.remote.version}` : undefined });
  try {
    const html = await (await fetch(`${here('index.html')}?t=${Date.now()}`, { cache: 'no-store' })).text();
    const files = [...new Set([...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]))];
    let done = 0;
    for (const f of files) {
      const r = await fetch(here(f), { cache: 'reload' });
      await r.arrayBuffer(); // fully downloaded → in the browser cache for the restart
      done++;
      useUpdates.getState().set({ progress: done / Math.max(1, files.length) });
    }
    useUpdates.getState().set({ status: 'installing', progress: 1 });
    // give the install screen a moment, then restart into the new version
    await new Promise((r) => setTimeout(r, 1400));
    const target = new URL(location.href);
    target.searchParams.set('v', useUpdates.getState().remote?.build ?? String(Date.now()));
    location.replace(target.href);
  } catch (e) {
    useUpdates.getState().set({ status: 'available', error: `Download fehlgeschlagen (${(e as Error).message})` });
    islandPush({ kind: 'system', icon: '⚠️', title: 'Update fehlgeschlagen', body: 'Versuch es später noch einmal' });
  }
}

export const CHECK_INTERVALS = [5, 15, 30, 60] as const;

/* Automatic: check shortly after start, then every `checkInterval` minutes (default 5) and whenever
   the iPad comes back to Aurora after that long; optionally install when the iPad locks. */
let started = false;
export function startUpdateService() {
  if (started) return;
  started = true;
  const due = () => {
    const u = useUpdates.getState();
    if (!u.autoCheck || document.hidden) return;
    const every = Math.max(1, u.checkInterval || 5) * 60_000;
    if (!u.lastCheck || Date.now() - u.lastCheck >= every - 1000) void checkForUpdates();
  };
  setTimeout(() => useUpdates.getState().autoCheck && void checkForUpdates(), 6000);
  setInterval(due, 30_000);
  document.addEventListener('visibilitychange', due);
  useUI.subscribe((s, p) => {
    if (s.phase === 'locked' && p.phase !== 'locked') {
      const u = useUpdates.getState();
      if (u.autoInstall && u.status === 'available') void installUpdate();
    }
  });
}
