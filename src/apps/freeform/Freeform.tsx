import { userLocalStorage } from '../../os/accounts';
import { useRef, useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Plus, Trash2, Type, StickyNote, ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { uid } from '../../os/utils';

interface Card {
  id: string;
  kind: 'note' | 'text';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
}
const COLORS = ['#ffe58a', '#ffc2d1', '#b9f2c9', '#bde0ff', '#e0c8ff', '#ffd7a8'];

const useBoard = create<{ cards: Card[]; set: (fn: (c: Card[]) => Card[]) => void }>()(
  persist(
    (set) => ({
      cards: [
        { id: 'c1', kind: 'text', x: 60, y: 40, w: 360, h: 60, text: 'Ideen für das Schulturnier', color: 'transparent' },
        { id: 'c2', kind: 'note', x: 60, y: 120, w: 190, h: 150, text: 'Signalpult-Teams eintragen', color: COLORS[0] },
        { id: 'c3', kind: 'note', x: 280, y: 140, w: 190, h: 150, text: 'Beamer + Lautsprecher testen', color: COLORS[3] },
        { id: 'c4', kind: 'note', x: 500, y: 110, w: 190, h: 150, text: 'Urkunden drucken 🏆', color: COLORS[2] },
      ],
      set: (fn) => set((s) => ({ cards: fn(s.cards) })),
    }),
    { name: 'aurora.freeform', storage: createJSONStorage(() => userLocalStorage), partialize: ({ cards }) => ({ cards }) },
  ),
);

/** Freeform: an endless board with sticky notes and text – drag with a finger, pan the board, zoom. */
export default function Freeform(_: WindowProps) {
  const { cards, set } = useBoard();
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const boardRef = useRef<HTMLDivElement>(null);
  const [color, setColor] = useState(COLORS[0]);

  const add = (kind: Card['kind']) => {
    const r = boardRef.current!.getBoundingClientRect();
    const c: Card = { id: uid('ff'), kind, x: (r.width / 2 - view.x) / view.z - 95, y: (r.height / 2 - view.y) / view.z - 70, w: kind === 'note' ? 190 : 300, h: kind === 'note' ? 150 : 50, text: '', color: kind === 'note' ? color : 'transparent' };
    set((all) => [...all, c]);
    setSel(c.id);
  };
  const patch = (id: string, p: Partial<Card>) => set((all) => all.map((c) => (c.id === id ? { ...c, ...p } : c)));

  const dragCard = (e: React.PointerEvent, c: Card) => {
    if ((e.target as HTMLElement).tagName === 'TEXTAREA' && sel === c.id) return;
    e.stopPropagation();
    setSel(c.id);
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = c.x;
    const oy = c.y;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    // bring to front
    set((all) => [...all.filter((x) => x.id !== c.id), all.find((x) => x.id === c.id)!]);
    const move = (ev: PointerEvent) => patch(c.id, { x: ox + (ev.clientX - sx) / view.z, y: oy + (ev.clientY - sy) / view.z });
    const up = () => (el.removeEventListener('pointermove', move), el.removeEventListener('pointerup', up));
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const panBoard = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return;
    setSel(null);
    const sx = e.clientX - view.x;
    const sy = e.clientY - view.y;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setView((v) => ({ ...v, x: ev.clientX - sx, y: ev.clientY - sy }));
    const up = () => (el.removeEventListener('pointermove', move), el.removeEventListener('pointerup', up));
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const zoom = (f: number) => setView((v) => ({ ...v, z: Math.min(2.5, Math.max(0.35, v.z * f)) }));
  const cur = cards.find((c) => c.id === sel);

  return (
    <div className="flex h-full flex-col">
      <div className="toolbar flex flex-wrap items-center gap-1.5 px-2 py-1.5">
        <button className="btn" onClick={() => add('note')}>
          <StickyNote size={14} /> Notiz
        </button>
        <button className="btn" onClick={() => add('text')}>
          <Type size={14} /> Text
        </button>
        <div className="mx-1 flex gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              aria-label={`Farbe ${c}`}
              className="size-7 rounded-full border border-black/10"
              style={{ background: c, outline: (cur?.kind === 'note' ? cur.color : color) === c ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }}
              onClick={() => (setColor(c), cur?.kind === 'note' && patch(cur.id, { color: c }))}
            />
          ))}
        </div>
        {cur && (
          <button className="btn !text-[#ff3b30]" onClick={() => (set((all) => all.filter((c) => c.id !== cur.id)), setSel(null))}>
            <Trash2 size={14} /> Löschen
          </button>
        )}
        <div className="ml-auto flex gap-1">
          <button className="icon-btn" aria-label="Verkleinern" onClick={() => zoom(0.8)}>
            <ZoomOut size={16} />
          </button>
          <span className="muted w-12 text-center text-[12px] leading-[36px] tabular-nums">{Math.round(view.z * 100)} %</span>
          <button className="icon-btn" aria-label="Vergrößern" onClick={() => zoom(1.25)}>
            <ZoomIn size={16} />
          </button>
          <button className="icon-btn" aria-label="Ansicht zurücksetzen" onClick={() => setView({ x: 0, y: 0, z: 1 })}>
            <Maximize size={16} />
          </button>
        </div>
      </div>
      <div
        ref={boardRef}
        className="relative flex-1 overflow-hidden"
        style={{ touchAction: 'none', backgroundColor: 'var(--window-bg)', backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)', backgroundSize: `${22 * view.z}px ${22 * view.z}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
        onPointerDown={panBoard}
        data-testid="freeform-board"
      >
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          {cards.map((c) => (
            <div
              key={c.id}
              className={`absolute flex flex-col rounded-[6px] ${c.kind === 'note' ? 'shadow-[0_6px_18px_rgba(0,0,0,.18)]' : ''}`}
              style={{ left: c.x, top: c.y, width: c.w, height: c.h, background: c.color, outline: sel === c.id ? '2px solid var(--accent)' : 'none', outlineOffset: 3 }}
              onPointerDown={(e) => dragCard(e, c)}
            >
              <textarea
                className={`h-full w-full resize-none bg-transparent p-3 outline-none ${c.kind === 'text' ? 'text-[26px] font-bold' : 'text-[16px] text-[#1d1d1f]'}`}
                style={{ pointerEvents: sel === c.id ? 'auto' : 'none' }}
                placeholder={c.kind === 'note' ? 'Notiz …' : 'Überschrift'}
                aria-label="Karteninhalt"
                value={c.text}
                onChange={(e) => patch(c.id, { text: e.target.value })}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>
          ))}
        </div>
        {!cards.length && (
          <div className="muted pointer-events-none absolute inset-0 flex items-center justify-center text-[14px]">
            <Plus size={16} /> Füge oben eine Notiz hinzu
          </div>
        )}
      </div>
    </div>
  );
}
