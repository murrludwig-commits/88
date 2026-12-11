import { create } from 'zustand';
import type { AppId } from '../os/types';
import { uid } from '../os/utils';

/** Transient activities shown in the Dynamic Island, driven by real OS events. */
export type IslandActivity =
  | { id: string; kind: 'launch'; appId: AppId; label: string }
  | { id: string; kind: 'close'; appId: AppId; label: string }
  | { id: string; kind: 'notification'; title: string; body: string; appId?: AppId; icon?: string }
  | { id: string; kind: 'system'; icon: string; title: string; body?: string; progress?: boolean }
  | { id: string; kind: 'game'; icon: string; title: string; body?: string; appId?: AppId };

type NewActivity = IslandActivity extends infer T ? (T extends IslandActivity ? Omit<T, 'id'> : never) : never;

export interface GameLive {
  level: number;
  coins: number;
  totalCoins: number;
  score: number;
  lives: number;
  paused: boolean;
}

interface IslandState {
  current: IslandActivity | null;
  queue: IslandActivity[];
  /** 'compact' (live activity pill) | 'expanded' (click) | 'detail' (double-click) */
  mode: 'compact' | 'expanded' | 'detail';
  game: GameLive | null;
  push: (a: NewActivity) => void;
  next: () => void;
  setMode: (m: IslandState['mode']) => void;
  setGame: (g: GameLive | null) => void;
}

const DURATION: Record<IslandActivity['kind'], number> = {
  launch: 1500,
  close: 1100,
  notification: 4200,
  system: 2200,
  game: 2600,
};

let timer: number | undefined;

export const useIsland = create<IslandState>()((set, get) => ({
  current: null,
  queue: [],
  mode: 'compact',
  game: null,
  push: (a) => {
    const act = { ...a, id: uid('i') } as IslandActivity;
    const { current, queue } = get();
    if (!current) {
      set({ current: act });
      clearTimeout(timer);
      timer = window.setTimeout(() => get().next(), DURATION[act.kind]);
    } else {
      // Launch/close events replace each other instead of piling up
      const filtered = act.kind === 'launch' || act.kind === 'close' ? queue.filter((q) => q.kind !== 'launch' && q.kind !== 'close') : queue;
      set({ queue: [...filtered, act].slice(-6) });
    }
  },
  next: () => {
    const [head, ...rest] = get().queue;
    clearTimeout(timer);
    set({ current: head ?? null, queue: rest });
    if (head) timer = window.setTimeout(() => get().next(), DURATION[head.kind]);
  },
  setMode: (mode) => set({ mode }),
  setGame: (game) => set({ game }),
}));

export const islandPush = (a: NewActivity) => useIsland.getState().push(a);
