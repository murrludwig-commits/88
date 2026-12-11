import { userLocalStorage } from '../../os/accounts';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { motion } from 'framer-motion';
import { RotateCcw, Undo2 } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { islandPush } from '../../stores/island';

type Board = number[]; // 16 cells
type Dir = 'left' | 'right' | 'up' | 'down';

const addTile = (b: Board) => {
  const empty = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (!empty.length) return b;
  const n = [...b];
  n[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
  return n;
};
const fresh = () => addTile(addTile(Array(16).fill(0)));

/** Slide one line to the left, merging equal neighbours once. */
function slideLine(line: number[]) {
  const vals = line.filter(Boolean);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < vals.length; i++) {
    if (vals[i] === vals[i + 1]) {
      out.push(vals[i] * 2);
      gained += vals[i] * 2;
      i++;
    } else out.push(vals[i]);
  }
  while (out.length < 4) out.push(0);
  return { out, gained };
}

export function move(b: Board, dir: Dir) {
  const idx = (r: number, c: number) => {
    if (dir === 'left') return r * 4 + c;
    if (dir === 'right') return r * 4 + (3 - c);
    if (dir === 'up') return c * 4 + r;
    return (3 - c) * 4 + r;
  };
  const n = [...b];
  let gained = 0;
  for (let r = 0; r < 4; r++) {
    const { out, gained: g } = slideLine([0, 1, 2, 3].map((c) => b[idx(r, c)]));
    out.forEach((v, c) => (n[idx(r, c)] = v));
    gained += g;
  }
  return { board: n, gained, moved: n.some((v, i) => v !== b[i]) };
}
const canMove = (b: Board) => (['left', 'right', 'up', 'down'] as Dir[]).some((d) => move(b, d).moved);

const COLORS: Record<number, [string, string]> = {
  2: ['#eee4da', '#776e65'], 4: ['#ede0c8', '#776e65'], 8: ['#f2b179', '#fff'], 16: ['#f59563', '#fff'], 32: ['#f67c5f', '#fff'], 64: ['#f65e3b', '#fff'],
  128: ['#edcf72', '#fff'], 256: ['#edcc61', '#fff'], 512: ['#edc850', '#fff'], 1024: ['#edc53f', '#fff'], 2048: ['#edc22e', '#fff'],
};

interface S {
  board: Board;
  score: number;
  best: number;
  prev: { board: Board; score: number } | null;
  won: boolean;
  set: (p: Partial<S>) => void;
}
const use2048 = create<S>()(
  persist((set) => ({ board: fresh(), score: 0, best: 0, prev: null, won: false, set: (p) => set(p) }), {
    name: 'aurora.2048',
    storage: createJSONStorage(() => userLocalStorage),
    partialize: ({ set: _s, ...rest }) => rest,
  }),
);

export default function G2048({ focused }: WindowProps) {
  const st = use2048();
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = (d: Dir) => {
    const s = use2048.getState();
    const r = move(s.board, d);
    if (!r.moved) return;
    const board = addTile(r.board);
    const score = s.score + r.gained;
    const won = !s.won && board.includes(2048);
    if (won) islandPush({ kind: 'game', icon: '🏆', title: '2048 erreicht!', body: `${score} Punkte`, appId: 'g2048' });
    s.set({ board, score, best: Math.max(s.best, score), prev: { board: s.board, score: s.score }, won: s.won || won });
  };

  useEffect(() => {
    if (!focused) return;
    const onKey = (e: KeyboardEvent) => {
      const d = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' } as Record<string, Dir>)[e.key];
      if (d) (e.preventDefault(), go(d));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focused]);

  const over = !canMove(st.board);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-4" style={{ background: '#faf8ef', color: '#776e65' }}>
      <div className="flex w-full max-w-[420px] items-center gap-2">
        <div className="text-[40px] font-black">2048</div>
        <div className="ml-auto flex gap-2">
          {[
            ['Punkte', st.score],
            ['Rekord', st.best],
          ].map(([l, v]) => (
            <div key={l} className="rounded-md bg-[#bbada0] px-3 py-1 text-center text-white">
              <div className="text-[10px] font-semibold uppercase opacity-80">{l}</div>
              <div className="text-[18px] font-bold tabular-nums" data-testid={l === 'Punkte' ? 'score-2048' : undefined}>
                {v}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div
        className="relative grid aspect-square w-full max-w-[420px] grid-cols-4 gap-2.5 rounded-xl bg-[#bbada0] p-2.5"
        style={{ touchAction: 'none' }}
        data-testid="board-2048"
        onPointerDown={(e) => (touch.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const t = touch.current;
          touch.current = null;
          if (!t) return;
          const dx = e.clientX - t.x;
          const dy = e.clientY - t.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        }}
      >
        {st.board.map((v, i) => {
          const [bg, fg] = COLORS[v] ?? ['#3c3a32', '#fff'];
          return (
            <div key={i} className="flex items-center justify-center rounded-md bg-[#cdc1b4]">
              {v > 0 && (
                <motion.div
                  key={`${i}-${v}`}
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                  className="flex size-full items-center justify-center rounded-md font-black"
                  style={{ background: bg, color: fg, fontSize: v >= 1000 ? 26 : v >= 100 ? 32 : 38 }}
                >
                  {v}
                </motion.div>
              )}
            </div>
          );
        })}
        {over && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-[#eee4da]/80">
            <div className="text-[30px] font-black">Keine Züge mehr</div>
            <button className="rounded-md bg-[#8f7a66] px-4 py-2 font-bold text-white" onClick={() => st.set({ board: fresh(), score: 0, prev: null, won: false })}>
              Neues Spiel
            </button>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <button className="rounded-md bg-[#8f7a66] px-4 py-2 font-bold text-white disabled:opacity-40" disabled={!st.prev} onClick={() => st.prev && st.set({ board: st.prev.board, score: st.prev.score, prev: null })}>
          <Undo2 size={14} className="mr-1 inline" /> Zurück
        </button>
        <button className="rounded-md bg-[#8f7a66] px-4 py-2 font-bold text-white" onClick={() => st.set({ board: fresh(), score: 0, prev: null, won: false })}>
          <RotateCcw size={14} className="mr-1 inline" /> Neu
        </button>
      </div>
      <div className="text-[12px] opacity-70">Wischen oder Pfeiltasten. Gleiche Zahlen verschmelzen.</div>
    </div>
  );
}
