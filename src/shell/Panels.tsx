import { useStages } from '../stores/stages';
import { LayoutPanelLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bluetooth, Moon, Sun, Wifi, BellOff, Image as ImageIcon, Settings, Volume2, SunMedium, Play, Pause, SkipForward, SkipBack, X, Music2, Lock } from 'lucide-react';
import { useUI, useDialogs } from '../stores/ui';
import { useSettings } from '../stores/settings';
import { useNotifications } from '../stores/notifications';
import { useMusic, TRACKS } from '../stores/music';
import { islandPush } from '../stores/island';
import { openApp } from '../stores/windows';
import { useResolvedDark, useNow } from '../os/hooks';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { relativeTime } from '../os/utils';
import { WALLPAPERS } from '../os/themes';
import { isUnlocked, useGame, highscore } from '../stores/game';
import { useCalendar, eventsOn } from '../stores/calendar';
import { toDateKey } from '../os/utils';
import { AuroraLogo } from '../os/Logo';
import { lockScreen } from '../os/actions';
import { useBattery } from '../os/system';

function useOutside(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (ref.current?.contains(t) || t.closest('[data-menubar-toggle]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    setTimeout(() => window.addEventListener('pointerdown', onDown, true));
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return ref;
}

function Tile({ on, icon, label, sub, onClick }: { on: boolean; icon: React.ReactNode; label: string; sub?: string; onClick: () => void }) {
  return (
    <button className="flex items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-[var(--hover)]" onClick={onClick}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${on ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[12px] font-semibold">{label}</span>
        {sub && <span className="muted block truncate text-[11px]">{sub}</span>}
      </span>
    </button>
  );
}

export function ControlCenter() {
  const open = useUI((u) => u.controlCenterOpen);
  const pull = useUI((u) => (u.pull?.panel === 'cc' ? u.pull.p : null));
  const close = () => useUI.getState().set({ controlCenterOpen: false });
  const ref = useOutside(open && pull === null, close);
  // while a finger drags it, the panel follows directly; otherwise it springs
  const p = pull ?? 1;
  const s = useSettings();
  const dark = useResolvedDark();
  const music = useMusic();
  const game = useGame();

  const sys = (icon: string, title: string, body?: string) => islandPush({ kind: 'system', icon, title, body });

  const cycleWallpaper = () => {
    const available = WALLPAPERS.filter((w) => isUnlocked(w.unlock, game));
    const i = available.findIndex((w) => w.id === s.wallpaper);
    const next = available[(i + 1) % available.length];
    s.set({ wallpaper: next.id });
    sys('🖼️', 'Hintergrund geändert', next.name);
  };

  return (
    <AnimatePresence>
      {(open || pull !== null) && (
        <motion.div
          ref={ref}
          data-testid="control-center"
          className="glass absolute right-2 top-[34px] z-[7200] w-[min(330px,calc(100vw-16px))] rounded-2xl p-3 shadow-[0_20px_60px_rgba(0,0,0,.35)]"
          style={{ transformOrigin: 'top right' }}
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: Math.min(1, p * 1.4), y: -(1 - p) * 160, scale: 0.9 + 0.1 * p }}
          exit={{ opacity: 0, y: -40, scale: 0.94, transition: { duration: 0.18 } }}
          transition={pull !== null ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
        >
          <div className="mx-auto -mt-1 mb-2 h-1 w-9 rounded-full bg-[var(--text)] opacity-25" aria-hidden title="Nach oben wischen zum Schließen" />
          <div className="grid grid-cols-2 gap-2">
            <div className="card col-span-1 flex flex-col gap-0.5 p-1.5">
              <Tile
                on={s.wifiOn}
                icon={<Wifi size={15} />}
                label="WLAN"
                sub={s.wifiOn ? 'Aurora-Net' : 'Aus'}
                onClick={() => {
                  s.set({ wifiOn: !s.wifiOn });
                  sys(s.wifiOn ? '🚫' : '📶', s.wifiOn ? 'WLAN getrennt' : 'WLAN verbunden', 'Simuliert');
                }}
              />
              <Tile
                on={s.bluetoothOn}
                icon={<Bluetooth size={15} />}
                label="Bluetooth"
                sub={s.bluetoothOn ? 'Ein' : 'Aus'}
                onClick={() => {
                  s.set({ bluetoothOn: !s.bluetoothOn });
                  sys('🔵', s.bluetoothOn ? 'Bluetooth aus' : 'Bluetooth ein', 'Simuliert');
                }}
              />
              <Tile
                on={s.doNotDisturb}
                icon={<BellOff size={15} />}
                label="Nicht stören"
                sub={s.doNotDisturb ? 'Ein' : 'Aus'}
                onClick={() => {
                  if (s.doNotDisturb) sys('🔔', 'Nicht stören aus');
                  s.set({ doNotDisturb: !s.doNotDisturb });
                }}
              />
            </div>
            <div className="col-span-1 grid grid-rows-2 gap-2">
              <button
                className="card flex flex-col items-start justify-center gap-1 p-2.5 text-left hover:bg-[var(--hover)]"
                onClick={() => {
                  const t = dark ? 'light' : 'dark';
                  s.set({ theme: t });
                  sys(t === 'dark' ? '🌙' : '☀️', t === 'dark' ? 'Dunkelmodus' : 'Hellmodus');
                }}
              >
                <span className={`flex h-7 w-7 items-center justify-center rounded-full ${dark ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`}>
                  {dark ? <Moon size={14} /> : <Sun size={14} />}
                </span>
                <span className="text-[12px] font-semibold">{dark ? 'Dunkel' : 'Hell'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button className="card flex flex-col items-center justify-center gap-1 p-1 text-[10px] font-medium hover:bg-[var(--hover)]" onClick={cycleWallpaper}>
                  <ImageIcon size={16} />
                  Hintergrund
                </button>
                <button className="card flex flex-col items-center justify-center gap-1 p-1 text-[10px] font-medium hover:bg-[var(--hover)]" onClick={() => (openApp('settings'), close())}>
                  <Settings size={16} />
                  Einstellungen
                </button>
              </div>
            </div>
          </div>

          <StageToggle />
          <div className="card mt-2 p-2.5">
            <div className="mb-1.5 text-[12px] font-semibold">Anzeige</div>
            <div className="flex items-center gap-2">
              <SunMedium size={14} className="muted" />
              <input
                aria-label="Helligkeit"
                type="range"
                min={30}
                max={100}
                value={s.brightness}
                onChange={(e) => s.set({ brightness: Number(e.target.value) })}
                className="range flex-1"
                style={{ background: `linear-gradient(90deg, var(--accent) ${((s.brightness - 30) / 70) * 100}%, var(--border-strong) 0)` }}
              />
            </div>
            <div className="mb-1.5 mt-2.5 text-[12px] font-semibold">Ton</div>
            <div className="flex items-center gap-2">
              <Volume2 size={14} className="muted" />
              <input
                aria-label="Lautstärke"
                type="range"
                min={0}
                max={100}
                value={s.volume}
                onChange={(e) => s.set({ volume: Number(e.target.value) })}
                className="range flex-1"
                style={{ background: `linear-gradient(90deg, var(--accent) ${s.volume}%, var(--border-strong) 0)` }}
              />
            </div>
          </div>

          <div className="card mt-2 flex items-center gap-3 p-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ background: `linear-gradient(135deg, ${TRACKS[music.index].color[0]}, ${TRACKS[music.index].color[1]})` }}
            >
              <Music2 size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-semibold">{TRACKS[music.index].title}</div>
              <div className="muted truncate text-[11px]">{TRACKS[music.index].artist}</div>
            </div>
            <button className="icon-btn" aria-label="Zurück" onClick={music.prev}>
              <SkipBack size={15} fill="currentColor" />
            </button>
            <button className="icon-btn" aria-label={music.playing ? 'Pause' : 'Abspielen'} onClick={music.toggle}>
              {music.playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
            <button className="icon-btn" aria-label="Weiter" onClick={music.next}>
              <SkipForward size={15} fill="currentColor" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="card flex items-center gap-2 p-2 text-[12px] font-medium hover:bg-[var(--hover)]" onClick={() => useUI.getState().set({ controlCenterOpen: false, notificationCenterOpen: true })}>
              🔔 Mitteilungen
            </button>
            <button className="card flex items-center gap-2 p-2 text-[12px] font-medium hover:bg-[var(--hover)]" onClick={lockScreen}>
              <Lock size={13} /> Sperren
            </button>
          </div>
          <div className="muted mt-2 text-center text-[10px]">Highscore Desktop Quest: {highscore(game.levels)}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function NotificationCenter() {
  const open = useUI((u) => u.notificationCenterOpen);
  const pull = useUI((u) => (u.pull?.panel === 'nc' ? u.pull.p : null));
  const close = () => useUI.getState().set({ notificationCenterOpen: false });
  const ref = useOutside(open && pull === null, close);
  const p = pull ?? 1;
  const { items, remove, clearAll, markAllRead } = useNotifications();
  const now = useNow(30_000);
  const events = useCalendar((c) => c.events);
  const today = eventsOn(events, toDateKey(now));
  const battery = useBattery();

  useEffect(() => {
    if (open) markAllRead();
  }, [open, markAllRead]);

  return (
    <AnimatePresence>
      {(open || pull !== null) && (
        <motion.div
          ref={ref}
          data-testid="notification-center"
          className="absolute bottom-2 right-2 top-[34px] z-[7200] flex w-[min(350px,calc(100vw-16px))] flex-col gap-2 overflow-hidden"
          initial={{ x: 380, opacity: 0.6 }}
          animate={{ x: (1 - p) * 380, opacity: 0.4 + 0.6 * p }}
          exit={{ x: 380, opacity: 0.6 }}
          transition={pull !== null ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 36 }}
        >
          <div className="glass rounded-2xl p-3">
            <div className="text-[28px] font-light tabular-nums leading-none">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</div>
            <div className="muted mt-1 text-[12px]">
              {now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })} · Akku {Math.round(battery.level * 100)} %{battery.charging ? ' ⚡' : ''}
            </div>
            <div className="mt-2 border-t border-[var(--border)] pt-2">
              {today.length === 0 ? (
                <div className="muted text-[12px]">Heute keine Termine</div>
              ) : (
                today.map((e) => (
                  <button key={e.id} className="flex w-full items-center gap-2 py-0.5 text-left text-[12px]" onClick={() => (openApp('calendar', { date: e.date }), close())}>
                    <span className="h-3 w-1 rounded-full" style={{ background: e.color }} />
                    <span className="flex-1 truncate font-medium">{e.title}</span>
                    <span className="muted tabular-nums">{e.allDay ? 'ganztägig' : e.start}</span>
                  </button>
                ))
              )}
            </div>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-[13px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,.5)]">Mitteilungen</span>
            {items.length > 0 && (
              <button className="glass rounded-full px-2.5 py-0.5 text-[11px] font-medium" onClick={clearAll}>
                Alle löschen
              </button>
            )}
          </div>
          <div className="scroll flex flex-1 flex-col gap-2 pb-2">
            {items.length === 0 && <div className="glass rounded-2xl p-4 text-center text-[12px] muted">Keine Mitteilungen</div>}
            <AnimatePresence initial={false}>
              {items.map((n) => (
                <motion.div
                  key={n.id}
                  layout
                  className="glass group relative flex shrink-0 gap-2.5 rounded-2xl p-3"
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 60, height: 0, padding: 0 }}
                  onClick={() => {
                    if (n.appId) openApp(n.appId);
                    close();
                  }}
                >
                  {n.appId ? <AppIcon spec={APPS[n.appId].icon} size={34} /> : <span className="text-2xl">{n.icon ?? '🔔'}</span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[12px] font-semibold">
                        {n.icon && n.appId ? `${n.icon} ` : ''}
                        {n.title}
                      </span>
                      <span className="muted shrink-0 text-[10px]">{relativeTime(n.time)}</span>
                    </div>
                    <div className="muted line-clamp-2 text-[12px]">{n.body}</div>
                  </div>
                  <button
                    aria-label="Mitteilung entfernen"
                    className="absolute -left-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-[var(--panel-solid)] shadow group-hover:flex"
                    onClick={(e) => {
                      e.stopPropagation();
                      remove(n.id);
                    }}
                  >
                    <X size={11} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function DialogLayer() {
  const cur = useDialogs((d) => d.current);
  return <AnimatePresence>{cur && <DialogBox key={cur.id} cur={cur} />}</AnimatePresence>;
}

/**
 * One dialog with its own input state. (Previously all dialogs shared one input ref: when a second
 * prompt opened while the first was still fading out, the old input's unmount cleared the shared
 * ref and the second prompt returned an empty string – "PINs stimmen nicht überein".)
 */
function DialogBox({ cur }: { cur: NonNullable<ReturnType<typeof useDialogs.getState>['current']> }) {
  const finish = useDialogs((d) => d.finish);
  const [value, setValue] = useState(cur.defaultValue ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    if (cur.kind !== 'prompt') return;
    const t = setTimeout(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      if (!cur.secure) {
        const dot = el.value.lastIndexOf('.');
        el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
      }
    }, 60);
    return () => clearTimeout(t);
  }, [cur]);

  // finish exactly once, even if Enter and a tap arrive together
  const close = (v: string | boolean | null) => {
    if (done.current) return;
    done.current = true;
    finish(v);
  };
  const submit = () => close(cur.kind === 'prompt' ? value : true);

  return (
    <motion.div
      className="absolute inset-0 z-[9500] flex items-center justify-center bg-black/25"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 0.15 }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close(cur.kind === 'alert' ? true : null);
        if (e.key === 'Enter') (e.preventDefault(), submit());
      }}
    >
      <motion.div
        role="alertdialog"
        aria-label={cur.title}
        className="glass w-[min(300px,90vw)] rounded-2xl p-5 text-center shadow-[0_30px_80px_rgba(0,0,0,.4)]"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      >
        <div className="mx-auto mb-3 flex justify-center text-[var(--text)]">
          <AuroraLogo size={42} />
        </div>
        <div className="text-[14px] font-bold">{cur.title}</div>
        {cur.message && <div className="muted mt-1.5 text-[12px] leading-snug">{cur.message}</div>}
        {cur.kind === 'prompt' && (
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(cur.numeric ? e.target.value.replace(/\D/g, '') : e.target.value)}
            placeholder={cur.placeholder}
            aria-label={cur.placeholder ?? cur.title}
            type={cur.secure ? 'password' : 'text'}
            inputMode={cur.numeric ? 'numeric' : undefined}
            pattern={cur.numeric ? '[0-9]*' : undefined}
            autoComplete="off"
            className={`input mt-3 text-center ${cur.secure ? 'tracking-[0.4em]' : ''}`}
          />
        )}
        <div className="mt-4 flex gap-2">
          {cur.kind !== 'alert' && (
            <button className="btn flex-1" onClick={() => close(null)}>
              Abbrechen
            </button>
          )}
          <button autoFocus={cur.kind !== 'prompt'} className={`btn flex-1 ${cur.danger ? 'btn-danger' : 'btn-primary'}`} onClick={submit}>
            {cur.confirmLabel ?? 'OK'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AboutDialog() {
  const open = useUI((u) => u.aboutOpen);
  const close = () => useUI.getState().set({ aboutOpen: false });
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="absolute inset-0 z-[9400] flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && close()}>
          <motion.div
            className="glass w-[300px] rounded-2xl p-6 text-center shadow-[0_30px_80px_rgba(0,0,0,.4)]"
            initial={{ scale: 0.92 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0.95 }}
          >
            <div className="flex justify-center">
              <AuroraLogo size={72} glow />
            </div>
            <div className="mt-3 text-[20px] font-semibold">Aurora OS</div>
            <div className="muted text-[12px]">Version 1.0 „Polarlicht“</div>
            <div className="mt-4 space-y-1 text-left text-[12px]">
              <div className="flex justify-between"><span className="muted">Chip</span><span>Virtuelle Web-CPU</span></div>
              <div className="flex justify-between"><span className="muted">Kerne</span><span>{navigator.hardwareConcurrency ?? '–'} (Browser)</span></div>
              <div className="flex justify-between"><span className="muted">Anzeige</span><span>{window.innerWidth}×{window.innerHeight}</span></div>
              <div className="flex justify-between"><span className="muted">Speicher</span><span>Lokal (IndexedDB)</span></div>
            </div>
            <div className="muted mt-4 text-[10px] leading-snug">Ein simuliertes Betriebssystem als Web-App. Inspiriert von modernem Desktop-Design – kein echtes Betriebssystem.</div>
            <button className="btn btn-primary mt-4 w-full" onClick={close}>
              OK
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function StageToggle() {
  const on = useStages((s) => s.enabled);
  return (
    <button
      className="card mt-2 flex w-full items-center gap-3 p-2.5 text-left hover:bg-[var(--hover)]"
      aria-pressed={on}
      onClick={() => {
        useStages.getState().setEnabled(!on);
        islandPush({ kind: 'system', icon: '🗂️', title: on ? 'Fenstergruppen aus' : 'Fenstergruppen an', body: on ? undefined : 'Neue Apps starten eine eigene Gruppe' });
      }}
    >
      <span className={`flex h-7 w-7 items-center justify-center rounded-full ${on ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`}>
        <LayoutPanelLeft size={14} />
      </span>
      <span className="min-w-0">
        <span className="block text-[12px] font-semibold">Fenstergruppen</span>
        <span className="muted block text-[11px]">{on ? 'An – Gruppen links antippen' : 'Aus'}</span>
      </span>
    </button>
  );
}
