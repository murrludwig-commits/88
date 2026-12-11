import { userLocalStorage } from '../../os/accounts';
import { useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { motion } from 'framer-motion';
import { Play, Plus, Trash2, ChevronLeft, ArrowUp, ArrowDown, Check, X, Loader2 } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { toolByName } from '../../os/assistant/tools';
import { uid } from '../../os/utils';
import { islandPush } from '../../stores/island';
import { APP_LIST } from '../../os/registry';
import { TRACKS } from '../../stores/music';

/** A step = one of Aurora's tools with fixed inputs. */
interface Step {
  tool: string;
  input: Record<string, unknown>;
}
export interface Shortcut {
  id: string;
  name: string;
  emoji: string;
  color: string;
  steps: Step[];
}

/** The step types offered in the editor, each with its editable fields. */
const STEP_TYPES: { tool: string; label: string; make: () => Record<string, unknown>; fields: { key: string; label: string; type: 'text' | 'number' | 'select'; options?: [string, string][] }[] }[] = [
  { tool: 'open_app', label: 'App öffnen', make: () => ({ app: 'notes' }), fields: [{ key: 'app', label: 'App', type: 'select', options: APP_LIST.map((a) => [a.id, a.name]) }] },
  { tool: 'start_timer', label: 'Timer starten', make: () => ({ minutes: 10, label: 'Timer' }), fields: [{ key: 'minutes', label: 'Minuten', type: 'number' }, { key: 'label', label: 'Name', type: 'text' }] },
  {
    tool: 'system_setting',
    label: 'Einstellung ändern',
    make: () => ({ setting: 'focus', value: 'work' }),
    fields: [
      { key: 'setting', label: 'Was', type: 'select', options: [['focus', 'Fokus'], ['theme', 'Darstellung'], ['volume', 'Lautstärke'], ['brightness', 'Helligkeit'], ['dnd', 'Nicht stören'], ['wifi', 'WLAN'], ['bluetooth', 'Bluetooth']] },
      { key: 'value', label: 'Wert', type: 'text' },
    ],
  },
  {
    tool: 'control_music',
    label: 'Musik steuern',
    make: () => ({ action: 'play' }),
    fields: [
      { key: 'action', label: 'Aktion', type: 'select', options: [['play', 'Abspielen'], ['pause', 'Pause'], ['next', 'Nächster Titel']] },
      { key: 'title', label: 'Titel', type: 'select', options: [['', '—'], ...TRACKS.map((t) => [t.title, t.title] as [string, string])] },
    ],
  },
  { tool: 'create_note', label: 'Notiz anlegen', make: () => ({ text: 'Neue Notiz' }), fields: [{ key: 'text', label: 'Text', type: 'text' }] },
  { tool: 'arrange_windows', label: 'Fenster anordnen', make: () => ({ layout: 'minimize_all' }), fields: [{ key: 'layout', label: 'Layout', type: 'select', options: [['minimize_all', 'Alle ausblenden'], ['side_by_side', 'Nebeneinander'], ['maximize', 'Maximieren'], ['close_all', 'Alle schließen']] }] },
  { tool: 'get_weather', label: 'Wetter anzeigen', make: () => ({ place: '', open: true }), fields: [{ key: 'place', label: 'Ort', type: 'text' }] },
];
const typeOf = (tool: string) => STEP_TYPES.find((t) => t.tool === tool)!;

export const useShortcuts = create<{ items: Shortcut[]; set: (items: Shortcut[]) => void }>()(
  persist(
    (set) => ({
      items: [
        { id: 'sc-morning', name: 'Guten Morgen', emoji: '☀️', color: '#ff9f0a', steps: [{ tool: 'system_setting', input: { setting: 'theme', value: 'light' } }, { tool: 'get_weather', input: { place: '', open: true } }, { tool: 'open_app', input: { app: 'calendar' } }] },
        { id: 'sc-study', name: 'Lernzeit', emoji: '📚', color: '#0a84ff', steps: [{ tool: 'system_setting', input: { setting: 'focus', value: 'study' } }, { tool: 'start_timer', input: { minutes: 45, label: 'Lernen' } }, { tool: 'control_music', input: { action: 'play', title: '' } }] },
        { id: 'sc-game', name: 'Spielabend', emoji: '🎮', color: '#a259ff', steps: [{ tool: 'system_setting', input: { setting: 'focus', value: 'gaming' } }, { tool: 'arrange_windows', input: { layout: 'minimize_all' } }, { tool: 'open_app', input: { app: 'quest' } }] },
        { id: 'sc-night', name: 'Feierabend', emoji: '🌙', color: '#5e5ce6', steps: [{ tool: 'system_setting', input: { setting: 'theme', value: 'dark' } }, { tool: 'system_setting', input: { setting: 'dnd', value: 'on' } }, { tool: 'arrange_windows', input: { layout: 'close_all' } }] },
      ],
      set: (items) => set({ items }),
    }),
    { name: 'aurora.shortcuts', storage: createJSONStorage(() => userLocalStorage), partialize: ({ items }) => ({ items }) },
  ),
);

/** Run a shortcut step by step; returns per-step results. Also used by Aurora. */
export async function runShortcut(sc: Shortcut, onStep?: (i: number, ok: boolean, msg: string) => void) {
  const results: { ok: boolean; msg: string }[] = [];
  for (let i = 0; i < sc.steps.length; i++) {
    const s = sc.steps[i];
    try {
      const r = await toolByName(s.tool)!.execute(s.input);
      const msg = typeof r === 'string' ? r : 'erledigt';
      results.push({ ok: true, msg });
      onStep?.(i, true, msg);
    } catch (e) {
      results.push({ ok: false, msg: (e as Error).message });
      onStep?.(i, false, (e as Error).message);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  islandPush({ kind: 'system', icon: sc.emoji, title: `Kurzbefehl „${sc.name}“`, body: `${results.filter((r) => r.ok).length}/${results.length} Schritte erledigt` });
  return results;
}

const COLORS = ['#ff9f0a', '#0a84ff', '#30d158', '#ff375f', '#a259ff', '#5e5ce6', '#40c8e0', '#8e8e93'];

export default function Shortcuts(_: WindowProps) {
  const { items, set } = useShortcuts();
  const [edit, setEdit] = useState<string | null>(null);
  const [running, setRunning] = useState<{ id: string; done: Record<number, boolean> } | null>(null);
  const cur = items.find((s) => s.id === edit);
  const update = (p: Partial<Shortcut>) => cur && set(items.map((s) => (s.id === cur.id ? { ...s, ...p } : s)));

  const run = async (sc: Shortcut) => {
    setRunning({ id: sc.id, done: {} });
    await runShortcut(sc, (i, ok) => setRunning((r) => (r ? { ...r, done: { ...r.done, [i]: ok } } : r)));
    setTimeout(() => setRunning(null), 900);
  };

  if (cur)
    return (
      <div className="scroll h-full">
        <div className="mx-auto flex max-w-[620px] flex-col gap-3 px-5 py-4">
          <div className="flex items-center gap-2">
            <button className="icon-btn" aria-label="Zurück" onClick={() => setEdit(null)}>
              <ChevronLeft size={18} />
            </button>
            <input className="input !h-10 w-14 text-center text-[20px]" aria-label="Emoji" value={cur.emoji} onChange={(e) => update({ emoji: [...e.target.value].slice(-1).join('') || '⚡️' })} />
            <input className="input !h-10 flex-1 text-[17px] font-semibold" aria-label="Name" value={cur.name} onChange={(e) => update({ name: e.target.value })} />
          </div>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button key={c} aria-label={`Farbe ${c}`} className="size-8 rounded-full" style={{ background: c, outline: cur.color === c ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }} onClick={() => update({ color: c })} />
            ))}
          </div>
          {cur.steps.map((s, i) => {
            const t = typeOf(s.tool);
            const setInput = (k: string, v: unknown) => update({ steps: cur.steps.map((x, j) => (j === i ? { ...x, input: { ...x.input, [k]: v } } : x)) });
            return (
              <div key={i} className="card p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-[var(--accent)] text-[12px] font-bold text-white">{i + 1}</span>
                  <span className="flex-1 text-[14px] font-semibold">{t.label}</span>
                  <button className="icon-btn" aria-label="Nach oben" disabled={i === 0} onClick={() => update({ steps: cur.steps.map((x, j) => (j === i - 1 ? cur.steps[i] : j === i ? cur.steps[i - 1] : x)) })}>
                    <ArrowUp size={15} />
                  </button>
                  <button className="icon-btn" aria-label="Nach unten" disabled={i === cur.steps.length - 1} onClick={() => update({ steps: cur.steps.map((x, j) => (j === i + 1 ? cur.steps[i] : j === i ? cur.steps[i + 1] : x)) })}>
                    <ArrowDown size={15} />
                  </button>
                  <button className="icon-btn" aria-label="Schritt entfernen" onClick={() => update({ steps: cur.steps.filter((_, j) => j !== i) })}>
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {t.fields.map((f) => (
                    <label key={f.key} className="flex flex-col gap-1 text-[12px]">
                      <span className="muted">{f.label}</span>
                      {f.type === 'select' ? (
                        <select className="input" value={String(s.input[f.key] ?? '')} onChange={(e) => setInput(f.key, e.target.value)}>
                          {f.options!.map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input className="input" type={f.type} value={String(s.input[f.key] ?? '')} onChange={(e) => setInput(f.key, f.type === 'number' ? Number(e.target.value) : e.target.value)} />
                      )}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
          <select className="input" aria-label="Schritt hinzufügen" value="" onChange={(e) => e.target.value && update({ steps: [...cur.steps, { tool: e.target.value, input: typeOf(e.target.value).make() }] })}>
            <option value="">+ Schritt hinzufügen …</option>
            {STEP_TYPES.map((t) => (
              <option key={t.tool} value={t.tool}>
                {t.label}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={() => void run(cur)}>
              <Play size={14} /> Testen
            </button>
            <button className="btn !text-[#ff3b30]" onClick={() => (set(items.filter((s) => s.id !== cur.id)), setEdit(null))}>
              <Trash2 size={14} /> Kurzbefehl löschen
            </button>
          </div>
          <div className="muted text-[12px]">Tipp: Sag zu Aurora „Starte den Kurzbefehl {cur.name}“.</div>
        </div>
      </div>
    );

  return (
    <div className="scroll h-full p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[20px] font-bold">Kurzbefehle</h2>
        <button
          className="btn btn-primary"
          onClick={() => {
            const sc: Shortcut = { id: uid('sc'), name: 'Neuer Kurzbefehl', emoji: '⚡️', color: COLORS[items.length % COLORS.length], steps: [] };
            set([...items, sc]);
            setEdit(sc.id);
          }}
        >
          <Plus size={14} /> Neu
        </button>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
        {items.map((sc) => {
          const r = running?.id === sc.id ? running : null;
          return (
            <motion.div key={sc.id} layout className="relative flex h-[112px] flex-col justify-between rounded-2xl p-3 text-white shadow-md" style={{ background: `linear-gradient(145deg, ${sc.color}, color-mix(in srgb, ${sc.color} 70%, #000))` }}>
              <button className="absolute inset-0 rounded-2xl" aria-label={`${sc.name} ausführen`} onClick={() => !running && void run(sc)} />
              <div className="flex items-start justify-between">
                <span className="text-[26px] leading-none">{sc.emoji}</span>
                <button className="relative z-10 rounded-full bg-white/25 px-2.5 py-1 text-[11px] font-semibold" onClick={() => setEdit(sc.id)}>
                  Bearbeiten
                </button>
              </div>
              <div>
                <div className="text-[15px] font-semibold">{sc.name}</div>
                <div className="flex items-center gap-1 text-[11px] opacity-85">
                  {r ? (
                    sc.steps.map((_, i) => (
                      <span key={i} className="flex size-4 items-center justify-center rounded-full bg-white/25">
                        {r.done[i] === undefined ? <Loader2 size={10} className="animate-spin" /> : r.done[i] ? <Check size={10} /> : <X size={10} />}
                      </span>
                    ))
                  ) : (
                    <span>{sc.steps.length} Schritte · tippen zum Starten</span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
