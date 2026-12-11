import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localStore } from '../os/storage';
import { uid } from '../os/utils';

export type WidgetType = 'clock' | 'calendar' | 'weather' | 'game' | 'notes' | 'system' | 'music';
export type WidgetSize = 's' | 'm' | 'l';

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  x: number;
  y: number;
  options: Record<string, string>;
}

export const WIDGET_SIZES: Record<WidgetSize, { w: number; h: number }> = {
  s: { w: 158, h: 158 },
  m: { w: 338, h: 158 },
  l: { w: 338, h: 338 },
};

export const WIDGET_CATALOG: { type: WidgetType; name: string; description: string; sizes: WidgetSize[] }[] = [
  { type: 'clock', name: 'Uhr', description: 'Analoge oder digitale Uhr', sizes: ['s', 'm'] },
  { type: 'calendar', name: 'Kalender', description: 'Heute & nächste Termine', sizes: ['s', 'm', 'l'] },
  { type: 'weather', name: 'Wetter', description: 'Vorhersage von Open-Meteo (offline: Demo)', sizes: ['s', 'm'] },
  { type: 'game', name: 'Desktop Quest', description: 'Spielstatistiken & Fortschritt', sizes: ['s', 'm'] },
  { type: 'notes', name: 'Notizen', description: 'Zuletzt bearbeitete Notiz', sizes: ['s', 'm', 'l'] },
  { type: 'system', name: 'Systemstatus', description: 'Akku, WLAN, Speicher, Fenster', sizes: ['s', 'm'] },
  { type: 'music', name: 'Musik', description: 'Wiedergabe steuern', sizes: ['s', 'm'] },
];

interface WidgetState {
  widgets: WidgetInstance[];
  editing: boolean;
  add: (type: WidgetType, size?: WidgetSize) => void;
  update: (id: string, patch: Partial<WidgetInstance>) => void;
  remove: (id: string) => void;
  setEditing: (b: boolean) => void;
}

export const useWidgets = create<WidgetState>()(
  persist(
    (set) => ({
      widgets: <WidgetInstance[]>[
        { id: 'w-clock', type: 'clock', size: 's', x: 24, y: 48, options: { style: 'analog' } },
        { id: 'w-cal', type: 'calendar', size: 's', x: 196, y: 48, options: {} },
        { id: 'w-weather', type: 'weather', size: 'm', x: 24, y: 220, options: { city: 'Berlin' } },
        { id: 'w-game', type: 'game', size: 's', x: 24, y: 392, options: {} },
      ],
      editing: false,
      add: (type, size = 's') =>
        set((s) => ({
          widgets: [...s.widgets, <WidgetInstance>{ id: uid('wg'), type, size, x: 40 + (s.widgets.length % 4) * 30, y: 60 + (s.widgets.length % 4) * 30, options: type === 'clock' ? { style: 'analog' } : type === 'weather' ? { city: 'Berlin' } : {} }],
        })),
      update: (id, patch) => set((s) => ({ widgets: s.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
      remove: (id) => set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),
      setEditing: (editing) => set({ editing }),
    }),
    { name: 'aurora.widgets', storage: localStore, partialize: (s) => ({ widgets: s.widgets }) as unknown as WidgetState },
  ),
);
