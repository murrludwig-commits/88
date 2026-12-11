import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage, STORAGE_KEYS } from '../os/storage';
import { uid } from '../os/utils';
import type { AppId } from '../os/types';
import { useSettings } from './settings';
import { islandPush } from './island';
import { bus, type FocusMode, type NotificationPriority } from '../os/events';

export interface OSNotification {
  id: string;
  title: string;
  body: string;
  appId?: AppId;
  time: number;
  read: boolean;
  icon?: string; // emoji
  priority: NotificationPriority;
  /** true when the focus mode / DND kept it out of the Dynamic Island */
  silent?: boolean;
}

type NewNotification = Omit<OSNotification, 'id' | 'time' | 'read' | 'priority' | 'silent'> & { priority?: NotificationPriority };

interface NotificationState {
  items: OSNotification[];
  notify: (n: NewNotification) => void;
  remove: (id: string) => void;
  removeGroup: (appId: AppId | undefined) => void;
  clearAll: () => void;
  markAllRead: () => void;
}

/** Which apps may show notifications in which focus mode (critical ones always pass). */
const FOCUS_ALLOW: Record<FocusMode, (AppId | 'system')[] | 'all'> = {
  normal: 'all',
  work: ['calendar', 'reminders', 'notes', 'clock', 'finder', 'safari', 'settings', 'system'],
  study: ['calendar', 'reminders', 'notes', 'clock', 'system'],
  gaming: ['quest', 'gamecenter', 'clock', 'system'],
  quiet: [],
};

export const FOCUS_LABELS: Record<FocusMode, { label: string; icon: string; description: string }> = {
  normal: { label: 'Normal', icon: '🟢', description: 'Alle Mitteilungen und Aktivitäten' },
  work: { label: 'Arbeit', icon: '💼', description: 'Kalender, Erinnerungen, Notizen, Uhr – Spiele stumm' },
  study: { label: 'Lernen', icon: '📚', description: 'Nur Lern-Apps, Timer und Stoppuhr zuerst' },
  gaming: { label: 'Gaming', icon: '🎮', description: 'Desktop Quest & Game Center zuerst, Rest stumm' },
  quiet: { label: 'Ruhe', icon: '🌙', description: 'Nur kritische Meldungen (Wecker, Timer)' },
};

export function passesFocus(n: { appId?: AppId; priority: NotificationPriority }, focus = useSettings.getState().focus, dnd = useSettings.getState().doNotDisturb) {
  if (n.priority === 'critical') return true;
  if (dnd) return false;
  const allow = FOCUS_ALLOW[focus];
  if (allow === 'all') return true;
  return allow.includes(n.appId ?? 'system');
}

const recent = new Map<string, number>();

export const useNotifications = create<NotificationState>()(
  persist(
    (set) => ({
      items: [],
      notify: (n) => {
        // No duplicates: identical title+body within 4 s are dropped
        const key = `${n.appId}|${n.title}|${n.body}`;
        const now = Date.now();
        if ((recent.get(key) ?? 0) > now - 4000) return;
        recent.set(key, now);
        const priority = n.priority ?? 'normal';
        const shown = passesFocus({ appId: n.appId, priority });
        const item: OSNotification = { ...n, priority, id: uid('n'), time: now, read: false, silent: !shown };
        set((s) => ({ items: [item, ...s.items].slice(0, 80) }));
        bus.emit('notification:new', { id: item.id, title: item.title, body: item.body, appId: item.appId, priority, silent: !shown });
        const cfg = useSettings.getState().island.notifications;
        if (shown && cfg.enabled)
          islandPush({ kind: 'notification', title: item.title, body: cfg.preview ? item.body : 'Mitteilung', appId: item.appId, icon: item.icon, priority, count: 1 });
      },
      remove: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
      removeGroup: (appId) => set((s) => ({ items: s.items.filter((t) => t.appId !== appId) })),
      clearAll: () => set({ items: [] }),
      markAllRead: () => set((s) => ({ items: s.items.map((i) => ({ ...i, read: true })) })),
    }),
    {
      name: STORAGE_KEYS.notifications,
      storage: idbStorage,
      partialize: (s) => ({ items: s.items }) as unknown as NotificationState,
      merge: (p, c) => ({ ...c, items: ((p as Partial<NotificationState>)?.items ?? []).map((i) => ({ ...i, priority: i.priority ?? 'normal' })) }),
    },
  ),
);

export const notify = (n: NewNotification) => useNotifications.getState().notify(n);

/** Group notifications by app, newest group first. */
export function groupByApp(items: OSNotification[]) {
  const groups = new Map<string, OSNotification[]>();
  for (const i of items) {
    const k = i.appId ?? 'system';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(i);
  }
  return [...groups.entries()].map(([key, list]) => ({ key, appId: list[0].appId, items: list }));
}
