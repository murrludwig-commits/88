/**
 * The virtual device Aurora OS runs on, and the simulated system updates (3.0.0 … 20.1.1).
 *
 * Every simulated update has a download size; installing it makes the system bigger and leaves
 * update leftovers behind. The virtual disk therefore fills up over time: first "Speicher freigeben"
 * helps, later only a bigger (and newer) device does. Some major versions also need a newer chip.
 * All of this is a simulation inside the web app – it changes nothing on the real iPad.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const GB = 1024 ** 3;

export interface DeviceModel {
  id: string;
  name: string;
  kind: 'pad' | 'book' | 'studio';
  chip: string;
  gen: number;
  storageGB: number;
  year: number;
}

export const DEVICES: DeviceModel[] = [
  { id: 'pad-32', name: 'Aurora Pad', kind: 'pad', chip: 'Aurora A1', gen: 1, storageGB: 32, year: 2024 },
  { id: 'pad-64', name: 'Aurora Pad Air', kind: 'pad', chip: 'Aurora A2', gen: 2, storageGB: 64, year: 2025 },
  { id: 'pad-128', name: 'Aurora Pad Pro', kind: 'pad', chip: 'Aurora A3', gen: 3, storageGB: 128, year: 2026 },
  { id: 'book-256', name: 'Aurora Book', kind: 'book', chip: 'Aurora A4', gen: 4, storageGB: 256, year: 2027 },
  { id: 'book-512', name: 'Aurora Book Pro', kind: 'book', chip: 'Aurora A5 Pro', gen: 5, storageGB: 512, year: 2028 },
  { id: 'book-1t', name: 'Aurora Book Max', kind: 'book', chip: 'Aurora A6 Max', gen: 6, storageGB: 1024, year: 2029 },
  { id: 'studio-2t', name: 'Aurora Studio', kind: 'studio', chip: 'Aurora A7 Ultra', gen: 7, storageGB: 2048, year: 2030 },
];
export const deviceById = (id: string) => DEVICES.find((d) => d.id === id) ?? DEVICES[0];

/* ------------------------------------------------------------------ release catalog */

export interface SimRelease {
  version: string;
  kind: 'major' | 'minor' | 'patch';
  title: string;
  codename: string;
  sizeGB: number;
  /** minimum chip generation */
  minGen: number;
  highlights: { icon: string; text: string }[];
}

const CODENAMES: Record<number, string> = {
  2: 'Polarlicht', 3: 'Gletscher', 4: 'Morgenrot', 5: 'Fjord', 6: 'Sternschnuppe', 7: 'Tundra', 8: 'Nebelwald', 9: 'Lagune',
  10: 'Vulkan', 11: 'Monsun', 12: 'Atoll', 13: 'Zenit', 14: 'Meteor', 15: 'Kristall', 16: 'Nova', 17: 'Orbit', 18: 'Quasar', 19: 'Horizont', 20: 'Unendlich',
};
/** major version → chip generation it needs */
const CHIP_STEPS: [number, number][] = [[20, 5], [16, 4], [12, 3], [8, 2]];

const MAJOR_FEATURES: [string, string][] = [
  ['🏝️', 'Dynamic Island mit neuen Live-Aktivitäten und weicheren Übergängen'],
  ['🪟', 'Fenster rasten jetzt in Vierteln ein und merken sich ihre Gruppen'],
  ['🎨', 'Neue Glas-Materialien mit mehr Tiefe in Dock und Menüleiste'],
  ['🎮', 'Desktop Quest läuft mit höherer Bildrate und schärferen Pixeln'],
  ['🧠', 'Aurora versteht längere Befehle und mehrere Schritte am Stück'],
  ['🔒', 'Sperrbildschirm mit neuen Uhr-Stilen und Widgets'],
  ['📁', 'Finder mit Tabs, Tags und schnellerer Suche'],
  ['🌙', 'Neuer Nachtmodus, der sich der Tageszeit anpasst'],
  ['⚡', 'Apps starten spürbar schneller dank neuem Zwischenspeicher'],
  ['🗂️', 'Launchpad mit intelligenten Ordnern'],
  ['🔋', 'Bessere Akkuschätzung und neuer Energiesparmodus'],
  ['🖼️', 'Neue dynamische Hintergrundbilder für jede Tageszeit'],
  ['🎵', 'Musik mit Liedtexten und Übergängen zwischen Titeln'],
  ['🛡️', 'Neue Sicherheitsarchitektur mit getrennten App-Bereichen'],
  ['🗣️', 'Sprachsteuerung für das ganze System'],
  ['📊', 'Aktivitätsanzeige mit Verlauf über 24 Stunden'],
  ['🧩', 'Widgets lassen sich stapeln und durchblättern'],
  ['✨', 'Neue Systemschrift mit besserer Lesbarkeit'],
];
const MINOR_FEATURES: [string, string][] = [
  ['🧭', 'Navigator lädt Seiten schneller'],
  ['📝', 'Notizen mit Checklisten-Vorlagen'],
  ['📅', 'Kalender zeigt Wochennummern'],
  ['🧮', 'Rechner mit Verlauf'],
  ['🎛️', 'Kontrollzentrum mit neuen Kacheln'],
  ['🔔', 'Mitteilungen lassen sich nach App bündeln'],
  ['🖐️', 'Neue Gesten zum Wechseln zwischen Apps'],
  ['🌤️', 'Wetter mit Regenradar-Vorschau'],
];
const PATCH_FIXES = [
  'Behebt ein Problem, bei dem Fenster beim Drehen springen konnten',
  'Verbessert die Stabilität der Dynamic Island',
  'Schließt eine Sicherheitslücke im virtuellen Dateisystem',
  'Behebt einen Fehler beim Wiederherstellen von Tabs',
  'Verbessert die Akkulaufzeit im Ruhezustand',
  'Behebt seltene Abstürze beim Entsperren',
  'Korrigiert die Anzeige von Datumsangaben',
  'Verbessert die Touch-Erkennung am Bildschirmrand',
];

/** deterministic 0…1 noise, so every device gets the same catalog */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const round1 = (n: number) => Math.round(n * 10) / 10;

function buildCatalog(): SimRelease[] {
  const out: SimRelease[] = [];
  const minGenFor = (major: number) => CHIP_STEPS.find(([m]) => major >= m)?.[1] ?? 1;
  const add = (major: number, minor: number, patch: number) => {
    const version = `${major}.${minor}.${patch}`;
    const seed = major * 100 + minor * 10 + patch;
    const kind: SimRelease['kind'] = minor === 0 && patch === 0 ? 'major' : patch === 0 ? 'minor' : 'patch';
    const codename = CODENAMES[major];
    if (kind === 'major') {
      const a = MAJOR_FEATURES[(major * 3) % MAJOR_FEATURES.length];
      const b = MAJOR_FEATURES[(major * 3 + 1) % MAJOR_FEATURES.length];
      const c = MAJOR_FEATURES[(major * 3 + 2) % MAJOR_FEATURES.length];
      const minGen = minGenFor(major);
      out.push({
        version, kind, codename, minGen,
        title: `Aurora OS ${major} „${codename}“`,
        sizeGB: round1(3 + major * 0.55 + noise(seed) * 1.5),
        highlights: [
          { icon: a[0], text: a[1] },
          { icon: b[0], text: b[1] },
          { icon: c[0], text: c[1] },
          minGen > 1 && minGenFor(major - 1) < minGen
            ? { icon: '💻', text: `Benötigt jetzt mindestens einen ${DEVICES.find((d) => d.gen === minGen)?.chip ?? 'neueren'}-Chip` }
            : { icon: '🚀', text: 'Insgesamt flüssiger und schneller als die Vorversion' },
        ],
      });
    } else if (kind === 'minor') {
      const a = MINOR_FEATURES[seed % MINOR_FEATURES.length];
      const b = MINOR_FEATURES[(seed + 3) % MINOR_FEATURES.length];
      out.push({
        version, kind, codename, minGen: minGenFor(major),
        title: `Funktionsupdate ${version}`,
        sizeGB: round1(0.9 + major * 0.08 + noise(seed) * 1.2),
        highlights: [{ icon: a[0], text: a[1] }, { icon: b[0], text: b[1] }, { icon: '🐞', text: PATCH_FIXES[seed % PATCH_FIXES.length] }],
      });
    } else {
      out.push({
        version, kind, codename, minGen: minGenFor(major),
        title: `Fehlerbehebung ${version}`,
        sizeGB: round1(0.15 + noise(seed) * 0.45),
        highlights: [
          { icon: '🐞', text: PATCH_FIXES[seed % PATCH_FIXES.length] },
          { icon: '🛡️', text: PATCH_FIXES[(seed + 2) % PATCH_FIXES.length] },
        ],
      });
    }
  };
  // the 2.x line belongs to the real Aurora OS versions – the simulation starts at 3.0.0
  for (let m = 3; m <= 20; m++) {
    add(m, 0, 0);
    add(m, 0, 1);
    add(m, 1, 0);
    add(m, 1, 1);
  }
  return out;
}

export const SIM_RELEASES = buildCatalog();
export const LAST_SIM_VERSION = SIM_RELEASES[SIM_RELEASES.length - 1].version;

/* ------------------------------------------------------------------ device state */

interface DeviceState {
  enabled: boolean;
  deviceId: string;
  /** index into SIM_RELEASES of the installed version, -1 = only the real build */
  installed: number;
  /** when the next simulated update may appear */
  nextAt: number;
  systemGB: number;
  appsGB: number;
  /** leftovers of earlier updates, removable with "Speicher freigeben" */
  leftoversGB: number;
  upgrades: { from: string; to: string; at: number }[];
  set: (p: Partial<DeviceState>) => void;
}

const START = { deviceId: 'pad-32', installed: -1, systemGB: 11, appsGB: 7.5, leftoversGB: 0.8 };

export const useDevice = create<DeviceState>()(
  persist(
    (set) => ({
      enabled: true,
      ...START,
      nextAt: 0,
      upgrades: [],
      set: (p) => set(p),
    }),
    {
      name: 'aurora.device',
      storage: createJSONStorage(() => window.localStorage),
      // v1: the catalog no longer contains 2.2.0 and 2.2.1 – shift the installed index
      version: 1,
      migrate: (old, v) => {
        const s = old as Partial<DeviceState>;
        if (v < 1 && typeof s.installed === 'number') s.installed = Math.max(-1, s.installed - 2);
        return s as DeviceState;
      },
      partialize: ({ set: _s, ...rest }) => rest,
    },
  ),
);

export const currentDevice = () => deviceById(useDevice.getState().deviceId);
export const installedSim = (): SimRelease | null => {
  const i = useDevice.getState().installed;
  return i >= 0 ? SIM_RELEASES[i] ?? null : null;
};
export const nextSim = (): SimRelease | null => SIM_RELEASES[useDevice.getState().installed + 1] ?? null;

/** Disk figures in bytes; `userBytes` are the real documents of the Finder. */
export function diskFigures(s: Pick<DeviceState, 'deviceId' | 'systemGB' | 'appsGB' | 'leftoversGB'>, userBytes = 0) {
  const capacity = deviceById(s.deviceId).storageGB * GB;
  const system = s.systemGB * GB;
  const apps = s.appsGB * GB;
  const leftovers = s.leftoversGB * GB;
  const used = system + apps + leftovers + userBytes;
  return { capacity, system, apps, leftovers, user: userBytes, used, free: Math.max(0, capacity - used), systemTotal: system + apps + leftovers };
}

/** React hook: capacity and system usage of the virtual disk. */
export function useDisk() {
  const deviceId = useDevice((d) => d.deviceId);
  const systemGB = useDevice((d) => d.systemGB);
  const appsGB = useDevice((d) => d.appsGB);
  const leftoversGB = useDevice((d) => d.leftoversGB);
  return diskFigures({ deviceId, systemGB, appsGB, leftoversGB });
}

/** What blocks installing `r` right now (needs 120 % of its size free: download + unpacking). */
export function installBlocker(r: SimRelease, userBytes: number): null | { reason: 'chip'; needGen: number } | { reason: 'storage'; needGB: number; freeGB: number; freeable: number } {
  const st = useDevice.getState();
  const dev = deviceById(st.deviceId);
  if (dev.gen < r.minGen) return { reason: 'chip', needGen: r.minGen };
  const { free } = diskFigures(st, userBytes);
  const need = r.sizeGB * 1.2;
  if (free / GB < need) return { reason: 'storage', needGB: round1(need), freeGB: round1(free / GB), freeable: round1(st.leftoversGB) };
  return null;
}

/** Apply an installed update to the virtual disk. */
export function applySimInstall(index: number) {
  const st = useDevice.getState();
  const r = SIM_RELEASES[index];
  st.set({
    installed: index,
    systemGB: round1(st.systemGB + r.sizeGB * 0.55),
    appsGB: round1(st.appsGB + (r.kind === 'major' ? 1.2 : 0.25)),
    leftoversGB: round1(st.leftoversGB + r.sizeGB * 0.3),
  });
}

/** Remove leftovers of earlier updates; returns the freed gigabytes. */
export function freeUpSpace() {
  const st = useDevice.getState();
  const freed = st.leftoversGB;
  st.set({ leftoversGB: 0 });
  return round1(freed);
}

/** Switch to a newer virtual device (keeps everything, leftovers are not migrated). */
export function upgradeDevice(id: string) {
  const st = useDevice.getState();
  if (id === st.deviceId) return;
  st.set({ deviceId: id, leftoversGB: 0, upgrades: [...st.upgrades, { from: st.deviceId, to: id, at: Date.now() }] });
}

export function resetSimulation() {
  useDevice.getState().set({ ...START, nextAt: 0, upgrades: [] });
}
