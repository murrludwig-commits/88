import { userLocalStorage } from '../../os/accounts';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Pencil, Lightbulb, RotateCcw, Eraser } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { islandPush } from '../../stores/island';

type Grid = number[]; // 81 cells, 0 = empty

/* ---------- generator: random full solution, then remove cells while the puzzle stays unique ---------- */
const rowOf = (i: number) => Math.floor(i / 9);
const colOf = (i: number) => i % 9;
const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
const PEERS = Array.from({ length: 81 }, (_, i) => Array.from({ length: 81 }, (_, j) => j).filter((j) => j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))));
const shuffle = <T,>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const ok = (g: Grid, i: number, v: number) => PEERS[i].every((j) => g[j] !== v);

function solve(g: Grid, count = false, limit = 2): number {
  const i = g.indexOf(0);
  if (i < 0) return 1;
  let found = 0;
  for (const v of count ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (!ok(g, i, v)) continue;
    g[i] = v;
    found += solve(g, count, limit - found);
    if (found >= limit || (!count && found)) {
      if (!count) return found;
      g[i] = 0;
      return found;
    }
    g[i] = 0;
  }
  return found;
}

export function generate(clues: number): { puzzle: Grid; solution: Grid } {
  const solution = Array(81).fill(0);
  solve(solution);
  const puzzle = [...solution];
  for (const i of shuffle([...Array(81).keys()])) {
    if (puzzle.filter(Boolean).length <= clues) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (solve([...puzzle], true) !== 1) puzzle[i] = keep;
  }
  return { puzzle, solution };
}

const LEVELS = { leicht: 40, mittel: 32, schwer: 26 } as const;
type Level = keyof typeof LEVELS;

interface Game {
  level: Level;
  puzzle: Grid;
  solution: Grid;
  board: Grid;
  notes: number[][];
  mistakes: number;
  started: number;
  won: boolean;
}
const newGame = (level: Level): Game => {
  const { puzzle, solution } = generate(LEVELS[level]);
  return { level, puzzle, solution, board: [...puzzle], notes: Array.from({ length: 81 }, () => []), mistakes: 0, started: Date.now(), won: false };
};
const useSudoku = create<{ game: Game | null; set: (g: Game) => void }>()(
  persist((set) => ({ game: null, set: (game) => set({ game }) }), { name: 'aurora.sudoku', storage: createJSONStorage(() => userLocalStorage), partialize: ({ game }) => ({ game }) }),
);

export default function Sudoku(_: WindowProps) {
  const { game, set } = useSudoku();
  const [sel, setSel] = useState<number | null>(null);
  const [pencil, setPencil] = useState(false);
  useEffect(() => {
    if (!game) set(newGame('leicht'));
  }, [game, set]);

  const enter = (v: number) => {
    if (!game || sel === null || game.puzzle[sel] || game.won) return;
    if (pencil && v) {
      const notes = game.notes.map((n, i) => (i === sel ? (n.includes(v) ? n.filter((x) => x !== v) : [...n, v].sort()) : n));
      return set({ ...game, notes });
    }
    const board = game.board.map((x, i) => (i === sel ? v : x));
    const wrong = v !== 0 && v !== game.solution[sel];
    // a correct number clears that candidate from its peers
    const notes = game.notes.map((n, i) => (i === sel ? [] : v && !wrong && PEERS[sel].includes(i) ? n.filter((x) => x !== v) : n));
    const won = board.every((x, i) => x === game.solution[i]);
    set({ ...game, board, notes, mistakes: game.mistakes + (wrong ? 1 : 0), won });
    if (won) islandPush({ kind: 'game', icon: '🧩', title: 'Sudoku gelöst!', body: `${game.level} · ${Math.round((Date.now() - game.started) / 60000)} Min. · ${game.mistakes} Fehler`, appId: 'sudoku' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[1-9]$/.test(e.key)) enter(Number(e.key));
      if (e.key === 'Backspace' || e.key === '0') enter(0);
      if (sel !== null && e.key.startsWith('Arrow')) {
        const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
        setSel(Math.min(80, Math.max(0, sel + d)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const counts = useMemo(() => Array.from({ length: 10 }, (_, v) => game?.board.filter((x, i) => x === v && x === game.solution[i]).length ?? 0), [game]);
  if (!game) return <div className="muted flex h-full items-center justify-center">Erzeuge Rätsel …</div>;
  const selVal = sel !== null ? game.board[sel] : 0;

  return (
    <div className="flex h-full flex-col items-center gap-3 overflow-auto p-3">
      <div className="flex w-full max-w-[460px] items-center justify-between">
        <select className="input !h-9 w-auto" aria-label="Schwierigkeit" value={game.level} onChange={(e) => (set(newGame(e.target.value as Level)), setSel(null))}>
          {Object.keys(LEVELS).map((l) => (
            <option key={l} value={l}>
              {l[0].toUpperCase() + l.slice(1)}
            </option>
          ))}
        </select>
        <span className="muted text-[13px]">Fehler: {game.mistakes}</span>
        <button className="btn !h-9" onClick={() => (set(newGame(game.level)), setSel(null))}>
          <RotateCcw size={14} /> Neu
        </button>
      </div>
      <div className="grid aspect-square w-full max-w-[460px] grid-cols-9 overflow-hidden rounded-lg border-2 border-[var(--text)]" data-testid="sudoku-grid">
        {game.board.map((v, i) => {
          const given = !!game.puzzle[i];
          const wrong = v && v !== game.solution[i];
          const same = selVal && v === selVal;
          const related = sel !== null && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel));
          return (
            <button
              key={i}
              aria-label={`Feld ${rowOf(i) + 1}-${colOf(i) + 1}${v ? `: ${v}` : ''}`}
              onClick={() => setSel(i)}
              className="relative flex items-center justify-center text-[min(5vw,26px)]"
              style={{
                borderRight: colOf(i) % 3 === 2 && colOf(i) < 8 ? '2px solid var(--text)' : '1px solid var(--border)',
                borderBottom: rowOf(i) % 3 === 2 && rowOf(i) < 8 ? '2px solid var(--text)' : '1px solid var(--border)',
                background: sel === i ? 'color-mix(in srgb, var(--accent) 35%, transparent)' : same ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : related ? 'var(--input-bg)' : 'transparent',
                color: wrong ? '#ff453a' : given ? 'var(--text)' : 'var(--accent)',
                fontWeight: given ? 600 : 400,
              }}
            >
              {v ? (
                v
              ) : (
                <span className="grid size-full grid-cols-3 p-0.5 text-[min(2vw,10px)] leading-none text-[var(--text-secondary,#888)]">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span key={n} className="flex items-center justify-center">
                      {game.notes[i].includes(n) ? n : ''}
                    </span>
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {game.won && <div className="rounded-full bg-[#30d158] px-4 py-1.5 text-[14px] font-semibold text-white">Gelöst! 🎉</div>}
      <div className="flex w-full max-w-[460px] gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button key={n} disabled={counts[n] >= 9} className="flex h-14 flex-1 flex-col items-center justify-center rounded-xl bg-[var(--input-bg)] text-[24px] font-medium text-[var(--accent)] disabled:opacity-25" onClick={() => enter(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button className={`btn ${pencil ? '!bg-[var(--accent)] !text-white' : ''}`} aria-pressed={pencil} onClick={() => setPencil(!pencil)}>
          <Pencil size={14} /> Notizen
        </button>
        <button className="btn" onClick={() => enter(0)}>
          <Eraser size={14} /> Löschen
        </button>
        <button
          className="btn"
          onClick={() => {
            const empties = game.board.map((v, i) => (v !== game.solution[i] ? i : -1)).filter((i) => i >= 0);
            const i = sel !== null && empties.includes(sel) ? sel : empties[Math.floor(Math.random() * empties.length)];
            if (i === undefined) return;
            setSel(i);
            const board = game.board.map((x, j) => (j === i ? game.solution[i] : x));
            set({ ...game, board, won: board.every((x, j) => x === game.solution[j]) });
          }}
        >
          <Lightbulb size={14} /> Tipp
        </button>
      </div>
    </div>
  );
}
