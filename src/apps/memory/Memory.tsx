import { userLocalStorage } from '../../os/accounts';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { RotateCcw } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { islandPush } from '../../stores/island';
import { useNow } from '../../os/hooks';

const EMOJI = ['🍎', '🚀', '🎸', '🐙', '🌈', '⚽️', '🦊', '🍩', '🎈', '🐢', '🌵', '🎲', '🦄', '🍉', '🔔', '🧩', '🐝', '🌙'];
const SIZES = { klein: 6, mittel: 8, groß: 12 } as const;
type Size = keyof typeof SIZES;

const deal = (pairs: number) => {
  const pick = [...EMOJI].sort(() => Math.random() - 0.5).slice(0, pairs);
  return [...pick, ...pick].map((e, i) => ({ id: i, e })).sort(() => Math.random() - 0.5);
};
const useBest = create<{ best: Record<string, number>; set: (k: string, v: number) => void }>()(
  persist((set) => ({ best: {}, set: (k, v) => set((s) => ({ best: { ...s.best, [k]: v } })) }), { name: 'aurora.memory', storage: createJSONStorage(() => userLocalStorage), partialize: ({ best }) => ({ best }) }),
);

export default function Memory(_: WindowProps) {
  const [size, setSize] = useState<Size>('mittel');
  const [cards, setCards] = useState(() => deal(SIZES.mittel));
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);
  const best = useBest();
  const now = useNow(1000);

  const restart = (s = size) => {
    setSize(s);
    setCards(deal(SIZES[s]));
    setOpen([]);
    setFound(new Set());
    setMoves(0);
    setStart(null);
    setEnd(null);
  };

  const flip = (idx: number) => {
    if (open.length === 2 || open.includes(idx) || found.has(cards[idx].e)) return;
    if (!start) setStart(Date.now());
    const next = [...open, idx];
    setOpen(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = next.map((i) => cards[i].e);
      setTimeout(() => {
        if (a === b) setFound((f) => new Set(f).add(a));
        setOpen([]);
      }, a === b ? 350 : 850);
    }
  };

  useEffect(() => {
    if (found.size && found.size === SIZES[size] && !end) {
      setEnd(Date.now());
      const prev = best.best[size];
      if (!prev || moves < prev) best.set(size, moves);
      islandPush({ kind: 'game', icon: '🧠', title: 'Memory geschafft!', body: `${moves} Züge${!prev || moves < prev ? ' – neuer Rekord' : ''}`, appId: 'memory' });
    }
  }, [found]); // eslint-disable-line react-hooks/exhaustive-deps

  const secs = start ? Math.floor(((end ?? now.getTime()) - start) / 1000) : 0;
  const cols = SIZES[size] === 12 ? 6 : 4;
  return (
    <div className="flex h-full flex-col items-center gap-3 overflow-auto p-4">
      <div className="flex w-full max-w-[520px] items-center gap-2">
        <div className="segmented">
          {(Object.keys(SIZES) as Size[]).map((s) => (
            <button key={s} className={size === s ? 'on' : ''} onClick={() => restart(s)}>
              {s[0].toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <span className="muted ml-auto text-[13px] tabular-nums">
          {moves} Züge · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
          {best.best[size] ? ` · Rekord ${best.best[size]}` : ''}
        </span>
        <button className="icon-btn" aria-label="Neu mischen" onClick={() => restart()}>
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="grid w-full max-w-[520px] gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, perspective: 800 }} data-testid="memory-grid">
        {cards.map((c, i) => {
          const shown = open.includes(i) || found.has(c.e);
          return (
            <button key={c.id} aria-label={shown ? c.e : 'Verdeckte Karte'} className="relative aspect-square" onClick={() => flip(i)}>
              <motion.div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }} animate={{ rotateY: shown ? 180 : 0 }} transition={{ duration: 0.35 }}>
                <div className="absolute inset-0 rounded-xl shadow-md" style={{ backfaceVisibility: 'hidden', background: 'linear-gradient(135deg, var(--accent), #a259ff)' }} />
                <div
                  className="absolute inset-0 flex items-center justify-center rounded-xl text-[min(9vw,44px)] shadow-md"
                  style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', background: found.has(c.e) ? 'color-mix(in srgb, #30d158 25%, var(--window-bg))' : 'var(--window-bg)', border: '1px solid var(--border)' }}
                >
                  {c.e}
                </div>
              </motion.div>
            </button>
          );
        })}
      </div>
      {end && <div className="rounded-full bg-[#30d158] px-4 py-1.5 text-[14px] font-semibold text-white">Alle Paare gefunden! 🎉</div>}
    </div>
  );
}
