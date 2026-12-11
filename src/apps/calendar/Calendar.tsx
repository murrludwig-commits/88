import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus, MapPin, Trash2 } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useCalendar, eventsOn, EVENT_COLORS, type CalEvent } from '../../stores/calendar';
import { MONTHS, WEEKDAYS, WEEKDAYS_SHORT, toDateKey, fromDateKey, pad } from '../../os/utils';
import { dialogs } from '../../stores/ui';
import { useSplitView } from '../../os/hooks';

type View = 'month' | 'week' | 'day';
type Draft = Omit<CalEvent, 'id'> & { id?: string };

const HOUR_H = 44;
const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

function startOfWeek(d: Date) {
  const r = new Date(d);
  r.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return r;
}

export default function CalendarApp({ params }: WindowProps) {
  const { events, save, remove } = useCalendar();
  const mobile = useSplitView();
  const [cursor, setCursor] = useState(() => (params?.date ? fromDateKey(params.date as string) : new Date()));
  const [view, setView] = useState<View>(params?.date ? 'day' : mobile ? 'day' : 'month');
  const [draft, setDraft] = useState<Draft | null>(null);
  const todayKey = toDateKey(new Date());

  useEffect(() => {
    if (params?.date) {
      setCursor(fromDateKey(params.date as string));
      setView('day');
    }
  }, [params]);

  const shift = (dir: number) => {
    const d = new Date(cursor);
    if (view === 'month') d.setMonth(d.getMonth() + dir, 1);
    else d.setDate(d.getDate() + dir * (view === 'week' ? 7 : 1));
    setCursor(d);
  };

  const newEvent = (date = toDateKey(cursor), hour = 9) =>
    setDraft({ title: '', date, start: `${pad(hour)}:00`, end: `${pad(Math.min(23, hour + 1))}:00`, allDay: false, color: EVENT_COLORS[0], location: '', notes: '' });

  const title =
    view === 'month'
      ? `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`
      : view === 'week'
        ? `KW ${getWeek(cursor)} · ${MONTHS[startOfWeek(cursor).getMonth()]} ${cursor.getFullYear()}`
        : cursor.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = startOfWeek(first);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);

  const days = view === 'week' ? Array.from({ length: 7 }, (_, i) => new Date(startOfWeek(cursor).getFullYear(), startOfWeek(cursor).getMonth(), startOfWeek(cursor).getDate() + i)) : [cursor];

  return (
    <div className="relative flex h-full flex-col">
      <div className="toolbar flex h-[46px] shrink-0 items-center gap-2 px-3">
        <div className="min-w-0 flex-1 truncate text-[17px] font-bold">{title}</div>
        <div className="segmented max-sm:hidden">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {{ day: 'Tag', week: 'Woche', month: 'Monat' }[v]}
            </button>
          ))}
        </div>
        <button className="icon-btn" aria-label="Zurück" onClick={() => shift(-1)}>
          <ChevronLeft size={18} />
        </button>
        <button className="btn !h-9" onClick={() => setCursor(new Date())}>
          Heute
        </button>
        <button className="icon-btn" aria-label="Weiter" onClick={() => shift(1)}>
          <ChevronRight size={18} />
        </button>
        <button className="icon-btn" aria-label="Neuer Termin" onClick={() => newEvent()}>
          <Plus size={18} />
        </button>
      </div>
      {mobile && (
        <div className="segmented m-2 self-center">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {{ day: 'Tag', week: 'Woche', month: 'Monat' }[v]}
            </button>
          ))}
        </div>
      )}

      {view === 'month' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="grid grid-cols-7 border-b border-[var(--border)]">
            {WEEKDAYS_SHORT.map((d) => (
              <div key={d} className="muted py-1 pr-2 text-right text-[11px] font-semibold">
                {d}
              </div>
            ))}
          </div>
          <div className="grid flex-1 grid-cols-7 grid-rows-6">
            {monthCells.map((d) => {
              const key = toDateKey(d);
              const evs = eventsOn(events, key);
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div
                  key={key}
                  className={`min-h-0 overflow-hidden border-b border-r border-[var(--border)] p-1 ${inMonth ? '' : 'opacity-40'} ${d.getDay() === 0 || d.getDay() === 6 ? 'bg-[var(--hover)]' : ''}`}
                  onDoubleClick={() => newEvent(key)}
                  onClick={() => mobile && (setCursor(d), setView('day'))}
                >
                  <div className="flex justify-end">
                    <button
                      className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] ${key === todayKey ? 'bg-[#ff3b30] font-bold text-white' : ''}`}
                      onClick={(e) => (e.stopPropagation(), setCursor(d), setView('day'))}
                    >
                      {d.getDate()}
                    </button>
                  </div>
                  <div className="flex flex-col gap-[2px]">
                    {evs.slice(0, mobile ? 2 : 3).map((e) =>
                      mobile ? (
                        <div key={e.id} className="h-1.5 rounded-full" style={{ background: e.color }} />
                      ) : (
                        <button
                          key={e.id}
                          className="truncate rounded px-1 text-left text-[11px] leading-[16px]"
                          style={{ background: `color-mix(in srgb, ${e.color} 22%, transparent)`, color: e.color }}
                          onClick={(ev) => (ev.stopPropagation(), setDraft(e))}
                        >
                          {!e.allDay && <span className="font-semibold">{e.start} </span>}
                          {e.title}
                        </button>
                      ),
                    )}
                    {evs.length > 3 && !mobile && <span className="muted pl-1 text-[10px]">+{evs.length - 3} weitere</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex border-b border-[var(--border)] pl-12">
            {days.map((d) => {
              const key = toDateKey(d);
              const allDay = eventsOn(events, key).filter((e) => e.allDay);
              return (
                <div key={key} className="min-w-0 flex-1 border-l border-[var(--border)] px-1 py-1">
                  <button className="flex items-center gap-1 text-[12px]" onClick={() => (setCursor(d), setView('day'))}>
                    <span className="muted">{view === 'week' ? WEEKDAYS_SHORT[(d.getDay() + 6) % 7] : WEEKDAYS[d.getDay()]}</span>
                    <span className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 font-semibold ${key === todayKey ? 'bg-[#ff3b30] text-white' : ''}`}>{d.getDate()}</span>
                  </button>
                  {allDay.map((e) => (
                    <button key={e.id} className="mt-0.5 block w-full truncate rounded px-1 text-left text-[11px] text-white" style={{ background: e.color }} onClick={() => setDraft(e)}>
                      {e.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="scroll relative flex-1">
            <div className="relative flex" style={{ height: HOUR_H * 24 }}>
              <div className="w-12 shrink-0">
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="muted relative text-right text-[10px]" style={{ height: HOUR_H }}>
                    <span className="absolute -top-1.5 right-2">{h > 0 ? `${pad(h)}:00` : ''}</span>
                  </div>
                ))}
              </div>
              {days.map((d) => {
                const key = toDateKey(d);
                const evs = eventsOn(events, key).filter((e) => !e.allDay);
                return (
                  <div key={key} className="relative min-w-0 flex-1 border-l border-[var(--border)]">
                    {Array.from({ length: 24 }, (_, h) => (
                      <div key={h} className="border-t border-[var(--border)]" style={{ height: HOUR_H }} onDoubleClick={() => newEvent(key, h)} onClick={() => mobile && newEvent(key, h)} />
                    ))}
                    {key === todayKey && <NowLine />}
                    {evs.map((e) => {
                      const top = (minutes(e.start) / 60) * HOUR_H;
                      const h = Math.max(20, ((minutes(e.end) - minutes(e.start)) / 60) * HOUR_H);
                      return (
                        <button
                          key={e.id}
                          className="absolute left-1 right-1 overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-[11px]"
                          style={{ top, height: h, borderColor: e.color, background: `color-mix(in srgb, ${e.color} 22%, var(--window-solid))` }}
                          onClick={() => setDraft(e)}
                        >
                          <div className="truncate font-semibold" style={{ color: e.color }}>{e.title}</div>
                          <div className="muted truncate">{e.start}–{e.end}{e.location ? ` · ${e.location}` : ''}</div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {draft && (
          <EventEditor
            draft={draft}
            onCancel={() => setDraft(null)}
            onSave={(d) => {
              save(d);
              setDraft(null);
            }}
            onDelete={
              draft.id
                ? async () => {
                    if (await dialogs.confirm('Termin löschen?', { message: `„${draft.title}“ wird gelöscht.`, danger: true, confirmLabel: 'Löschen' })) {
                      remove(draft.id!);
                      setDraft(null);
                    }
                  }
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function getWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
}

function NowLine() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const top = ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_H;
  return (
    <div className="pointer-events-none absolute left-0 right-0 z-10 flex items-center" style={{ top }}>
      <div className="-ml-1 h-2 w-2 rounded-full bg-[#ff3b30]" />
      <div className="h-[1.5px] flex-1 bg-[#ff3b30]" />
    </div>
  );
}

function EventEditor({ draft, onCancel, onSave, onDelete }: { draft: Draft; onCancel: () => void; onSave: (d: Draft) => void; onDelete?: () => void }) {
  const [d, setD] = useState<Draft>(draft);
  const invalid = !d.title.trim() || (!d.allDay && minutes(d.end) <= minutes(d.start));
  const set = (p: Partial<Draft>) => setD({ ...d, ...p });
  return (
    <motion.div className="absolute inset-0 z-20 flex items-center justify-center bg-black/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <motion.form
        className="glass w-[min(340px,92%)] rounded-2xl p-4 shadow-2xl"
        initial={{ scale: 0.92, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) onSave({ ...d, title: d.title.trim() });
        }}
      >
        <div className="mb-3 text-[15px] font-bold">{draft.id ? 'Termin bearbeiten' : 'Neuer Termin'}</div>
        <input className="input mb-2 !h-9 text-[14px] font-semibold" autoFocus placeholder="Titel" value={d.title} onChange={(e) => set({ title: e.target.value })} />
        <div className="relative mb-2">
          <MapPin size={13} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-7" placeholder="Ort" value={d.location} onChange={(e) => set({ location: e.target.value })} />
        </div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px]">Ganztägig</span>
          <button type="button" aria-label="Ganztägig" className={`switch ${d.allDay ? 'on' : ''}`} onClick={() => set({ allDay: !d.allDay })} />
        </div>
        <label className="mb-2 flex items-center justify-between gap-2 text-[13px]">
          Datum
          <input type="date" className="input !w-auto" value={d.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </label>
        {!d.allDay && (
          <div className="mb-2 flex items-center justify-between gap-2 text-[13px]">
            Zeit
            <span className="flex items-center gap-1">
              <input type="time" className="input !w-auto" value={d.start} onChange={(e) => set({ start: e.target.value })} />–
              <input type="time" className="input !w-auto" value={d.end} onChange={(e) => set({ end: e.target.value })} />
            </span>
          </div>
        )}
        {!d.allDay && minutes(d.end) <= minutes(d.start) && <div className="mb-2 text-[11px] text-[#ff3b30]">Das Ende muss nach dem Beginn liegen.</div>}
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px]">Farbe</span>
          <div className="flex gap-1.5">
            {EVENT_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Farbe ${c}`} className="h-5 w-5 rounded-full" style={{ background: c, outline: d.color === c ? `2px solid ${c}` : 'none', outlineOffset: 2 }} onClick={() => set({ color: c })} />
            ))}
          </div>
        </div>
        <textarea className="input !h-16 py-1.5" placeholder="Notizen" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        <div className="mt-3 flex gap-2">
          {onDelete && (
            <button type="button" className="icon-btn !text-[#ff3b30]" aria-label="Termin löschen" onClick={onDelete}>
              <Trash2 size={16} />
            </button>
          )}
          <div className="flex-1" />
          <button type="button" className="btn" onClick={onCancel}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn-primary" disabled={invalid}>
            Sichern
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}
