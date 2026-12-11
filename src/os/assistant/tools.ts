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
import { gameBridge } from '../activitySources';
import { useUI } from '../../stores/ui';
import { snapRect } from '../../shell/Window';
import { noteTitle } from '../../stores/notes';
import { resolvePlace, useWeather, describeCode } from '../../stores/weather';
import { findContact, fullName, upcomingBirthdays } from '../../stores/contacts';
import { useMessages } from '../../stores/messages';
import { assertAppOpen } from '../../stores/appLock';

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
    name: 'get_weather',
    description: 'Wettervorhersage für einen Ort (leer = Standardort): aktuelle Temperatur, Wetterlage und die nächsten Tage. Liefert demo=true, wenn keine echten Daten erreichbar sind – sag das dann dazu.',
    input_schema: { type: 'object', properties: { place: { type: 'string', description: 'Stadt, z. B. "Hamburg"' }, open: { type: 'boolean', description: 'true = Wetter-App öffnen' } }, additionalProperties: false },
    execute: async (i) => {
      const w = useWeather.getState();
      const place = await resolvePlace(str(i.place, 80));
      if (!w.places.some((p) => p.id === place.id)) w.addPlace(place);
      const f = await useWeather.getState().load(place.id);
      if (i.open === true) openApp('weather', { placeId: place.id });
      return {
        ort: `${place.name}${place.region ? `, ${place.region}` : ''}`,
        demo: f.demo,
        jetzt: `${f.current.temp} °C, ${describeCode(f.current.code, f.current.isDay).label}, gefühlt ${f.current.feels} °C, Wind ${f.current.wind} km/h`,
        tage: f.daily.slice(0, 4).map((d) => `${d.date}: ${describeCode(d.code).label}, ${d.min} bis ${d.max} °C, Regenrisiko ${d.rain} %`),
      };
    },
    label: (i) => `Wetter ${str(i.place, 30)}`.trim(),
  },
  {
    name: 'run_shortcut',
    description: 'Startet einen Kurzbefehl aus der App „Kurzbefehle“ (mehrere Aktionen nacheinander), z. B. „Guten Morgen“, „Lernzeit“, „Spielabend“, „Feierabend“ oder selbst angelegte. Ohne Namen: liefert die Liste.',
    input_schema: { type: 'object', properties: { name: { type: 'string' } }, additionalProperties: false },
    execute: async (i) => {
      const { useShortcuts, runShortcut } = await import('../../apps/shortcuts/Shortcuts');
      const items = useShortcuts.getState().items;
      const q = str(i.name, 60).toLowerCase();
      if (!q) return items.map((s) => s.name);
      const sc = items.find((s) => s.name.toLowerCase() === q) ?? items.find((s) => s.name.toLowerCase().includes(q));
      if (!sc) throw new Error(`Kein Kurzbefehl „${q}“. Vorhanden: ${items.map((s) => s.name).join(', ')}`);
      const r = await runShortcut(sc);
      return `Kurzbefehl „${sc.name}“: ${r.filter((x) => x.ok).length} von ${r.length} Schritten erledigt`;
    },
    label: (i) => `Kurzbefehl ${str(i.name, 30)}`.trim(),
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
  {
    name: 'read_note',
    description: 'Sucht Notizen nach Stichwort (leer = neueste) und liefert Titel und Text, z. B. zum Vorlesen. Höchstens 3 Treffer.',
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, additionalProperties: false },
    execute: (i) => {
      assertAppOpen('notes', 'Notizen');
      const q = str(i.query, 80).toLowerCase();
      const hits = [...useNotes.getState().notes]
        .sort((a, b) => b.updated - a.updated)
        .filter((n) => !q || n.body.toLowerCase().includes(q))
        .slice(0, 3);
      return hits.length ? hits.map((n) => ({ titel: noteTitle(n), text: n.body.slice(0, 1500) })) : 'Keine passende Notiz';
    },
    label: (i) => `Notiz gelesen${str(i.query, 30) ? ` „${str(i.query, 30)}“` : ''}`,
  },
  {
    name: 'update_event',
    description: 'Verschiebt, ändert oder löscht einen vorhandenen Termin. Der Termin wird über einen Teil seines Titels gefunden (bei mehreren der nächste ab heute).',
    input_schema: {
      type: 'object',
      properties: {
        title_query: { type: 'string', description: 'Teil des Termintitels' },
        delete: { type: 'boolean', description: 'true = Termin löschen' },
        date: { type: 'string', description: 'neues Datum YYYY-MM-DD' },
        start: { type: 'string', description: 'neue Startzeit HH:MM' },
        end: { type: 'string', description: 'neue Endzeit HH:MM' },
        title: { type: 'string', description: 'neuer Titel' },
      },
      required: ['title_query'],
      additionalProperties: false,
    },
    execute: (i) => {
      const q = str(i.title_query, 80).toLowerCase();
      const today = toDateKey(new Date());
      const cal = useCalendar.getState();
      const matches = cal.events.filter((e) => e.title.toLowerCase().includes(q)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
      const ev = matches.find((e) => e.date >= today) ?? matches[matches.length - 1];
      if (!ev) throw new Error(`Kein Termin mit „${q}“ gefunden`);
      if (i.delete === true) {
        cal.remove(ev.id);
        return `Termin „${ev.title}“ am ${ev.date} gelöscht`;
      }
      const date = i.date ? str(i.date, 10) : ev.date;
      const start = i.start ? str(i.start, 5) : ev.start;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) throw new Error('Datum YYYY-MM-DD und Zeit HH:MM nötig');
      let end = i.end ? str(i.end, 5) : ev.end;
      if (i.start && !i.end && !ev.allDay) {
        // keep the duration
        const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
        const dur = Math.max(15, toMin(ev.end) - toMin(ev.start));
        const e = Math.min(23 * 60 + 59, toMin(start) + dur);
        end = `${pad(Math.floor(e / 60))}:${pad(e % 60)}`;
      }
      cal.save({ ...ev, title: str(i.title, 120) || ev.title, date, start, end, allDay: i.start ? false : ev.allDay });
      return `Termin „${str(i.title, 120) || ev.title}“ jetzt am ${date}${i.start || !ev.allDay ? ` um ${start}` : ''}`;
    },
    label: (i) => (i.delete === true ? `Termin gelöscht` : `Termin „${str(i.title_query, 30)}“ geändert`),
  },
  {
    name: 'complete_reminder',
    description: 'Hakt eine offene Erinnerung ab (gefunden über einen Teil des Titels).',
    input_schema: { type: 'object', properties: { title_query: { type: 'string' } }, required: ['title_query'], additionalProperties: false },
    execute: (i) => {
      const q = str(i.title_query, 80).toLowerCase();
      const r = useReminders.getState().items.find((x) => !x.done && x.title.toLowerCase().includes(q));
      if (!r) throw new Error(`Keine offene Erinnerung mit „${q}“`);
      useReminders.getState().toggle(r.id);
      return `„${r.title}“ erledigt`;
    },
    label: (i) => `Erledigt: ${str(i.title_query, 30)}`,
  },
  {
    name: 'arrange_windows',
    description: 'Ordnet Fenster an: side_by_side (die zwei vordersten Fenster nebeneinander), maximize (vorderstes Fenster groß), minimize_all (alles ausblenden), expose (Fensterübersicht), close_all (alle Fenster schließen).',
    input_schema: { type: 'object', properties: { layout: { type: 'string', enum: ['side_by_side', 'maximize', 'minimize_all', 'expose', 'close_all'] } }, required: ['layout'], additionalProperties: false },
    execute: (i) => {
      const wm = useWindows.getState();
      const visible = wm.windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z);
      const reserve = useSettings.getState().dockSize + 22;
      switch (str(i.layout, 20)) {
        case 'side_by_side':
          if (visible.length < 2) throw new Error('Dafür müssen zwei Fenster offen sein');
          wm.update(visible[0].id, { ...snapRect('left', reserve), maximized: false, fullscreen: false });
          wm.update(visible[1].id, { ...snapRect('right', reserve), maximized: false, fullscreen: false });
          return `${APPS[visible[0].appId].name} links, ${APPS[visible[1].appId].name} rechts`;
        case 'maximize':
          if (!visible[0]) throw new Error('Kein Fenster offen');
          if (!visible[0].maximized) wm.toggleMaximize(visible[0].id);
          return `${APPS[visible[0].appId].name} maximiert`;
        case 'minimize_all':
          wm.minimizeAll();
          return 'Alle Fenster ausgeblendet';
        case 'expose':
          useUI.getState().set({ exposeOpen: true });
          return 'Fensterübersicht geöffnet';
        case 'close_all':
          [...wm.windows].forEach((w) => wm.close(w.id));
          return 'Alle Fenster geschlossen';
        default:
          throw new Error('Unbekanntes Layout');
      }
    },
    label: (i) => ({ side_by_side: 'Nebeneinander', maximize: 'Maximiert', minimize_all: 'Alles ausgeblendet', expose: 'Exposé', close_all: 'Fenster geschlossen' })[str(i.layout, 20)] ?? 'Fenster',
  },
  {
    name: 'game',
    description: 'Steuert das Spiel Desktop Quest: open (starten/öffnen), pause, resume (fortsetzen) oder status (Level, Punkte, Münzen, Leben, Highscore).',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['open', 'pause', 'resume', 'status'] } }, required: ['action'], additionalProperties: false },
    execute: (i) => {
      const g = gameBridge.info;
      const best = highscore(useGame.getState().levels);
      switch (str(i.action, 10)) {
        case 'open':
          openApp('quest');
          return 'Desktop Quest geöffnet';
        case 'pause':
          if (!g) throw new Error('Desktop Quest läuft gerade nicht');
          gameBridge.pause?.();
          return 'Spiel pausiert';
        case 'resume':
          if (!g) throw new Error('Kein laufendes Spiel zum Fortsetzen');
          openApp('quest');
          setTimeout(() => gameBridge.resume?.(), 60);
          return 'Spiel geht weiter';
        default:
          return g ? { level: g.level, levelname: g.levelName, punkte: g.score, muenzen: `${g.coins}/${g.totalCoins}`, leben: g.lives, pausiert: g.paused, highscore: best } : { laeuft: false, highscore: best, geschaffte_level: Object.values(useGame.getState().levels).filter((l) => l.completed).length };
      }
    },
    label: (i) => ({ open: 'Desktop Quest', pause: 'Spiel pausiert', resume: 'Spiel fortgesetzt', status: 'Spielstand' })[str(i.action, 10)] ?? 'Spiel',
  },  {
    name: 'find_contact',
    description: 'Sucht einen Kontakt (Name oder Firma) und liefert Telefon, E-Mail, Adresse, Geburtstag. Mit query leer: anstehende Geburtstage der nächsten 30 Tage.',
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, additionalProperties: false },
    execute: (i) => {
      assertAppOpen('contacts', 'Kontakte');
      const q = str(i.query, 80);
      if (!q) return upcomingBirthdays(30).map((b) => `${fullName(b.contact)}: in ${b.inDays} Tagen (${b.date.toLocaleDateString('de-DE')})`);
      const c = findContact(q);
      if (!c) throw new Error(`Kein Kontakt „${q}“`);
      return { name: fullName(c), firma: c.company, telefon: c.phone, email: c.email, adresse: c.address, geburtstag: c.birthday };
    },
    label: (i) => `Kontakt ${str(i.query, 30)}`.trim(),
  },
  {
    name: 'send_message',
    description: 'Schreibt eine Nachricht an einen Kontakt in die Nachrichten-App. Aurora OS versendet nichts echt: die Nachricht wird lokal gespeichert, und die Person kann sie per Tipp an die SMS- oder Mail-App des iPads übergeben. Sag das so.',
    input_schema: { type: 'object', properties: { contact: { type: 'string' }, text: { type: 'string' } }, required: ['contact', 'text'], additionalProperties: false },
    execute: (i) => {
      assertAppOpen('messages', 'Nachrichten');
      const c = findContact(str(i.contact, 80));
      if (!c) throw new Error(`Kein Kontakt „${str(i.contact, 80)}“`);
      const text = str(i.text, 2000);
      if (!text) throw new Error('Nachricht ist leer');
      useMessages.getState().post(c.id, { from: 'me', text });
      openApp('messages', { contactId: c.id });
      return `Nachricht an ${fullName(c)} vorbereitet (lokal, noch nicht per SMS gesendet)`;
    },
    label: (i) => `Nachricht an ${str(i.contact, 30)}`,
  },
  {
    name: 'show_map',
    description: 'Öffnet die Karten-App und sucht einen Ort oder eine Adresse (auch die Adresse eines Kontakts, wenn ein Kontaktname angegeben ist).',
    input_schema: { type: 'object', properties: { place: { type: 'string' } }, required: ['place'], additionalProperties: false },
    execute: (i) => {
      const q = str(i.place, 120);
      if (!q) throw new Error('Ort fehlt');
      const c = findContact(q);
      openApp('maps', { query: c?.address || q });
      return `Karte zeigt ${c?.address ? `die Adresse von ${fullName(c)}` : q}`;
    },
    label: (i) => `Karte: ${str(i.place, 30)}`,
  },
];

export const toolByName = (name: string) => OS_TOOLS.find((t) => t.name === name);
export { APP_IDS };
