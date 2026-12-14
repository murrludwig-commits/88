import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Pause, Play, SkipBack, SkipForward, Plus, RotateCcw, Square, Flag, ExternalLink, Trophy, X, Music2, Timer, Watch, Download,
  PackagePlus, Gamepad2, CalendarDays, Wifi, WifiOff, Bluetooth, BellOff, Moon, Sun, Shuffle, Repeat, Repeat1, Volume2,
  SunMedium, ListMusic, Sparkles, Speaker, Headphones, Globe, Search,
} from 'lucide-react';
import { useIsland, type IslandTransient } from '../stores/island';
import { useAssistant } from '../stores/assistant';
import { AssistantPanel, AssistantOrb } from './AssistantPanel';
import { useActivities, sortedActivities, primaryActivity, ACTIVITY_LABELS, type Activity } from '../stores/activities';
import { useMusic, TRACKS, trackLength } from '../stores/music';
import { useSettings } from '../stores/settings';
import { useWindows, openApp } from '../stores/windows';
import { useClock, fmtDuration } from '../stores/clock';
import { useNotifications, FOCUS_LABELS } from '../stores/notifications';
import { useReminders } from '../stores/reminders';
import { useCalendar, eventsOn } from '../stores/calendar';
import { useUI } from '../stores/ui';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { BatteryGlyph, useBattery } from '../os/system';
import { useSplitView, useNow, useResolvedDark } from '../os/hooks';
import { toDateKey } from '../os/utils';
import { bus, type FocusMode } from '../os/events';
import { useGlobalSearch } from '../os/search';
import { LockView, HudView, AnimatedEmoji, Ripple, Confetti, Sheen, HoldRing, useMotion, focusLabel } from './IslandFx';
import type { AppId } from '../os/types';

/* ------------------------------------------------------------------ helpers */

const ACTION_ICONS: Record<string, React.ComponentType<{ size?: number; fill?: string }>> = {
  prev: SkipBack, next: SkipForward, play: Play, pause: Pause, plus: Plus, reset: RotateCcw, stop: Square, flag: Flag, open: ExternalLink, trophy: Trophy,
};
const TYPE_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  music: Music2, timer: Timer, stopwatch: Watch, download: Download, install: PackagePlus, game: Gamepad2, calendar: CalendarDays, web: Globe,
};
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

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
  const motionOn = useMotion();
  // the last ten seconds of a timer: red and pulsing
  const urgent = a.type === 'timer' && a.status === 'running' && /^0:(0\d|10)$/.test(a.badge ?? '');
  if (urgent)
    return (
      <motion.div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size, color: '#ff453a' }} animate={motionOn ? { scale: [1, 1.14, 1] } : undefined} transition={{ duration: 1, repeat: Infinity }} data-testid="timer-urgent">
        <div className="absolute inset-0">
          <Ring value={a.progress ?? 0} size={size} color="#ff453a" stroke={Math.max(2, size / 9)} />
        </div>
        <Timer size={size * 0.46} />
      </motion.div>
    );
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
  if (t.kind === 'lock') return <LockView t={t} />;
  if (t.kind === 'hud') return <HudView t={t} />;
  if (t.kind === 'launch' || t.kind === 'close')
    return (
      <div className="flex h-full items-center gap-3 px-3">
        <motion.span
          initial={t.kind === 'launch' ? { scale: 0.3, rotate: -30, opacity: 0 } : { scale: 1 }}
          animate={t.kind === 'launch' ? { scale: 1, rotate: 0, opacity: 1 } : { scale: [1, 0.6], opacity: [1, 0.4] }}
          transition={t.kind === 'launch' ? { type: 'spring', stiffness: 500, damping: 14 } : { duration: 0.6, delay: 0.25 }}
        >
          <AppIcon spec={APPS[t.appId].icon} size={26} />
        </motion.span>
        <div className="min-w-0 flex-1 truncate text-[13px] font-semibold">{t.label}</div>
        {t.kind === 'launch' ? <div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-white" style={{ animation: 'spin-slow .7s linear infinite' }} /> : <span className="text-[11px] text-white/55">Beendet</span>}
      </div>
    );
  if (t.kind === 'notification') {
    const accent = t.priority === 'critical' ? '#ff453a' : t.priority === 'high' ? '#ff9f0a' : undefined;
    return (
      <div className="flex h-full items-center gap-3 pl-4 pr-2">
        <motion.div className="relative" initial={{ x: -16, scale: 0.6, opacity: 0 }} animate={{ x: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 16 }}>
          <Ripple color={accent ?? '#fff'} />
          {t.appId ? <AppIcon spec={APPS[t.appId].icon} size={38} /> : <div className="flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-white/15 text-xl">{t.icon ?? '🔔'}</div>}
          {t.count > 1 && (
            <motion.span key={t.count} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 12 }} className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff453a] px-1 text-[10px] font-bold">
              {t.count}
            </motion.span>
          )}
        </motion.div>
        <motion.div className="min-w-0 flex-1" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
          <div className="flex items-center gap-1.5 truncate text-[13px] font-semibold" style={{ color: accent }}>
            {t.icon && t.appId && <span>{t.icon}</span>}
            <span className="truncate">{t.count > 1 ? `${t.count} Mitteilungen · ${t.appId ? APPS[t.appId].name : 'System'}` : t.title}</span>
          </div>
          <div className="line-clamp-2 text-[12px] leading-snug text-white/65">{t.count > 1 ? `Neueste: ${t.title}` : t.body}</div>
        </motion.div>
        <button aria-label="Mitteilung schließen" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" onClick={(e) => (e.stopPropagation(), onClose())}>
          <X size={13} />
        </button>
      </div>
    );
  }
  if (t.kind === 'system')
    return (
      <div className="flex h-full items-center gap-3 px-4">
        <AnimatedEmoji icon={t.icon} size={20} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">{t.title}</div>
          {t.body && <div className="truncate text-[11px] text-white/60">{t.body}</div>}
        </div>
      </div>
    );
  return (
    <div className="flex h-full items-center gap-3 px-4">
      <AnimatedEmoji icon={t.icon} size={24} />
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
      <div className="h-px bg-white/10" />
      <QuickRow />
      <SummaryRow />
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          {primary?.appId && (
            <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => (openApp(primary.appId as AppId), setMode('compact'))}>
              <ExternalLink size={11} /> {APPS[primary.appId].name}
            </button>
          )}
          <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => setMode('search')}>
            <Search size={11} /> Suchen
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

/* ------------------------------------------------------------------ one view: quick controls, agenda, search */

function QuickRow() {
  const s = useSettings();
  const dark = useResolvedDark();
  const focusOrder: FocusMode[] = ['normal', 'work', 'study', 'gaming', 'quiet'];
  const chip = (on: boolean, icon: React.ReactNode, label: string, onClick: () => void) => (
    <button
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={`flex h-9 flex-1 items-center justify-center rounded-full transition active:scale-90 ${on ? 'bg-white text-black' : 'bg-white/12 text-white hover:bg-white/20'}`}
      onClick={onClick}
    >
      {icon}
    </button>
  );
  const nextFocus = () => {
    const f = focusOrder[(focusOrder.indexOf(s.focus) + 1) % focusOrder.length];
    s.set({ focus: f });
    bus.emit('focus:change', { mode: f });
  };
  return (
    <div className="flex flex-col gap-2" data-testid="island-quick">
      <div className="flex gap-1.5">
        {chip(s.wifiOn, s.wifiOn ? <Wifi size={15} /> : <WifiOff size={15} />, 'WLAN', () => s.set({ wifiOn: !s.wifiOn }))}
        {chip(s.bluetoothOn, <Bluetooth size={15} />, 'Bluetooth', () => s.set({ bluetoothOn: !s.bluetoothOn }))}
        {chip(s.doNotDisturb, <BellOff size={15} />, 'Nicht stören', () => s.set({ doNotDisturb: !s.doNotDisturb }))}
        {chip(dark, dark ? <Moon size={15} /> : <Sun size={15} />, dark ? 'Dunkelmodus' : 'Hellmodus', () => s.set({ theme: dark ? 'light' : 'dark' }))}
        {chip(s.focus !== 'normal', <span className="text-[14px]">{FOCUS_LABELS[s.focus].icon}</span>, `Fokus: ${FOCUS_LABELS[s.focus].label}`, nextFocus)}
      </div>
      <div className="flex items-center gap-2">
        <SunMedium size={14} className="shrink-0 text-white/60" />
        <input aria-label="Helligkeit" type="range" min={30} max={100} value={s.brightness} onChange={(e) => s.set({ brightness: Number(e.target.value) })} className="range flex-1" style={{ background: `linear-gradient(90deg, #fff ${((s.brightness - 30) / 70) * 100}%, rgba(255,255,255,.2) 0)` }} />
        <Volume2 size={14} className="shrink-0 text-white/60" />
        <input aria-label="Lautstärke" type="range" min={0} max={100} value={s.volume} onChange={(e) => s.set({ volume: Number(e.target.value) })} className="range flex-1" style={{ background: `linear-gradient(90deg, #fff ${s.volume}%, rgba(255,255,255,.2) 0)` }} />
      </div>
    </div>
  );
}

function SummaryRow() {
  const now = useNow(30_000);
  const events = useCalendar((c) => c.events);
  const reminders = useReminders((r) => r.items);
  const unread = useNotifications((n) => n.items.filter((x) => !x.read).length);
  const setMode = useIsland((i) => i.setMode);
  const today = toDateKey(now);
  const next = eventsOn(events, today).find((e) => e.allDay || e.end > now.toTimeString().slice(0, 5));
  const due = reminders.filter((r) => !r.done && r.due && r.due.slice(0, 10) <= today).length;
  const item = (label: string, onClick: () => void, testid?: string) => (
    <button className="min-w-0 flex-1 truncate rounded-xl bg-white/10 px-2.5 py-1.5 text-left text-[11px] hover:bg-white/18" onClick={onClick} data-testid={testid}>
      {label}
    </button>
  );
  return (
    <div className="flex gap-1.5">
      {item(next ? `📅 ${next.allDay ? '' : next.start + ' '}${next.title}` : '📅 Keine Termine mehr', () => (openApp('calendar'), setMode('compact')))}
      {item(`☑︎ ${due} fällig`, () => (openApp('reminders', { list: 'today' }), setMode('compact')))}
      {item(`🔔 ${unread}`, () => (useUI.getState().set({ notificationCenterOpen: true }), setMode('compact')), 'island-notif')}
    </div>
  );
}

/** Global search inside the island (swipe down). */
function IslandSearch() {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const setMode = useIsland((i) => i.setMode);
  const close = useCallback(() => setMode('compact'), [setMode]);
  const results = useGlobalSearch(q, close);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => setSel(0), [q]);
  return (
    <div className="flex flex-col p-2.5" onClick={(e) => e.stopPropagation()} data-island-scroll>
      <div className="flex items-center gap-2 rounded-2xl bg-white/12 px-3">
        <Search size={16} className="shrink-0 text-white/60" />
        <input
          ref={inputRef}
          aria-label="Suche in Aurora OS"
          placeholder="Apps, Dateien, Kontakte, Aktionen …"
          className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-white/40"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
            if (e.key === 'ArrowDown') (e.preventDefault(), setSel((v) => Math.min(results.length - 1, v + 1)));
            if (e.key === 'ArrowUp') (e.preventDefault(), setSel((v) => Math.max(0, v - 1)));
            if (e.key === 'Enter') results[sel]?.run();
          }}
        />
        {q && (
          <button aria-label="Suchtext löschen" className="text-white/50" onClick={() => setQ('')}>
            <X size={15} />
          </button>
        )}
      </div>
      {!q && (
        <div className="flex flex-wrap gap-1.5 px-1 pt-2.5">
          {['Notizen', 'Einstellungen', 'Dunkelmodus', '5 min', 'Rechner'].map((x) => (
            <button key={x} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/20" onClick={() => setQ(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      {results.length > 0 && (
        <div className="scroll mt-1.5 max-h-[min(52vh,420px)]" data-testid="island-search-results">
          {results.map((r, i) => (
            <motion.div key={r.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.025 }}>
              {(i === 0 || results[i - 1].section !== r.section) && <div className="px-2 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wide text-white/45">{r.section}</div>}
              <button className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left ${i === sel ? 'bg-white/18' : 'hover:bg-white/10'}`} onMouseEnter={() => setSel(i)} onClick={r.run}>
                <span className="flex w-7 shrink-0 justify-center">{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{r.title}</span>
                  {r.subtitle && <span className="block truncate text-[11px] text-white/50">{r.subtitle}</span>}
                </span>
              </button>
            </motion.div>
          ))}
        </div>
      )}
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
  const holdShowTimer = useRef<number | undefined>(undefined);
  const touchTarget = useRef<HTMLElement | null>(null);
  const [holding, setHolding] = useState(false);
  const motionOn = useMotion();
  const cancelHold = () => {
    clearTimeout(pressTimer.current);
    clearTimeout(holdShowTimer.current);
    setHolding(false);
  };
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
      if (Math.abs(dy) > 10 || Math.abs(dx) > 10) cancelHold();
      if (useAssistant.getState().open) {
        if (dy < -40) {
          swiped.current = true;
          useAssistant.getState().hide();
        }
        return;
      }
      const m = useIsland.getState().mode;
      // a swipe inside a scrolled list belongs to the list, not to the island
      const scroller = touchTarget.current?.closest('.scroll') as HTMLElement | null;
      if (dy > 40 && (m === 'compact' || m === 'peek')) {
        // swipe down: global search
        swiped.current = true;
        longPressed.current = true; // suppress the click that may follow
        useIsland.getState().setMode('search');
      } else if (dy < -40 && m !== 'compact' && !(scroller && scroller.scrollTop > 0)) {
        // swipe up: close
        swiped.current = true;
        longPressed.current = true;
        useIsland.getState().setMode('compact');
      }
    };
    const onEnd = () => {
      tracking.current = false;
      clearTimeout(pressTimer.current);
      clearTimeout(holdShowTimer.current);
      setHolding(false);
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

  // Short HUDs for system changes made outside the island (control center, keys, Aurora …)
  useEffect(
    () =>
      useSettings.subscribe((s, p) => {
        const isl = useIsland.getState();
        if (isl.mode !== 'compact') return; // the open island already shows the change
        if (s.volume !== p.volume) isl.hud({ hud: 'volume', value: s.volume, label: 'Lautstärke' });
        else if (s.brightness !== p.brightness) isl.hud({ hud: 'brightness', value: Math.round(((s.brightness - 30) / 70) * 100), label: 'Helligkeit' });
        else if (s.doNotDisturb !== p.doNotDisturb) isl.hud({ hud: 'dnd', on: s.doNotDisturb, label: 'Nicht stören' });
        else if (s.focus !== p.focus) isl.hud({ hud: 'focus', on: s.focus !== 'normal', label: focusLabel(s.focus) });
        else if (s.wifiOn !== p.wifiOn) isl.hud({ hud: 'wifi', on: s.wifiOn, label: 'WLAN' });
        else if (s.bluetoothOn !== p.bluetoothOn) isl.hud({ hud: 'bluetooth', on: s.bluetoothOn, label: 'Bluetooth' });
        else if (s.theme !== p.theme) isl.hud({ hud: 'theme', on: s.theme === 'dark', label: s.theme === 'dark' ? 'Dunkelmodus' : s.theme === 'light' ? 'Hellmodus' : 'Automatisch' });
      }),
    [],
  );
  // plugging in: charging animation
  const battery = useBattery();
  const wasCharging = useRef(battery.charging);
  useEffect(() => {
    if (battery.charging && !wasCharging.current) useIsland.getState().hud({ hud: 'charging', value: Math.round(battery.level * 100), label: 'Lädt' });
    wasCharging.current = battery.charging;
  }, [battery.charging, battery.level]);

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
  } else if (mode === 'interactive' || mode === 'full') {
    w = Math.min(390, maxW);
    h = panelH || 200;
    radius = 30;
    key = 'interactive';
    content = (
      <div ref={panelRef}>
        <InteractivePanel list={list} primary={primary} />
      </div>
    );
  } else if (mode === 'search') {
    w = Math.min(460, maxW);
    h = panelH || 64;
    radius = 30;
    key = 'search';
    content = (
      <div ref={panelRef}>
        <IslandSearch />
      </div>
    );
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
    const dims: Record<IslandTransient['kind'], [number, number]> = { launch: [250, 40], close: [230, 40], notification: [380, 74], system: [300, 48], game: [320, 56], lock: [190, 38], hud: [250, 38] };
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
  // Tap reacts at once: a message opens its app, otherwise the island opens / closes.
  const onClick = () => {
    if (longPressed.current) return;
    if (assistantOpen) return;
    if (key === 'assistant-mini') {
      useAssistant.getState().show();
      return;
    }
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
    setMode(mode === 'compact' || mode === 'peek' ? 'interactive' : 'compact');
  };
  const celebrate = showTransient && ((current.kind === 'game' && /🏆|🏁|🎉|⭐|🔥/u.test(current.icon)) || (current.kind === 'system' && ['🏆', '🎉'].includes(current.icon)));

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
          // messages arrive with a little bounce (jelly), everything else with the normal spring
          transition={showTransient && motionOn && current.kind !== 'hud' ? { type: 'spring', stiffness: 420, damping: 17, mass: 0.9 } : spring}
          onClick={onClick}
          whileTap={mode === 'compact' || mode === 'peek' ? { scale: 0.96 } : undefined}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter') onClick();
            if (e.key === ' ' || e.key === 'ArrowDown') (e.preventDefault(), setMode('search'));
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
            touchTarget.current = e.target as HTMLElement;
            swiped.current = false;
            tracking.current = true;
            // holding is only for the closed island – no accidental Aurora while using the open panel
            if (assistantOpen || (mode !== 'compact' && mode !== 'peek')) return;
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
            // the ring appears a moment after touching, so a normal tap shows nothing
            holdShowTimer.current = window.setTimeout(() => setHolding(true), 160);
            pressTimer.current = window.setTimeout(() => {
              // long-press (until the ring is full) = voice assistant, like holding the side button
              longPressed.current = true;
              pressedForAssistant.current = true;
              setHolding(false);
              setMode('compact');
              useAssistant.getState().show();
            }, 650);
          }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={key}
              className="absolute inset-x-0 top-0"
              style={{ height: mode === 'interactive' || mode === 'search' || assistantOpen ? 'auto' : '100%' }}
              initial={{ opacity: 0, scale: 0.94, filter: 'blur(4px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { delay: 0.06, duration: 0.2 } }}
              exit={{ opacity: 0, scale: 0.97, filter: 'blur(4px)', transition: { duration: 0.1 } }}
            >
              {content}
            </motion.div>
          </AnimatePresence>
          {key === 'idle' && <Sheen />}
          {holding && <HoldRing ms={490} />}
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
                  onClick={(e) => (e.stopPropagation(), setMode('interactive'))}
                >
                  +{secondary.length - (mobile ? 1 : 2)}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* celebration under the island (achievements, level done) */}
      {celebrate && <Confetti key={current.id} seed={current.id} />}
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

