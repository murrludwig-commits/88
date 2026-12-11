import { useEffect, useState } from 'react';
import { Globe, AlarmClock, Timer as TimerIcon, Watch, Plus, Trash2, Pause, Play, X, RotateCcw } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useClock, swElapsed, timerRemaining, fmtDuration, type Alarm, type TimerState } from '../../stores/clock';
import { chime } from '../../os/scheduler';

type Tab = 'world' | 'alarm' | 'stopwatch' | 'timer';

const ZONES: [string, string][] = [
  ['Europe/Berlin', 'Berlin'],
  ['Europe/London', 'London'],
  ['Europe/Istanbul', 'Istanbul'],
  ['America/New_York', 'New York'],
  ['America/Los_Angeles', 'Los Angeles'],
  ['America/Sao_Paulo', 'São Paulo'],
  ['Asia/Dubai', 'Dubai'],
  ['Asia/Kolkata', 'Mumbai'],
  ['Asia/Tokyo', 'Tokio'],
  ['Asia/Shanghai', 'Peking'],
  ['Australia/Sydney', 'Sydney'],
  ['Pacific/Auckland', 'Auckland'],
];
const cityName = (tz: string) => ZONES.find((z) => z[0] === tz)?.[1] ?? tz.split('/').pop()!.replace('_', ' ');
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((v) => v + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

function MiniClock({ date, size = 74 }: { date: Date; size?: number }) {
  const h = date.getHours() % 12, m = date.getMinutes(), s = date.getSeconds();
  const night = date.getHours() < 6 || date.getHours() >= 19;
  const fg = night ? '#fff' : '#1d1d1f';
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <circle cx="50" cy="50" r="48" fill={night ? '#1c1c1e' : '#fff'} stroke="var(--border)" />
      {Array.from({ length: 12 }).map((_, i) => (
        <line key={i} x1="50" y1="8" x2="50" y2={i % 3 ? 12 : 15} stroke={fg} strokeWidth={i % 3 ? 1.5 : 3} transform={`rotate(${i * 30} 50 50)`} />
      ))}
      <line x1="50" y1="50" x2="50" y2="28" stroke={fg} strokeWidth="5" strokeLinecap="round" transform={`rotate(${(h + m / 60) * 30} 50 50)`} />
      <line x1="50" y1="50" x2="50" y2="16" stroke={fg} strokeWidth="3" strokeLinecap="round" transform={`rotate(${(m + s / 60) * 6} 50 50)`} />
      <line x1="50" y1="56" x2="50" y2="14" stroke="#ff9f0a" strokeWidth="1.5" transform={`rotate(${s * 6} 50 50)`} />
      <circle cx="50" cy="50" r="3" fill="#ff9f0a" />
    </svg>
  );
}

function zoned(tz: string) {
  // Build a Date whose local fields show the wall time in `tz`
  return new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
}

function World() {
  useTick(1000);
  const { cities, addCity, removeCity } = useClock();
  const [adding, setAdding] = useState(false);
  const local = new Date();
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center">
        <div className="text-[20px] font-bold">Weltuhr</div>
        <button className="btn ml-auto" onClick={() => setAdding(!adding)}>
          <Plus size={14} /> Stadt
        </button>
      </div>
      {adding && (
        <div className="card mb-3 flex flex-wrap gap-1.5 p-2">
          {ZONES.filter((z) => !cities.includes(z[0])).map(([tz, name]) => (
            <button key={tz} className="btn !h-9" onClick={() => (addCity(tz), setAdding(false))}>
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {cities.map((tz) => {
          const d = zoned(tz);
          const diffH = Math.round((d.getTime() - local.getTime()) / 3600000);
          const dayDiff = d.getDate() !== local.getDate() ? (d.getTime() > local.getTime() ? 'Morgen' : 'Gestern') : 'Heute';
          return (
            <div key={tz} className="card group flex items-center gap-3 p-3">
              <MiniClock date={d} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">{cityName(tz)}</div>
                <div className="muted text-[12px]">
                  {dayDiff}, {diffH === 0 ? 'gleiche Zeit' : `${diffH > 0 ? '+' : ''}${diffH} Std.`}
                </div>
                <div className="text-[24px] font-light tabular-nums">{d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</div>
              </div>
              <button aria-label={`${cityName(tz)} entfernen`} className="icon-btn opacity-0 group-hover:opacity-100 max-sm:opacity-100" onClick={() => removeCity(tz)}>
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AlarmEditor({ initial, onDone }: { initial?: Alarm; onDone: () => void }) {
  const save = useClock((c) => c.saveAlarm);
  const [time, setTime] = useState(initial?.time ?? '07:00');
  const [label, setLabel] = useState(initial?.label ?? 'Wecker');
  const [days, setDays] = useState<number[]>(initial?.days ?? []);
  return (
    <div className="card mb-3 flex flex-col gap-2 p-3">
      <input type="time" className="input !h-12 !w-auto self-start text-[26px]" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} aria-label="Weckzeit" />
      <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bezeichnung" />
      <div className="flex flex-wrap gap-1">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <button
            key={d}
            className={`h-8 w-9 rounded-full text-[12px] font-semibold ${days.includes(d) ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`}
            onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}
          >
            {DAYS[d]}
          </button>
        ))}
        <span className="muted self-center pl-2 text-[11px]">{days.length ? 'Wiederholen' : 'Einmalig'}</span>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onDone}>
          Abbrechen
        </button>
        <button
          className="btn btn-primary"
          onClick={() => {
            save({ id: initial?.id, time, label, days, enabled: true });
            onDone();
          }}
        >
          Sichern
        </button>
      </div>
    </div>
  );
}

function Alarms() {
  const { alarms, toggleAlarm, removeAlarm } = useClock();
  const [editing, setEditing] = useState<Alarm | 'new' | null>(null);
  const sorted = [...alarms].sort((a, b) => a.time.localeCompare(b.time));
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center">
        <div className="text-[20px] font-bold">Wecker</div>
        <button className="btn ml-auto" onClick={() => setEditing('new')}>
          <Plus size={14} /> Wecker
        </button>
      </div>
      {editing && <AlarmEditor initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      {sorted.length === 0 && <div className="muted mt-6 text-center text-[13px]">Keine Wecker</div>}
      <div className="card">
        {sorted.map((a) => (
          <div key={a.id} className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3 last:border-0">
            <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(a)}>
              <div className={`text-[34px] font-light leading-none tabular-nums ${a.enabled ? '' : 'opacity-40'}`}>{a.time}</div>
              <div className="muted mt-1 truncate text-[12px]">
                {a.label} · {a.days.length === 7 ? 'Täglich' : a.days.length ? a.days.slice().sort().map((d) => DAYS[d]).join(', ') : 'Einmalig'}
              </div>
            </button>
            <button aria-label="Wecker löschen" className="icon-btn" onClick={() => removeAlarm(a.id)}>
              <Trash2 size={15} />
            </button>
            <button role="switch" aria-checked={a.enabled} aria-label="Wecker aktiv" className={`switch ${a.enabled ? 'on' : ''}`} onClick={() => toggleAlarm(a.id)} />
          </div>
        ))}
      </div>
      <div className="muted mt-3 text-[11px]">Wecker klingeln, solange Aurora OS geöffnet ist – auch wenn die Uhr-App geschlossen ist.</div>
    </div>
  );
}

function Stopwatch() {
  useTick(31);
  const { stopwatch: sw, swStart, swStop, swLap, swReset } = useClock();
  const running = !!sw.startedAt;
  const total = swElapsed(sw);
  const prevLaps = sw.laps.reduce((a, b) => a + b, 0);
  const laps = [...sw.laps, ...(total > 0 ? [total - prevLaps] : [])];
  const done = sw.laps;
  const min = done.length > 1 ? Math.min(...done) : -1;
  const max = done.length > 1 ? Math.max(...done) : -1;
  return (
    <div className="flex h-full flex-col items-center p-4">
      <div className="my-8 text-[clamp(44px,10vw,76px)] font-extralight tabular-nums">{fmtDuration(total, true)}</div>
      <div className="flex w-full max-w-[360px] justify-between">
        <button className="h-20 w-20 rounded-full bg-[var(--input-bg)] text-[14px] font-semibold" onClick={running ? swLap : swReset} disabled={!running && total === 0}>
          {running ? 'Runde' : 'Zurücksetzen'}
        </button>
        <button className={`h-20 w-20 rounded-full text-[15px] font-semibold ${running ? 'bg-[#ff3b30]/20 text-[#ff453a]' : 'bg-[#30d158]/20 text-[#30d158]'}`} onClick={running ? swStop : swStart}>
          {running ? 'Stopp' : 'Start'}
        </button>
      </div>
      <div className="scroll mt-4 w-full max-w-[360px] flex-1">
        {laps
          .map((l, i) => ({ l, i }))
          .reverse()
          .map(({ l, i }) => (
            <div key={i} className={`flex justify-between border-b border-[var(--border)] py-2 text-[14px] tabular-nums ${l === min ? 'text-[#30d158]' : l === max ? 'text-[#ff453a]' : ''}`}>
              <span>Runde {i + 1}</span>
              <span>{fmtDuration(l, true)}</span>
            </div>
          ))}
      </div>
    </div>
  );
}

function TimerCard({ t }: { t: TimerState }) {
  const { pauseTimer, resumeTimer, resetTimer, cancelTimer, addTime } = useClock();
  const rem = timerRemaining(t);
  const frac = t.duration ? rem / t.duration : 0;
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <div className="card flex items-center gap-3 p-3">
      <div className="relative shrink-0">
        <svg width="80" height="80" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r={R} fill="none" stroke="var(--border-strong)" strokeWidth="5" />
          <circle cx="40" cy="40" r={R} fill="none" stroke="#ff9f0a" strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 40 40)" style={{ transition: 'stroke-dashoffset .2s linear' }} />
        </svg>
        {!t.endAt && <Pause size={14} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#ff9f0a]" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[30px] font-extralight leading-none tabular-nums">{fmtDuration(rem + 999)}</div>
        <div className="muted mt-1 truncate text-[12px]">
          {t.label} · {fmtDuration(t.duration)} {t.endAt ? '' : '· pausiert'}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          <button className="btn !h-9" onClick={() => (t.endAt ? pauseTimer(t.id) : resumeTimer(t.id))}>
            {t.endAt ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />} {t.endAt ? 'Pause' : 'Fortsetzen'}
          </button>
          <button className="btn !h-9" onClick={() => addTime(t.id, 60000)}>
            +1 Min.
          </button>
          <button className="btn !h-9" onClick={() => resetTimer(t.id)}>
            <RotateCcw size={12} /> Zurücksetzen
          </button>
        </div>
      </div>
      <button aria-label="Timer löschen" className="icon-btn self-start" onClick={() => cancelTimer(t.id)}>
        <X size={15} />
      </button>
    </div>
  );
}

function TimerView() {
  useTick(200);
  const { timers, startTimer } = useClock();
  const [h, setH] = useState(0);
  const [m, setM] = useState(5);
  const [s, setS] = useState(0);
  const [label, setLabel] = useState('Timer');
  const presets = [1, 3, 5, 10, 15, 30];
  const total = (h * 3600 + m * 60 + s) * 1000;
  const field = (v: number, set: (n: number) => void, max: number, name: string) => (
    <label className="flex flex-col items-center gap-1">
      <input aria-label={name} type="number" min={0} max={max} value={v} onChange={(e) => set(Math.max(0, Math.min(max, Number(e.target.value) || 0)))} className="input !h-14 !w-[78px] text-center text-[28px] font-light tabular-nums" />
      <span className="muted text-[11px]">{name}</span>
    </label>
  );
  return (
    <div className="flex flex-col items-center gap-4 p-4">
      <div className="flex items-start gap-2">
        {field(h, setH, 23, 'Std.')}
        <span className="pt-2 text-[28px]">:</span>
        {field(m, setM, 59, 'Min.')}
        <span className="pt-2 text-[28px]">:</span>
        {field(s, setS, 59, 'Sek.')}
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {presets.map((p) => (
          <button key={p} className="btn !h-9" onClick={() => (setH(0), setM(p), setS(0))}>
            {p} Min.
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <input className="input !w-[200px] text-center" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bezeichnung" aria-label="Timer-Bezeichnung" />
        <button className="btn" onClick={() => chime(1)}>
          Ton testen
        </button>
        <button className="btn btn-primary" disabled={total <= 0} onClick={() => startTimer(total, label || 'Timer')}>
          <Play size={13} fill="currentColor" /> Timer starten
        </button>
      </div>
      <div className="flex w-full max-w-[520px] flex-col gap-2">
        {timers.length === 0 && <div className="muted mt-4 text-center text-[13px]">Keine aktiven Timer – du kannst mehrere gleichzeitig starten.</div>}
        {timers.map((t) => (
          <TimerCard key={t.id} t={t} />
        ))}
      </div>
      {timers.length > 0 && <div className="muted text-[11px]">Timer laufen weiter, auch wenn die App minimiert oder geschlossen ist – die Dynamic Island zeigt sie an.</div>}
    </div>
  );
}

export default function ClockApp(_: WindowProps) {
  const [tab, setTab] = useState<Tab>('world');
  const timerRunning = useClock((c) => c.timers.length > 0);
  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'world', label: 'Weltuhr', icon: Globe },
    { id: 'alarm', label: 'Wecker', icon: AlarmClock },
    { id: 'stopwatch', label: 'Stoppuhr', icon: Watch },
    { id: 'timer', label: 'Timer', icon: TimerIcon },
  ];
  return (
    <div className="flex h-full flex-col">
      <div className="scroll min-h-0 flex-1">
        {tab === 'world' && <World />}
        {tab === 'alarm' && <Alarms />}
        {tab === 'stopwatch' && <Stopwatch />}
        {tab === 'timer' && <TimerView />}
      </div>
      <div className="toolbar flex shrink-0 justify-around border-t border-[var(--border)] py-1.5">
        {tabs.map((t) => (
          <button key={t.id} className={`relative flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${tab === t.id ? 'text-[#ff9f0a]' : 'muted'}`} onClick={() => setTab(t.id)}>
            <t.icon size={20} />
            {t.label}
            {t.id === 'timer' && timerRunning && <span className="absolute right-3 top-1 h-2 w-2 rounded-full bg-[#ff9f0a]" />}
          </button>
        ))}
      </div>
    </div>
  );
}
