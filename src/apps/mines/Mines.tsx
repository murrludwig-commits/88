import { useEffect, useRef, useState } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { islandPush } from '../../stores/island';
import { useNow } from '../../os/hooks';

const LEVELS = { Anfänger: [9, 9, 10], Fortgeschritten: [12, 12, 24], Profi: [14, 18, 45] } as const;
type Level = keyof typeof LEVELS;
interface Cell {
  mine: boolean;
  open: boolean;
  flag: boolean;
  n: number;
}

const NUM_COLORS = ['', '#0a84ff', '#30a14e', '#ff453a', '#5e5ce6', '#a2541e', '#0aa3a3', '#333', '#888'];

export default function Mines(_: WindowProps) {
  const [level, setLevel] = useState<Level>('Anfänger');
  const [rows, cols, count] = LEVELS[level];
  const [cells, setCells] = useState<Cell[]>(() => blank(rows * cols));
  const [state, setState] = useState<'ready' | 'play' | 'won' | 'lost'>('ready');
  const [flagMode, setFlagMode] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const now = useNow(1000);
  const press = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);

  function blank(n: number): Cell[] {
    return Array.from({ length: n }, () => ({ mine: false, open: false, flag: false, n: 0 }));
  }
  const neighbours = (i: number) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && r + dr >= 0 && r + dr < rows && c + dc >= 0 && c + dc < cols) out.push((r + dr) * cols + c + dc);
    return out;
  };
  const reset = (l = level) => {
    const [r, c] = LEVELS[l];
    setLevel(l);
    setCells(blank(r * c));
    setState('ready');
    setEnd(0);
  };
  useEffect(() => reset(level), [level]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The first tap is always safe: mines are placed afterwards, never on or next to it. */
  const plant = (first: number) => {
    const safe = new Set([first, ...neighbours(first)]);
    const spots = cells.map((_, i) => i).filter((i) => !safe.has(i)).sort(() => Math.random() - 0.5).slice(0, count);
    const next = blank(rows * cols);
    spots.forEach((i) => (next[i].mine = true));
    next.forEach((c, i) => (c.n = neighbours(i).filter((j) => next[j].mine).length));
    return next;
  };

  const reveal = (i: number) => {
    if (state === 'won' || state === 'lost') return;
    let board = cells;
    if (state === 'ready') {
      board = plant(i);
      setStart(Date.now());
      setState('play');
    }
    const next = board.map((c) => ({ ...c }));
    if (next[i].flag || next[i].open) return;
    if (next[i].mine) {
      next.forEach((c) => c.mine && (c.open = true));
      setCells(next);
      setState('lost');
      setEnd(Date.now());
      navigator.vibrate?.(200);
      return;
    }
    // flood fill empty areas
    const stack = [i];
    while (stack.length) {
      const j = stack.pop()!;
      if (next[j].open || next[j].flag) continue;
      next[j].open = true;
      if (next[j].n === 0) stack.push(...neighbours(j));
    }
    setCells(next);
    if (next.every((c) => c.mine || c.open)) {
      setState('won');
      setEnd(Date.now());
      islandPush({ kind: 'game', icon: '💣', title: 'Minenfeld geräumt!', body: `${level} in ${Math.round((Date.now() - start) / 1000)} s`, appId: 'mines' });
    }
  };
  const toggleFlag = (i: number) => {
    if (cells[i].open || state === 'won' || state === 'lost') return;
    setCells(cells.map((c, j) => (j === i ? { ...c, flag: !c.flag } : c)));
  };

  const flags = cells.filter((c) => c.flag).length;
  const secs = state === 'ready' ? 0 : Math.floor(((end || now.getTime()) - start) / 1000);
  return (
    <div className="flex h-full flex-col items-center gap-3 overflow-auto p-3">
      <div className="flex w-full max-w-[560px] flex-wrap items-center gap-2">
        <select className="input !h-9 w-auto" aria-label="Schwierigkeit" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
          {Object.keys(LEVELS).map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <span className="text-[14px] tabular-nums">💣 {count - flags}</span>
        <span className="text-[14px] tabular-nums">⏱ {secs}</span>
        <button className={`btn ml-auto ${flagMode ? '!bg-[#ff9f0a] !text-white' : ''}`} aria-pressed={flagMode} onClick={() => setFlagMode(!flagMode)}>
          <Flag size={14} /> Flaggen
        </button>
        <button className="icon-btn" aria-label="Neues Spiel" onClick={() => reset()}>
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="grid w-full max-w-[560px] gap-[3px]" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} data-testid="mines-grid">
        {cells.map((c, i) => (
          <button
            key={i}
            aria-label={c.open ? (c.mine ? 'Mine' : c.n ? String(c.n) : 'leer') : c.flag ? 'Flagge' : 'verdeckt'}
            className="flex aspect-square items-center justify-center rounded-[5px] text-[min(4vw,20px)] font-bold"
            style={{ background: c.open ? (c.mine ? '#ff453a' : 'var(--input-bg)') : 'linear-gradient(180deg, #8fb4ff, #5b8ef5)', color: NUM_COLORS[c.n] }}
            onPointerDown={() => {
              longPressed.current = false;
              press.current = window.setTimeout(() => ((longPressed.current = true), toggleFlag(i), navigator.vibrate?.(10)), 400);
            }}
            onPointerUp={() => clearTimeout(press.current)}
            onPointerLeave={() => clearTimeout(press.current)}
            onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), !longPressed.current && toggleFlag(i))}
            onClick={() => (longPressed.current ? null : flagMode ? toggleFlag(i) : reveal(i))}
          >
            {c.open ? (c.mine ? '💣' : c.n || '') : c.flag ? '🚩' : ''}
          </button>
        ))}
      </div>
      {state === 'won' && <div className="rounded-full bg-[#30d158] px-4 py-1.5 text-[14px] font-semibold text-white">Gewonnen! 🎉</div>}
      {state === 'lost' && <div className="rounded-full bg-[#ff453a] px-4 py-1.5 text-[14px] font-semibold text-white">Mine getroffen – nochmal?</div>}
      <div className="muted text-[11px]">Tippen deckt auf · lange drücken oder „Flaggen“ setzt eine Flagge</div>
    </div>
  );
}
