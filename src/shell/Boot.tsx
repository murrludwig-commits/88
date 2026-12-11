import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AuroraLogo } from '../os/Logo';
import { useUI } from '../stores/ui';
import { useFs } from '../stores/fs';
import { useGame } from '../stores/game';
import { useNotes } from '../stores/notes';
import { useCalendar } from '../stores/calendar';
import { useSettings } from '../stores/settings';
import { useClock } from '../stores/clock';
import { useReminders } from '../stores/reminders';

const stores = [useFs, useGame, useNotes, useCalendar, useClock, useReminders];
const allHydrated = () => stores.every((s) => s.persist.hasHydrated());

/** Boot sequence: dark screen → logo glows up → progress → lock screen. Click or any key skips. */
export function Boot() {
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<'dark' | 'logo' | 'loading'>('dark');
  const animations = useSettings((s) => s.animations);

  useEffect(() => {
    const startedAt = Date.now();
    const finish = () => {
      // Wait for saved data, but never longer than 3 s (IndexedDB can be blocked in sandboxed frames)
      if (!allHydrated() && Date.now() - startedAt < 3000) return void setTimeout(finish, 50);
      if (useUI.getState().phase === 'boot') useUI.getState().setPhase('locked');
    };
    if (!animations) {
      finish();
      return;
    }
    const t1 = setTimeout(() => setStage('logo'), 350);
    const t2 = setTimeout(() => setStage('loading'), 1100);
    let p = 0;
    const iv = setInterval(() => {
      if (p < 1) {
        p = Math.min(1, p + 0.018 + Math.random() * 0.03);
        setProgress(p);
      } else {
        clearInterval(iv);
        setTimeout(finish, 250);
      }
    }, 40);
    const skip = () => {
      clearInterval(iv);
      finish();
    };
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearInterval(iv);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [animations]);

  return (
    <motion.div className="absolute inset-0 z-[10000] flex flex-col items-center justify-center bg-black text-white" exit={{ opacity: 0, transition: { duration: 0.5 } }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.85, filter: 'blur(8px)' }}
        animate={stage === 'dark' ? {} : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <motion.div animate={stage === 'loading' ? { filter: ['drop-shadow(0 0 0px #8a7dff)', 'drop-shadow(0 0 22px #8a7dff)', 'drop-shadow(0 0 8px #8a7dff)'] } : {}} transition={{ duration: 1.6 }}>
          <AuroraLogo size={96} />
        </motion.div>
      </motion.div>
      <motion.div className="mt-14 h-[5px] w-[200px] overflow-hidden rounded-full bg-white/20" initial={{ opacity: 0 }} animate={{ opacity: stage === 'loading' ? 1 : 0 }}>
        <div className="h-full rounded-full bg-white" style={{ width: `${progress * 100}%`, transition: 'width .1s linear' }} />
      </motion.div>
      <motion.div className="absolute bottom-8 text-[11px] text-white/35" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>
        Klicken oder Taste drücken zum Überspringen
      </motion.div>
    </motion.div>
  );
}

export function Shutdown() {
  return <motion.div className="absolute inset-0 z-[10000] bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />;
}
