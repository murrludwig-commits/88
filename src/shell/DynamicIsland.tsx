import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Pause, Play, SkipBack, SkipForward, Plus, RotateCcw, Square, Flag, ExternalLink, Trophy, X, Music2, Timer, Watch, Download,
  PackagePlus, Gamepad2, CalendarDays, Wifi, WifiOff, Bluetooth, BellOff, Moon, Sun, Settings2, Shuffle, Repeat, Repeat1, Volume2,
  SunMedium, ListMusic, Sparkles, Speaker, Headphones, Bell, Trash2, Maximize2, LayoutGrid, Globe,
} from 'lucide-react';
import { useIsland, type IslandTransient } from '../stores/island';
import { useAssistant } from '../stores/assistant';
import { AssistantPanel, AssistantOrb } from './AssistantPanel';
import { useActivities, sortedActivities, primaryActivity, ACTIVITY_LABELS, type Activity } from '../stores/activities';
import { useMusic, TRACKS, trackLength } from '../stores/music';
import { useSettings } from '../stores/settings';
import { useWindows, openApp } from '../stores/windows';
import { useClock, fmtDuration } from '../stores/clock';
import { useNotifications, groupByApp, FOCUS_LABELS } from '../stores/notifications';
import { useReminders, dueDate } from '../stores/reminders';
import { useCalendar, eventsOn } from '../stores/calendar';
import { useGame, highscore } from '../stores/game';
import { useUI } from '../stores/ui';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { BatteryGlyph, useBattery } from '../os/system';
import { useSplitView, useNow, useResolvedDark } from '../os/hooks';
import { relativeTime, toDateKey } from '../os/utils';
import { bus, type FocusMode } from '../os/events';
import { toggleBrowserFullscreen, useBrowserFullscreen } from '../os/fullscreen';
import type { AppId } from '../os/types';

/* ------------------------------------------------------------------ helpers */

const ACTION_ICONS: Record<string, React.ComponentType<{ size?: number; fill?: string }>> = {
  prev: SkipBack, next: SkipForward, play: Play, pause: Pause, plus: Plus, reset: RotateCcw, stop: Square, flag: Flag, open: ExternalLink, trophy: Trophy,
};
const TYPE_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  music: Music2, timer: Timer, stopwatch: Watch, download: Download, install: PackagePlus, game: Gamepad2, calendar: CalendarDays, web: Globe,
};
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const sys = (icon: string, title: string, body?: string) => bus.emit('system:message', { icon, title, body });

function useIslandConfig() {
  const island = useSettings((s) => s.island);
  const animations = useSettings((s) => s.animations);
  const scale = { s: 0.88, m: 1, l: 1.12 }[island.size];
  const spring = !animations
    ? { duration: 0 }
    : island.speed === 'slow'
      ? { type: 'spring' as const, stiffness: 200, damping: 26, mass: 1 }
      : island.speed === 'fast'
        ? { type: 'spring' as const, stiffness: 650, damping: 36, mass: 0.7 }
        : { type: 'spring' as const, stiffness: 400, damping: 30, mass: 0.9 };
  return { island, scale, spring, colors: island.colors };
}

function Ring({ value, size, color, stroke = 3 }: { value: number; size: number; color: string; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} style={{ transition: 'stroke-dashoffset .4s linear' }} />
    </svg>
  );
}

function Bars({ levels, color, h }: { levels: number[]; color: string; h: number }) {
  return (
    <div className="flex items-end gap-[2px]" style={{ height: h }}>
      {levels.map((l, i) => (
        <motion.div key={i} className="w-[3px] rounded-full" style={{ background: color }} animate={{ height: Math.max(3, l * h) }} transition={{ type: 'spring', stiffness: 500, damping: 25 }} />
      ))}
    </div>
  );
}

function Artwork({ size, index }: { size: number; index?: number }) {
  const cur = useMusic((m) => m.index);
  const t = TRACKS[index ?? cur];
  return (
    <div className="flex shrink-0 items-center justify-center text-white" style={{ width: size, height: size, borderRadius: size * 0.25, background: `linear-gradient(135deg, ${t.color[0]}, ${t.color[1]})` }}>
      <Music2 size={size * 0.5} />
    </div>
  );
}

/** Small visual for an activity: artwork, progress ring or icon in the type color. */
function Glyph({ a, size }: { a: Activity; size: number }) {
  const { colors } = useIslandConfig();
  const color = colors[a.type];
  if (a.type === 'music') return <Artwork size={size} />;
  const Icon = TYPE_ICONS[a.icon] ?? TYPE_ICONS[a.type];
  if (a.progress != null && (a.type === 'timer' || a.type === 'download'))
    return (
      <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size, color }}>
        <div className="absolute inset-0">
          <Ring value={a.progress} size={size} color={color} stroke={Math.max(2, size / 9)} />
        </div>
        <Icon size={size * 0.46} />
      </div>
    );
  return (
    <div className="flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, color, background: `color-mix(in srgb, ${color} 20%, transparent)` }}>
      <Icon size={size * 0.55} />
    </div>
  );
}

function ActionButtons({ a, big }: { a: Activity; big?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {a.actions.map((act) => {
        const Icon = ACTION_ICONS[act.icon] ?? Play;
        return (
          <button
            key={act.id}
            aria-label={act.label}
            title={act.label}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition active:scale-95 ${act.primary ? 'bg-white text-black' : 'bg-white/12 text-white hover:bg-white/20'}`}
            onClick={(e) => {
              e.stopPropagation();
              act.run();
            }}
          >
            <Icon size={big ? 16 : 13} fill={act.icon === 'play' || act.icon === 'pause' || act.icon === 'prev' || act.icon === 'next' ? 'currentColor' : 'none'} />
            {!['prev', 'next'].includes(act.icon) && act.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ transient views */

function TransientView({ t, onClose }: { t: IslandTransient; onClose: () => void }) {
  if (t.kind === 'launch' || t.kind === 'close')
    return (
      <div className="flex h-full items-center gap-3 px-3">
        <AppIcon spec={APPS[t.appId].icon} size={26} />
        <div className="min-w-0 flex-1 truncate text-[13px] font-semibold">{t.label}</div>
        {t.kind === 'launch' ? <div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-white" style={{ animation: 'spin-slow .7s linear infinite' }} /> : <span className="text-[11px] text-white/55">Beendet</span>}
      </div>
    );
  if (t.kind === 'notification') {
    const accent = t.priority === 'critical' ? '#ff453a' : t.priority === 'high' ? '#ff9f0a' : undefined;
    return (
      <div className="flex h-full items-center gap-3 pl-4 pr-2">
        <div className="relative">
          {t.appId ? <AppIcon spec={APPS[t.appId].icon} size={38} /> : <div className="flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-white/15 text-xl">{t.icon ?? '🔔'}</div>}
          {t.count > 1 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff453a] px-1 text-[10px] font-bold">{t.count}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-[13px] font-semibold" style={{ color: accent }}>
            {t.icon && t.appId && <span>{t.icon}</span>}
            <span className="truncate">{t.count > 1 ? `${t.count} Mitteilungen · ${t.appId ? APPS[t.appId].name : 'System'}` : t.title}</span>
          </div>
          <div className="line-clamp-2 text-[12px] leading-snug text-white/65">{t.count > 1 ? `Neueste: ${t.title}` : t.body}</div>
        </div>
        <button aria-label="Mitteilung schließen" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" onClick={(e) => (e.stopPropagation(), onClose())}>
          <X size={13} />
        </button>
      </div>
    );
  }
  if (t.kind === 'system')
    return (
      <div className="flex h-full items-center gap-3 px-4">
        <span className="text-xl">{t.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">{t.title}</div>
          {t.body && <div className="truncate text-[11px] text-white/60">{t.body}</div>}
        </div>
      </div>
    );
  return (
    <div className="flex h-full items-center gap-3 px-4">
      <motion.span className="text-2xl" initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }}>
        {t.icon}
      </motion.span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-[#ffd166]">{t.title}</div>
        {t.body && <div className="truncate text-[12px] text-white/65">{t.body}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ interactive panels */

function MusicPanel() {
  const m = useMusic();
  const volume = useSettings((s) => s.volume);
  const bt = useSettings((s) => s.bluetoothOn);
  const set = useSettings((s) => s.set);
  const { colors } = useIslandConfig();
  const [list, setList] = useState(false);
  const t = TRACKS[m.index];
  const len = trackLength(t);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Artwork size={54} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{t.title}</div>
          <div className="truncate text-[12px] text-white/60">{t.artist}</div>
          <div className="mt-0.5 flex items-center gap-1 text-[10px] text-white/45">
            {bt ? <Headphones size={10} /> : <Speaker size={10} />} {bt ? 'Aurora Buds (Bluetooth)' : 'Integrierte Lautsprecher'}
          </div>
        </div>
        {m.playing ? <Bars levels={[...m.levels, ...m.levels.slice().reverse()]} color={colors.music} h={22} /> : <span className="text-[11px] text-white/45">Pausiert</span>}
      </div>
      <div className="flex items-center gap-2 text-[10px] tabular-nums text-white/55">
        <span>{fmt(m.position)}</span>
        <input aria-label="Position" type="range" min={0} max={len} step={0.5} value={m.position} onChange={(e) => m.seek(Number(e.target.value))} className="range h-1 flex-1" style={{ background: `linear-gradient(90deg,#fff ${(m.position / len) * 100}%, rgba(255,255,255,.2) 0)` }} />
        <span>-{fmt(len - m.position)}</span>
      </div>
      <div className="flex items-center justify-between px-2">
        <button aria-label="Zufallswiedergabe" className={m.shuffle ? 'text-white' : 'text-white/40'} onClick={m.toggleShuffle}><Shuffle size={16} /></button>
        <button aria-label="Vorheriger Titel" className="active:scale-90" onClick={m.prev}><SkipBack size={22} fill="currentColor" /></button>
        <button aria-label={m.playing ? 'Pause' : 'Abspielen'} className="active:scale-90" onClick={m.toggle}>{m.playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}</button>
        <button aria-label="Nächster Titel" className="active:scale-90" onClick={m.next}><SkipForward size={22} fill="currentColor" /></button>
        <button aria-label="Wiederholen" className={m.repeat === 'off' ? 'text-white/40' : 'text-white'} onClick={m.cycleRepeat}>{m.repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}</button>
      </div>
      <div className="flex items-center gap-2">
        <Volume2 size={14} className="text-white/60" />
        <input aria-label="Lautstärke" type="range" min={0} max={100} value={volume} onChange={(e) => set({ volume: Number(e.target.value) })} className="range h-1 flex-1" style={{ background: `linear-gradient(90deg,#fff ${volume}%, rgba(255,255,255,.2) 0)` }} />
        <button aria-label="Wiedergabeliste" className={`rounded-full p-1.5 ${list ? 'bg-white/20' : 'hover:bg-white/10'}`} onClick={() => setList(!list)}><ListMusic size={15} /></button>
      </div>
      {list && (
        <div className="flex flex-col gap-0.5">
          {TRACKS.map((tr, i) => (
            <button key={tr.title} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-left text-[12px] ${i === m.index ? 'bg-white/15' : 'hover:bg-white/10'}`} onClick={() => (m.select(i), useMusic.getState().play())}>
              <Artwork size={22} index={i} />
              <span className="flex-1 truncate">{tr.title}</span>
              <span className="text-white/45">{fmt(trackLength(tr))}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function GenericPanel({ a }: { a: Activity }) {
  const { colors } = useIslandConfig();
  const color = colors[a.type];
  const sw = useClock((c) => c.stopwatch);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Glyph a={a} size={46} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color }}>{ACTIVITY_LABELS[a.type]}</div>
          <div className="truncate text-[15px] font-semibold">{a.title}</div>
          {a.subtitle && <div className="truncate text-[12px] text-white/60">{a.subtitle}</div>}
        </div>
        {a.badge && <div className="text-[24px] font-light tabular-nums" style={{ color }}>{a.badge}</div>}
      </div>
      {a.progress != null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
          <motion.div className="h-full rounded-full" style={{ background: color }} animate={{ width: `${a.progress * 100}%` }} transition={{ duration: 0.4 }} />
        </div>
      )}
      {a.type === 'stopwatch' && sw.laps.length > 0 && (
        <div className="grid grid-cols-3 gap-1 text-center text-[11px] tabular-nums text-white/70">
          {sw.laps.slice(-3).map((l, i) => (
            <div key={i} className="rounded-lg bg-white/10 py-1">R{sw.laps.length - Math.min(3, sw.laps.length) + i + 1} · {fmtDuration(l)}</div>
          ))}
        </div>
      )}
      <ActionButtons a={a} />
      {a.type === 'timer' && <QuickTimers />}
    </div>
  );
}

function QuickTimers() {
  const start = useClock((c) => c.startTimer);
  return (
    <div className="flex items-center justify-center gap-1.5 text-[11px] text-white/55">
      Weiterer Timer:
      {[1, 5, 10].map((m) => (
        <button key={m} className="rounded-full bg-white/10 px-2 py-0.5 text-white hover:bg-white/20" onClick={() => start(m * 60000, `${m}-Min.-Timer`)}>
          {m} Min.
        </button>
      ))}
    </div>
  );
}

function IdlePanel() {
  const now = useNow(1000);
  const battery = useBattery();
  const events = useCalendar((c) => c.events);
  const next = eventsOn(events, toDateKey(now)).find((e) => e.allDay || e.end > now.toTimeString().slice(0, 5));
  const startTimer = useClock((c) => c.startTimer);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[30px] font-light leading-none tabular-nums">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</div>
          <div className="text-[12px] text-white/60">{now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
        <div className="flex items-center gap-2 text-[12px] tabular-nums">
          <BatteryGlyph level={battery.level} charging={battery.charging} color="#fff" /> {Math.round(battery.level * 100)} %
        </div>
      </div>
      <div className="rounded-xl bg-white/10 px-3 py-2 text-[12px]">{next ? <>📅 {next.title} · {next.allDay ? 'ganztägig' : next.start}</> : 'Heute keine weiteren Termine'}</div>
      <div className="flex flex-wrap justify-center gap-2">
        <button className="rounded-full bg-white/12 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/20" onClick={() => useMusic.getState().play()}><Play size={12} className="mr-1 inline" fill="currentColor" />Musik</button>
        <button className="rounded-full bg-white/12 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/20" onClick={() => startTimer(5 * 60000, '5-Min.-Timer')}><Timer size={12} className="mr-1 inline" />5-Min.-Timer</button>
        <button className="rounded-full bg-white/12 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/20" onClick={() => useClock.getState().swStart()}><Watch size={12} className="mr-1 inline" />Stoppuhr</button>
      </div>
    </div>
  );
}

function InteractivePanel({ list, primary }: { list: Activity[]; primary: Activity | null }) {
  const select = useActivities((s) => s.select);
  const { colors } = useIslandConfig();
  const setMode = useIsland((i) => i.setMode);
  return (
    <div className="flex flex-col gap-3 p-4" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {list.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Aktivitäten">
          {list.map((a) => (
            <button
              key={a.id}
              role="tab"
              aria-selected={a.id === primary?.id}
              title={`${ACTIVITY_LABELS[a.type]}: ${a.title}`}
              className="flex shrink-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-[11px] font-semibold transition"
              style={{ background: a.id === primary?.id ? `color-mix(in srgb, ${colors[a.type]} 30%, transparent)` : 'rgba(255,255,255,.08)' }}
              onClick={() => select(a.id)}
            >
              <Glyph a={a} size={20} />
              <span className="max-w-[90px] truncate">{a.badge ?? a.title}</span>
            </button>
          ))}
        </div>
      )}
      {!primary ? <IdlePanel /> : primary.type === 'music' ? <MusicPanel /> : <GenericPanel a={primary} />}
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          {primary?.appId && (
            <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => (openApp(primary.appId as AppId), setMode('compact'))}>
              <ExternalLink size={11} /> {APPS[primary.appId].name}
            </button>
          )}
          <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => setMode('full')}>
            <Settings2 size={11} /> Mehr
          </button>
          <button
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20"
            onClick={() => (setMode('compact'), useAssistant.getState().show(), useAssistant.getState().startListening())}
          >
            <Sparkles size={11} /> Aurora fragen
          </button>
        </div>
        <div className="flex gap-1.5">
          {primary?.closable && (
            <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => primary.onClose?.()}>
              <X size={11} /> Aktivität beenden
            </button>
          )}
          <button aria-label="Einklappen" className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => setMode('compact')}>
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ full view (liquid glass sheet) */

function FullView({ list }: { list: Activity[] }) {
  const [tab, setTab] = useState<'overview' | 'notifications' | 'controls'>('overview');
  const notifications = useNotifications();
  const unread = notifications.items.filter((n) => !n.read).length;
  const select = useActivities((s) => s.select);
  const setMode = useIsland((i) => i.setMode);
  const { colors } = useIslandConfig();
  return (
    <div className="flex max-h-[min(78vh,640px)] flex-col" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <div className="flex shrink-0 items-center gap-1 p-2">
        <div className="segmented flex-1">
          {(
            [
              ['overview', 'Übersicht'],
              ['notifications', `Mitteilungen${unread ? ` (${unread})` : ''}`],
              ['controls', 'Steuerung'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`flex-1 ${tab === k ? 'on' : ''}`} onClick={() => (setTab(k), k === 'notifications' && notifications.markAllRead())}>
              {l}
            </button>
          ))}
        </div>
        <button aria-label="Schließen" className="icon-btn" onClick={() => setMode('compact')}>
          <X size={15} />
        </button>
      </div>
      <div className="scroll flex-1 px-3 pb-3">
        {tab === 'overview' && (
          <div className="flex flex-col gap-3">
            <section>
              <div className="sidebar-title !px-1">Aktive Vorgänge ({list.length})</div>
              {list.length === 0 && <div className="muted px-1 text-[12px]">Keine laufenden Aktivitäten.</div>}
              <div className="flex flex-col gap-1.5">
                {list.map((a) => (
                  <div key={a.id} className="card flex items-center gap-2.5 p-2">
                    <div className="rounded-full bg-black p-1">
                      <Glyph a={a} size={26} />
                    </div>
                    <button className="min-w-0 flex-1 text-left" onClick={() => (select(a.id), setMode('interactive'))}>
                      <div className="truncate text-[12px] font-semibold">{a.title}</div>
                      <div className="muted truncate text-[11px]">{a.subtitle}</div>
                      {a.progress != null && (
                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--border)]">
                          <div className="h-full rounded-full" style={{ width: `${a.progress * 100}%`, background: colors[a.type], transition: 'width .4s' }} />
                        </div>
                      )}
                    </button>
                    {a.actions.filter((x) => x.primary).map((act) => {
                      const Icon = ACTION_ICONS[act.icon] ?? Play;
                      return (
                        <button key={act.id} aria-label={act.label} title={act.label} className="icon-btn" onClick={act.run}>
                          <Icon size={15} />
                        </button>
                      );
                    })}
                    {a.closable && (
                      <button aria-label={`${a.title} beenden`} className="icon-btn" onClick={() => a.onClose?.()}>
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
            <AgendaSection />
            <GameSection />
          </div>
        )}
        {tab === 'notifications' && <NotificationsSection />}
        {tab === 'controls' && <ControlsSection />}
      </div>
    </div>
  );
}

function AgendaSection() {
  const now = useNow(30_000);
  const events = useCalendar((c) => c.events);
  const rem = useReminders();
  const today = toDateKey(now);
  const upcoming = events
    .filter((e) => e.date > today || (e.date === today && (e.allDay || e.end > now.toTimeString().slice(0, 5))))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
  let countdown = '';
  if (upcoming && !upcoming.allDay) {
    const [h, m] = upcoming.start.split(':').map(Number);
    const [y, mo, d] = upcoming.date.split('-').map(Number);
    const diff = new Date(y, mo - 1, d, h, m).getTime() - now.getTime();
    countdown = diff <= 0 ? 'läuft gerade' : diff < 3600000 ? `in ${Math.ceil(diff / 60000)} Min.` : diff < 86400000 ? `in ${Math.floor(diff / 3600000)} Std. ${Math.round((diff % 3600000) / 60000)} Min.` : `in ${Math.ceil(diff / 86400000)} Tagen`;
  }
  const due = rem.items.filter((r) => !r.done && r.due && r.due.slice(0, 10) <= today).sort((a, b) => a.due!.localeCompare(b.due!));
  const open = rem.items.filter((r) => !r.done).length;
  return (
    <section>
      <div className="sidebar-title !px-1">Kalender & Erinnerungen</div>
      <button className="card mb-1.5 flex w-full items-center gap-2.5 p-2 text-left" onClick={() => openApp('calendar', upcoming ? { date: upcoming.date } : undefined)}>
        <span className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg bg-[var(--panel-solid)] text-[9px] font-bold text-[#ff3b30]">
          {now.toLocaleDateString('de-DE', { weekday: 'short' }).toUpperCase()}
          <span className="text-[14px] leading-none text-[var(--text)]">{now.getDate()}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] font-semibold">{upcoming ? upcoming.title : 'Keine anstehenden Termine'}</span>
          {upcoming && <span className="muted block truncate text-[11px]">{upcoming.allDay ? 'ganztägig' : `${upcoming.date === today ? 'Heute' : new Date(upcoming.date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}, ${upcoming.start}`}{countdown && ` · ${countdown}`}</span>}
        </span>
      </button>
      <div className="card p-2">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold">Fällig heute: {due.length}</span>
          <span className="muted">{open} offen</span>
        </div>
        {due.length === 0 && <div className="muted text-[11px]">Alles erledigt 🎉</div>}
        {due.slice(0, 4).map((r) => {
          const overdue = dueDate(r.due!).getTime() < now.getTime();
          return (
            <div key={r.id} className="flex items-center gap-2 py-0.5 text-[12px]">
              <button aria-label={`„${r.title}“ erledigt`} className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-[var(--accent)]" onClick={() => rem.toggle(r.id)} />
              <span className="flex-1 truncate">{r.title}</span>
              <span className={`text-[10px] ${overdue ? 'font-semibold text-[#ff3b30]' : 'muted'}`}>{r.due!.slice(11)}</span>
            </div>
          );
        })}
        <button className="mt-1 text-[11px] font-medium text-[var(--accent)]" onClick={() => openApp('reminders', { list: 'today' })}>
          Erinnerungen öffnen
        </button>
      </div>
    </section>
  );
}

function GameSection() {
  const g = useGame();
  const running = useActivities((s) => s.activities.game);
  const done = Object.values(g.levels).filter((l) => l.completed).length;
  return (
    <section>
      <div className="sidebar-title !px-1">Desktop Quest</div>
      <div className="card flex items-center gap-2.5 p-2">
        <AppIcon spec={APPS.quest.icon} size={34} />
        <div className="min-w-0 flex-1 text-[11px]">
          <div className="text-[12px] font-semibold">{running ? running.title : g.savedRun ? `Spielstand: Level ${g.savedRun.level}` : 'Nicht gestartet'}</div>
          <div className="muted">Highscore {highscore(g.levels)} · {done}/5 Level · {Object.keys(g.achievements).length} Erfolge</div>
        </div>
        {running ? <ActionButtonsLight a={running} /> : <button className="btn !h-9" onClick={() => openApp('quest')}>Spielen</button>}
      </div>
    </section>
  );
}

function ActionButtonsLight({ a }: { a: Activity }) {
  return (
    <div className="flex gap-1">
      {a.actions.map((act) => {
        const Icon = ACTION_ICONS[act.icon] ?? Play;
        return (
          <button key={act.id} aria-label={act.label} title={act.label} className="icon-btn" onClick={act.run}>
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
}

function NotificationsSection() {
  const { items, remove, removeGroup, clearAll } = useNotifications();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const groups = groupByApp(items);
  const prioColor = { low: 'var(--text-3)', normal: 'var(--accent)', high: '#ff9f0a', critical: '#ff453a' } as const;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between px-1 pt-1">
        <span className="muted text-[11px]">{items.length} Mitteilungen · {groups.length} Apps</span>
        {items.length > 0 && (
          <button className="btn !h-8 text-[11px]" onClick={clearAll}>
            <Trash2 size={11} /> Alle löschen
          </button>
        )}
      </div>
      {items.length === 0 && <div className="muted py-6 text-center text-[12px]">Keine Mitteilungen</div>}
      {groups.map((g) => {
        const expanded = openGroup === g.key || g.items.length === 1;
        const shown = expanded ? g.items : g.items.slice(0, 1);
        return (
          <div key={g.key} className="card overflow-hidden">
            <div className="flex items-center gap-2 px-2 pt-2 text-[11px]">
              {g.appId ? <AppIcon spec={APPS[g.appId].icon} size={18} /> : <Bell size={14} />}
              <span className="flex-1 font-semibold">{g.appId ? APPS[g.appId].name : 'System'}</span>
              {g.items.length > 1 && (
                <button className="text-[var(--accent)]" onClick={() => setOpenGroup(expanded && openGroup ? null : g.key)}>
                  {expanded ? 'Weniger' : `+${g.items.length - 1} weitere`}
                </button>
              )}
              <button aria-label="Gruppe löschen" className="icon-btn !h-5 !w-5" onClick={() => removeGroup(g.appId)}>
                <X size={11} />
              </button>
            </div>
            {shown.map((n) => (
              <div key={n.id} className="group flex items-start gap-2 px-2 py-1.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: prioColor[n.priority] }} title={`Priorität: ${n.priority}`} />
                <button className="min-w-0 flex-1 text-left" onClick={() => n.appId && openApp(n.appId)}>
                  <div className="flex justify-between gap-2 text-[12px]">
                    <span className="truncate font-semibold">{n.title}</span>
                    <span className="muted shrink-0 text-[10px]">{relativeTime(n.time)}</span>
                  </div>
                  <div className="muted line-clamp-2 text-[11px]">
                    {n.silent && <BellOff size={9} className="mr-1 inline" />}
                    {n.body}
                  </div>
                </button>
                <button aria-label="Mitteilung entfernen" className="icon-btn !h-5 !w-5 opacity-0 group-hover:opacity-100 max-sm:opacity-100" onClick={() => remove(n.id)}>
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function ControlsSection() {
  const s = useSettings();
  const dark = useResolvedDark();
  const battery = useBattery();
  const browserFull = useBrowserFullscreen();
  const tile = (on: boolean, icon: React.ReactNode, label: string, sub: string, onClick: () => void) => (
    <button className="card flex items-center gap-2 p-2 text-left" onClick={onClick}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${on ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[12px] font-semibold">{label}</span>
        <span className="muted block truncate text-[10px]">{sub}</span>
      </span>
    </button>
  );
  const setFocus = (f: FocusMode) => {
    s.set({ focus: f });
    bus.emit('focus:change', { mode: f });
    sys(FOCUS_LABELS[f].icon, `Fokus: ${FOCUS_LABELS[f].label}`, FOCUS_LABELS[f].description);
  };
  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="grid grid-cols-2 gap-1.5">
        {tile(s.wifiOn, s.wifiOn ? <Wifi size={15} /> : <WifiOff size={15} />, 'WLAN', s.wifiOn ? 'Aurora-Net' : 'Aus – Downloads warten', () => {
          s.set({ wifiOn: !s.wifiOn });
          sys(s.wifiOn ? '🚫' : '📶', s.wifiOn ? 'WLAN getrennt' : 'WLAN verbunden');
        })}
        {tile(s.bluetoothOn, <Bluetooth size={15} />, 'Bluetooth', s.bluetoothOn ? 'Aurora Buds verbunden' : 'Aus', () => {
          s.set({ bluetoothOn: !s.bluetoothOn });
          sys('🔵', s.bluetoothOn ? 'Bluetooth aus' : 'Aurora Buds verbunden');
        })}
        {tile(s.doNotDisturb, <BellOff size={15} />, 'Nicht stören', s.doNotDisturb ? 'Nur kritische Meldungen' : 'Aus', () => s.set({ doNotDisturb: !s.doNotDisturb }))}
        {tile(dark, dark ? <Moon size={15} /> : <Sun size={15} />, dark ? 'Dunkelmodus' : 'Hellmodus', 'Tippen zum Wechseln', () => s.set({ theme: dark ? 'light' : 'dark' }))}
        {tile(browserFull, <Maximize2 size={15} />, 'iPad-Vollbild', browserFull ? 'Aktiv' : 'Safari-Leisten ausblenden', () => void toggleBrowserFullscreen())}
        {tile(false, <LayoutGrid size={15} />, 'Exposé', 'Alle Fenster zeigen', () => (useUI.getState().set({ exposeOpen: true }), useIsland.getState().setMode('compact')))}
      </div>
      <div className="card p-2">
        <div className="mb-1.5 text-[11px] font-semibold">Fokus</div>
        <div className="grid grid-cols-5 gap-1">
          {(Object.keys(FOCUS_LABELS) as FocusMode[]).map((f) => (
            <button key={f} title={FOCUS_LABELS[f].description} className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium ${s.focus === f ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`} onClick={() => setFocus(f)}>
              <span className="text-[15px]">{FOCUS_LABELS[f].icon}</span>
              {FOCUS_LABELS[f].label}
            </button>
          ))}
        </div>
        <div className="muted mt-1 text-[10px]">{FOCUS_LABELS[s.focus].description}</div>
      </div>
      <div className="card flex flex-col gap-2 p-2">
        <label className="flex items-center gap-2 text-[11px]">
          <SunMedium size={14} className="muted" />
          <input aria-label="Helligkeit" type="range" min={30} max={100} value={s.brightness} onChange={(e) => s.set({ brightness: Number(e.target.value) })} className="range flex-1" style={{ background: `linear-gradient(90deg, var(--accent) ${((s.brightness - 30) / 70) * 100}%, var(--border-strong) 0)` }} />
        </label>
        <label className="flex items-center gap-2 text-[11px]">
          <Volume2 size={14} className="muted" />
          <input aria-label="Lautstärke" type="range" min={0} max={100} value={s.volume} onChange={(e) => s.set({ volume: Number(e.target.value) })} className="range flex-1" style={{ background: `linear-gradient(90deg, var(--accent) ${s.volume}%, var(--border-strong) 0)` }} />
        </label>
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[11px]">
          <BatteryGlyph level={battery.level} charging={battery.charging} /> {Math.round(battery.level * 100)} % {battery.charging ? '· lädt' : ''} {battery.simulated ? '(simuliert)' : ''}
        </span>
        <div className="flex gap-1">
          <button className="btn !h-9" onClick={() => (useUI.getState().set({ controlCenterOpen: true }), useIsland.getState().setMode('compact'))}>
            Kontrollzentrum
          </button>
          <button className="btn !h-9" onClick={() => (openApp('settings', { pane: 'island' }), useIsland.getState().setMode('compact'))}>
            <Settings2 size={12} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ main component */

function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(() => setH(ref.current?.offsetHeight ?? 0));
    ro.observe(ref.current);
    setH(ref.current.offsetHeight);
    return () => ro.disconnect();
  });
  return [ref, h] as const;
}

export function DynamicIsland() {
  const { current, mode, setMode } = useIsland();
  const acts = useActivities((s) => s.activities);
  const selectedId = useActivities((s) => s.selectedId);
  const select = useActivities((s) => s.select);
  const mobile = useSplitView();
  const { island, scale, spring, colors } = useIslandConfig();
  const focus = useSettings((s) => s.focus);
  const assistantOpen = useAssistant((s) => s.open);
  const assistantPhase = useAssistant((s) => s.phase);
  const assistantSpeaking = useAssistant((s) => s.speaking);
  const pressedForAssistant = useRef(false);
  const clickTimer = useRef<number | undefined>(undefined);
  const hoverTimer = useRef<number | undefined>(undefined);
  const pressTimer = useRef<number | undefined>(undefined);
  const touchStartY = useRef(0);
  const touchStartX = useRef(0);
  const swiped = useRef(false);
  const tracking = useRef(false);

  /*
   * Pull-down / push-up on the island. Tracked with window listeners: the touched element may be
   * swapped out by an animation mid-gesture, and touch events stay bound to the original (then
   * detached) element – a React handler on the island would miss the movement.
   */
  useEffect(() => {
    const onMove = (e: TouchEvent) => {
      if (!tracking.current) return;
      const dy = e.touches[0].clientY - touchStartY.current;
      const dx = e.touches[0].clientX - touchStartX.current;
      // Mostly vertical drag on the island: keep the browser from taking over the gesture
      // (scroll / pull-to-refresh / visual-viewport pan), which would stop further touchmove events.
      if (Math.abs(dy) > Math.abs(dx) && e.cancelable) e.preventDefault();
      if (swiped.current) return;
      if (Math.abs(dy) > 8) clearTimeout(pressTimer.current);
      if (useAssistant.getState().open) {
        if (dy < -28) {
          swiped.current = true;
          useAssistant.getState().hide();
        }
        return;
      }
      if (dy > 28) {
        swiped.current = true;
        longPressed.current = true; // suppress the click that may follow
        const m = useIsland.getState().mode;
        useIsland.getState().setMode(m === 'compact' || m === 'peek' ? 'interactive' : 'full');
      } else if (dy < -28) {
        swiped.current = true;
        longPressed.current = true;
        useIsland.getState().setMode('compact');
      }
    };
    const onEnd = () => {
      tracking.current = false;
      clearTimeout(pressTimer.current);
    };
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, []);
  const longPressed = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [panelRef, panelH] = useMeasure<HTMLDivElement>();
  // re-render every second so countdowns stay live
  useNow(1000);

  const list = useMemo(() => sortedActivities(acts), [acts]);
  const primary = primaryActivity(acts, selectedId);
  const secondary = list.filter((a) => a.id !== primary?.id);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const maxW = vw - 16;

  // Close the assistant on outside tap / Escape
  useEffect(() => {
    if (!assistantOpen) return;
    const onDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && useAssistant.getState().hide();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useAssistant.getState().hide();
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [assistantOpen]);

  // Close panels on outside click / Escape
  useEffect(() => {
    if (mode === 'compact' || mode === 'peek') return;
    const onDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setMode('compact');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMode('compact');
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, setMode]);

  // A finished selected activity hands over to the next one automatically
  useEffect(() => {
    if (selectedId && !acts[selectedId]) select(null);
  }, [acts, selectedId, select]);

  /* ---- size & content per state ---- */
  const H = Math.round(28 * scale);
  let w = Math.round((mobile ? 100 : 126) * scale);
  let h = H;
  let radius = H / 2;
  let content: React.ReactNode = null;
  let key = 'idle';
  const showTransient = current && (mode === 'compact' || mode === 'peek');

  if (assistantOpen) {
    w = Math.min(440, maxW);
    h = panelH || 150;
    radius = 32;
    key = 'assistant';
    content = (
      <div ref={panelRef}>
        <AssistantPanel />
      </div>
    );
  } else if (mode === 'interactive') {
    w = Math.min(390, maxW);
    h = panelH || 200;
    radius = 30;
    key = 'interactive';
    content = (
      <div ref={panelRef}>
        <InteractivePanel list={list} primary={primary} />
      </div>
    );
  } else if (mode === 'full') {
    w = Math.min(330, maxW);
    h = H + 6;
    radius = (H + 6) / 2;
    key = 'full-head';
    content = <FullHeader />;
  } else if (assistantPhase === 'answering' && assistantSpeaking) {
    // panel closed but still speaking: small orb pill, tap reopens
    w = Math.round(150 * scale);
    key = 'assistant-mini';
    content = (
      <div className="flex h-full items-center gap-2 px-1.5">
        <AssistantOrb phase="answering" speaking size={H - 6} />
        <span className="text-[12px] font-semibold">Aurora spricht</span>
      </div>
    );
  } else if (showTransient) {
    const dims: Record<IslandTransient['kind'], [number, number]> = { launch: [250, 40], close: [230, 40], notification: [380, 74], system: [300, 48], game: [320, 56] };
    [w, h] = dims[current.kind];
    w = Math.min(w * scale, maxW);
    h = h * scale;
    radius = Math.min(28, h / 2);
    key = current.id;
    content = <TransientView t={current} onClose={() => useIsland.getState().dismiss()} />;
  } else if (mode === 'peek') {
    w = Math.min(360 * scale, maxW);
    h = 66 * scale;
    radius = 26;
    key = 'peek';
    content = primary ? (
      <div className="flex h-full items-center gap-3 px-3">
        <Glyph a={primary} size={38 * scale} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">{primary.title}</div>
          <div className="truncate text-[11px] text-white/60">{primary.subtitle}</div>
          {primary.progress != null && (
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full" style={{ width: `${primary.progress * 100}%`, background: colors[primary.type], transition: 'width .4s' }} />
            </div>
          )}
        </div>
        <span className="text-[13px] font-semibold tabular-nums" style={{ color: colors[primary.type] }}>{primary.badge}</span>
      </div>
    ) : (
      <FullHeader />
    );
  } else if (primary) {
    const extended = island.display === 'extended';
    w = Math.round((extended ? (mobile ? 200 : 290) : mobile ? 132 : 200) * scale);
    key = `live-${primary.id}`;
    content = (
      <div className="flex h-full items-center justify-between gap-2 px-1.5">
        <Glyph a={primary} size={H - 8} />
        {extended && <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{primary.title}</span>}
        <span className="pr-1.5 text-[12px] font-semibold tabular-nums" style={{ color: colors[primary.type] }}>
          {primary.type === 'music' && primary.status === 'running' ? <MusicBarsLive color={colors.music} h={H - 14} /> : primary.badge}
        </span>
      </div>
    );
  }

  /* ---- interaction ---- */
  const onClick = () => {
    if (longPressed.current) return;
    if (assistantOpen) return;
    if (key === 'assistant-mini') {
      useAssistant.getState().show();
      return;
    }
    clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      if (showTransient && current.kind === 'notification' && current.appId) {
        openApp(current.appId);
        useIsland.getState().next();
        return;
      }
      if (showTransient && current.kind === 'game') {
        openApp(current.appId ?? 'quest');
        useIsland.getState().next();
        return;
      }
      setMode(mode === 'interactive' ? 'compact' : 'interactive');
    }, 230);
  };
  const onDouble = () => {
    if (assistantOpen) return;
    clearTimeout(clickTimer.current);
    setMode(mode === 'full' ? 'compact' : 'full');
  };

  return (
    <motion.div
      ref={rootRef}
      className="absolute left-1/2 top-[2px] z-[7500] flex -translate-x-1/2 flex-col items-center"
      initial={{ opacity: 0, y: -20, scale: 0.6 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.55, type: 'spring', stiffness: 300, damping: 24 }}
    >
      <div className="flex items-start gap-1.5">
        <motion.div
          role="button"
          aria-label="Dynamic Island"
          aria-expanded={mode !== 'compact' || assistantOpen}
          tabIndex={0}
          className="relative overflow-hidden text-white"
          style={{
            background: '#000',
            boxShadow: mode !== 'compact' || showTransient || assistantOpen ? '0 18px 50px rgba(0,0,0,.45), inset 0 0 0 0.5px rgba(255,255,255,.1)' : '0 2px 8px rgba(0,0,0,.25), inset 0 0 0 0.5px rgba(255,255,255,.06)',
            backgroundImage: 'radial-gradient(120% 140% at 50% -40%, rgba(255,255,255,.12), transparent 55%)',
            // vertical drags belong to the island (pull down / push up), not to the browser
            // (otherwise Safari starts its own pull/scroll gesture and stops sending touchmove)
            touchAction: 'pan-x',
          }}
          initial={false}
          animate={{ width: w, height: h, borderRadius: radius }}
          transition={spring}
          onClick={onClick}
          onDoubleClick={onDouble}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onClick();
            if (e.key === ' ') (e.preventDefault(), onDouble());
          }}
          onMouseEnter={() => {
            if (!island.hoverPeek || mode !== 'compact') return;
            hoverTimer.current = window.setTimeout(() => useIsland.getState().mode === 'compact' && setMode('peek'), 350);
          }}
          onMouseLeave={() => {
            clearTimeout(hoverTimer.current);
            if (useIsland.getState().mode === 'peek') setMode('compact');
          }}
          data-no-longpress
          onTouchStart={(e) => {
            longPressed.current = false;
            touchStartY.current = e.touches[0].clientY;
            touchStartX.current = e.touches[0].clientX;
            swiped.current = false;
            tracking.current = true;
            if (assistantOpen) return;
            // the touched node is replaced when the island morphs; its touchend still fires on it (detached),
            // so listen right there – the release is the user gesture the microphone needs
            const target = e.target as HTMLElement;
            const release = () => {
              window.removeEventListener('touchend', release, true);
              target.removeEventListener('touchend', release);
              if (pressedForAssistant.current) {
                pressedForAssistant.current = false;
                useAssistant.getState().startListening();
              }
            };
            target.addEventListener('touchend', release, { once: true });
            window.addEventListener('touchend', release, { capture: true, once: true });
            pressTimer.current = window.setTimeout(() => {
              // long-press = voice assistant (like holding the side button); full view stays on double-tap / pull-down
              longPressed.current = true;
              pressedForAssistant.current = true;
              setMode('compact');
              useAssistant.getState().show();
            }, 500);
          }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={key}
              className="absolute inset-x-0 top-0"
              style={{ height: mode === 'interactive' || assistantOpen ? 'auto' : '100%' }}
              initial={{ opacity: 0, scale: 0.94, filter: 'blur(4px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { delay: 0.06, duration: 0.2 } }}
              exit={{ opacity: 0, scale: 0.97, filter: 'blur(4px)', transition: { duration: 0.1 } }}
            >
              {content}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* Secondary activities as detached bubbles – tap to switch */}
        <AnimatePresence>
          {(mode === 'compact' || mode === 'peek') && !showTransient && !assistantOpen && secondary.length > 0 && (
            <motion.div className="flex items-center gap-1" initial={{ opacity: 0, x: -14, scale: 0.6 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -14, scale: 0.6 }} transition={spring}>
              {secondary.slice(0, mobile ? 1 : 2).map((a) => (
                <button
                  key={a.id}
                  aria-label={`Zu ${ACTIVITY_LABELS[a.type]} wechseln: ${a.title}`}
                  title={`${a.title} – tippen zum Wechseln`}
                  className="flex items-center justify-center rounded-full bg-black shadow-md"
                  style={{ width: H, height: H }}
                  onClick={(e) => (e.stopPropagation(), select(a.id))}
                >
                  <Glyph a={a} size={H - 6} />
                </button>
              ))}
              {secondary.length > (mobile ? 1 : 2) && (
                <button
                  aria-label="Alle Aktivitäten"
                  className="flex items-center justify-center rounded-full bg-black px-2 text-[11px] font-bold text-white shadow-md"
                  style={{ height: H }}
                  onClick={(e) => (e.stopPropagation(), setMode('full'))}
                >
                  +{secondary.length - (mobile ? 1 : 2)}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Full view: liquid-glass sheet below the island */}
      <AnimatePresence>
        {mode === 'full' && !assistantOpen && (
          <motion.div
            className="glass mt-2 w-[min(460px,calc(100vw-16px))] overflow-hidden rounded-[26px] text-[var(--text)] shadow-[0_30px_80px_rgba(0,0,0,.4)]"
            style={{ transformOrigin: 'top center' }}
            initial={{ opacity: 0, scaleY: 0.6, scaleX: 0.8, y: -20 }}
            animate={{ opacity: 1, scaleY: 1, scaleX: 1, y: 0 }}
            exit={{ opacity: 0, scaleY: 0.7, scaleX: 0.85, y: -16, transition: { duration: 0.15 } }}
            transition={spring}
          >
            <FullView list={list} />
          </motion.div>
        )}
      </AnimatePresence>
      {focus !== 'normal' && mode === 'compact' && !showTransient && (
        <span className="sr-only">Fokus {FOCUS_LABELS[focus].label} aktiv</span>
      )}
    </motion.div>
  );
}

function MusicBarsLive({ color, h }: { color: string; h: number }) {
  const levels = useMusic((m) => m.levels);
  return <Bars levels={levels} color={color} h={h} />;
}

function FullHeader() {
  const now = useNow(1000);
  const battery = useBattery();
  const focus = useSettings((s) => s.focus);
  const wifi = useSettings((s) => s.wifiOn);
  const windows = useWindows((w) => w.windows.length);
  return (
    <div className="flex h-full items-center justify-between px-3 text-[12px] font-semibold tabular-nums">
      <span>{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
      <span className="flex items-center gap-2 text-white/80">
        {focus !== 'normal' && <span title={`Fokus: ${FOCUS_LABELS[focus].label}`}>{FOCUS_LABELS[focus].icon}</span>}
        <span className="text-[11px] text-white/55">{windows} Fenster</span>
        {wifi ? <Wifi size={12} /> : <WifiOff size={12} className="text-white/50" />}
        <BatteryGlyph level={battery.level} charging={battery.charging} color="#fff" />
      </span>
    </div>
  );
}

