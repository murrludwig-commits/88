import { pomodoroTick } from '../stores/pomodoro';
import { useEffect } from 'react';
import { useClock, timerRemaining } from '../stores/clock';
import { useReminders, dueDate } from '../stores/reminders';
import { notify } from '../stores/notifications';
import { useSettings } from '../stores/settings';
import { pad, toDateKey } from './utils';

let ctx: AudioContext | null = null;

/** Short three-tone chime via Web Audio (no audio files). Silently ignored if the browser blocks audio. */
export function chime(times = 3) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx ??= new AC();
    void ctx.resume();
    const vol = (useSettings.getState().volume / 100) * 0.25;
    const notes = [880, 1108.7, 1318.5];
    for (let r = 0; r < times; r++)
      notes.forEach((f, i) => {
        const at = ctx!.currentTime + r * 0.9 + i * 0.16;
        const o = ctx!.createOscillator();
        const g = ctx!.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(vol, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, at + 0.5);
        o.connect(g).connect(ctx!.destination);
        o.start(at);
        o.stop(at + 0.55);
      });
  } catch {
    /* audio unavailable */
  }
}

function tick() {
  pomodoroTick();
  const now = new Date();
  const clock = useClock.getState();

  // Alarms
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const key = `${toDateKey(now)} ${hm}`;
  for (const a of clock.alarms) {
    if (!a.enabled || a.time !== hm || a.lastFired === key) continue;
    if (a.days.length && !a.days.includes(now.getDay())) continue;
    clock.markFired(a.id, key);
    chime(4);
    notify({ title: `⏰ Wecker ${a.time}`, body: a.label || 'Wecker', appId: 'clock', priority: 'critical' });
  }

  // Timers (several can run in parallel; they live in a persisted store, so none get lost)
  for (const t of clock.timers) {
    if (t.endAt && timerRemaining(t) <= 0) {
      clock.cancelTimer(t.id);
      chime(3);
      notify({ title: '⏱️ Timer abgelaufen', body: t.label || 'Timer', appId: 'clock', priority: 'critical' });
    }
  }

  // Reminders
  const rem = useReminders.getState();
  for (const r of rem.items) {
    if (r.done || r.notified || !r.due) continue;
    if (dueDate(r.due).getTime() <= now.getTime()) {
      rem.update(r.id, { notified: true });
      chime(1);
      notify({ title: 'Erinnerung fällig', body: r.title, appId: 'reminders', icon: '🔔', priority: r.priority >= 2 ? 'high' : 'normal' });
    }
  }
}

export function useScheduler(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);
}
