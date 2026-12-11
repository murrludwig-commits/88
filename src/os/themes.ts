export type Unlock =
  | { type: 'free' }
  | { type: 'level'; level: number }
  | { type: 'achievement'; id: string }
  | { type: 'coins'; amount: number };

export interface Wallpaper {
  id: string;
  name: string;
  /** CSS background value. For the dynamic wallpaper this is a function of the hour. */
  css: string | ((hour: number) => string);
  /** Whether the wallpaper is dark (affects desktop icon label color). */
  dark: boolean;
  unlock: Unlock;
  animated?: boolean;
}

const dynamicByHour = (h: number) => {
  if (h >= 5 && h < 9)
    return 'radial-gradient(120% 90% at 20% 100%, #ffb38a 0%, transparent 55%), radial-gradient(90% 80% at 90% 10%, #8fb8ff 0%, transparent 60%), linear-gradient(160deg, #3d4f8c 0%, #c77d9a 55%, #ffcf9c 100%)';
  if (h >= 9 && h < 17)
    return 'radial-gradient(100% 80% at 80% 0%, #bfe3ff 0%, transparent 60%), radial-gradient(90% 70% at 0% 100%, #6fa8ff 0%, transparent 60%), linear-gradient(165deg, #2f6fe0 0%, #59a3f5 50%, #a7d8ff 100%)';
  if (h >= 17 && h < 21)
    return 'radial-gradient(110% 80% at 50% 110%, #ff7a59 0%, transparent 55%), radial-gradient(80% 60% at 10% 0%, #6b3fa0 0%, transparent 60%), linear-gradient(170deg, #2a1f5c 0%, #8a3c86 55%, #f08a5d 100%)';
  return 'radial-gradient(90% 70% at 70% 10%, #3b3f9e 0%, transparent 60%), radial-gradient(100% 80% at 0% 100%, #0f5e6e 0%, transparent 60%), linear-gradient(170deg, #070a1c 0%, #12173a 55%, #0b2633 100%)';
};

export const WALLPAPERS: Wallpaper[] = [
  { id: 'dynamic', name: 'Dynamisch (Tageszeit)', css: dynamicByHour, dark: true, unlock: { type: 'free' }, animated: true },
  {
    id: 'aurora',
    name: 'Aurora',
    css: 'radial-gradient(80% 60% at 20% 20%, #3fd6c6 0%, transparent 60%), radial-gradient(70% 60% at 80% 30%, #7a5cff 0%, transparent 60%), radial-gradient(90% 70% at 50% 100%, #1b2a6b 0%, transparent 70%), linear-gradient(180deg, #050816 0%, #0d1236 100%)',
    dark: true,
    unlock: { type: 'free' },
    animated: true,
  },
  {
    id: 'sonoma',
    name: 'Hügel',
    css: 'radial-gradient(120% 60% at 30% 110%, #2d8a5f 0%, transparent 60%), radial-gradient(120% 50% at 80% 105%, #1f6f6a 0%, transparent 60%), radial-gradient(80% 60% at 70% 10%, #ffd9a8 0%, transparent 60%), linear-gradient(180deg, #f6b48b 0%, #e9858e 45%, #7a5a9c 100%)',
    dark: false,
    unlock: { type: 'free' },
  },
  {
    id: 'graphite',
    name: 'Anthrazit',
    css: 'radial-gradient(70% 60% at 30% 20%, #3a3d46 0%, transparent 60%), radial-gradient(60% 60% at 80% 80%, #2a2c33 0%, transparent 60%), linear-gradient(160deg, #1b1c21 0%, #101114 100%)',
    dark: true,
    unlock: { type: 'free' },
  },
  {
    id: 'ocean',
    name: 'Ozean',
    css: 'radial-gradient(90% 70% at 80% 0%, #8ee3ff 0%, transparent 55%), radial-gradient(100% 80% at 0% 100%, #0047ab 0%, transparent 60%), linear-gradient(160deg, #0a3d91 0%, #1d7fd1 55%, #5ad0e6 100%)',
    dark: true,
    unlock: { type: 'free' },
  },
  {
    id: 'blossom',
    name: 'Blüte',
    css: 'radial-gradient(80% 70% at 10% 10%, #ffd1e8 0%, transparent 60%), radial-gradient(80% 70% at 90% 90%, #c7b8ff 0%, transparent 60%), linear-gradient(140deg, #ffe7f0 0%, #f2d7ff 50%, #d7e3ff 100%)',
    dark: false,
    unlock: { type: 'free' },
  },
  // ---- Unlockable through Desktop Quest ----
  {
    id: 'pixel-dusk',
    name: 'Pixel-Dämmerung',
    css: 'linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px) 0 0/24px 24px, linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px) 0 0/24px 24px, radial-gradient(60% 40% at 50% 100%, #ff6b9a 0%, transparent 70%), linear-gradient(180deg, #120b2e 0%, #3b1a5a 60%, #ff7b6b 100%)',
    dark: true,
    unlock: { type: 'level', level: 1 },
  },
  {
    id: 'datastream',
    name: 'Datenstrom',
    css: 'repeating-linear-gradient(90deg, rgba(80,255,200,.08) 0 2px, transparent 2px 38px), radial-gradient(80% 60% at 50% 0%, #0fd3a0 0%, transparent 60%), linear-gradient(180deg, #021a17 0%, #032b33 60%, #04131c 100%)',
    dark: true,
    unlock: { type: 'level', level: 2 },
  },
  {
    id: 'circuit',
    name: 'Platine',
    css: 'linear-gradient(90deg, transparent 47%, rgba(0,200,255,.18) 47% 53%, transparent 53%) 0 0/60px 60px, linear-gradient(transparent 47%, rgba(0,200,255,.12) 47% 53%, transparent 53%) 0 0/60px 60px, radial-gradient(70% 60% at 30% 30%, #0b4a7a 0%, transparent 60%), linear-gradient(160deg, #04111f 0%, #082642 100%)',
    dark: true,
    unlock: { type: 'achievement', id: 'bug_squasher' },
  },
  {
    id: 'cache',
    name: 'Cache-Höhlen',
    css: 'radial-gradient(40% 30% at 20% 80%, #ffb547 0%, transparent 70%), radial-gradient(40% 30% at 80% 70%, #ff5f6d 0%, transparent 70%), linear-gradient(180deg, #1a0f0a 0%, #3a1d12 60%, #120806 100%)',
    dark: true,
    unlock: { type: 'level', level: 4 },
  },
  {
    id: 'kernel',
    name: 'Kernel-Aurora',
    css: 'conic-gradient(from 200deg at 50% 60%, #ff4d8d, #7a5cff, #3fd6c6, #ffd166, #ff4d8d)',
    dark: true,
    unlock: { type: 'achievement', id: 'kernel_master' },
    animated: true,
  },
  {
    id: 'golden',
    name: 'Goldrausch',
    css: 'radial-gradient(70% 60% at 50% 30%, #ffe08a 0%, transparent 60%), radial-gradient(90% 70% at 50% 100%, #8a5a00 0%, transparent 70%), linear-gradient(180deg, #2b1d00 0%, #6b4500 100%)',
    dark: true,
    unlock: { type: 'achievement', id: 'treasure_hunter' },
  },
];

export const wallpaperCss = (w: Wallpaper, hour = new Date().getHours()) =>
  typeof w.css === 'function' ? w.css(hour) : w.css;

export const ACCENTS = [
  { id: 'blue', name: 'Blau', color: '#0a84ff' },
  { id: 'purple', name: 'Lila', color: '#a259ff' },
  { id: 'pink', name: 'Pink', color: '#ff375f' },
  { id: 'orange', name: 'Orange', color: '#ff9f0a' },
  { id: 'green', name: 'Grün', color: '#30d158' },
  { id: 'teal', name: 'Türkis', color: '#40c8e0' },
  { id: 'graphite', name: 'Graphit', color: '#8e8e93' },
] as const;

export interface DockTheme {
  id: string;
  name: string;
  /** background + border for light & dark */
  style: { background: string; border: string; shadow?: string };
  unlock: Unlock;
}

export const DOCK_THEMES: DockTheme[] = [
  { id: 'glass', name: 'Glas', style: { background: 'var(--dock-bg)', border: 'var(--dock-border)' }, unlock: { type: 'free' } },
  {
    id: 'graphite',
    name: 'Graphit',
    style: { background: 'rgba(28,28,32,.72)', border: 'rgba(255,255,255,.12)' },
    unlock: { type: 'coins', amount: 25 },
  },
  {
    id: 'gold',
    name: 'Gold',
    style: {
      background: 'linear-gradient(180deg, rgba(255,220,140,.55), rgba(190,140,40,.55))',
      border: 'rgba(255,230,160,.7)',
      shadow: '0 10px 40px rgba(190,140,40,.35)',
    },
    unlock: { type: 'coins', amount: 75 },
  },
  {
    id: 'neon',
    name: 'Neon',
    style: {
      background: 'linear-gradient(90deg, rgba(255,0,170,.28), rgba(0,200,255,.28))',
      border: 'rgba(120,220,255,.75)',
      shadow: '0 0 30px rgba(0,200,255,.45), 0 0 60px rgba(255,0,170,.25)',
    },
    unlock: { type: 'coins', amount: 150 },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    style: {
      background: 'linear-gradient(90deg, rgba(63,214,198,.35), rgba(122,92,255,.35), rgba(255,77,141,.35))',
      border: 'rgba(255,255,255,.45)',
      shadow: '0 10px 40px rgba(122,92,255,.35)',
    },
    unlock: { type: 'achievement', id: 'kernel_master' },
  },
];
