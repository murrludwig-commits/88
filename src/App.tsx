import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useUI } from './stores/ui';
import { useSettings } from './stores/settings';
import { useApplyTheme } from './os/hooks';
import { Wallpaper } from './shell/Wallpaper';
import { Desktop } from './shell/Desktop';
import { WindowLayer } from './shell/WindowLayer';
import { MenuBar } from './shell/MenuBar';
import { Dock } from './shell/Dock';
import { Launchpad } from './shell/Launchpad';
import { Spotlight } from './shell/Spotlight';
import { ContextMenuLayer } from './shell/ContextMenu';
import { ControlCenter, NotificationCenter, DialogLayer, AboutDialog } from './shell/Panels';
import { DynamicIsland } from './shell/DynamicIsland';
import { WidgetLayer } from './shell/Widgets';
import { Boot, Shutdown } from './shell/Boot';
import { LockScreen } from './shell/LockScreen';
import { lockScreen } from './os/actions';
import { useScheduler } from './os/scheduler';
import { initActivitySources } from './os/activitySources';

function useGlobalShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useUI.getState().phase !== 'desktop') return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === 'Space') {
        e.preventDefault();
        useUI.getState().set({ spotlightOpen: !useUI.getState().spotlightOpen, launchpadOpen: false });
      } else if (e.key === 'F4' || (e.altKey && e.code === 'KeyL')) {
        e.preventDefault();
        useUI.getState().set({ launchpadOpen: !useUI.getState().launchpadOpen });
      } else if (mod && e.altKey && e.code === 'KeyQ') {
        e.preventDefault();
        lockScreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function Brightness() {
  const b = useSettings((s) => s.brightness);
  if (b >= 100) return null;
  return <div className="pointer-events-none fixed inset-0 z-[99999] bg-black" style={{ opacity: ((100 - b) / 100) * 0.75 }} />;
}

export default function App() {
  useApplyTheme();
  useGlobalShortcuts();
  const phase = useUI((s) => s.phase);
  // Alarms, timers and reminders keep running on the lock screen too
  useScheduler(phase === 'desktop' || phase === 'locked');
  // Central activity manager: music, timers, stopwatch, downloads, game, calendar → Dynamic Island
  useEffect(() => (phase === 'desktop' ? initActivitySources() : undefined), [phase]);

  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    // Prevent browser context menu & pinch zoom (iPad Safari) on the OS surface
    document.addEventListener('gesturestart', block);
    return () => document.removeEventListener('gesturestart', block);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden" onContextMenu={(e) => e.preventDefault()}>
      {(phase === 'desktop' || phase === 'locked') && (
        <motion.div
          className="absolute inset-0"
          initial={{ scale: 1.06, opacity: 0 }}
          animate={phase === 'desktop' ? { scale: 1, opacity: 1 } : { scale: 1.06, opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <Wallpaper />
          {phase === 'desktop' && (
            <div className="os-screen">
              <Desktop />
              <WidgetLayer />
              <WindowLayer />
              <Dock />
              <MenuBar />
              <DynamicIsland />
              <Launchpad />
              <Spotlight />
              <ControlCenter />
              <NotificationCenter />
              <ContextMenuLayer />
              <AboutDialog />
            </div>
          )}
        </motion.div>
      )}
      <AnimatePresence>{phase === 'locked' && <LockScreen key="lock" />}</AnimatePresence>
      <AnimatePresence>{phase === 'boot' && <Boot key="boot" />}</AnimatePresence>
      {phase === 'shutdown' && <Shutdown />}
      <DialogLayer />
      <Brightness />
    </div>
  );
}
