/**
 * Tools the voice assistant may use to operate Aurora OS.
 * Each tool is a real OS function. Inputs come from the model and are therefore
 * validated / coerced here before anything happens. Results stay small (plain data).
 */
import { APPS, APP_LIST } from '../registry';
import type { AppId } from '../types';
import { openApp, useWindows } from '../../stores/windows';
import { useClock, timerRemaining, fmtDuration } from '../../stores/clock';
import { useNotes } from '../../stores/notes';
import { useReminders } from '../../stores/reminders';
import { useCalendar, eventsOn } from '../../stores/calendar';
import { useMusic, TRACKS } from '../../stores/music';
import { useSettings, isInstalled } from '../../stores/settings';
import { useFs, TRASH, pathOf, isImage } from '../../stores/fs';
import { useGame, highscore } from '../../stores/game';
import { FOCUS_LABELS } from '../../stores/notifications';
import type { FocusMode } from '../events';
import { pad, toDateKey } from '../utils';

export interface OsTool {
  name: string;
  description: string;
  input_schema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };
  /** returns a short result for the model; throws Error with a German message on bad input */
  execute: (input: Record<string, unknown>) => unknown;
  /** what the island shows as a done-chip */
  label: (input: Record<string, unknown>) => string;
}

const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);
const num = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error('Zahl erwartet');
  return n;
};
const APP_IDS = APP_LIST.map((a) => a.id);

function findApp(v: unknown): AppId {
  const q = str(v, 60).toLowerCase();
  const hit = APP_LIST.find((a) => a.id === q || a.name.toLowerCase() === q) ?? APP_LIST.find((a) => a.name.toLowerCase().includes(q) || a.id.includes(q));
  if (!hit) throw new Error(`Unbekannte App „${q}“. Verfügbar: ${APP_LIST.map((a) => a.name).join(', ')}`);
  return hit.id;
}

export const OS_TOOLS: OsTool[] = [
  {
    name: 'get_status',
    description:
      'Liefert den aktuellen Zustand von Aurora OS: Datum, Uhrzeit, Wochentag, Akku, WLAN, Fokusmodus, geöffnete Apps, laufende Timer, Musik, heutige und nächste Termine, fällige Erinnerungen und Spielstand. Nutze es für Fragen nach Zeit, Datum, Terminen oder dem Systemzustand.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => {
      const now = new Date();
      const s = useSettings.getState();
      const today = toDateKey(now);
      const cal = useCalendar.getState().events;
      const upcoming = cal
        .filter((e) => e.date >= today)
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
        .slice(0, 4)
        .map((e) => `${e.date} ${e.allDay ? 'ganztägig' : e.start}: ${e.title}`);
      const m = useMusic.getState();
      return {
        jetzt: now.toLocaleString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        wlan: s.wifiOn,
        fokus: FOCUS_LABELS[s.focus].label,
        nicht_stoeren: s.doNotDisturb,
        design: s.theme,
        lautstaerke: s.volume,
        offene_apps: [...new Set(useWindows.getState().windows.map((w) => APPS[w.appId].name))],
        timer: useClock.getState().timers.map((t) => `${t.label}: ${fmtDuration(timerRemaining(t))} ${t.endAt ? 'läuft' : 'pausiert'}`),
        musik: m.playing ? `spielt „${TRACKS[m.index].title}“` : 'aus',
        termine_heute: eventsOn(cal, today).map((e) => `${e.allDay ? 'ganztägig' : e.start} ${e.title}`),
        naechste_termine: upcoming,
        faellige_erinnerungen: useReminders
          .getState()
          .items.filter((r) => !r.done && r.due && r.due.slice(0, 10) <= today)
          .map((r) => r.title)
          .slice(0, 6),
        desktop_quest_highscore: highscore(useGame.getState().levels),
      };
    },
    label: () => 'Systemstatus gelesen',
  },
  {
    name: 'open_app',
    description: `Öffnet eine App in Aurora OS. Apps: ${APP_LIST.map((a) => `${a.name} (${a.id})`).join(', ')}.`,
    input_schema: { type: 'object', properties: { app: { type: 'string', description: 'App-Name oder -ID, z. B. "Notizen" oder "notes"' } }, required: ['app'], additionalProperties: false },
    execute: (i) => {
      const id = findApp(i.app);
      if (!isInstalled(id)) throw new Error(`${APPS[id].name} ist nicht installiert`);
      openApp(id);
      return `${APPS[id].name} geöffnet`;
    },
    label: (i) => `${(() => { try { return APPS[findApp(i.app)].name; } catch { return str(i.app); } })()} geöffnet`,
  },
  {
    name: 'start_timer',
    description: 'Startet einen Timer, der in der Dynamic Island läuft und beim Ablauf klingelt. Mehrere Timer sind möglich.',
    input_schema: {
      type: 'object',
      properties: { minutes: { type: 'number', description: 'Dauer in Minuten (Bruchteile erlaubt, z. B. 0.5)' }, label: { type: 'string', description: 'Bezeichnung, z. B. "Nudeln"' } },
      required: ['minutes'],
      additionalProperties: false,
    },
    execute: (i) => {
      const min = num(i.minutes);
      if (min <= 0 || min > 24 * 60) throw new Error('Dauer muss zwischen 0 und 24 Stunden liegen');
      const label = str(i.label, 40) || `${min}-Min.-Timer`;
      useClock.getState().startTimer(Math.round(min * 60000), label);
      return `Timer „${label}“ über ${fmtDuration(min * 60000)} gestartet`;
    },
    label: (i) => `Timer ${str(i.label, 40) || ''} ${Number(i.minutes) || ''} Min.`.replace(/\s+/g, ' ').trim(),
  },
  {
    name: 'create_note',
    description: 'Legt eine neue Notiz in der Notizen-App an. Die erste Zeile wird zum Titel.',
    input_schema: { type: 'object', properties: { text: { type: 'string', description: 'Inhalt der Notiz, erste Zeile = Titel' } }, required: ['text'], additionalProperties: false },
    execute: (i) => {
      const text = str(i.text, 4000);
      if (!text) throw new Error('Notiz ist leer');
      const n = useNotes.getState();
      const id = n.addNote('notes');
      n.updateNote(id, text);
      return 'Notiz angelegt';
    },
    label: (i) => `Notiz „${str(i.text, 40).split('\n')[0]}“`,
  },
  {
    name: 'add_reminder',
    description: 'Fügt eine Erinnerung hinzu, optional mit Fälligkeit. Bei Fälligkeit meldet sich Aurora OS mit Ton.',
    input_schema: {
      type: 'object',
      properties: { title: { type: 'string' }, due: { type: 'string', description: 'Optional, lokale Zeit im Format YYYY-MM-DDTHH:MM' } },
      required: ['title'],
      additionalProperties: false,
    },
    execute: (i) => {
      const title = str(i.title, 200);
      if (!title) throw new Error('Titel fehlt');
      const due = i.due ? str(i.due, 16) : null;
      if (due && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(due)) throw new Error('Fälligkeit muss YYYY-MM-DDTHH:MM sein');
      useReminders.getState().add('inbox', title, due);
      return due ? `Erinnerung „${title}“ für ${due.replace('T', ' ')}` : `Erinnerung „${title}“ angelegt`;
    },
    label: (i) => `Erinnerung „${str(i.title, 40)}“`,
  },
  {
    name: 'add_event',
    description: 'Trägt einen Termin in den Kalender ein.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        start: { type: 'string', description: 'HH:MM, weglassen für ganztägig' },
        end: { type: 'string', description: 'HH:MM, optional' },
        location: { type: 'string' },
      },
      required: ['title', 'date'],
      additionalProperties: false,
    },
    execute: (i) => {
      const title = str(i.title, 120);
      const date = str(i.date, 10);
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Titel und Datum (YYYY-MM-DD) nötig');
      const start = i.start ? str(i.start, 5) : '';
      if (start && !/^\d{2}:\d{2}$/.test(start)) throw new Error('Start muss HH:MM sein');
      let end = i.end ? str(i.end, 5) : '';
      if (start && !/^\d{2}:\d{2}$/.test(end)) {
        const [h, m] = start.split(':').map(Number);
        end = `${pad(Math.min(23, h + 1))}:${pad(m)}`;
      }
      useCalendar.getState().save({ title, date, start: start || '00:00', end: start ? end : '23:59', allDay: !start, color: '#0a84ff', location: str(i.location, 80), notes: '' });
      return `Termin „${title}“ am ${date}${start ? ` um ${start}` : ''} eingetragen`;
    },
    label: (i) => `Termin „${str(i.title, 40)}“`,
  },
  {
    name: 'control_music',
    description: `Steuert die Musik-App. Titel: ${TRACKS.map((t) => t.title).join(', ')}.`,
    input_schema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['play', 'pause', 'next', 'previous'] }, title: { type: 'string', description: 'Optional: bestimmten Titel abspielen' } },
      required: ['action'],
      additionalProperties: false,
    },
    execute: (i) => {
      const m = useMusic.getState();
      const t = str(i.title, 60).toLowerCase();
      if (t) {
        const idx = TRACKS.findIndex((x) => x.title.toLowerCase().includes(t));
        if (idx >= 0) m.select(idx);
      }
      const a = str(i.action, 10);
      if (a === 'pause') m.pause();
      else if (a === 'next') m.next();
      else if (a === 'previous') m.prev();
      else useMusic.getState().play();
      const now = useMusic.getState();
      return `${now.playing ? 'Spielt' : 'Pausiert'}: „${TRACKS[now.index].title}“ von ${TRACKS[now.index].artist}`;
    },
    label: (i) => ({ play: 'Musik ▶', pause: 'Musik ⏸', next: 'Nächster Titel', previous: 'Vorheriger Titel' })[str(i.action, 10)] ?? 'Musik',
  },
  {
    name: 'system_setting',
    description: 'Ändert eine Systemeinstellung: theme (light|dark|auto), focus (normal|work|study|gaming|quiet), volume (0-100), brightness (30-100), wifi (on|off), bluetooth (on|off), dnd (on|off).',
    input_schema: {
      type: 'object',
      properties: { setting: { type: 'string', enum: ['theme', 'focus', 'volume', 'brightness', 'wifi', 'bluetooth', 'dnd'] }, value: { type: 'string' } },
      required: ['setting', 'value'],
      additionalProperties: false,
    },
    execute: (i) => {
      const s = useSettings.getState();
      const v = str(i.value, 20).toLowerCase();
      const on = ['on', 'an', 'ein', 'true', '1'].includes(v);
      switch (str(i.setting, 20)) {
        case 'theme':
          if (!['light', 'dark', 'auto'].includes(v)) throw new Error('theme: light, dark oder auto');
          s.set({ theme: v as 'light' | 'dark' | 'auto' });
          return `Darstellung: ${v}`;
        case 'focus':
          if (!(v in FOCUS_LABELS)) throw new Error('focus: normal, work, study, gaming oder quiet');
          s.set({ focus: v as FocusMode });
          return `Fokus: ${FOCUS_LABELS[v as FocusMode].label}`;
        case 'volume':
          s.set({ volume: Math.max(0, Math.min(100, Math.round(num(v)))) });
          return `Lautstärke ${useSettings.getState().volume} %`;
        case 'brightness':
          s.set({ brightness: Math.max(30, Math.min(100, Math.round(num(v)))) });
          return `Helligkeit ${useSettings.getState().brightness} %`;
        case 'wifi':
          s.set({ wifiOn: on });
          return `WLAN ${on ? 'an' : 'aus'}`;
        case 'bluetooth':
          s.set({ bluetoothOn: on });
          return `Bluetooth ${on ? 'an' : 'aus'}`;
        case 'dnd':
          s.set({ doNotDisturb: on });
          return `Nicht stören ${on ? 'an' : 'aus'}`;
        default:
          throw new Error('Unbekannte Einstellung');
      }
    },
    label: (i) => `${({ theme: 'Darstellung', focus: 'Fokus', volume: 'Lautstärke', brightness: 'Helligkeit', wifi: 'WLAN', bluetooth: 'Bluetooth', dnd: 'Nicht stören' } as Record<string, string>)[str(i.setting, 20)] ?? 'Einstellung'}: ${str(i.value, 20)}`,
  },
  {
    name: 'search_files',
    description: 'Sucht Dateien und Ordner im Finder (Name und Textinhalt). Liefert höchstens 6 Treffer mit Pfad; mit open=true wird der erste Treffer geöffnet.',
    input_schema: { type: 'object', properties: { query: { type: 'string' }, open: { type: 'boolean' } }, required: ['query'], additionalProperties: false },
    execute: (i) => {
      const q = str(i.query, 80).toLowerCase();
      if (!q) throw new Error('Suchbegriff fehlt');
      const nodes = useFs.getState().nodes;
      const hits = Object.values(nodes)
        .filter((n) => n.parentId && n.parentId !== TRASH && (n.name.toLowerCase().includes(q) || (n.kind === 'file' && !isImage(n) && n.content?.toLowerCase().includes(q))))
        .slice(0, 6);
      if (i.open === true && hits[0]) openApp(hits[0].kind === 'folder' ? 'finder' : 'textedit', hits[0].kind === 'folder' ? { folderId: hits[0].id } : { fileId: hits[0].id });
      return hits.length ? hits.map((n) => pathOf(nodes, n.id).map((p) => p.name).join(' / ')) : 'Keine Treffer';
    },
    label: (i) => `Suche „${str(i.query, 30)}“`,
  },
];

export const toolByName = (name: string) => OS_TOOLS.find((t) => t.name === name);
export { APP_IDS };
