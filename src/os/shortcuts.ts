import { useEffect } from 'react';
import { useUI } from '../stores/ui';
import { useWindows } from '../stores/windows';
import { useIsland } from '../stores/island';
import { lockScreen } from './actions';
import { useAssistant } from '../stores/assistant';
import { useStages } from '../stores/stages';

/**
 * Keyboard shortcuts for an external iPad keyboard (Magic Keyboard / Smart Keyboard).
 * iPadOS and Safari reserve ⌘Space, ⌘Tab, ⌘L, ⌘W, ⌘T …, so Aurora OS uses ⌥ (Option) combinations,
 * which Safari passes on to the page. e.code is used because ⌥ changes e.key (e.g. ⌥L → "¬").
 */
export interface Shortcut {
  keys: string;
  label: string;
  code: string;
  run: () => void;
}

const ui = () => useUI.getState();
const wm = () => useWindows.getState();
const focusedWin = () => wm().windows.find((w) => w.id === wm().focusedId);

export const SHORTCUTS: Shortcut[] = [
  { keys: '⌥ Leertaste', label: 'Suche (in der Dynamic Island)', code: 'Space', run: () => (ui().set({ launchpadOpen: false }), useIsland.getState().setMode(useIsland.getState().mode === 'search' ? 'compact' : 'search')) },
  { keys: '⌥ L', label: 'Launchpad', code: 'KeyL', run: () => ui().set({ launchpadOpen: !ui().launchpadOpen }) },
  { keys: '⌥ E', label: 'Exposé (alle Fenster)', code: 'KeyE', run: () => ui().set({ exposeOpen: !ui().exposeOpen }) },
  { keys: '⌥ H', label: 'Home – alle Fenster ausblenden', code: 'KeyH', run: () => (ui().closeAllOverlays(), wm().minimizeAll()) },
  { keys: '⌥ W', label: 'Fenster schließen', code: 'KeyW', run: () => focusedWin() && wm().close(focusedWin()!.id) },
  { keys: '⌥ M', label: 'Fenster minimieren', code: 'KeyM', run: () => focusedWin() && wm().minimize(focusedWin()!.id) },
  { keys: '⌥ F', label: 'App-Vollbild', code: 'KeyF', run: () => focusedWin() && wm().toggleFullscreen(focusedWin()!.id) },
  { keys: '⌥ Z', label: 'Fenster maximieren', code: 'KeyZ', run: () => focusedWin() && wm().toggleMaximize(focusedWin()!.id) },
  {
    keys: '⌥ ⇥',
    label: 'Nächstes Fenster',
    code: 'Tab',
    run: () => {
      const list = [...wm().windows].sort((a, b) => a.z - b.z);
      if (list.length) wm().focus(list[0].id);
    },
  },
  { keys: '⌥ I', label: 'Dynamic Island öffnen', code: 'KeyI', run: () => useIsland.getState().setMode(useIsland.getState().mode === 'interactive' ? 'compact' : 'interactive') },
  {
    keys: '⌥ A',
    label: 'Aurora (Sprach-KI) – sprechen',
    code: 'KeyA',
    run: () => {
      const a = useAssistant.getState();
      if (a.open && a.phase === 'listening') a.stopListening();
      else (a.show(), a.startListening());
    },
  },
  { keys: '⌥ G', label: 'Fenstergruppen an/aus', code: 'KeyG', run: () => useStages.getState().setEnabled(!useStages.getState().enabled) },
  { keys: '⌥ C', label: 'Kontrollzentrum', code: 'KeyC', run: () => ui().set({ controlCenterOpen: !ui().controlCenterOpen, notificationCenterOpen: false }) },
  { keys: '⌥ N', label: 'Mitteilungszentrale', code: 'KeyN', run: () => ui().set({ notificationCenterOpen: !ui().notificationCenterOpen, controlCenterOpen: false }) },
  { keys: '⌥ Q', label: 'Bildschirm sperren', code: 'KeyQ', run: () => lockScreen() },
];

export const EXTRA_SHORTCUTS: [string, string][] = [
  ['⌘ halten', 'Diese Übersicht'],
  ['Esc', 'Übersichten & Menüs schließen'],
  ['⌘ S', 'In TextEdit / Zeichnen sichern'],
  ['⌘ Z / ⇧⌘ Z', 'In Zeichnen rückgängig / wiederholen'],
  ['← → / A D + Leertaste', 'Desktop Quest steuern, P = Pause'],
];

const isEditable = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');

export function useKeyboardShortcuts(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let holdTimer: number | undefined;
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (ui().exposeOpen) ui().set({ exposeOpen: false });
        if (ui().shortcutsOpen) ui().set({ shortcutsOpen: false });
        return;
      }
      // Hold ⌘ alone → shortcut overlay (like iPadOS)
      if (e.key === 'Meta' && !e.repeat) {
        clearTimeout(holdTimer);
        holdTimer = window.setTimeout(() => ui().set({ shortcutsOpen: true }), 700);
        return;
      }
      clearTimeout(holdTimer);
      if (!e.altKey || e.metaKey || e.ctrlKey || isEditable(e.target)) return;
      const sc = SHORTCUTS.find((s) => s.code === e.code);
      if (!sc) return;
      e.preventDefault();
      sc.run();
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'Meta') {
        clearTimeout(holdTimer);
        if (ui().shortcutsOpen) ui().set({ shortcutsOpen: false });
      }
    };
    const onBlur = () => {
      clearTimeout(holdTimer);
      if (ui().shortcutsOpen) ui().set({ shortcutsOpen: false });
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      clearTimeout(holdTimer);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [active]);
}
