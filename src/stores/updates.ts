/**
 * Softwareupdate. Real, not simulated:
 * - Every build publishes `version.json` (see vite.config.ts). Checking fetches it from the same
 *   address the app was loaded from and compares its build id with the running one.
 * - Installing downloads the new index.html and every file it references (so the restart is quick and
 *   the progress is real), then reloads with a cache-busting address so the new version starts.
 * Where version.json cannot be reached (e.g. inside the claude.ai viewer) the check says so honestly.
 * On top of that come the simulated system updates 2.2.0 … 20.1.1 (see stores/device.ts): one becomes
 * available every `checkInterval` minutes after the previous one was installed.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { userLocalStorage } from '../os/accounts';
import { APP_VERSION, BUILD_ID, BUILD_DATE } from '../os/releases';
import { notify } from './notifications';
import { islandPush } from './island';
import { useUI } from './ui';
import { useFs, nodeSize, ROOT, TRASH } from './fs';
import {
  useDevice, SIM_RELEASES, nextSim, installedSim, installBlocker, applySimInstall, upgradeDevice, deviceById, type SimRelease,
} from './device';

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
  /** a simulated system update waiting to be installed (transient) */
  sim: SimRelease | null;
  /** why the waiting simulated update cannot be installed right now (transient) */
  blocked: ReturnType<typeof installBlocker>;
  /** device the data is being moved to (transient, shows the migration screen) */
  migrating: string | null;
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
      sim: null,
      blocked: null,
      migrating: null,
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
    st.set({ status: newer ? 'available' : 'current', remote, lastCheck: Date.now(), sim: null });
    if (!newer && offerSim(opts)) return 'available';
    if (newer && !opts.silent && useUpdates.getState().notifyOnUpdate && useUpdates.getState().notifiedBuild !== remote.build) {
      st.set({ notifiedBuild: remote.build });
      notify({ title: `Aurora OS ${remote.version} ist verfügbar`, body: 'Einstellungen → Softwareupdate', appId: 'settings', priority: 'high' });
    }
    return newer ? 'available' : 'current';
  } catch (e) {
    st.set({ status: 'unreachable', remote: null, lastCheck: Date.now(), error: (e as Error).name === 'AbortError' ? 'Zeitüberschreitung' : (e as Error).message });
    if (offerSim(opts)) return 'available';
    return 'unreachable';
  }
}

/* ------------------------------------------------------------------ simulated system updates */

/** The version the system shows: the installed simulated release, else the real build. */
export const displayVersion = () => installedSim()?.version ?? APP_VERSION;
export function useDisplayVersion() {
  const i = useDevice((d) => d.installed);
  return SIM_RELEASES[i]?.version ?? APP_VERSION;
}
export const codename = () => installedSim()?.codename ?? 'Polarlicht';

const userBytes = () => {
  const n = useFs.getState().nodes;
  return nodeSize(n, ROOT) + nodeSize(n, TRASH);
};

/** If the next simulated update is due, offer it. Returns true when one is waiting. */
function offerSim(opts: { silent?: boolean }) {
  const dev = useDevice.getState();
  const next = nextSim();
  if (!dev.enabled || !next || Date.now() < dev.nextAt) return false;
  const st = useUpdates.getState();
  st.set({ status: 'available', sim: next, blocked: installBlocker(next, userBytes()), error: '' });
  const key = `sim-${next.version}`;
  if (!opts.silent && st.notifyOnUpdate && st.notifiedBuild !== key) {
    st.set({ notifiedBuild: key });
    notify({
      title: `Aurora OS ${next.version} ist verfügbar`,
      body: `${next.title} · ${formatGB(next.sizeGB)}`,
      appId: 'settings',
      priority: next.kind === 'major' ? 'high' : 'normal',
    });
  }
  return true;
}

export const formatGB = (gb: number) => (gb < 1 ? `${Math.round(gb * 1024)} MB` : `${gb.toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB`);

/** Re-check whether the waiting simulated update fits now (after freeing space or upgrading). */
export function refreshBlocker() {
  const st = useUpdates.getState();
  if (st.sim) st.set({ blocked: installBlocker(st.sim, userBytes()) });
}

async function installSim(r: SimRelease) {
  const blocked = installBlocker(r, userBytes());
  if (blocked) {
    useUpdates.getState().set({ blocked });
    islandPush({
      kind: 'system',
      icon: blocked.reason === 'chip' ? '💻' : '💾',
      title: blocked.reason === 'chip' ? 'Neueres Gerät nötig' : 'Nicht genügend Speicher',
      body: blocked.reason === 'chip' ? `Aurora OS ${r.version} braucht einen neueren Chip` : `${formatGB(blocked.needGB)} nötig, ${formatGB(blocked.freeGB)} frei`,
    });
    return;
  }
  const st = useUpdates.getState();
  st.set({ status: 'downloading', progress: 0, error: '', blocked: null });
  islandPush({ kind: 'system', icon: '⬇️', title: 'Update wird geladen …', body: `Aurora OS ${r.version} · ${formatGB(r.sizeGB)}` });
  // download time grows with the size: about 0.6 s per GB, 2.5 … 9 s
  const ms = Math.min(9000, Math.max(2500, r.sizeGB * 600));
  const t0 = Date.now();
  await new Promise<void>((done) => {
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / ms);
      useUpdates.getState().set({ progress: p });
      if (p >= 1) (clearInterval(id), done());
    }, 100);
  });
  useUpdates.getState().set({ status: 'installing', progress: 0 });
  const t1 = Date.now();
  const installMs = r.kind === 'major' ? 4200 : r.kind === 'minor' ? 2800 : 1800;
  await new Promise<void>((done) => {
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - t1) / installMs);
      useUpdates.getState().set({ progress: p });
      if (p >= 1) (clearInterval(id), done());
    }, 100);
  });
  const index = SIM_RELEASES.indexOf(r);
  applySimInstall(index);
  useDevice.getState().set({ nextAt: Date.now() + Math.max(1, useUpdates.getState().checkInterval || 5) * 60_000 });
  const u = useUpdates.getState();
  u.set({
    status: 'current',
    sim: null,
    blocked: null,
    progress: 0,
    history: [{ version: r.version, build: `sim-${r.version}`, date: new Date().toISOString(), firstSeen: Date.now() }, ...u.history].slice(0, 120),
  });
  islandPush({ kind: 'system', icon: '✅', title: `Aurora OS ${r.version} installiert`, body: r.title });
}

/** Move to a newer virtual device, with the transfer screen. */
export async function migrateTo(id: string) {
  const st = useUpdates.getState();
  if (st.migrating) return;
  st.set({ migrating: id, progress: 0 });
  const t0 = Date.now();
  const ms = 5200;
  await new Promise<void>((done) => {
    const iv = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / ms);
      useUpdates.getState().set({ progress: p });
      if (p >= 1) (clearInterval(iv), done());
    }, 100);
  });
  upgradeDevice(id);
  useUpdates.getState().set({ migrating: null, progress: 0 });
  refreshBlocker();
  islandPush({ kind: 'system', icon: '💻', title: `Willkommen auf deinem ${deviceById(id).name}`, body: `${deviceById(id).storageGB >= 1024 ? deviceById(id).storageGB / 1024 + ' TB' : deviceById(id).storageGB + ' GB'} · ${deviceById(id).chip}` });
}

/** Download the new version (index + all referenced files), then restart into it. */
export async function installUpdate() {
  const st = useUpdates.getState();
  if (st.status === 'downloading' || st.status === 'installing') return;
  if (st.sim) return installSim(st.sim);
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
