import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, SkipBack, SkipForward, Wifi, WifiOff, Music2, Coins, Heart, Settings2, X } from 'lucide-react';
import { useIsland, type IslandActivity } from '../stores/island';
import { useMusic, TRACKS, trackLength } from '../stores/music';
import { useSettings } from '../stores/settings';
import { useWindows, openApp } from '../stores/windows';
import { useGame, highscore } from '../stores/game';
import { useUI } from '../stores/ui';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { BatteryGlyph, useBattery } from '../os/system';
import { useIsMobile, useNow } from '../os/hooks';
import { useCalendar, eventsOn } from '../stores/calendar';
import { toDateKey } from '../os/utils';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Bars({ levels, color = '#fff', h = 14 }: { levels: number[]; color?: string; h?: number }) {
  return (
    <div className="flex items-end gap-[2px]" style={{ height: h }}>
      {levels.map((l, i) => (
        <motion.div
          key={i}
          className="w-[3px] rounded-full"
          style={{ background: color }}
          animate={{ height: Math.max(3, l * h) }}
          transition={{ type: 'spring', stiffness: 500, damping: 25 }}
        />
      ))}
    </div>
  );
}

function Artwork({ size, playing }: { size: number; playing: boolean }) {
  const idx = useMusic((m) => m.index);
  const t = TRACKS[idx];
  return (
    <motion.div
      className="flex shrink-0 items-center justify-center text-white"
      style={{ width: size, height: size, borderRadius: size * 0.25, background: `linear-gradient(135deg, ${t.color[0]}, ${t.color[1]})` }}
      animate={{ scale: playing ? 1 : 0.9 }}
    >
      <Music2 size={size * 0.5} />
    </motion.div>
  );
}

function MusicControls({ big }: { big?: boolean }) {
  const m = useMusic();
  const sz = big ? 26 : 20;
  return (
    <div className="flex items-center justify-center gap-6">
      <button aria-label="Vorheriger Titel" className="opacity-90 hover:opacity-100 active:scale-90" onClick={(e) => (e.stopPropagation(), m.prev())}>
        <SkipBack size={sz} fill="currentColor" />
      </button>
      <button aria-label={m.playing ? 'Pause' : 'Wiedergabe'} className="active:scale-90" onClick={(e) => (e.stopPropagation(), m.toggle())}>
        {m.playing ? <Pause size={sz + 8} fill="currentColor" /> : <Play size={sz + 8} fill="currentColor" />}
      </button>
      <button aria-label="Nächster Titel" className="opacity-90 hover:opacity-100 active:scale-90" onClick={(e) => (e.stopPropagation(), m.next())}>
        <SkipForward size={sz} fill="currentColor" />
      </button>
    </div>
  );
}

function Progress() {
  const pos = useMusic((m) => m.position);
  const idx = useMusic((m) => m.index);
  const len = trackLength(TRACKS[idx]);
  return (
    <div className="flex items-center gap-2 text-[10px] tabular-nums text-white/60">
      <span>{fmt(pos)}</span>
      <div className="h-[4px] flex-1 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-white" style={{ width: `${(pos / len) * 100}%`, transition: 'width .12s linear' }} />
      </div>
      <span>-{fmt(len - pos)}</span>
    </div>
  );
}

/* ---------------- Transient activity views ---------------- */
function ActivityView({ a }: { a: IslandActivity }) {
  if (a.kind === 'launch' || a.kind === 'close')
    return (
      <div className="flex h-full items-center gap-3 px-3">
        <AppIcon spec={APPS[a.appId].icon} size={26} />
        <div className="min-w-0 flex-1 truncate text-[13px] font-semibold">{a.label}</div>
        {a.kind === 'launch' ? (
          <div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-white" style={{ animation: 'spin-slow .7s linear infinite' }} />
        ) : (
          <span className="text-[11px] text-white/55">Beendet</span>
        )}
      </div>
    );
  if (a.kind === 'notification')
    return (
      <div className="flex h-full items-center gap-3 px-4">
        {a.appId ? (
          <AppIcon spec={APPS[a.appId].icon} size={38} />
        ) : (
          <div className="flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-white/15 text-xl">{a.icon ?? '🔔'}</div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
            {a.icon && a.appId && <span>{a.icon}</span>}
            <span className="truncate">{a.title}</span>
          </div>
          <div className="line-clamp-2 text-[12px] leading-snug text-white/65">{a.body}</div>
        </div>
      </div>
    );
  if (a.kind === 'system')
    return (
      <div className="flex h-full items-center gap-3 px-4">
        <span className="text-xl">{a.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">{a.title}</div>
          {a.body && <div className="truncate text-[11px] text-white/60">{a.body}</div>}
        </div>
        {a.progress && <div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-[#30d158]" style={{ animation: 'spin-slow .8s linear infinite' }} />}
      </div>
    );
  // game
  return (
    <div className="flex h-full items-center gap-3 px-4">
      <motion.span className="text-2xl" initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }}>
        {a.icon}
      </motion.span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-[#ffd166]">{a.title}</div>
        {a.body && <div className="truncate text-[12px] text-white/65">{a.body}</div>}
      </div>
    </div>
  );
}

/* ---------------- Live (compact) views ---------------- */
function CompactLive() {
  const music = useMusic();
  const game = useIsland((i) => i.game);
  if (game)
    return (
      <div className="flex h-full items-center justify-between px-3 text-[12px] font-semibold tabular-nums">
        <div className="flex items-center gap-1 text-[#ffd166]">
          <Coins size={13} /> {game.coins}/{game.totalCoins}
        </div>
        <div className="flex items-center gap-1.5 text-white/80">
          <span className="text-[#5cf2ff]">L{game.level}</span>
          {game.paused ? <Pause size={11} fill="currentColor" /> : <span className="flex items-center gap-0.5 text-[#ff5f7a]"><Heart size={11} fill="currentColor" />{game.lives}</span>}
        </div>
      </div>
    );
  if (music.playing)
    return (
      <div className="flex h-full items-center justify-between px-2.5">
        <Artwork size={18} playing />
        <Bars levels={music.levels} color={TRACKS[music.index].color[0]} h={13} />
      </div>
    );
  return null;
}

/* ---------------- Expanded / detail views ---------------- */
function InfoPanel({ detail }: { detail: boolean }) {
  const now = useNow(1000);
  const battery = useBattery();
  const s = useSettings();
  const windows = useWindows((w) => w.windows);
  const events = useCalendar((c) => c.events);
  const today = eventsOn(events, toDateKey(now));
  const game = useGame();
  const music = useMusic();
  const close = () => useIsland.getState().setMode('compact');

  return (
    <div className="flex h-full flex-col gap-3 p-4 text-white" onClick={(e) => e.stopPropagation()}>
      {/* Music block */}
      <div className="flex items-center gap-3">
        <Artwork size={detail ? 52 : 44} playing={music.playing} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{TRACKS[music.index].title}</div>
          <div className="truncate text-[12px] text-white/60">{TRACKS[music.index].artist}</div>
        </div>
        {music.playing ? <Bars levels={music.levels} color={TRACKS[music.index].color[0]} h={18} /> : <span className="text-[11px] text-white/50">Pausiert</span>}
      </div>
      <Progress />
      <MusicControls big={detail} />

      {detail && (
        <>
          <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
            <div className="rounded-xl bg-white/10 p-2">
              <div className="flex justify-center">
                <BatteryGlyph level={battery.level} charging={battery.charging} color="#fff" />
              </div>
              <div className="mt-1 font-semibold tabular-nums">{Math.round(battery.level * 100)} %</div>
            </div>
            <button
              className="rounded-xl bg-white/10 p-2 hover:bg-white/15"
              onClick={() => s.set({ wifiOn: !s.wifiOn })}
            >
              <div className="flex justify-center">{s.wifiOn ? <Wifi size={15} /> : <WifiOff size={15} className="opacity-60" />}</div>
              <div className="mt-1 font-semibold">{s.wifiOn ? 'WLAN an' : 'WLAN aus'}</div>
            </button>
            <div className="rounded-xl bg-white/10 p-2">
              <div className="text-[15px] font-bold leading-[15px] tabular-nums">{windows.length}</div>
              <div className="mt-1 font-semibold">Fenster</div>
            </div>
            <button className="rounded-xl bg-white/10 p-2 hover:bg-white/15" onClick={() => (openApp('gamecenter'), close())}>
              <div className="text-[15px] font-bold leading-[15px] tabular-nums">{highscore(game.levels)}</div>
              <div className="mt-1 font-semibold">Highscore</div>
            </button>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2 text-[12px]">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-white/50">Heute</div>
            {today.length === 0 ? (
              <div className="text-white/60">Keine Termine</div>
            ) : (
              today.slice(0, 2).map((e) => (
                <div key={e.id} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: e.color }} />
                  <span className="flex-1 truncate">{e.title}</span>
                  <span className="text-white/60 tabular-nums">{e.allDay ? 'ganztägig' : e.start}</span>
                </div>
              ))
            )}
          </div>
        </>
      )}
      <div className="mt-auto flex justify-between">
        <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={() => (useUI.getState().set({ controlCenterOpen: true }), close())}>
          <Settings2 size={12} /> Kontrollzentrum
        </button>
        <button className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={close}>
          <X size={12} /> Schließen
        </button>
      </div>
    </div>
  );
}

function GamePanel() {
  const game = useIsland((i) => i.game)!;
  const close = () => useIsland.getState().setMode('compact');
  return (
    <div className="flex h-full flex-col gap-3 p-4" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-3">
        <AppIcon spec={APPS.quest.icon} size={40} />
        <div className="flex-1">
          <div className="text-[14px] font-semibold">Desktop Quest · Level {game.level}</div>
          <div className="text-[12px] text-white/60">{game.paused ? 'Pausiert' : 'Läuft'} · {game.score} Punkte</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white/10 p-2"><div className="text-[16px] font-bold text-[#ffd166] tabular-nums">{game.coins}/{game.totalCoins}</div><div className="text-[10px] text-white/60">Münzen</div></div>
        <div className="rounded-xl bg-white/10 p-2"><div className="text-[16px] font-bold text-[#ff5f7a] tabular-nums">{game.lives}</div><div className="text-[10px] text-white/60">Leben</div></div>
        <div className="rounded-xl bg-white/10 p-2"><div className="text-[16px] font-bold text-[#5cf2ff] tabular-nums">{game.score}</div><div className="text-[10px] text-white/60">Punkte</div></div>
      </div>
      <div className="mt-auto flex justify-between">
        <button className="rounded-full bg-white/15 px-3 py-1 text-[11px] hover:bg-white/25" onClick={() => (openApp('quest'), close())}>Zum Spiel</button>
        <button className="rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20" onClick={close}>Schließen</button>
      </div>
    </div>
  );
}

export function DynamicIsland() {
  const { current, mode, game } = useIsland();
  const playing = useMusic((m) => m.playing);
  const mobile = useIsMobile();
  const animations = useSettings((s) => s.animations);
  const clickTimer = useRef<number | undefined>(undefined);
  const ref = useRef<HTMLDivElement>(null);
  const setMode = useIsland.getState().setMode;

  const live = !!game || playing;
  const base = mobile ? { w: 96, h: 26 } : { w: 124, h: 26 };

  let size = base;
  let radius = 13;
  let content: React.ReactNode = null;
  let contentKey = 'idle';

  if (mode !== 'compact') {
    const detail = mode === 'detail';
    const showGame = !!game && !detail && !playing;
    size = showGame ? { w: 340, h: 178 } : detail ? { w: 380, h: 352 } : { w: 360, h: 180 };
    radius = 32;
    content = showGame ? <GamePanel /> : <InfoPanel detail={detail} />;
    contentKey = `panel-${mode}-${showGame}`;
  } else if (current) {
    const dims: Record<IslandActivity['kind'], { w: number; h: number }> = {
      launch: { w: 250, h: 40 },
      close: { w: 230, h: 40 },
      notification: { w: 360, h: 72 },
      system: { w: 290, h: 48 },
      game: { w: 320, h: 56 },
    };
    size = dims[current.kind];
    radius = size.h / 2 > 24 ? 26 : size.h / 2;
    content = <ActivityView a={current} />;
    contentKey = current.id;
  } else if (live) {
    size = { w: mobile ? 128 : 200, h: 26 };
    content = <CompactLive />;
    contentKey = game ? 'live-game' : 'live-music';
  }
  size = { w: Math.min(size.w, window.innerWidth - 16), h: size.h };

  // Close expanded view on outside click / Escape
  useEffect(() => {
    if (mode === 'compact') return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setMode('compact');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMode('compact');
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, setMode]);

  const onClick = () => {
    clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      // Single click: act on the current activity, or expand
      if (mode === 'compact' && current?.kind === 'notification' && current.appId) {
        openApp(current.appId);
        useIsland.getState().next();
        return;
      }
      if (mode === 'compact' && (current?.kind === 'game') ) {
        openApp('quest');
        useIsland.getState().next();
        return;
      }
      setMode(mode === 'compact' ? 'expanded' : 'compact');
    }, 220);
  };
  const onDouble = () => {
    clearTimeout(clickTimer.current);
    setMode(mode === 'detail' ? 'compact' : 'detail');
  };

  const spring = animations ? { type: 'spring' as const, stiffness: 400, damping: 30, mass: 0.9 } : { duration: 0 };

  return (
    <motion.div
      className="fixed left-1/2 top-[3px] z-[7500] -translate-x-1/2"
      initial={{ opacity: 0, y: -20, scale: 0.6 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.55, type: 'spring', stiffness: 300, damping: 24 }}
    >
      <motion.div
        ref={ref}
        role="button"
        aria-label="Dynamic Island"
        tabIndex={0}
        className="relative overflow-hidden text-white"
        style={{
          background: '#000',
          boxShadow: mode !== 'compact' || current ? '0 18px 50px rgba(0,0,0,.45), inset 0 0 0 0.5px rgba(255,255,255,.08)' : '0 2px 8px rgba(0,0,0,.25), inset 0 0 0 0.5px rgba(255,255,255,.06)',
          backgroundImage: 'radial-gradient(120% 140% at 50% -40%, rgba(255,255,255,.12), transparent 55%)',
        }}
        initial={false}
        animate={{ width: size.w, height: size.h, borderRadius: radius }}
        transition={spring}
        onClick={onClick}
        onDoubleClick={onDouble}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={contentKey}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 0.92, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { delay: 0.08, duration: 0.22 } }}
            exit={{ opacity: 0, scale: 0.96, filter: 'blur(4px)', transition: { duration: 0.12 } }}
          >
            {content}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
