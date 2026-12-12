import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, Pause, Play, SkipForward, Music2, Wifi, WifiOff, Coins, Trophy, Layers, HardDrive, Settings2 } from 'lucide-react';
import { useWidgets, WIDGET_SIZES, WIDGET_CATALOG, type WidgetInstance, type WidgetSize, type WidgetType } from '../stores/widgets';
import { useNow, useSplitView, useViewport } from '../os/hooks';
import { useCalendar, eventsOn } from '../stores/calendar';
import { useGame, highscore } from '../stores/game';
import { useNotes, noteTitle, notePreview } from '../stores/notes';
import { useMusic, TRACKS } from '../stores/music';
import { useSettings } from '../stores/settings';
import { useWindows, openApp, MENUBAR_H } from '../stores/windows';
import { useFs, nodeSize, ROOT } from '../stores/fs';
import { useDisk } from '../stores/device';
import { BatteryGlyph, useBattery } from '../os/system';
import { MONTHS, WEEKDAYS_SHORT, toDateKey, formatBytes } from '../os/utils';
import { LEVEL_COUNT, ACHIEVEMENTS } from '../apps/quest/data';
import { useUI } from '../stores/ui';
import { useWeather, describeCode } from '../stores/weather';

const bootTime = Date.now();

/* ---------------- Widget contents ---------------- */
function ClockWidget({ w }: { w: WidgetInstance }) {
  const now = useNow(1000);
  const analog = w.options.style !== 'digital';
  const h = now.getHours() % 12;
  const m = now.getMinutes();
  const s = now.getSeconds();
  const face = (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <circle cx="50" cy="50" r="48" fill="var(--panel-solid)" />
      {Array.from({ length: 12 }).map((_, i) => (
        <text key={i} x={50 + 37 * Math.sin((i + 1) * (Math.PI / 6))} y={53.5 - 37 * Math.cos((i + 1) * (Math.PI / 6))} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--text)">
          {i + 1}
        </text>
      ))}
      <line x1="50" y1="50" x2={50 + 22 * Math.sin(((h + m / 60) * Math.PI) / 6)} y2={50 - 22 * Math.cos(((h + m / 60) * Math.PI) / 6)} stroke="var(--text)" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="50" y1="50" x2={50 + 32 * Math.sin(((m + s / 60) * Math.PI) / 30)} y2={50 - 32 * Math.cos(((m + s / 60) * Math.PI) / 30)} stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="50" y1="50" x2={50 + 36 * Math.sin((s * Math.PI) / 30)} y2={50 - 36 * Math.cos((s * Math.PI) / 30)} stroke="#ff9f0a" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="50" cy="50" r="2.5" fill="#ff9f0a" />
    </svg>
  );
  const cities = [
    ['Berlin', 'Europe/Berlin'],
    ['New York', 'America/New_York'],
    ['Tokio', 'Asia/Tokyo'],
  ];
  return (
    <div className="flex h-full items-center gap-3 p-3">
      <div className="flex h-full flex-1 items-center justify-center">
        {analog ? (
          <div className="aspect-square h-full max-h-[134px]">{face}</div>
        ) : (
          <div className="text-center">
            <div className="text-[44px] font-semibold leading-none tabular-nums">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</div>
            <div className="muted mt-1 text-[12px]">{now.toLocaleDateString('de-DE', { weekday: 'long' })}</div>
          </div>
        )}
      </div>
      {w.size !== 's' && (
        <div className="flex flex-1 flex-col justify-center gap-2">
          {cities.map(([c, tz]) => (
            <div key={c} className="flex items-baseline justify-between">
              <span className="text-[12px] font-medium">{c}</span>
              <span className="text-[18px] font-semibold tabular-nums">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: tz })}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CalendarWidget({ w }: { w: WidgetInstance }) {
  const now = useNow(60_000);
  const events = useCalendar((c) => c.events);
  const upcoming = useMemo(
    () => events.filter((e) => e.date >= toDateKey(now)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, w.size === 'l' ? 4 : 3),
    [events, now, w.size],
  );
  const today = eventsOn(events, toDateKey(now));
  const header = (
    <div>
      <div className="text-[11px] font-semibold uppercase text-[#ff3b30]">{now.toLocaleDateString('de-DE', { weekday: 'long' })}</div>
      <div className="text-[38px] font-light leading-none">{now.getDate()}</div>
    </div>
  );
  const list = (
    <div className="flex flex-col gap-1">
      {(w.size === 's' ? today.slice(0, 2) : upcoming).map((e) => (
        <div key={e.id} className="flex gap-1.5 text-[11px] leading-tight">
          <span className="w-[3px] shrink-0 rounded-full" style={{ background: e.color }} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{e.title}</span>
            <span className="muted">{e.date === toDateKey(now) ? 'Heute' : new Date(e.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })} {e.allDay ? '' : e.start}</span>
          </span>
        </div>
      ))}
      {w.size === 's' && today.length === 0 && <div className="muted text-[11px]">Keine Termine heute</div>}
    </div>
  );
  if (w.size === 's') return <div className="flex h-full flex-col justify-between p-3">{header}{list}</div>;
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const grid = (
    <div>
      <div className="mb-1 text-[11px] font-semibold text-[#ff3b30]">{MONTHS[now.getMonth()]}</div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-[9px]">
        {WEEKDAYS_SHORT.map((d) => (
          <div key={d} className="muted font-semibold">{d[0]}</div>
        ))}
        {Array.from({ length: offset }).map((_, i) => <div key={'o' + i} />)}
        {Array.from({ length: days }).map((_, i) => (
          <div key={i} className={`mx-auto flex h-[16px] w-[16px] items-center justify-center rounded-full ${i + 1 === now.getDate() ? 'bg-[#ff3b30] font-bold text-white' : ''}`}>{i + 1}</div>
        ))}
      </div>
    </div>
  );
  if (w.size === 'm') return <div className="grid h-full grid-cols-2 gap-3 p-3"><div className="flex flex-col justify-between">{header}{list}</div>{grid}</div>;
  return <div className="flex h-full flex-col gap-3 p-4">{header}{grid}<div className="border-t border-[var(--border)] pt-2">{list}</div></div>;
}

/** Weather from the shared weather store (Open-Meteo, demo fallback when offline). */
function WeatherWidget({ w }: { w: WidgetInstance }) {
  const places = useWeather((s) => s.places);
  const place = places.find((p) => p.id === w.options.place) ?? places.find((p) => p.name === w.options.city) ?? places[0];
  const f = useWeather((s) => s.forecasts[place.id]);
  const live = useWeather((s) => s.liveData);
  useEffect(() => {
    void useWeather.getState().load(place.id);
    const t = setInterval(() => void useWeather.getState().load(place.id), 15 * 60_000);
    return () => clearInterval(t);
  }, [place.id, live]);
  const d = f && describeCode(f.current.code, f.current.isDay);
  const next = f ? f.hourly.slice(1, 6) : [];
  return (
    <div className="flex h-full flex-col justify-between p-3 text-white" style={{ background: 'linear-gradient(180deg,#3a7bd5 0%,#6aa9ff 100%)' }} onDoubleClick={() => openApp('weather', { placeId: place.id })}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold">{place.name}</div>
          <div className="text-[40px] font-light leading-none">{f ? `${f.current.temp}°` : '–'}</div>
        </div>
        <div className="text-right">
          {f?.demo && <span className="rounded bg-white/20 px-1.5 text-[9px] font-semibold uppercase">Demo</span>}
          {w.size === 'm' && d && f && (
            <>
              <div className="mt-1 text-[18px] leading-none">{d.icon}</div>
              <div className="text-[11px] font-medium">
                {d.label} · H {f.daily[0].max}° T {f.daily[0].min}°
              </div>
            </>
          )}
        </div>
      </div>
      {w.size === 'm' ? (
        <div className="flex justify-between text-center text-[11px]">
          {next.map((h) => (
            <div key={h.time}>
              <div className="opacity-80">{new Date(h.time).getHours()} Uhr</div>
              <div className="text-[16px]">{describeCode(h.code).icon}</div>
              <div className="font-semibold">{h.temp}°</div>
            </div>
          ))}
        </div>
      ) : (
        d &&
        f && (
          <div>
            <div className="text-[18px]">{d.icon}</div>
            <div className="text-[12px] font-medium">{d.label}</div>
            <div className="text-[11px] opacity-85">
              H: {f.daily[0].max}° T: {f.daily[0].min}°
            </div>
          </div>
        )
      )}
    </div>
  );
}

function GameWidget({ w }: { w: WidgetInstance }) {
  const g = useGame();
  const done = Object.values(g.levels).filter((l) => l.completed).length;
  const ach = Object.keys(g.achievements).length;
  return (
    <div className="flex h-full flex-col justify-between p-3 text-white" style={{ background: 'linear-gradient(160deg,#1c2b6b,#0b1033)' }} onDoubleClick={() => openApp('quest')}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[#5cf2ff]">Desktop Quest</span>
        <Trophy size={14} className="text-[#ffd166]" />
      </div>
      <div>
        <div className="text-[30px] font-bold leading-none tabular-nums">{highscore(g.levels)}</div>
        <div className="text-[11px] opacity-70">Highscore</div>
      </div>
      <div className={`grid ${w.size === 'm' ? 'grid-cols-4' : 'grid-cols-2'} gap-1 text-[11px]`}>
        <div><span className="font-semibold">{done}/{LEVEL_COUNT}</span> <span className="opacity-60">Level</span></div>
        <div className="flex items-center gap-1"><Coins size={11} className="text-[#ffd166]" /><span className="font-semibold">{g.stats.coinsTotal}</span></div>
        {w.size === 'm' && <div><span className="font-semibold">{ach}/{ACHIEVEMENTS.length}</span> <span className="opacity-60">Erfolge</span></div>}
        {w.size === 'm' && <div><span className="font-semibold">{g.stats.enemies}</span> <span className="opacity-60">Bugs</span></div>}
      </div>
    </div>
  );
}

function NotesWidget({ w }: { w: WidgetInstance }) {
  const notes = useNotes((n) => n.notes);
  const latest = [...notes].sort((a, b) => b.updated - a.updated).slice(0, w.size === 'l' ? 4 : w.size === 'm' ? 2 : 1);
  return (
    <div className="flex h-full flex-col p-3" style={{ background: 'linear-gradient(180deg,#fff7c8 0%,#fff3a6 100%)', color: '#3b2f00' }}>
      <div className="mb-1 text-[11px] font-bold uppercase text-[#b38600]">Notizen</div>
      <div className="flex flex-1 flex-col gap-2 overflow-hidden">
        {latest.map((n) => (
          <button key={n.id} className="text-left" onDoubleClick={() => openApp('notes', { noteId: n.id })}>
            <div className="truncate text-[13px] font-semibold">{noteTitle(n)}</div>
            <div className="line-clamp-2 text-[11px] opacity-70">{notePreview(n)}</div>
          </button>
        ))}
        {latest.length === 0 && <div className="text-[12px] opacity-60">Keine Notizen</div>}
      </div>
    </div>
  );
}

function SystemWidget({ w }: { w: WidgetInstance }) {
  const battery = useBattery();
  const wifi = useSettings((s) => s.wifiOn);
  const windows = useWindows((s) => s.windows.length);
  const nodes = useFs((f) => f.nodes);
  const disk = useDisk();
  const DISK_CAPACITY = disk.capacity;
  const used = disk.systemTotal + nodeSize(nodes, ROOT);
  const now = useNow(10_000);
  const uptime = Math.floor((now.getTime() - bootTime) / 60000);
  return (
    <div className="flex h-full flex-col justify-between p-3">
      <div className="text-[11px] font-bold uppercase text-[var(--text-3)]">System</div>
      <div className="flex items-center gap-2">
        <BatteryGlyph level={battery.level} charging={battery.charging} />
        <span className="text-[22px] font-semibold tabular-nums">{Math.round(battery.level * 100)} %</span>
      </div>
      <div className={`grid ${w.size === 'm' ? 'grid-cols-4' : 'grid-cols-2'} gap-1.5 text-[11px]`}>
        <div className="flex items-center gap-1">{wifi ? <Wifi size={12} /> : <WifiOff size={12} />}{wifi ? 'Online' : 'Offline'}</div>
        <div className="flex items-center gap-1"><Layers size={12} />{windows} Fenster</div>
        {w.size === 'm' && <div className="flex items-center gap-1"><HardDrive size={12} />{formatBytes(DISK_CAPACITY - used)} frei</div>}
        {w.size === 'm' && <div>Laufzeit {uptime} Min.</div>}
      </div>
    </div>
  );
}

function MusicWidget({ w }: { w: WidgetInstance }) {
  const m = useMusic();
  const t = TRACKS[m.index];
  return (
    <div className="flex h-full flex-col justify-between p-3 text-white" style={{ background: `linear-gradient(140deg, ${t.color[0]}, ${t.color[1]})` }}>
      <div className="flex items-start justify-between">
        <Music2 size={w.size === 'm' ? 36 : 28} className="opacity-90" />
        <div className="flex items-end gap-[2px]" style={{ height: 16 }}>
          {m.levels.map((l, i) => <div key={i} className="w-[3px] rounded-full bg-white" style={{ height: Math.max(3, l * 16), transition: 'height .12s' }} />)}
        </div>
      </div>
      <div>
        <div className="truncate text-[13px] font-semibold">{t.title}</div>
        <div className="truncate text-[11px] opacity-80">{t.artist}</div>
      </div>
      <div className="flex items-center gap-3" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-label="Abspielen/Pause" onClick={m.toggle}>{m.playing ? <Pause size={20} fill="#fff" /> : <Play size={20} fill="#fff" />}</button>
        <button aria-label="Weiter" onClick={m.next}><SkipForward size={17} fill="#fff" /></button>
      </div>
    </div>
  );
}

const RENDER: Record<WidgetType, (p: { w: WidgetInstance }) => React.ReactElement> = {
  clock: ClockWidget,
  calendar: CalendarWidget,
  weather: WeatherWidget,
  game: GameWidget,
  notes: NotesWidget,
  system: SystemWidget,
  music: MusicWidget,
};

/* ---------------- Frame: drag, resize, options ---------------- */
function WidgetFrame({ w }: { w: WidgetInstance }) {
  const { update, remove, editing } = useWidgets();
  const vp = useViewport();
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [preview, setPreview] = useState<WidgetSize | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const meta = WIDGET_CATALOG.find((c) => c.type === w.type)!;
  const dims = WIDGET_SIZES[preview ?? w.size];
  const pos = drag ?? { x: Math.min(w.x, vp.w - dims.w - 8), y: Math.max(MENUBAR_H + 8, Math.min(w.y, vp.h - dims.h - 90)) };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let last = pos;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      moved = true;
      last = { x: Math.round((pos.x + dx) / 4) * 4, y: Math.round((pos.y + dy) / 4) * 4 };
      setDrag(last);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      if (moved) update(w.id, last);
      setDrag(null);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const onResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const sx = e.clientX;
    const sy = e.clientY;
    const start = WIDGET_SIZES[w.size];
    let chosen = w.size;
    const move = (ev: PointerEvent) => {
      const tw = start.w + ev.clientX - sx;
      const th = start.h + ev.clientY - sy;
      chosen = meta.sizes.reduce((best, s) => {
        const d = Math.hypot(WIDGET_SIZES[s].w - tw, WIDGET_SIZES[s].h - th);
        const bd = Math.hypot(WIDGET_SIZES[best].w - tw, WIDGET_SIZES[best].h - th);
        return d < bd ? s : best;
      }, meta.sizes[0]);
      setPreview(chosen);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      update(w.id, { size: chosen });
      setPreview(null);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const Content = RENDER[w.type];
  return (
    <motion.div
      layout={!drag}
      className="absolute"
      style={{ left: pos.x, top: pos.y, width: dims.w, height: dims.h, zIndex: drag ? 3 : 2, touchAction: 'none' }}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: drag ? 1.03 : 1, rotate: editing && !drag ? [0, -0.6, 0.6, 0] : 0 }}
      exit={{ opacity: 0, scale: 0.6 }}
      transition={editing && !drag ? { rotate: { repeat: Infinity, duration: 0.35 } } : { type: 'spring', stiffness: 400, damping: 30 }}
      onPointerDown={onDown}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        useUI.getState().openContextMenu(e.clientX, e.clientY, [
          ...meta.sizes.map((s) => ({ label: `Größe: ${{ s: 'Klein', m: 'Mittel', l: 'Groß' }[s]}`, checked: w.size === s, onClick: () => update(w.id, { size: s }) })),
          { separator: true },
          { label: 'Widget anpassen …', disabled: w.type !== 'clock' && w.type !== 'weather', onClick: () => setOptionsOpen(true) },
          { label: 'Widgets bearbeiten', onClick: () => useWidgets.getState().setEditing(true) },
          { separator: true },
          { label: 'Widget entfernen', danger: true, onClick: () => remove(w.id) },
        ]);
      }}
    >
      <div
        className="h-full w-full overflow-hidden rounded-[22px] border-[0.5px] border-[var(--border)] shadow-[0_8px_30px_rgba(0,0,0,.18)]"
        style={{ background: 'var(--window-bg)', WebkitBackdropFilter: 'var(--blur)', backdropFilter: 'var(--blur)' }}
      >
        <Content w={{ ...w, size: preview ?? w.size }} />
      </div>
      {editing && (
        <>
          <button
            aria-label="Widget entfernen"
            className="absolute -left-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#8e8e93] text-white shadow"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => remove(w.id)}
          >
            <Minus size={14} strokeWidth={3} />
          </button>
          {(w.type === 'clock' || w.type === 'weather') && (
            <button
              aria-label="Widget anpassen"
              className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setOptionsOpen(true)}
            >
              <Settings2 size={13} />
            </button>
          )}
        </>
      )}
      {meta.sizes.length > 1 && (
        <div aria-label="Größe ändern" className="absolute -bottom-1 -right-1 h-5 w-5 cursor-nwse-resize rounded-br-[22px] border-b-[3px] border-r-[3px] border-white/0 hover:border-white/70" onPointerDown={onResize} />
      )}
      <AnimatePresence>
        {optionsOpen && (
          <motion.div
            className="glass absolute left-1/2 top-full z-10 mt-2 w-[220px] -translate-x-1/2 rounded-xl p-3 shadow-xl"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {w.type === 'clock' && (
              <div className="segmented w-full">
                {['analog', 'digital'].map((s) => (
                  <button key={s} className={`flex-1 ${w.options.style === s ? 'on' : ''}`} onClick={() => update(w.id, { options: { ...w.options, style: s } })}>
                    {s === 'analog' ? 'Analog' : 'Digital'}
                  </button>
                ))}
              </div>
            )}
            {w.type === 'weather' && (
              <>
                <select className="input" aria-label="Ort" value={w.options.place ?? ''} onChange={(e) => update(w.id, { options: { ...w.options, place: e.target.value } })}>
                  {useWeather.getState().places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <div className="muted mt-1 text-[11px]">Weitere Orte fügst du in der Wetter-App hinzu.</div>
              </>
            )}
            <button className="btn btn-primary mt-2 w-full" onClick={() => setOptionsOpen(false)}>
              Fertig
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function Gallery() {
  const { add, setEditing } = useWidgets();
  const [sizes, setSizes] = useState<Record<string, WidgetSize>>({});
  return (
    <motion.div
      className="glass absolute bottom-24 left-1/2 z-[6400] w-[min(720px,94vw)] -translate-x-1/2 rounded-2xl p-4 shadow-[0_30px_80px_rgba(0,0,0,.35)]"
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-[15px] font-semibold">Widgets</div>
          <div className="muted text-[12px]">Ziehen zum Verschieben · Ecke ziehen für Größe · Lange drücken für Optionen</div>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing(false)}>
          Fertig
        </button>
      </div>
      <div className="scroll grid max-h-[40vh] grid-cols-2 gap-2 sm:grid-cols-4">
        {WIDGET_CATALOG.map((c) => (
          <div key={c.type} className="card flex flex-col gap-1.5 p-2.5">
            <div className="text-[13px] font-semibold">{c.name}</div>
            <div className="muted flex-1 text-[11px] leading-snug">{c.description}</div>
            <div className="segmented">
              {c.sizes.map((s) => (
                <button key={s} className={(sizes[c.type] ?? c.sizes[0]) === s ? 'on' : ''} onClick={() => setSizes({ ...sizes, [c.type]: s })}>
                  {s.toUpperCase()}
                </button>
              ))}
            </div>
            <button className="btn" onClick={() => add(c.type, sizes[c.type] ?? c.sizes[0])}>
              <Plus size={13} /> Hinzufügen
            </button>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export function WidgetLayer() {
  const widgets = useWidgets((w) => w.widgets);
  const editing = useWidgets((w) => w.editing);
  const mobile = useSplitView();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useWidgets.getState().setEditing(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  if (mobile && !editing) return null; // phones: widgets only in edit mode to keep the home screen clean
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 [&>*]:pointer-events-auto">
      <AnimatePresence>
        {widgets.map((w) => (
          <WidgetFrame key={w.id} w={w} />
        ))}
      </AnimatePresence>
      <AnimatePresence>{editing && <Gallery />}</AnimatePresence>
    </div>
  );
}
