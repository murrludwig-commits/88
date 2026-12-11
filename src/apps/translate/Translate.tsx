import { userLocalStorage } from '../../os/accounts';
import { useState } from 'react';
import { ArrowLeftRight, Copy, Volume2, Loader2, Star, Trash2 } from 'lucide-react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { WindowProps } from '../../os/types';
import { askPlain, AssistantError } from '../../os/assistant/brain';
import { speak } from '../../os/assistant/voice';
import { islandPush } from '../../stores/island';

const LANGS: [string, string, string][] = [
  ['de', 'Deutsch', 'de-DE'],
  ['en', 'Englisch', 'en-US'],
  ['fr', 'Französisch', 'fr-FR'],
  ['es', 'Spanisch', 'es-ES'],
  ['it', 'Italienisch', 'it-IT'],
  ['tr', 'Türkisch', 'tr-TR'],
  ['pl', 'Polnisch', 'pl-PL'],
  ['uk', 'Ukrainisch', 'uk-UA'],
  ['ar', 'Arabisch', 'ar-SA'],
  ['ja', 'Japanisch', 'ja-JP'],
  ['zh', 'Chinesisch', 'zh-CN'],
  ['nl', 'Niederländisch', 'nl-NL'],
];
const name = (c: string) => LANGS.find((l) => l[0] === c)?.[1] ?? c;

interface Saved {
  from: string;
  to: string;
  src: string;
  out: string;
}
const useSaved = create<{ items: Saved[]; add: (s: Saved) => void; remove: (i: number) => void }>()(
  persist((set) => ({ items: [], add: (s) => set((st) => ({ items: [s, ...st.items].slice(0, 50) })), remove: (i) => set((st) => ({ items: st.items.filter((_, j) => j !== i) })) }), {
    name: 'aurora.translate',
    storage: createJSONStorage(() => userLocalStorage),
    partialize: ({ items }) => ({ items }),
  }),
);

export default function Translate(_: WindowProps) {
  const [from, setFrom] = useState('de');
  const [to, setTo] = useState('en');
  const [src, setSrc] = useState('');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = useSaved();

  const translate = async () => {
    const text = src.trim().slice(0, 4000);
    if (!text) return;
    setBusy(true);
    setError('');
    try {
      const r = await askPlain(
        `Übersetze den folgenden Text von ${name(from)} nach ${name(to)}. Antworte ausschließlich mit der Übersetzung, ohne Anführungszeichen, Erklärungen oder Hinweise. Behalte Zeilenumbrüche bei.\n\n<text>\n${text}\n</text>`,
      );
      setOut(r);
    } catch (e) {
      setError(e instanceof AssistantError ? e.message : 'Übersetzung fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const select = (value: string, onChange: (v: string) => void, label: string) => (
    <select className="input !h-10 flex-1" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {LANGS.map(([c, n]) => (
        <option key={c} value={c}>
          {n}
        </option>
      ))}
    </select>
  );

  return (
    <div className="scroll flex h-full flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        {select(from, setFrom, 'Ausgangssprache')}
        <button className="icon-btn" aria-label="Sprachen tauschen" onClick={() => (setFrom(to), setTo(from), setSrc(out), setOut(src))}>
          <ArrowLeftRight size={17} />
        </button>
        {select(to, setTo, 'Zielsprache')}
      </div>
      <div className="grid flex-1 gap-3 md:grid-cols-2" style={{ minHeight: 220 }}>
        <div className="card flex flex-col">
          <textarea
            className="flex-1 resize-none bg-transparent p-3 text-[17px] outline-none"
            placeholder="Text eingeben"
            aria-label="Text"
            value={src}
            onChange={(e) => setSrc(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void translate();
            }}
          />
          <div className="flex items-center justify-between border-t border-[var(--border)] px-2 py-1.5">
            <span className="muted text-[11px]">{src.length}/4000</span>
            <button className="btn btn-primary" disabled={busy || !src.trim()} onClick={() => void translate()}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : null} Übersetzen
            </button>
          </div>
        </div>
        <div className="card flex flex-col bg-[var(--accent)]/5">
          <div className="flex-1 whitespace-pre-wrap p-3 text-[17px]" data-testid="translation" aria-live="polite">
            {out || <span className="muted">Übersetzung</span>}
          </div>
          {error && <div className="px-3 pb-2 text-[12px] text-[#ff453a]">{error}</div>}
          <div className="flex items-center gap-1 border-t border-[var(--border)] px-2 py-1.5">
            <button className="icon-btn" aria-label="Vorlesen" disabled={!out} onClick={() => void speak(out)}>
              <Volume2 size={16} />
            </button>
            <button
              className="icon-btn"
              aria-label="Kopieren"
              disabled={!out}
              onClick={() => navigator.clipboard?.writeText(out).then(() => islandPush({ kind: 'system', icon: '📋', title: 'Übersetzung kopiert' }), () => {})}
            >
              <Copy size={16} />
            </button>
            <button className="icon-btn" aria-label="Merken" disabled={!out} onClick={() => saved.add({ from, to, src, out })}>
              <Star size={16} />
            </button>
          </div>
        </div>
      </div>
      {saved.items.length > 0 && (
        <div>
          <div className="muted mb-1 text-[12px] font-semibold">Gemerkt</div>
          <div className="card">
            {saved.items.map((s, i) => (
              <div key={i} className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2 last:border-0">
                <button className="min-w-0 flex-1 text-left" onClick={() => (setFrom(s.from), setTo(s.to), setSrc(s.src), setOut(s.out))}>
                  <div className="truncate text-[13px]">{s.src}</div>
                  <div className="muted truncate text-[12px]">{s.out}</div>
                </button>
                <span className="muted text-[11px] uppercase">
                  {s.from}→{s.to}
                </span>
                <button className="icon-btn" aria-label="Entfernen" onClick={() => saved.remove(i)}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="muted text-center text-[11px]">Übersetzt mit Claude – der Text wird dafür an Claude gesendet.</div>
    </div>
  );
}
