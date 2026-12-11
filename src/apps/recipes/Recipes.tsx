import { userLocalStorage } from '../../os/accounts';
import { useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Minus, Plus, Timer, ChevronLeft, Trash2, Check } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { uid } from '../../os/utils';
import { useClock } from '../../stores/clock';
import { islandPush } from '../../stores/island';
import { useSplitView } from '../../os/hooks';

interface Ingredient {
  amount: number;
  unit: string;
  name: string;
}
interface Recipe {
  id: string;
  title: string;
  emoji: string;
  servings: number;
  minutes: number;
  ingredients: Ingredient[];
  steps: { text: string; timer?: number }[];
}

const BUILTIN: Recipe[] = [
  {
    id: 'r-pancakes',
    title: 'Fluffige Pfannkuchen',
    emoji: '🥞',
    servings: 4,
    minutes: 25,
    ingredients: [
      { amount: 250, unit: 'g', name: 'Mehl' },
      { amount: 500, unit: 'ml', name: 'Milch' },
      { amount: 3, unit: '', name: 'Eier' },
      { amount: 1, unit: 'Prise', name: 'Salz' },
      { amount: 2, unit: 'EL', name: 'Zucker' },
      { amount: 2, unit: 'EL', name: 'Butter zum Braten' },
    ],
    steps: [{ text: 'Mehl, Milch, Eier, Salz und Zucker glatt rühren.' }, { text: 'Teig ruhen lassen.', timer: 10 }, { text: 'Butter in der Pfanne erhitzen, je eine Kelle Teig von beiden Seiten goldbraun backen.', timer: 3 }],
  },
  {
    id: 'r-tomato',
    title: 'Tomatensoße für Nudeln',
    emoji: '🍝',
    servings: 4,
    minutes: 30,
    ingredients: [
      { amount: 800, unit: 'g', name: 'geschälte Tomaten (Dose)' },
      { amount: 1, unit: '', name: 'Zwiebel' },
      { amount: 2, unit: '', name: 'Knoblauchzehen' },
      { amount: 3, unit: 'EL', name: 'Olivenöl' },
      { amount: 400, unit: 'g', name: 'Nudeln' },
      { amount: 1, unit: 'Bund', name: 'Basilikum' },
    ],
    steps: [{ text: 'Zwiebel und Knoblauch fein würfeln, in Öl glasig dünsten.', timer: 4 }, { text: 'Tomaten dazugeben, salzen, offen köcheln lassen.', timer: 20 }, { text: 'Nudeln nach Packung kochen.', timer: 10 }, { text: 'Basilikum zupfen und unterheben.' }],
  },
  {
    id: 'r-muffins',
    title: 'Schoko-Muffins',
    emoji: '🧁',
    servings: 12,
    minutes: 40,
    ingredients: [
      { amount: 250, unit: 'g', name: 'Mehl' },
      { amount: 150, unit: 'g', name: 'Zucker' },
      { amount: 2, unit: '', name: 'Eier' },
      { amount: 125, unit: 'ml', name: 'Öl' },
      { amount: 200, unit: 'ml', name: 'Milch' },
      { amount: 3, unit: 'EL', name: 'Kakao' },
      { amount: 1, unit: 'Pck.', name: 'Backpulver' },
      { amount: 100, unit: 'g', name: 'Schokotropfen' },
    ],
    steps: [{ text: 'Ofen auf 180 °C Umluft vorheizen.' }, { text: 'Trockene und flüssige Zutaten getrennt mischen, dann kurz verrühren.' }, { text: 'In Förmchen füllen und backen.', timer: 22 }],
  },
];

const useRecipes = create<{ own: Recipe[]; set: (fn: (r: Recipe[]) => Recipe[]) => void }>()(
  persist((set) => ({ own: [], set: (fn) => set((s) => ({ own: fn(s.own) })) }), { name: 'aurora.recipes', storage: createJSONStorage(() => userLocalStorage), partialize: ({ own }) => ({ own }) }),
);

const fmtAmount = (n: number) => (n === 0 ? '' : n >= 10 ? String(Math.round(n)) : String(Math.round(n * 4) / 4).replace('.', ','));

/** Parse "200 g Mehl" / "2 Eier" lines. */
function parseIngredient(line: string): Ingredient {
  const m = line.trim().match(/^([\d.,/]+)\s*(g|kg|ml|l|EL|TL|Prise|Bund|Pck\.?|Stk\.?)?\s+(.*)$/i);
  if (!m) return { amount: 0, unit: '', name: line.trim() };
  const [num, den] = m[1].replace(',', '.').split('/');
  const amount = den ? Number(num) / Number(den) : Number(num);
  return { amount: Number.isFinite(amount) ? amount : 0, unit: m[2] ?? '', name: m[3] };
}

export default function Recipes(_: WindowProps) {
  const { own, set } = useRecipes();
  const mobile = useSplitView();
  const all = [...BUILTIN, ...own];
  const [sel, setSel] = useState<string>(all[0].id);
  const [servings, setServings] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [showList, setShowList] = useState(true);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ title: '', servings: 2, ingredients: '', steps: '' });

  const r = all.find((x) => x.id === sel) ?? all[0];
  const n = servings[r.id] ?? r.servings;
  const factor = n / r.servings;

  const startTimer = (min: number, label: string) => {
    useClock.getState().startTimer(min * 60_000, label);
    islandPush({ kind: 'system', icon: '⏲️', title: `Timer ${min} Min.`, body: label });
  };

  const save = () => {
    if (!draft.title.trim()) return;
    const rec: Recipe = {
      id: uid('r'),
      title: draft.title.trim(),
      emoji: '🍽️',
      servings: Math.max(1, draft.servings),
      minutes: 0,
      ingredients: draft.ingredients.split('\n').filter((l) => l.trim()).map(parseIngredient),
      steps: draft.steps.split('\n').filter((l) => l.trim()).map((t) => ({ text: t.trim(), timer: Number(t.match(/(\d+)\s*Min/i)?.[1]) || undefined })),
    };
    set((o) => [...o, rec]);
    setSel(rec.id);
    setCreating(false);
    setDraft({ title: '', servings: 2, ingredients: '', steps: '' });
  };

  const sidebar = (
    <div className={`sidebar flex shrink-0 flex-col gap-1 p-2 ${mobile ? 'w-full' : 'w-[230px]'}`}>
      {all.map((x) => (
        <button key={x.id} className={`sidebar-item !h-auto !py-2 ${sel === x.id && !creating && !mobile ? 'selected-accent' : ''}`} onClick={() => (setSel(x.id), setCreating(false), setShowList(false))}>
          <span className="text-[22px]">{x.emoji}</span>
          <span className="min-w-0 text-left">
            <span className="block truncate text-[13px] font-medium">{x.title}</span>
            <span className="muted block text-[11px]">
              {x.servings} Portionen{x.minutes ? ` · ${x.minutes} Min.` : ''}
            </span>
          </span>
        </button>
      ))}
      <button className="btn mt-2" onClick={() => (setCreating(true), setShowList(false))}>
        <Plus size={14} /> Eigenes Rezept
      </button>
    </div>
  );

  const detail = creating ? (
    <div className="scroll flex min-w-0 flex-1 flex-col gap-2 p-4">
      {mobile && (
        <button className="icon-btn" aria-label="Zurück" onClick={() => setShowList(true)}>
          <ChevronLeft size={18} />
        </button>
      )}
      <input className="input !h-11 text-[18px] font-semibold" placeholder="Rezeptname" aria-label="Rezeptname" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      <label className="flex items-center gap-2 text-[13px]">
        Portionen <input className="input w-20" type="number" min={1} value={draft.servings} onChange={(e) => setDraft({ ...draft, servings: Number(e.target.value) })} />
      </label>
      <textarea className="input min-h-32 py-2" placeholder={'Zutaten – eine pro Zeile, z. B.\n200 g Mehl\n2 Eier'} aria-label="Zutaten" value={draft.ingredients} onChange={(e) => setDraft({ ...draft, ingredients: e.target.value })} />
      <textarea className="input min-h-32 py-2" placeholder={'Schritte – einer pro Zeile. „10 Min“ im Text ergibt einen Timer-Knopf.'} aria-label="Schritte" value={draft.steps} onChange={(e) => setDraft({ ...draft, steps: e.target.value })} />
      <button className="btn btn-primary self-start" onClick={save}>
        Rezept sichern
      </button>
    </div>
  ) : (
    <div className="scroll min-w-0 flex-1 p-5">
      <div className="mx-auto max-w-[600px]">
        {mobile && (
          <button className="icon-btn mb-2" aria-label="Zurück" onClick={() => setShowList(true)}>
            <ChevronLeft size={18} />
          </button>
        )}
        <div className="text-[44px] leading-none">{r.emoji}</div>
        <h2 className="mt-2 text-[24px] font-bold">{r.title}</h2>
        <div className="mt-3 flex items-center gap-3">
          <span className="text-[14px]">Portionen</span>
          <button className="icon-btn" aria-label="Weniger Portionen" onClick={() => setServings({ ...servings, [r.id]: Math.max(1, n - 1) })}>
            <Minus size={16} />
          </button>
          <span className="w-8 text-center text-[18px] font-semibold tabular-nums" data-testid="servings">
            {n}
          </span>
          <button className="icon-btn" aria-label="Mehr Portionen" onClick={() => setServings({ ...servings, [r.id]: n + 1 })}>
            <Plus size={16} />
          </button>
          {own.some((o) => o.id === r.id) && (
            <button className="btn ml-auto !text-[#ff3b30]" onClick={() => (set((o) => o.filter((x) => x.id !== r.id)), setSel(BUILTIN[0].id))}>
              <Trash2 size={14} /> Löschen
            </button>
          )}
        </div>
        <h3 className="mb-1 mt-4 text-[15px] font-semibold">Zutaten</h3>
        <div className="card">
          {r.ingredients.map((ing, i) => {
            const k = `${r.id}-${i}`;
            return (
              <button key={k} className="flex w-full items-center gap-3 border-b border-[var(--border)] px-3 py-2 text-left last:border-0" onClick={() => setChecked({ ...checked, [k]: !checked[k] })}>
                <span className={`flex size-5 items-center justify-center rounded-full border-2 ${checked[k] ? 'border-[#30d158] bg-[#30d158]' : 'border-[var(--border-strong)]'}`}>{checked[k] && <Check size={12} color="#fff" />}</span>
                <span className={`flex-1 text-[14px] ${checked[k] ? 'muted line-through' : ''}`}>
                  <b className="tabular-nums" data-testid="ingredient-amount">
                    {fmtAmount(ing.amount * factor)} {ing.unit}
                  </b>{' '}
                  {ing.name}
                </span>
              </button>
            );
          })}
        </div>
        <h3 className="mb-1 mt-4 text-[15px] font-semibold">Zubereitung</h3>
        <ol className="flex flex-col gap-2">
          {r.steps.map((s, i) => (
            <li key={i} className="card flex items-start gap-3 p-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[12px] font-bold text-white">{i + 1}</span>
              <span className="flex-1 text-[14px] leading-relaxed">{s.text}</span>
              {s.timer && (
                <button className="btn shrink-0" onClick={() => startTimer(s.timer!, `${r.title}: Schritt ${i + 1}`)}>
                  <Timer size={14} /> {s.timer} Min.
                </button>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );

  return <div className="flex h-full">{mobile ? (showList ? sidebar : detail) : (<>{sidebar}{detail}</>)}</div>;
}
