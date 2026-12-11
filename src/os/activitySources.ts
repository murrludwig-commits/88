/**
 * Activity sources: connect apps & services to the central activity manager.
 * Each source derives Activity records from the real state of its app (music engine,
 * clock store, downloads, game, calendar), so the island always shows true OS state.
 */
import { usePomodoro, pomodoroLeft, finishPhase, POMO_LABEL } from '../stores/pomodoro';
import { useActivities, FOCUS_BOOST, type Activity, type ActivityType } from '../stores/activities';
import { useSettings } from '../stores/settings';
import { useMusic, TRACKS, trackLength } from '../stores/music';
import { useClock, timerRemaining, swElapsed, fmtDuration } from '../stores/clock';
import { useDownloads } from '../stores/downloads';
import { useCalendar } from '../stores/calendar';
import { openApp } from '../stores/windows';
import { notify } from '../stores/notifications';
import { formatBytes, toDateKey } from './utils';
import { useWebLoads } from '../stores/browser';

/* ---------- game bridge: Desktop Quest registers its controls here ---------- */
export interface GameInfo {
  level: number;
  levelName: string;
  coins: number;
  totalCoins: number;
  score: number;
  lives: number;
  time: number;
  paused: boolean;
}
export const gameBridge: { pause?: () => void; resume?: () => void; info: GameInfo | null } = { info: null };

export function prio(type: ActivityType) {
  const s = useSettings.getState();
  const order = s.island.priorities;
  const idx = order.indexOf(type);
  return (idx === -1 ? 0 : (order.length - idx) * 10) + (FOCUS_BOOST[s.focus][type] ?? 0);
}

const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let musicDismissed = false;
const notifiedEvents = new Set<string>();

function build(): Activity[] {
  const s = useSettings.getState();
  const show = s.island.show;
  const out: Activity[] = [];
  const now = Date.now();

  /* Music: stays while paused until the user closes it */
  const m = useMusic.getState();
  if (m.playing) musicDismissed = false;
  if (show.music && (m.playing || (m.position > 0 && !musicDismissed))) {
    const t = TRACKS[m.index];
    const len = trackLength(t);
    out.push({
      id: 'music',
      type: 'music',
      title: t.title,
      subtitle: t.artist,
      badge: m.playing ? fmtSec(m.position) : 'Pausiert',
      icon: 'music',
      appId: 'music',
      status: m.playing ? 'running' : 'paused',
      progress: m.position / len,
      startTime: now,
      priority: prio('music'),
      closable: true,
      onClose: () => {
        useMusic.getState().pause();
        musicDismissed = true;
      },
      actions: [
        { id: 'prev', label: 'Zurück', icon: 'prev', run: () => useMusic.getState().prev() },
        { id: 'toggle', label: m.playing ? 'Pause' : 'Abspielen', icon: m.playing ? 'pause' : 'play', run: () => useMusic.getState().toggle(), primary: true },
        { id: 'next', label: 'Weiter', icon: 'next', run: () => useMusic.getState().next() },
      ],
    });
  }

  /* Timers – every timer is its own activity */
  const clock = useClock.getState();
  if (show.timer)
    for (const t of clock.timers) {
      const rem = timerRemaining(t, now);
      out.push({
        id: `timer:${t.id}`,
        type: 'timer',
        title: t.label || 'Timer',
        subtitle: t.endAt ? `Endet um ${new Date(t.endAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'Pausiert',
        badge: fmtDuration(rem + 999),
        icon: 'timer',
        appId: 'clock',
        status: t.endAt ? 'running' : 'paused',
        progress: t.duration ? rem / t.duration : 0,
        startTime: now,
        priority: prio('timer'),
        closable: true,
        onClose: () => useClock.getState().cancelTimer(t.id),
        actions: [
          t.endAt
            ? { id: 'pause', label: 'Pause', icon: 'pause', run: () => useClock.getState().pauseTimer(t.id), primary: true }
            : { id: 'resume', label: 'Fortsetzen', icon: 'play', run: () => useClock.getState().resumeTimer(t.id), primary: true },
          { id: 'plus', label: '+1 Min.', icon: 'plus', run: () => useClock.getState().addTime(t.id, 60000) },
          { id: 'reset', label: 'Zurücksetzen', icon: 'reset', run: () => useClock.getState().resetTimer(t.id) },
          { id: 'cancel', label: 'Beenden', icon: 'stop', run: () => useClock.getState().cancelTimer(t.id) },
        ],
      });
    }

  /* Stopwatch */
  const sw = clock.stopwatch;
  const elapsed = swElapsed(sw, now);
  if (show.stopwatch && (sw.startedAt || elapsed > 0)) {
    out.push({
      id: 'stopwatch',
      type: 'stopwatch',
      title: 'Stoppuhr',
      subtitle: sw.laps.length ? `${sw.laps.length} Runde${sw.laps.length === 1 ? '' : 'n'}` : sw.startedAt ? 'Läuft' : 'Angehalten',
      badge: fmtDuration(elapsed),
      icon: 'stopwatch',
      appId: 'clock',
      status: sw.startedAt ? 'running' : 'paused',
      progress: null,
      startTime: now,
      priority: prio('stopwatch'),
      closable: true,
      onClose: () => useClock.getState().swReset(),
      actions: sw.startedAt
        ? [
            { id: 'lap', label: 'Runde', icon: 'flag', run: () => useClock.getState().swLap() },
            { id: 'stop', label: 'Stopp', icon: 'pause', run: () => useClock.getState().swStop(), primary: true },
          ]
        : [
            { id: 'reset', label: 'Zurücksetzen', icon: 'reset', run: () => useClock.getState().swReset() },
            { id: 'start', label: 'Start', icon: 'play', run: () => useClock.getState().swStart(), primary: true },
          ],
    });
  }

  /* Fokus-Timer (Pomodoro) */
  const pomo = usePomodoro.getState();
  if (show.timer && pomo.endAt) {
    const rem = pomodoroLeft(pomo);
    const total = pomo.lengths[pomo.phase] * 60_000;
    out.push({
      id: 'pomodoro',
      type: 'timer',
      title: `🍅 ${POMO_LABEL[pomo.phase]}`,
      subtitle: `Endet um ${new Date(pomo.endAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`,
      badge: fmtDuration(rem + 999),
      icon: 'timer',
      appId: 'pomodoro',
      status: 'running',
      progress: total ? rem / total : 0,
      startTime: now,
      priority: prio('timer') + 1,
      closable: false,
      actions: [
        { id: 'pause', label: 'Pause', icon: 'pause', run: () => usePomodoro.getState().set({ endAt: null, remaining: pomodoroLeft(usePomodoro.getState()) }), primary: true },
        { id: 'next', label: 'Überspringen', icon: 'next', run: () => finishPhase() },
      ],
    });
  }

  /* Downloads & installs */
  if (show.download)
    for (const t of useDownloads.getState().transfers) {
      const pct = Math.floor((t.received / t.size) * 100);
      const d = useDownloads.getState();
      const remainingSec = t.status === 'downloading' ? Math.ceil((t.size - t.received) / t.speed) : null;
      out.push({
        id: `dl:${t.id}`,
        type: 'download',
        title: t.kind === 'app' ? `${t.name} wird installiert` : t.name,
        subtitle:
          t.status === 'done'
            ? t.kind === 'app'
              ? 'Installiert'
              : 'Fertig – in „Downloads“'
            : t.status === 'waiting'
              ? 'Warte auf WLAN …'
              : t.status === 'paused'
                ? `Pausiert · ${formatBytes(t.received)} von ${formatBytes(t.size)}`
                : `${formatBytes(t.received)} von ${formatBytes(t.size)} · noch ${remainingSec} s`,
        badge: t.status === 'done' ? '✓' : `${pct} %`,
        icon: t.kind === 'app' ? 'install' : 'download',
        appId: t.kind === 'app' ? t.appId : 'finder',
        status: t.status === 'downloading' ? 'running' : t.status === 'done' ? 'done' : t.status === 'waiting' ? 'waiting' : 'paused',
        progress: t.received / t.size,
        startTime: t.started,
        priority: prio('download'),
        closable: true,
        onClose: () => d.cancel(t.id),
        actions:
          t.status === 'done'
            ? [{ id: 'open', label: 'Öffnen', icon: 'open', run: () => (t.kind === 'app' && t.appId ? openApp(t.appId) : openApp('finder', { folderId: 'downloads', select: t.resultFileId })), primary: true }]
            : [
                t.status === 'paused'
                  ? { id: 'resume', label: 'Fortsetzen', icon: 'play', run: () => d.resume(t.id), primary: true }
                  : { id: 'pause', label: 'Pausieren', icon: 'pause', run: () => d.pause(t.id), primary: true },
                { id: 'cancel', label: 'Abbrechen', icon: 'stop', run: () => d.cancel(t.id) },
              ],
      });
    }

  /* Browser: websites that are loading */
  if (show.web)
    for (const l of Object.values(useWebLoads.getState().loads)) {
      const secs = Math.floor((now - l.started) / 1000);
      out.push({
        id: `web:${l.id}`,
        type: 'web',
        title: l.host.replace(/^www\./, ''),
        subtitle: secs > 10 ? 'Lädt langsam – evtl. in Safari öffnen' : 'Wird geladen …',
        badge: `${secs} s`,
        icon: 'web',
        appId: 'safari',
        status: 'running',
        progress: null,
        startTime: l.started,
        priority: prio('web'),
        closable: true,
        onClose: () => useWebLoads.getState().finish(l.id),
        actions: [
          { id: 'safari', label: 'In Safari öffnen', icon: 'open', run: () => window.open(l.url, '_blank', 'noopener,noreferrer'), primary: true },
          { id: 'hide', label: 'Ausblenden', icon: 'stop', run: () => useWebLoads.getState().finish(l.id) },
        ],
      });
    }

  /* Game */
  const g = gameBridge.info;
  if (show.game && g) {
    out.push({
      id: 'game',
      type: 'game',
      title: `Level ${g.level} · ${g.levelName}`,
      subtitle: `${g.score} Punkte · ${g.coins}/${g.totalCoins} Münzen · ${g.lives} ♥`,
      badge: `${g.coins}/${g.totalCoins}`,
      icon: 'game',
      appId: 'quest',
      status: g.paused ? 'paused' : 'running',
      progress: g.totalCoins ? g.coins / g.totalCoins : 0,
      startTime: now,
      priority: prio('game'),
      closable: false,
      actions: [
        g.paused
          ? { id: 'resume', label: 'Fortsetzen', icon: 'play', run: () => (openApp('quest'), setTimeout(() => gameBridge.resume?.(), 60)), primary: true }
          : { id: 'pause', label: 'Pausieren', icon: 'pause', run: () => gameBridge.pause?.(), primary: true },
        { id: 'open', label: 'Öffnen', icon: 'open', run: () => openApp('quest') },
        { id: 'stats', label: 'Spielstand', icon: 'trophy', run: () => openApp('gamecenter') },
      ],
    });
  }

  /* Next appointment within the next hour (or running now) */
  const today = toDateKey(new Date(now));
  const evs = useCalendar
    .getState()
    .events.filter((e) => e.date === today && !e.allDay)
    .map((e) => {
      const [sh, sm] = e.start.split(':').map(Number);
      const [eh, em] = e.end.split(':').map(Number);
      const d = new Date(now);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sh, sm).getTime();
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eh, em).getTime();
      return { e, start, end };
    })
    .filter(({ start, end }) => end > now && start - now < 60 * 60000)
    .sort((a, b) => a.start - b.start);
  const nextEv = evs[0];
  if (nextEv) {
    const mins = Math.ceil((nextEv.start - now) / 60000);
    const key = `${nextEv.e.id}@${today}`;
    if (mins <= 10 && mins > 0 && !notifiedEvents.has(key)) {
      notifiedEvents.add(key);
      notify({ title: 'Termin beginnt bald', body: `${nextEv.e.title} in ${mins} Min.${nextEv.e.location ? ` · ${nextEv.e.location}` : ''}`, appId: 'calendar', priority: 'high' });
    }
    if (show.calendar)
      out.push({
        id: 'calendar',
        type: 'calendar',
        title: nextEv.e.title,
        subtitle: mins > 0 ? `Beginnt um ${nextEv.e.start}${nextEv.e.location ? ` · ${nextEv.e.location}` : ''}` : `Läuft bis ${nextEv.e.end}`,
        badge: mins > 0 ? `in ${mins} Min.` : 'Jetzt',
        icon: 'calendar',
        appId: 'calendar',
        status: mins > 0 ? 'waiting' : 'running',
        progress: mins > 0 ? 1 - mins / 60 : (now - nextEv.start) / Math.max(1, nextEv.end - nextEv.start),
        startTime: nextEv.start,
        priority: prio('calendar') + (mins <= 10 ? 40 : 0),
        closable: false,
        actions: [{ id: 'open', label: 'Kalender', icon: 'open', run: () => openApp('calendar', { date: today }), primary: true }],
      });
  }

  return out;
}

export function syncActivities() {
  const store = useActivities.getState();
  const next = build();
  const ids = new Set(next.map((a) => a.id));
  for (const a of next) store.upsert(a);
  for (const id of Object.keys(store.activities)) if (!ids.has(id)) store.end(id);
}

/** Starts all sources; returns a cleanup function. */
export function initActivitySources() {
  syncActivities();
  const iv = window.setInterval(syncActivities, 500);
  const unsubs = [useMusic.subscribe(syncActivities), useClock.subscribe(syncActivities), useDownloads.subscribe(syncActivities), useSettings.subscribe(syncActivities), useWebLoads.subscribe(syncActivities), usePomodoro.subscribe(syncActivities)];
  return () => {
    clearInterval(iv);
    unsubs.forEach((u) => u());
  };
}
