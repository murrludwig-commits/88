import { userLocalStorage } from '../../os/accounts';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ChevronLeft, ChevronRight, Plus, Trash2, FileDown } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { uid, toDateKey, MONTHS } from '../../os/utils';
import { useFs, DOCUMENTS } from '../../stores/fs';
import { islandPush } from '../../stores/island';

interface Tx {
  id: string;
  date: string;
  amount: number; // + income, − expense (in euros)
  category: string;
  note: string;
}
const CATS: Record<string, string> = { Lebensmittel: '#30d158', Wohnen: '#0a84ff', Mobilität: '#ff9f0a', Freizeit: '#ff375f', Schule: '#a259ff', Sonstiges: '#8e8e93', Einnahme: '#34c759' };
const eur = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

const useBudget = create<{ txs: Tx[]; set: (fn: (t: Tx[]) => Tx[]) => void }>()(
  persist(
    (set) => {
      const m = toDateKey(new Date()).slice(0, 8);
      return {
        txs: [
          { id: 't1', date: m + '01', amount: 450, category: 'Einnahme', note: 'Taschengeld / Job' },
          { id: 't2', date: m + '03', amount: -42.5, category: 'Lebensmittel', note: 'Wocheneinkauf' },
          { id: 't3', date: m + '05', amount: -29, category: 'Mobilität', note: 'Monatsticket' },
          { id: 't4', date: m + '08', amount: -15.99, category: 'Freizeit', note: 'Kino' },
        ],
        set: (fn) => set((s) => ({ txs: fn(s.txs) })),
      };
    },
    { name: 'aurora.budget', storage: createJSONStorage(() => userLocalStorage), partialize: ({ txs }) => ({ txs }) },
  ),
);

export default function Budget(_: WindowProps) {
  const { txs, set } = useBudget();
  const [month, setMonth] = useState(() => toDateKey(new Date()).slice(0, 7));
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Lebensmittel');
  const [note, setNote] = useState('');

  const list = useMemo(() => txs.filter((t) => t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date)), [txs, month]);
  const income = list.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const spent = -list.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0);
  const byCat = Object.entries(
    list.filter((t) => t.amount < 0).reduce<Record<string, number>>((m, t) => ((m[t.category] = (m[t.category] ?? 0) - t.amount), m), {}),
  ).sort((a, b) => b[1] - a[1]);
  const [y, mo] = month.split('-').map(Number);
  const shift = (d: number) => {
    const dt = new Date(y, mo - 1 + d, 1);
    setMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const v = Number(amount.replace(',', '.'));
    if (!Number.isFinite(v) || v <= 0) return;
    const date = month === toDateKey(new Date()).slice(0, 7) ? toDateKey(new Date()) : `${month}-01`;
    set((all) => [...all, { id: uid('t'), date, amount: category === 'Einnahme' ? v : -v, category, note: note.trim() }]);
    setAmount('');
    setNote('');
  };

  const exportCsv = () => {
    const rows = [['Datum', 'Kategorie', 'Notiz', 'Betrag'], ...list.map((t) => [t.date, t.category, t.note.replace(/[";]/g, ' '), t.amount.toFixed(2).replace('.', ',')])];
    const csv = rows.map((r) => r.join(';')).join('\n');
    useFs.getState().createFile(DOCUMENTS, `Haushaltsbuch ${MONTHS[mo - 1]} ${y}.csv`, csv);
    islandPush({ kind: 'system', icon: '📄', title: 'CSV gesichert', body: 'Im Finder unter Dokumente' });
  };

  return (
    <div className="scroll h-full p-4">
      <div className="mb-3 flex items-center gap-2">
        <button className="icon-btn" aria-label="Vorheriger Monat" onClick={() => shift(-1)}>
          <ChevronLeft size={18} />
        </button>
        <div className="min-w-[150px] text-center text-[18px] font-bold">
          {MONTHS[mo - 1]} {y}
        </div>
        <button className="icon-btn" aria-label="Nächster Monat" onClick={() => shift(1)}>
          <ChevronRight size={18} />
        </button>
        <button className="btn ml-auto" onClick={exportCsv}>
          <FileDown size={14} /> Als CSV sichern
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Einnahmen', income, '#30d158'],
          ['Ausgaben', spent, '#ff453a'],
          ['Saldo', income - spent, income - spent >= 0 ? '#30d158' : '#ff453a'],
        ].map(([l, v, c]) => (
          <div key={l as string} className="card p-3">
            <div className="muted text-[11px] uppercase">{l as string}</div>
            <div className="text-[20px] font-semibold tabular-nums" style={{ color: c as string }} data-testid={`budget-${l}`}>
              {eur(v as number)}
            </div>
          </div>
        ))}
      </div>
      {byCat.length > 0 && (
        <div className="card mt-3 p-3">
          <div className="mb-2 flex h-3 overflow-hidden rounded-full">
            {byCat.map(([c, v]) => (
              <div key={c} style={{ width: `${(v / spent) * 100}%`, background: CATS[c] }} title={`${c}: ${eur(v)}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {byCat.map(([c, v]) => (
              <span key={c} className="flex items-center gap-1.5 text-[12px]">
                <span className="size-2.5 rounded-full" style={{ background: CATS[c] }} /> {c} <b className="tabular-nums">{eur(v)}</b>
              </span>
            ))}
          </div>
        </div>
      )}
      <form className="card mt-3 flex flex-wrap items-center gap-2 p-2" onSubmit={add}>
        <input className="input w-28" inputMode="decimal" placeholder="Betrag €" aria-label="Betrag" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select className="input w-auto" aria-label="Kategorie" value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.keys(CATS).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input className="input min-w-0 flex-1" placeholder="Notiz" aria-label="Notiz" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn btn-primary" type="submit">
          <Plus size={14} /> Buchen
        </button>
      </form>
      <div className="card mt-3">
        {list.map((t) => (
          <div key={t.id} className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-2 last:border-0">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: CATS[t.category] ?? '#8e8e93' }} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px]">{t.note || t.category}</div>
              <div className="muted text-[11px]">
                {new Date(t.date + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })} · {t.category}
              </div>
            </div>
            <span className={`text-[14px] font-semibold tabular-nums ${t.amount >= 0 ? 'text-[#30d158]' : ''}`}>{eur(t.amount)}</span>
            <button className="icon-btn" aria-label="Buchung löschen" onClick={() => set((all) => all.filter((x) => x.id !== t.id))}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {!list.length && <div className="muted p-4 text-center text-[13px]">Keine Buchungen in diesem Monat.</div>}
      </div>
    </div>
  );
}
