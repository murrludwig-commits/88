import type { ComponentType, LazyExoticComponent } from 'react';

export type AppId =
  | 'finder'
  | 'safari'
  | 'notes'
  | 'calendar'
  | 'calculator'
  | 'settings'
  | 'gamecenter'
  | 'quest'
  | 'textedit'
  | 'terminal'
  | 'signalpult'
  | 'music'
  | 'clock'
  | 'reminders'
  | 'photos'
  | 'draw'
  | 'messages'
  | 'contacts'
  | 'maps'
  | 'weather'
  | 'passwords'
  | 'journal'
  | 'shortcuts'
  | 'translate'
  | 'memos'
  | 'freeform'
  | 'habits'
  | 'budget'
  | 'recipes'
  | 'units'
  | 'metronome'
  | 'piano'
  | 'pomodoro'
  | 'level'
  | 'activity'
  | 'qrcode'
  | 'sudoku'
  | 'g2048'
  | 'memory'
  | 'mines';

export type AppCategory = 'Produktivität' | 'Dienstprogramme' | 'Spiele' | 'System' | 'Internet' | 'Unterhaltung';

export interface WindowProps {
  windowId: string;
  /** Optional data passed when opening the app (e.g. file to open). */
  params?: Record<string, unknown>;
  /** Whether this window currently has focus. */
  focused: boolean;
  /** Whether the window is minimized (apps such as games pause). */
  minimized: boolean;
}

export interface IconSpec {
  /** CSS background (usually a gradient) of the squircle. */
  bg: string;
  /** Glyph color. */
  fg: string;
  glyph: string; // lucide icon name
}

export interface AppDefinition {
  id: AppId;
  name: string;
  category: AppCategory;
  icon: IconSpec;
  component: LazyExoticComponent<ComponentType<WindowProps>>;
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  /** Only one window of this app may exist. */
  single?: boolean;
  /** Hidden from launchpad (helper apps). */
  hidden?: boolean;
  description: string;
}

export interface WindowState {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  /** App full-screen mode: covers the whole screen, menu bar and dock hide */
  fullscreen?: boolean;
  params?: Record<string, unknown>;
}
