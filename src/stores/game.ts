import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage, STORAGE_KEYS } from '../os/storage';
import { ACHIEVEMENTS, LEVEL_COUNT } from '../apps/quest/data';
import { notify } from './notifications';
import { DOCK_THEMES, WALLPAPERS, type Unlock } from '../os/themes';

export interface LevelRecord {
  completed: boolean;
  best: number;
  stars: number;
  bestTime: number; // seconds
}

export interface SavedRun {
  level: number;
  checkpoint: { x: number; y: number } | null;
  score: number;
  collected: string[];
  defeated: string[];
  lives: number;
  time: number;
  deaths: number;
}

export interface GameStats {
  coinsTotal: number;
  jumps: number;
  deaths: number;
  enemies: number;
  playTimeMs: number;
  levelsCompleted: number;
  sessions: number;
}

export interface LevelResult {
  level: number;
  score: number;
  coins: number;
  totalCoins: number;
  deaths: number;
  time: number;
  par: number;
}

interface GameState {
  unlockedLevel: number;
  levels: Record<number, LevelRecord>;
  stats: GameStats;
  achievements: Record<string, number>;
  savedRun: SavedRun | null;
  addStats: (patch: Partial<GameStats>) => void;
  completeLevel: (r: LevelResult) => { stars: number; newBest: boolean };
  saveRun: (run: SavedRun | null) => void;
  resetProgress: () => void;
}

const emptyStats: GameStats = { coinsTotal: 0, jumps: 0, deaths: 0, enemies: 0, playTimeMs: 0, levelsCompleted: 0, sessions: 0 };

export const highscore = (levels: Record<number, LevelRecord>) => Object.values(levels).reduce((a, l) => a + (l.best || 0), 0);

type UnlockCtx = Pick<GameState, 'levels' | 'stats' | 'achievements'>;

export function isUnlocked(u: Unlock, g: UnlockCtx = useGame.getState()) {
  switch (u.type) {
    case 'free':
      return true;
    case 'level':
      return !!g.levels[u.level]?.completed;
    case 'achievement':
      return !!g.achievements[u.id];
    case 'coins':
      return g.stats.coinsTotal >= u.amount;
  }
}

export function describeUnlock(u: Unlock) {
  switch (u.type) {
    case 'free':
      return 'Verfügbar';
    case 'level':
      return `Schließe Level ${u.level} in Desktop Quest ab`;
    case 'achievement':
      return `Erfolg „${ACHIEVEMENTS.find((a) => a.id === u.id)?.name ?? u.id}“`;
    case 'coins':
      return `Sammle ${u.amount} Münzen in Desktop Quest`;
  }
}

const unlockedContent = (g: UnlockCtx) => [
  ...WALLPAPERS.filter((w) => w.unlock.type !== 'free' && isUnlocked(w.unlock, g)).map((w) => `Hintergrund „${w.name}“`),
  ...DOCK_THEMES.filter((d) => d.unlock.type !== 'free' && isUnlocked(d.unlock, g)).map((d) => `Dock-Theme „${d.name}“`),
];

function evaluateAchievements(g: UnlockCtx, extra: Partial<Record<string, boolean>> = {}) {
  const s = g.stats;
  const completed = Object.values(g.levels).filter((l) => l.completed).length;
  const cond: Record<string, boolean> = {
    first_steps: !!g.levels[1]?.completed,
    coin_collector: s.coinsTotal >= 50,
    treasure_hunter: s.coinsTotal >= 200,
    bug_squasher: s.enemies >= 10,
    perfectionist: Object.values(g.levels).some((l) => l.stars >= 3),
    jumper: s.jumps >= 250,
    persistent: s.deaths >= 20,
    kernel_master: completed >= LEVEL_COUNT,
    ...extra,
  };
  const next = { ...g.achievements };
  const fresh: string[] = [];
  for (const [id, ok] of Object.entries(cond)) {
    if (ok && !next[id]) {
      next[id] = Date.now();
      fresh.push(id);
    }
  }
  return { achievements: next, fresh };
}

/** Applies a state change, then announces new achievements and unlocked OS content. */
function withUnlocks(get: () => GameState, set: (p: Partial<GameState>) => void, patch: Partial<GameState>, extra?: Partial<Record<string, boolean>>) {
  const before = get();
  const beforeContent = new Set(unlockedContent(before));
  const merged = { ...before, ...patch };
  const { achievements, fresh } = evaluateAchievements(merged, extra);
  set({ ...patch, achievements });
  for (const id of fresh) {
    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
    notify({ title: `Erfolg freigeschaltet: ${a.name}`, body: a.description, appId: 'gamecenter', icon: a.icon });
  }
  for (const c of unlockedContent({ ...merged, achievements })) {
    if (!beforeContent.has(c)) notify({ title: 'Neuer Inhalt freigeschaltet', body: `${c} ist jetzt in den Einstellungen verfügbar.`, appId: 'settings', icon: '🎁' });
  }
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      unlockedLevel: 1,
      levels: {},
      stats: emptyStats,
      achievements: {},
      savedRun: null,
      addStats: (patch) => {
        const s = get().stats;
        const stats = { ...s };
        for (const [k, v] of Object.entries(patch) as [keyof GameStats, number][]) stats[k] = s[k] + v;
        withUnlocks(get, set, { stats });
      },
      completeLevel: (r) => {
        const prev = get().levels[r.level];
        const stars = 1 + (r.coins >= r.totalCoins ? 1 : 0) + (r.deaths === 0 ? 1 : 0);
        const newBest = !prev || r.score > prev.best;
        const rec: LevelRecord = {
          completed: true,
          best: Math.max(prev?.best ?? 0, r.score),
          stars: Math.max(prev?.stars ?? 0, stars),
          bestTime: prev?.bestTime ? Math.min(prev.bestTime, r.time) : r.time,
        };
        const stats = { ...get().stats, levelsCompleted: get().stats.levelsCompleted + 1 };
        withUnlocks(
          get,
          set,
          {
            levels: { ...get().levels, [r.level]: rec },
            unlockedLevel: Math.min(LEVEL_COUNT, Math.max(get().unlockedLevel, r.level + 1)),
            stats,
            savedRun: null,
          },
          { flawless: r.deaths === 0, speedy: r.time <= r.par },
        );
        return { stars, newBest };
      },
      saveRun: (savedRun) => set({ savedRun }),
      resetProgress: () => set({ unlockedLevel: 1, levels: {}, stats: emptyStats, achievements: {}, savedRun: null }),
    }),
    { name: STORAGE_KEYS.game, storage: idbStorage, version: 1 },
  ),
);
