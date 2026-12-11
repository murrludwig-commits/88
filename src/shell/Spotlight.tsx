import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, StickyNote, CalendarDays, Calculator } from 'lucide-react';
import { useUI } from '../stores/ui';
import { isInstalled } from '../stores/settings';
import { APP_LIST } from '../os/registry';
import { AppIcon, FileIcon, FolderIcon } from '../os/AppIcon';
import { openApp } from '../stores/windows';
import { useFs, TRASH, pathOf, isImage } from '../stores/fs';
import { useNotes, noteTitle } from '../stores/notes';
import { useCalendar } from '../stores/calendar';
import { openNode } from '../os/actions';
import { fromDateKey } from '../os/utils';

interface Result {
  key: string;
  section: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  run: () => void;
}

/** Safe arithmetic evaluation for quick calculations (digits and + - * / ( ) . % only). */
function quickCalc(q: string): string | null {
  const expr = q.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/');
  if (!/^[\d\s+\-*/().%]+$/.test(expr) || !/[+\-*/%]/.test(expr)) return null;
  try {
    const v = Function(`"use strict"; return (${expr.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)')})`)() as number;
    return Number.isFinite(v) ? String(Math.round(v * 1e10) / 1e10).replace('.', ',') : null;
  } catch {
    return null;
  }
}

export function Spotlight() {
  const open = useUI((s) => s.spotlightOpen);
  const set = useUI((s) => s.set);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const nodes = useFs((f) => f.nodes);
  const notes = useNotes((n) => n.notes);
  const events = useCalendar((c) => c.events);

  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const close = () => set({ spotlightOpen: false });
    const out: Result[] = [];
    const calc = quickCalc(q);
    if (calc)
      out.push({ key: 'calc', section: 'Rechner', title: `= ${calc}`, subtitle: q, icon: <Calculator size={22} />, run: () => (close(), openApp('calculator')) });
    APP_LIST.filter((a) => isInstalled(a.id) && (a.name.toLowerCase().includes(s) || a.description.toLowerCase().includes(s))).forEach((a) =>
      out.push({ key: a.id, section: 'Apps', title: a.name, subtitle: a.description, icon: <AppIcon spec={a.icon} size={26} />, run: () => (close(), openApp(a.id)) }),
    );
    Object.values(nodes)
      .filter((n) => n.parentId && n.parentId !== TRASH && (n.name.toLowerCase().includes(s) || (n.kind === 'file' && !isImage(n) && n.content?.toLowerCase().includes(s))))
      .slice(0, 8)
      .forEach((n) =>
        out.push({
          key: n.id,
          section: 'Dateien',
          title: n.name,
          subtitle: pathOf(nodes, n.id).map((p) => p.name).join(' › '),
          icon: n.kind === 'folder' ? <FolderIcon size={24} /> : <FileIcon name={n.name} size={26} content={n.content} />,
          run: () => (close(), openNode(n)),
        }),
      );
    notes
      .filter((n) => n.body.toLowerCase().includes(s))
      .slice(0, 5)
      .forEach((n) => out.push({ key: n.id, section: 'Notizen', title: noteTitle(n), icon: <StickyNote size={20} className="text-[#e6b800]" />, run: () => (close(), openApp('notes', { noteId: n.id })) }));
    events
      .filter((e) => e.title.toLowerCase().includes(s))
      .slice(0, 5)
      .forEach((e) =>
        out.push({
          key: e.id,
          section: 'Kalender',
          title: e.title,
          subtitle: fromDateKey(e.date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (e.allDay ? '' : ` · ${e.start}`),
          icon: <CalendarDays size={20} className="text-[#ff3b30]" />,
          run: () => (close(), openApp('calendar', { date: e.date })),
        }),
      );
    out.push({
      key: 'web',
      section: 'Navigator',
      title: `„${q}“ im Navigator suchen`,
      icon: <Search size={20} />,
      run: () => (close(), openApp('safari', { url: `aurora://suche?q=${encodeURIComponent(q)}` })),
    });
    return out;
  }, [q, nodes, notes, events, set]);

  useEffect(() => {
    setSel(0);
  }, [q]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="absolute inset-0 z-[8800] flex justify-center pt-[18vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onPointerDown={(e) => e.target === e.currentTarget && set({ spotlightOpen: false })}
        >
          <motion.div
            className="glass h-fit w-[min(640px,92vw)] overflow-hidden rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,.4)]"
            initial={{ scale: 0.96, y: -10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          >
            <div className="flex items-center gap-3 px-4">
              <Search size={20} className="muted" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') set({ spotlightOpen: false });
                  if (e.key === 'ArrowDown') (e.preventDefault(), setSel((v) => Math.min(results.length - 1, v + 1)));
                  if (e.key === 'ArrowUp') (e.preventDefault(), setSel((v) => Math.max(0, v - 1)));
                  if (e.key === 'Enter') results[sel]?.run();
                }}
                placeholder="Aurora-Suche"
                className="h-14 flex-1 bg-transparent text-[22px] font-light outline-none placeholder:text-[var(--text-3)]"
              />
            </div>
            {results.length > 0 && (
              <div className="scroll max-h-[50vh] border-t border-[var(--border)] py-1">
                {results.map((r, i) => (
                  <div key={r.key}>
                    {(i === 0 || results[i - 1].section !== r.section) && <div className="px-4 pb-1 pt-2 text-[11px] font-semibold text-[var(--text-3)]">{r.section}</div>}
                    <button
                      className={`mx-2 flex w-[calc(100%-16px)] items-center gap-3 rounded-lg px-2 py-1.5 text-left ${i === sel ? 'bg-[var(--accent)] text-white' : ''}`}
                      onMouseEnter={() => setSel(i)}
                      onClick={r.run}
                    >
                      <span className="flex w-7 justify-center">{r.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px]">{r.title}</span>
                        {r.subtitle && <span className={`block truncate text-[11px] ${i === sel ? 'text-white/75' : 'muted'}`}>{r.subtitle}</span>}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
