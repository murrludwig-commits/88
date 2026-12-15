/**
 * Global search used by Spotlight and the Dynamic Island: apps, quick actions, settings,
 * files, notes, contacts, events, reminders, a calculator and the web – all local.
 */
import { useMemo } from 'react';
import { Search, StickyNote, CalendarDays, Calculator, User, ListChecks, Settings2, Zap } from 'lucide-react';
import { isInstalled, useSettings } from '../stores/settings';
import { APP_LIST } from './registry';
import { AppIcon, FileIcon, FolderIcon } from './AppIcon';
import { openApp } from '../stores/windows';
import { useFs, TRASH, pathOf, isImage } from '../stores/fs';
import { useNotes, noteTitle } from '../stores/notes';
import { useCalendar } from '../stores/calendar';
import { useContacts, fullName } from '../stores/contacts';
import { useReminders } from '../stores/reminders';
import { useClock } from '../stores/clock';
import { openNode, lockScreen } from './actions';
import { fromDateKey } from './utils';
import { calc } from './calc';

export interface SearchResult {
  key: string;
  section: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  run: () => void;
}

const SETTINGS: [string, string, string][] = [
  ['Softwareupdate', 'updates', 'update version aktualisieren'],
  ['KI-Assistent (Aurora)', 'assistant', 'ki ai schlüssel key gemini chatgpt claude'],
  ['Benutzerprofil, PIN & Face ID', 'profile', 'pin face id passwort profil sperre'],
  ['Benutzer & Konten', 'users', 'konto benutzer gast'],
  ['Erscheinungsbild', 'appearance', 'dunkel hell dark light akzent farbe'],
  ['Hintergrundbild', 'wallpaper', 'wallpaper hintergrund'],
  ['Dock', 'dock', 'dock'],
  ['Dynamic Island & Fokus', 'island', 'island fokus mitteilungen'],
  ['Speicher', 'storage', 'speicher platz gerät upgrade'],
  ['Info', 'about', 'info version gerät'],
  ['iPad & Vollbild', 'ipad', 'vollbild ipad'],
];

/** Quick actions that run straight from the search field. */
function quickActions(q: string): SearchResult[] {
  const s = q.toLowerCase();
  const out: SearchResult[] = [];
  const st = useSettings.getState();
  const action = (key: string, title: string, words: string, run: () => void, subtitle?: string) => {
    if (words.split(' ').some((w) => w.startsWith(s) || s.startsWith(w))) out.push({ key: `qa-${key}`, section: 'Aktionen', title, subtitle, icon: <Zap size={18} className="text-[#ff9f0a]" />, run });
  };
  action('dark', st.theme === 'dark' ? 'Hellen Modus einschalten' : 'Dunkelmodus einschalten', 'dunkel dark hell light modus', () => st.set({ theme: st.theme === 'dark' ? 'light' : 'dark' }));
  action('wifi', st.wifiOn ? 'WLAN ausschalten' : 'WLAN einschalten', 'wlan wifi internet', () => st.set({ wifiOn: !st.wifiOn }));
  action('bt', st.bluetoothOn ? 'Bluetooth ausschalten' : 'Bluetooth einschalten', 'bluetooth', () => st.set({ bluetoothOn: !st.bluetoothOn }));
  action('dnd', st.doNotDisturb ? '„Nicht stören“ beenden' : '„Nicht stören“ einschalten', 'nicht stören ruhe dnd', () => st.set({ doNotDisturb: !st.doNotDisturb }));
  action('lock', 'Bildschirm sperren', 'sperren lock', () => setTimeout(lockScreen, 200));
  const timer = /^(?:timer\s*)?(\d+(?:[.,]\d+)?)\s*(?:min|minuten|m)\b/i.exec(q.trim());
  if (timer) {
    const min = parseFloat(timer[1].replace(',', '.'));
    if (min > 0 && min <= 600)
      out.push({ key: 'qa-timer', section: 'Aktionen', title: `Timer über ${timer[1]} Min. starten`, icon: <Zap size={18} className="text-[#ff9f0a]" />, run: () => useClock.getState().startTimer(Math.round(min * 60000), 'Timer') });
  }
  return out;
}

/** Results for `q`; `close` runs before an item opens something. */
export function useGlobalSearch(q: string, close: () => void): SearchResult[] {
  const nodes = useFs((f) => f.nodes);
  const notes = useNotes((n) => n.notes);
  const events = useCalendar((c) => c.events);
  const contacts = useContacts((c) => c.contacts);
  const reminders = useReminders((r) => r.items);
  return useMemo<SearchResult[]>(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const out: SearchResult[] = [];
    const go = (fn: () => void) => () => (close(), fn());
    if (/[+\-*/%^]/.test(s) && /\d/.test(s)) {
      try {
        const v = String(calc(q)).replace('.', ',');
        out.push({ key: 'calc', section: 'Rechner', title: `= ${v}`, subtitle: q, icon: <Calculator size={22} />, run: go(() => openApp('calculator')) });
      } catch {
        /* not a calculation */
      }
    }
    APP_LIST.filter((a) => isInstalled(a.id) && (a.name.toLowerCase().includes(s) || a.description.toLowerCase().includes(s)))
      .slice(0, 6)
      .forEach((a) => out.push({ key: a.id, section: 'Apps', title: a.name, subtitle: a.description, icon: <AppIcon spec={a.icon} size={26} />, run: go(() => openApp(a.id)) }));
    out.push(...quickActions(q).map((r) => ({ ...r, run: go(r.run) })));
    SETTINGS.filter(([label, , words]) => label.toLowerCase().includes(s) || words.split(' ').some((w) => w.startsWith(s)))
      .slice(0, 4)
      .forEach(([label, pane]) => out.push({ key: `set-${pane}`, section: 'Einstellungen', title: label, icon: <Settings2 size={20} className="text-[#8e8e93]" />, run: go(() => openApp('settings', { pane })) }));
    contacts
      .filter((c) => `${fullName(c)} ${c.company} ${c.phone ?? ''} ${c.email ?? ''}`.toLowerCase().includes(s))
      .slice(0, 5)
      .forEach((c) => out.push({ key: `c-${c.id}`, section: 'Kontakte', title: fullName(c), subtitle: c.phone || c.email || c.company || undefined, icon: <User size={20} className="text-[#0a84ff]" />, run: go(() => openApp('contacts', { contactId: c.id })) }));
    Object.values(nodes)
      .filter((n) => n.parentId && n.parentId !== TRASH && (n.name.toLowerCase().includes(s) || (n.kind === 'file' && !isImage(n) && n.content?.toLowerCase().includes(s))))
      .slice(0, 8)
      .forEach((n) =>
        out.push({
          key: n.id,
          section: 'Dateien',
          title: n.name,
          subtitle: pathOf(nodes, n.id).map((p) => p.name).join(' › '),
          icon: n.kind === 'folder' ? <FolderIcon size={24} /> : <FileIcon name={n.name} size={26} content={n.content} />,
          run: go(() => openNode(n)),
        }),
      );
    notes
      .filter((n) => n.body.toLowerCase().includes(s))
      .slice(0, 5)
      .forEach((n) => out.push({ key: n.id, section: 'Notizen', title: noteTitle(n), icon: <StickyNote size={20} className="text-[#e6b800]" />, run: go(() => openApp('notes', { noteId: n.id })) }));
    events
      .filter((e) => e.title.toLowerCase().includes(s))
      .slice(0, 5)
      .forEach((e) =>
        out.push({
          key: e.id,
          section: 'Kalender',
          title: e.title,
          subtitle: fromDateKey(e.date).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (e.allDay ? '' : ` · ${e.start}`),
          icon: <CalendarDays size={20} className="text-[#ff3b30]" />,
          run: go(() => openApp('calendar', { date: e.date })),
        }),
      );
    reminders
      .filter((r) => r.title.toLowerCase().includes(s))
      .slice(0, 4)
      .forEach((r) => out.push({ key: `r-${r.id}`, section: 'Erinnerungen', title: r.title, subtitle: r.due ? new Date(r.due).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : undefined, icon: <ListChecks size={20} className="text-[#ff9f0a]" />, run: go(() => openApp('reminders')) }));
    out.push({ key: 'web', section: 'Web', title: `„${q.trim()}“ im Navigator suchen`, icon: <Search size={20} />, run: go(() => openApp('safari', { url: `aurora://suche?q=${encodeURIComponent(q.trim())}` })) });
    return out;
  }, [q, nodes, notes, events, contacts, reminders, close]);
}
