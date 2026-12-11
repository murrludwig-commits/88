import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage, STORAGE_KEYS } from '../os/storage';
import { uid } from '../os/utils';
import type { AppId } from '../os/types';
import { useSettings } from './settings';
import { islandPush } from './island';

export interface OSNotification {
  id: string;
  title: string;
  body: string;
  appId?: AppId;
  time: number;
  read: boolean;
  icon?: string; // emoji
}

interface NotificationState {
  items: OSNotification[];
  notify: (n: Omit<OSNotification, 'id' | 'time' | 'read'>) => void;
  remove: (id: string) => void;
  clearAll: () => void;
  markAllRead: () => void;
}

export const useNotifications = create<NotificationState>()(
  persist(
    (set) => ({
      items: [],
      notify: (n) => {
        const item: OSNotification = { ...n, id: uid('n'), time: Date.now(), read: false };
        const dnd = useSettings.getState().doNotDisturb;
        set((s) => ({ items: [item, ...s.items].slice(0, 50) }));
        // Notifications appear in the Dynamic Island (suppressed in "Nicht stören")
        if (!dnd) islandPush({ kind: 'notification', title: item.title, body: item.body, appId: item.appId, icon: item.icon });
      },
      remove: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
      clearAll: () => set({ items: [] }),
      markAllRead: () => set((s) => ({ items: s.items.map((i) => ({ ...i, read: true })) })),
    }),
    {
      name: STORAGE_KEYS.notifications,
      storage: idbStorage,
      partialize: (s) => ({ items: s.items }) as unknown as NotificationState,
    },
  ),
);

export const notify = (n: Omit<OSNotification, 'id' | 'time' | 'read'>) => useNotifications.getState().notify(n);
