import { userLocalStorage } from '../../os/accounts';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { motion } from 'framer-motion';
import { Check, Plus, Trash2, Flame } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { uid, toDateKey } from '../../os/utils';
import { dialogs } from '../../stores/ui';
import { islandPush } from '../../stores/island';

interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string;
  done: string[]; // date keys
}
const COLORS = ['#30d158', '#0a84ff', '#ff9f0a', '#ff375f', '#a259ff', '#40c8e0'];

const useHabits = create<{ habits: Habit[]; set: (fn: (h: Habit[]) => Habit[]) => void }>()(
  persist(
    (set) => ({
      habits: [
        { id: 'h1', name: 'Wasser trinken', emoji: '💧', color: COLORS[1], done: [] },
        { id: 'h2', name: '20 Min. lesen', emoji: '📖', color: COLORS[2], done: [] },
        { id: 'h3', name: 'Bewegung', emoji: '🏃', color: COLORS[0], done: [] },
      ],
      set: (fn) => set((s) => ({ habits: fn(s.habits) })),
    }),
    { name: 'aurora.habits', storage: createJSONStorage(() => userLocalStorage), partialize: ({ habits }) => ({ habits }) },
  ),
);

export function streakOf(done: string[]) {
  const days = new Set(done);
  const d = new Date();
  if (!days.has(toDateKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(toDateKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export default function Habits(_: WindowProps) {
  const { habits, set } = useHabits();
  const [draft, setDraft] = useState('');
  const today = toDateKey(new Date());
  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return { key: toDateKey(d), label: d.toLocaleDateString('de-DE', { weekday: 'narrow' }) };
      }),
    [],
  );
  const toggle = (h: Habit, day: string) => {
    const on = h.done.includes(day);
    set((all) => all.map((x) => (x.id === h.id ? { ...x, done: on ? x.done.filter((d) => d !== day) : [...x.done, day] } : x)));
    if (!on && day === today) {
      const s = streakOf([...h.done, day]);
      if (s > 0 && s % 7 === 0) islandPush({ kind: 'system', icon: '🔥', title: `${s} Tage „${h.name}“`, body: 'Starke Serie!' });
    }
  };
  const doneToday = habits.filter((h) => h.done.includes(today)).length;

  return (
    <div className="scroll h-full p-4">
      <div className="mb-4 flex items-center gap-4">
        <svg width="64" height="64" viewBox="0 0 36 36" aria-label={`${doneToday} von ${habits.length} heute erledigt`}>
          <circle cx="18" cy="18" r="15" fill="none" stroke="var(--border)" strokeWidth="4" />
          <motion.circle cx="18" cy="18" r="15" fill="none" stroke="#30d158" strokeWidth="4" strokeLinecap="round" style={{ rotate: -90, transformOrigin: '18px 18px' }} animate={{ pathLength: habits.length ? doneToday / habits.length : 0 }} />
        </svg>
        <div>
          <div className="text-[20px] font-bold">Heute</div>
          <div className="muted text-[13px]">
            {doneToday} von {habits.length} erledigt
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {habits.map((h) => {
          const streak = streakOf(h.done);
          return (
            <div key={h.id} className="card flex items-center gap-3 p-3">
              <button
                aria-label={`${h.name} heute ${h.done.includes(today) ? 'nicht erledigt' : 'erledigt'}`}
                className="flex size-12 shrink-0 items-center justify-center rounded-full text-[22px] transition"
                style={{ background: h.done.includes(today) ? h.color : 'var(--input-bg)' }}
                onClick={() => toggle(h, today)}
              >
                {h.done.includes(today) ? <Check size={22} color="#fff" strokeWidth={3} /> : h.emoji}
              </button>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{h.name}</div>
                <div className="muted flex items-center gap-1 text-[12px]">
                  <Flame size={12} className={streak ? 'text-[#ff9f0a]' : ''} /> {streak} {streak === 1 ? 'Tag' : 'Tage'} Serie
                </div>
              </div>
              <div className="flex gap-1">
                {week.map((d) => (
                  <button key={d.key} aria-label={`${h.name} am ${d.key}`} className="flex flex-col items-center gap-0.5" onClick={() => toggle(h, d.key)}>
                    <span className="muted text-[9px]">{d.label}</span>
                    <span className="size-6 rounded-md" style={{ background: h.done.includes(d.key) ? h.color : 'var(--input-bg)' }} />
                  </button>
                ))}
              </div>
              <button
                className="icon-btn"
                aria-label="Gewohnheit löschen"
                onClick={async () => (await dialogs.confirm(`„${h.name}“ löschen?`, { confirmLabel: 'Löschen', danger: true })) && set((all) => all.filter((x) => x.id !== h.id))}
              >
                <Trash2 size={15} />
              </button>
            </div>
          );
        })}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const name = draft.trim();
          if (!name) return;
          const emoji = [...name].find((ch) => /\p{Extended_Pictographic}/u.test(ch)) ?? '⭐️';
          set((all) => [...all, { id: uid('h'), name: name.replace(emoji, '').trim() || name, emoji, color: COLORS[all.length % COLORS.length], done: [] }]);
          setDraft('');
        }}
      >
        <input className="input flex-1" placeholder="Neue Gewohnheit, z. B. „🧘 Meditieren“" aria-label="Neue Gewohnheit" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="btn btn-primary" type="submit">
          <Plus size={14} /> Hinzufügen
        </button>
      </form>
    </div>
  );
}
