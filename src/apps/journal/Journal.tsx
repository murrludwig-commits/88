import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, ChevronLeft, BookHeart } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useVault } from '../../os/vault';
import { uid, toDateKey } from '../../os/utils';
import { useSplitView } from '../../os/hooks';
import { dialogs } from '../../stores/ui';

interface Entry {
  id: string;
  date: string; // YYYY-MM-DD
  mood: number; // 0..4
  text: string;
  created: number;
}

const MOODS = ['😢', '😕', '😐', '🙂', '😄'];
const MOOD_LABEL = ['Schlecht', 'Mäßig', 'Okay', 'Gut', 'Großartig'];
const PROMPTS = ['Wofür bist du heute dankbar?', 'Was hat dich heute überrascht?', 'Was möchtest du morgen anders machen?', 'Worauf freust du dich?', 'Was hast du heute gelernt?'];

export default function Journal(_: WindowProps) {
  const [entries, setEntries, loaded] = useVault<Entry[]>('aurora.vault.journal', []);
  const mobile = useSplitView();
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const sorted = useMemo(() => [...entries].filter((e) => !q || e.text.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created), [entries, q]);
  const cur = entries.find((e) => e.id === sel);
  const patch = (p: Partial<Entry>) => cur && setEntries((all) => all.map((e) => (e.id === cur.id ? { ...e, ...p } : e)));

  const today = toDateKey(new Date());
  const add = () => {
    const existing = entries.find((e) => e.date === today);
    if (existing) return setSel(existing.id);
    const e: Entry = { id: uid('j'), date: today, mood: 3, text: '', created: Date.now() };
    setEntries((all) => [...all, e]);
    setSel(e.id);
  };

  // streak of consecutive days with an entry, ending today or yesterday
  const streak = useMemo(() => {
    const days = new Set(entries.map((e) => e.date));
    let n = 0;
    const d = new Date();
    if (!days.has(toDateKey(d))) d.setDate(d.getDate() - 1);
    while (days.has(toDateKey(d))) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }, [entries]);

  // mood of the last 14 days
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const k = toDateKey(d);
    return { k, e: entries.find((x) => x.date === k) };
  });

  const listPane = (
    <div className={`sidebar flex shrink-0 flex-col ${mobile ? 'w-full' : 'w-[270px]'}`}>
      <div className="flex items-center gap-2 p-2">
        <div className="relative flex-1">
          <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-8" placeholder="Suchen" aria-label="Tagebuch durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="icon-btn" aria-label="Heutiger Eintrag" onClick={add}>
          <Plus size={18} />
        </button>
      </div>
      <div className="card mx-2 mb-2 p-2.5">
        <div className="flex items-baseline justify-between">
          <span className="text-[12px] font-semibold">Stimmung · 14 Tage</span>
          <span className="muted text-[11px]">🔥 {streak} {streak === 1 ? 'Tag' : 'Tage'} in Folge</span>
        </div>
        <div className="mt-2 flex h-12 items-end gap-1">
          {last14.map(({ k, e }) => (
            <div key={k} title={k} className="flex-1 rounded-t" style={{ height: e ? `${20 + e.mood * 20}%` : '6%', background: e ? `hsl(${e.mood * 30 + 0} 75% 55%)` : 'var(--border)' }} />
          ))}
        </div>
      </div>
      <div className="scroll flex-1 px-2 pb-2">
        {sorted.map((e) => (
          <button key={e.id} className={`sidebar-item !h-auto !py-2 ${sel === e.id && !mobile ? 'selected-accent' : ''}`} onClick={() => setSel(e.id)}>
            <span className="text-[22px]">{MOODS[e.mood]}</span>
            <span className="min-w-0 text-left">
              <span className="block text-[13px] font-medium">{new Date(e.date + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
              <span className="muted block truncate text-[11px]">{e.text.split('\n')[0] || 'Leer'}</span>
            </span>
          </button>
        ))}
        {loaded && !entries.length && <div className="muted p-4 text-center text-[13px]">Noch keine Einträge. Tippe auf +.</div>}
      </div>
      <div className="muted border-t border-[var(--border)] px-3 py-2 text-center text-[11px]">🔒 Verschlüsselt, nur auf diesem Gerät</div>
    </div>
  );

  const prompt = cur ? PROMPTS[new Date(cur.date).getDate() % PROMPTS.length] : '';
  const detail = cur ? (
    <div className="flex min-w-0 flex-1 flex-col" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, #ff9f0a 6%, transparent), transparent 40%)' }}>
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
        {mobile && (
          <button className="icon-btn" aria-label="Zurück" onClick={() => setSel(null)}>
            <ChevronLeft size={18} />
          </button>
        )}
        <input type="date" className="input !h-9 w-auto" aria-label="Datum" value={cur.date} onChange={(e) => patch({ date: e.target.value || cur.date })} />
        <div className="ml-auto flex gap-1" role="radiogroup" aria-label="Stimmung">
          {MOODS.map((m, i) => (
            <button key={m} role="radio" aria-checked={cur.mood === i} aria-label={MOOD_LABEL[i]} className={`flex size-10 items-center justify-center rounded-full text-[22px] transition ${cur.mood === i ? 'scale-110 bg-[var(--accent)]/20' : 'opacity-50'}`} onClick={() => patch({ mood: i })}>
              {m}
            </button>
          ))}
        </div>
        <button
          className="icon-btn"
          aria-label="Eintrag löschen"
          onClick={async () => {
            if (await dialogs.confirm('Eintrag löschen?', { confirmLabel: 'Löschen', danger: true })) {
              setEntries((all) => all.filter((e) => e.id !== cur.id));
              setSel(null);
            }
          }}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <textarea
        className="scroll flex-1 resize-none bg-transparent px-6 py-5 text-[17px] leading-relaxed outline-none"
        style={{ fontFamily: 'ui-serif, Georgia, serif' }}
        placeholder={prompt}
        aria-label="Eintrag"
        value={cur.text}
        onChange={(e) => patch({ text: e.target.value })}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <div className="muted px-6 pb-3 text-right text-[11px]">{cur.text.trim() ? cur.text.trim().split(/\s+/).length : 0} Wörter · automatisch gesichert</div>
    </div>
  ) : (
    <div className="muted flex flex-1 flex-col items-center justify-center gap-2 text-[14px]">
      <BookHeart size={36} className="opacity-40" />
      <button className="btn btn-primary" onClick={add}>
        Heute schreiben
      </button>
    </div>
  );

  return <div className="flex h-full">{mobile ? (cur ? detail : listPane) : (<>{listPane}{detail}</>)}</div>;
}
