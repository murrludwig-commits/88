import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useUI } from './stores/ui';
import { useSettings } from './stores/settings';
import { useApplyTheme } from './os/hooks';
import { Wallpaper } from './shell/Wallpaper';
import { Desktop } from './shell/Desktop';
import { WindowLayer } from './shell/WindowLayer';
import { StageStrip } from './shell/StageStrip';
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
import { useScheduler } from './os/scheduler';
import { initActivitySources } from './os/activitySources';
import { startUpdateService } from './stores/updates';
import { UpdateInstallScreen, WhatsNewSheet, DeviceMigrationScreen } from './shell/UpdateScreens';
import { useKeyboardShortcuts } from './os/shortcuts';
import { useIPadGestures } from './os/gestures';
import { ShortcutsOverlay } from './shell/ShortcutsOverlay';

function Brightness() {
  const b = useSettings((s) => s.brightness);
  if (b >= 100) return null;
  return <div className="pointer-events-none fixed inset-0 z-[99999] bg-black" style={{ opacity: ((100 - b) / 100) * 0.75 }} />;
}

export default function App() {
  useApplyTheme();
  const phase = useUI((s) => s.phase);
  const animations = useSettings((s) => s.animations);
  // iPad input: external keyboard (⌥ shortcuts, hold ⌘) and system gestures (edge swipes, long press)
  useKeyboardShortcuts(phase === 'desktop');
  useIPadGestures(phase === 'desktop');
  // Alarms, timers and reminders keep running on the lock screen too
  useScheduler(phase === 'desktop' || phase === 'locked');
  // Central activity manager: music, timers, stopwatch, downloads, game, calendar → Dynamic Island
  useEffect(() => (phase === 'desktop' ? initActivitySources() : undefined), [phase]);
  useEffect(() => {
    if (phase === 'desktop') startUpdateService();
  }, [phase]);

  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    // Prevent browser context menu & pinch zoom (iPad Safari) on the OS surface
    document.addEventListener('gesturestart', block);
    return () => document.removeEventListener('gesturestart', block);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden" onContextMenu={(e) => e.preventDefault()}>
      {(phase === 'desktop' || phase === 'locked') && (
        <div className="absolute inset-0" style={{ perspective: 1400 }}>
        <motion.div
          className="absolute inset-0"
          style={{ transformOrigin: '50% 70%' }}
          initial={{ scale: 1.06, opacity: 0 }}
          animate={
            phase === 'desktop'
              ? { scale: 1, opacity: 1, rotateX: 0, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }
              : animations
                ? // waiting behind the lock screen: further away, tilted, out of focus – it rises on unlock
                  { scale: 0.86, opacity: 0, rotateX: 14, y: 60, filter: 'blur(18px)' }
                : { scale: 1.06, opacity: 0 }
          }
          transition={phase === 'desktop' && animations ? { type: 'spring', stiffness: 150, damping: 22, mass: 0.9, opacity: { duration: 0.35 } } : { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <Wallpaper />
          {phase === 'desktop' && (
            <div className="os-screen">
              <Desktop />
              <WidgetLayer />
              <StageStrip />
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
              <ShortcutsOverlay />
              <WhatsNewSheet />
            </div>
          )}
        </motion.div>
        </div>
      )}
      <AnimatePresence>{phase === 'locked' && <LockScreen key="lock" />}</AnimatePresence>
      <UpdateInstallScreen />
      <DeviceMigrationScreen />
      <AnimatePresence>{phase === 'boot' && <Boot key="boot" />}</AnimatePresence>
      {phase === 'shutdown' && <Shutdown />}
      <DialogLayer />
      <Brightness />
    </div>
  );
}
