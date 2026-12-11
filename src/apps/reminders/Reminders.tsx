import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarClock, CalendarDays, Flag, Inbox, CheckCircle2, Plus, Trash2, ChevronLeft, ListPlus, X } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useReminders, dueDate, LIST_COLORS, type Reminder } from '../../stores/reminders';
import { dialogs, useUI } from '../../stores/ui';
import { useSplitView } from '../../os/hooks';
import { toDateKey } from '../../os/utils';

type Smart = 'today' | 'scheduled' | 'flagged' | 'all' | 'done';
const SMART: { id: Smart; label: string; icon: React.ComponentType<{ size?: number }>; color: string }[] = [
  { id: 'today', label: 'Heute', icon: CalendarDays, color: '#0a84ff' },
  { id: 'scheduled', label: 'Geplant', icon: CalendarClock, color: '#ff3b30' },
  { id: 'flagged', label: 'Markiert', icon: Flag, color: '#ff9f0a' },
  { id: 'all', label: 'Alle', icon: Inbox, color: '#5d636c' },
  { id: 'done', label: 'Erledigt', icon: CheckCircle2, color: '#8e8e93' },
];

function dueLabel(due: string) {
  const d = dueDate(due);
  const today = toDateKey(new Date());
  const tomorrow = toDateKey(new Date(Date.now() + 86400000));
  const day = toDateKey(d) === today ? 'Heute' : toDateKey(d) === tomorrow ? 'Morgen' : d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
}

export function matchesSmart(r: Reminder, s: Smart) {
  const today = toDateKey(new Date());
  switch (s) {
    case 'today':
      return !r.done && !!r.due && r.due.slice(0, 10) <= today;
    case 'scheduled':
      return !r.done && !!r.due;
    case 'flagged':
      return !r.done && r.flagged;
    case 'all':
      return !r.done;
    case 'done':
      return r.done;
  }
}

export default function Reminders({ params }: WindowProps) {
  const st = useReminders();
  const mobile = useSplitView();
  const [sel, setSel] = useState<string>((params?.list as string) ?? 'today');
  const [showList, setShowList] = useState(true);
  const [draft, setDraft] = useState('');
  const [detail, setDetail] = useState<string | null>(null);
  const openMenu = useUI((u) => u.openContextMenu);

  useEffect(() => {
    if (params?.list) setSel(params.list as string);
  }, [params]);

  const smart = SMART.find((s) => s.id === sel);
  const list = st.lists.find((l) => l.id === sel);
  const items = useMemo(() => {
    const base = smart ? st.items.filter((r) => matchesSmart(r, smart.id)) : st.items.filter((r) => r.listId === sel);
    return [...base].sort((a, b) => Number(a.done) - Number(b.done) || b.priority - a.priority || (a.due ?? '9').localeCompare(b.due ?? '9') || a.created - b.created);
  }, [st.items, sel, smart]);
  const title = smart?.label ?? list?.name ?? '';
  const color = smart?.color ?? list?.color ?? '#0a84ff';
  const now = Date.now();

  const addItem = () => {
    if (!draft.trim()) return;
    const listId = list ? list.id : 'inbox';
    const due = sel === 'today' || sel === 'scheduled' ? `${toDateKey(new Date())}T18:00` : null;
    const id = st.add(listId, draft.trim(), due);
    if (sel === 'flagged') st.update(id, { flagged: true });
    setDraft('');
  };

  const newList = async () => {
    const name = await dialogs.prompt('Neue Liste', { defaultValue: 'Neue Liste', confirmLabel: 'Erstellen' });
    if (name?.trim()) setSel(st.addList(name.trim(), LIST_COLORS[st.lists.length % LIST_COLORS.length]));
  };

  const current = detail ? st.items.find((i) => i.id === detail) : undefined;

  return (
    <div className="flex h-full">
      {(!mobile || showList) && (
        <div className={`sidebar flex shrink-0 flex-col p-2 ${mobile ? 'w-full' : 'w-[230px]'}`}>
          <div className="grid grid-cols-2 gap-1.5">
            {SMART.map((s) => {
              const count = st.items.filter((r) => matchesSmart(r, s.id)).length;
              return (
                <button key={s.id} className={`card flex flex-col gap-1 p-2 text-left ${sel === s.id ? 'ring-2 ring-[var(--accent)]' : ''}`} onClick={() => (setSel(s.id), setShowList(false))}>
                  <span className="flex items-center justify-between">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full text-white" style={{ background: s.color }}>
                      <s.icon size={13} />
                    </span>
                    <span className="text-[18px] font-bold tabular-nums">{count}</span>
                  </span>
                  <span className="muted text-[12px] font-semibold">{s.label}</span>
                </button>
              );
            })}
          </div>
          <div className="sidebar-title mt-2">Meine Listen</div>
          {st.lists.map((l) => (
            <button
              key={l.id}
              className={`sidebar-item ${sel === l.id ? 'selected' : ''}`}
              onClick={() => (setSel(l.id), setShowList(false))}
              onContextMenu={(e) => {
                e.preventDefault();
                openMenu(e.clientX, e.clientY, [
                  {
                    label: 'Umbenennen …',
                    onClick: async () => {
                      const n = await dialogs.prompt('Liste umbenennen', { defaultValue: l.name });
                      if (n?.trim()) st.renameList(l.id, n.trim());
                    },
                  },
                  {
                    label: 'Liste löschen …',
                    danger: true,
                    disabled: l.id === 'inbox',
                    onClick: async () => {
                      if (await dialogs.confirm(`„${l.name}“ löschen?`, { message: 'Alle Erinnerungen dieser Liste werden gelöscht.', danger: true, confirmLabel: 'Löschen' })) {
                        st.deleteList(l.id);
                        setSel('today');
                      }
                    },
                  },
                ]);
              }}
            >
              <span className="h-3 w-3 rounded-full" style={{ background: l.color }} />
              <span className="flex-1 truncate">{l.name}</span>
              <span className="muted text-[11px]">{st.items.filter((r) => r.listId === l.id && !r.done).length}</span>
            </button>
          ))}
          <button className="sidebar-item muted mt-auto" onClick={newList}>
            <ListPlus size={15} /> Liste hinzufügen
          </button>
        </div>
      )}

      {(!mobile || !showList) && (
        <div className="flex min-w-0 flex-1 flex-col" style={{ background: 'var(--window-solid)' }}>
          <div className="flex items-center gap-2 px-5 pb-2 pt-4">
            {mobile && (
              <button className="icon-btn" aria-label="Listen" onClick={() => setShowList(true)}>
                <ChevronLeft size={18} />
              </button>
            )}
            <h1 className="flex-1 text-[24px] font-bold" style={{ color }}>
              {title}
            </h1>
            {items.some((i) => i.done) && (
              <button className="btn !h-9" onClick={() => st.clearDone(list?.id)}>
                Erledigte löschen
              </button>
            )}
          </div>
          <div className="scroll flex-1 px-3 pb-3">
            <AnimatePresence initial={false}>
              {items.map((r) => {
                const overdue = !r.done && r.due && dueDate(r.due).getTime() < now;
                const rl = st.lists.find((l) => l.id === r.listId);
                return (
                  <motion.div key={r.id} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex items-start gap-3 border-b border-[var(--border)] px-2 py-2.5">
                    <button
                      aria-label={r.done ? 'Als offen markieren' : 'Als erledigt markieren'}
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                      style={{ borderColor: rl?.color ?? color, background: r.done ? (rl?.color ?? color) : 'transparent' }}
                      onClick={() => st.toggle(r.id)}
                    >
                      {r.done && <span className="h-2 w-2 rounded-full bg-white" />}
                    </button>
                    <button className="min-w-0 flex-1 text-left" onClick={() => setDetail(r.id)}>
                      <div className={`text-[14px] ${r.done ? 'muted line-through' : ''}`}>
                        {r.priority > 0 && <span className="mr-1 font-bold text-[#ff9f0a]">{'!'.repeat(r.priority)}</span>}
                        {r.title}
                      </div>
                      {r.notes && <div className="muted truncate text-[12px]">{r.notes}</div>}
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        {r.due && <span className={overdue ? 'font-semibold text-[#ff3b30]' : 'muted'}>{dueLabel(r.due)}</span>}
                        {smart && rl && <span className="muted">{rl.name}</span>}
                      </div>
                    </button>
                    {r.flagged && <Flag size={14} className="mt-1 shrink-0 text-[#ff9f0a]" fill="currentColor" />}
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {items.length === 0 && <div className="muted mt-10 text-center text-[13px]">Keine Erinnerungen</div>}
            {sel !== 'done' && (
              <form
                className="flex items-center gap-3 px-2 py-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  addItem();
                }}
              >
                <Plus size={18} style={{ color }} />
                <input className="flex-1 bg-transparent text-[14px] outline-none" placeholder="Neue Erinnerung" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Neue Erinnerung" />
              </form>
            )}
          </div>
        </div>
      )}

      <AnimatePresence>
        {current && (
          <motion.div className="absolute inset-0 z-20 flex items-center justify-center bg-black/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && setDetail(null)}>
            <motion.div className="glass w-[min(360px,92%)] rounded-2xl p-4 shadow-2xl" initial={{ scale: 0.94 }} animate={{ scale: 1 }} exit={{ scale: 0.96 }}>
              <div className="mb-3 flex items-center">
                <div className="text-[15px] font-bold">Details</div>
                <button className="icon-btn ml-auto" aria-label="Schließen" onClick={() => setDetail(null)}>
                  <X size={15} />
                </button>
              </div>
              <input className="input mb-2 !h-9 text-[14px] font-semibold" value={current.title} onChange={(e) => st.update(current.id, { title: e.target.value })} aria-label="Titel" />
              <textarea className="input mb-2 !h-16 py-1.5" placeholder="Notizen" value={current.notes} onChange={(e) => st.update(current.id, { notes: e.target.value })} />
              <label className="mb-2 flex items-center justify-between gap-2 text-[13px]">
                Fällig
                <span className="flex items-center gap-1">
                  <input type="datetime-local" className="input !w-auto" value={current.due ?? ''} onChange={(e) => st.update(current.id, { due: e.target.value || null })} />
                  {current.due && (
                    <button className="icon-btn" aria-label="Fälligkeit entfernen" onClick={() => st.update(current.id, { due: null })}>
                      <X size={13} />
                    </button>
                  )}
                </span>
              </label>
              <div className="mb-2 flex items-center justify-between text-[13px]">
                Priorität
                <div className="segmented">
                  {(['Keine', 'Niedrig', 'Mittel', 'Hoch'] as const).map((p, i) => (
                    <button key={p} className={current.priority === i ? 'on' : ''} onClick={() => st.update(current.id, { priority: i as Reminder['priority'] })}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mb-2 flex items-center justify-between text-[13px]">
                Markiert
                <button role="switch" aria-checked={current.flagged} aria-label="Markiert" className={`switch ${current.flagged ? 'on' : ''}`} onClick={() => st.update(current.id, { flagged: !current.flagged })} />
              </div>
              <label className="mb-3 flex items-center justify-between text-[13px]">
                Liste
                <select className="input !w-auto" value={current.listId} onChange={(e) => st.update(current.id, { listId: e.target.value })}>
                  {st.lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex justify-between">
                <button
                  className="btn !text-[#ff3b30]"
                  onClick={() => {
                    st.remove(current.id);
                    setDetail(null);
                  }}
                >
                  <Trash2 size={13} /> Löschen
                </button>
                <button className="btn btn-primary" onClick={() => setDetail(null)}>
                  Fertig
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
