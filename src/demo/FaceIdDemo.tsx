/**
 * Face ID Demo – a standalone page that always works: no camera, permissions, account or setup.
 * Recognition is simulated (and labelled as such); the animations are the real ones from Aurora OS.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, CameraOff, Check, Lock, Play, Pause, X } from 'lucide-react';
import { FaceIdHud, type HudState } from '../shell/FaceIdHud';
import { UnlockBurst } from '../shell/UnlockBurst';

type Stage = 'locked' | 'scanning' | 'success' | 'fail' | 'unlocking' | 'home';

const APPS = [
  ['#6fc3ff', '#1e7bff'],
  ['#ffffff', '#dfe6ee'],
  ['#6cf07a', '#20c43a'],
  ['#fff7c8', '#ffd84a'],
  ['#ff6b6b', '#c0392b'],
  ['#a259ff', '#0a84ff'],
  ['#ffb347', '#ff7b29'],
  ['#3a3a3c', '#111'],
];

export function FaceIdDemo() {
  const [stage, setStage] = useState<Stage>('locked');
  const [auto, setAuto] = useState(true);
  const [camera, setCamera] = useState<'off' | 'on' | 'blocked'>('off');
  const [now, setNow] = useState(new Date());
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timers = useRef<number[]>([]);
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  /** One run: scan → result → (on success) unlock animation → home screen → lock again. */
  const run = (result: 'success' | 'fail') => {
    clearTimers();
    setStage('scanning');
    later(2200, () => {
      setStage(result);
      if (result === 'success') {
        later(900, () => setStage('unlocking'));
        later(1700, () => setStage('home'));
        later(4600, () => setStage('locked'));
      } else later(1800, () => setStage('locked'));
    });
  };

  // automatic loop: alternate mostly-success with an occasional failure
  const count = useRef(0);
  useEffect(() => {
    if (!auto || stage !== 'locked') return;
    const t = window.setTimeout(() => run(++count.current % 3 === 0 ? 'fail' : 'success'), 1400);
    return () => clearTimeout(t);
  }, [auto, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => (clearTimers(), stream.current?.getTracks().forEach((t) => t.stop())), []);

  const toggleCamera = async () => {
    if (camera === 'on') {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setCamera('off');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play();
      }
      setCamera('on');
    } catch {
      setCamera('blocked');
    }
  };

  const hud: HudState | null = stage === 'scanning' ? 'scanning' : stage === 'success' ? 'success' : stage === 'fail' ? 'fail' : null;
  const label = stage === 'scanning' ? 'Gesicht wird geprüft …' : stage === 'success' ? 'Erkannt' : stage === 'fail' ? 'Nicht erkannt' : '';
  const time = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-white" style={{ fontFamily: 'var(--font-sans)' }}>
      {/* wallpaper */}
      <motion.div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(120% 90% at 20% 10%, #6a5cff 0%, transparent 55%), radial-gradient(100% 80% at 90% 90%, #ff6b9a 0%, transparent 55%), linear-gradient(160deg, #1b1446, #3b1d5e 50%, #5a2a4a)' }}
        animate={stage === 'home' ? { scale: 1, filter: 'blur(0px)' } : stage === 'unlocking' ? { scale: 1.3, filter: 'blur(18px)' } : { scale: 1.05, filter: 'blur(0px)' }}
        transition={{ duration: reduce ? 0 : 0.7 }}
      />
      {/* optional live camera behind the glass */}
      <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full scale-x-[-1] object-cover transition-opacity duration-500 ${camera === 'on' && stage !== 'home' ? 'opacity-35' : 'opacity-0'}`} />

      {/* lock screen */}
      <AnimatePresence>
        {stage !== 'home' && (
          <motion.div key="lock" className="absolute inset-0" style={{ perspective: 1100 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
            <div className="absolute left-5 top-4 flex items-center gap-1.5 text-[13px] font-medium opacity-80">
              <Lock size={13} /> Face ID Demo
            </div>
            <motion.div
              className="mt-[10vh] text-center"
              style={{ transformOrigin: '50% 100%' }}
              animate={stage === 'unlocking' ? { y: -260, rotateX: 62, opacity: 0, scale: 0.7, filter: 'blur(10px)' } : { y: 0, rotateX: 0, opacity: 1, scale: 1, filter: 'blur(0px)' }}
              transition={{ duration: reduce ? 0 : 0.55, ease: [0.55, 0, 0.3, 1] }}
            >
              <div className="text-[19px] font-medium opacity-90">{now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
              <div className="text-[clamp(72px,18vw,124px)] font-semibold leading-none tracking-[-0.03em] tabular-nums">{time}</div>
            </motion.div>

            <div className="absolute inset-0 flex items-center justify-center">
              <AnimatePresence mode="wait">
                {hud ? (
                  <motion.div key="hud" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.1 }}>
                    <FaceIdHud state={hud} label={label} />
                  </motion.div>
                ) : stage === 'locked' ? (
                  <motion.button
                    key="start"
                    className="flex flex-col items-center gap-2 rounded-3xl px-6 py-4"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => (setAuto(false), run('success'))}
                  >
                    <motion.span className="text-[13px] font-medium" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 2.2 }}>
                      {auto ? 'Gleich geht es los …' : 'Tippen für Face ID'}
                    </motion.span>
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </div>
            {stage === 'unlocking' && <UnlockBurst />}
          </motion.div>
        )}
      </AnimatePresence>

      {/* "home screen" after unlocking */}
      <AnimatePresence>
        {stage === 'home' && (
          <motion.div
            key="home"
            className="absolute inset-0 flex flex-col items-center justify-center gap-6"
            style={{ transformOrigin: '50% 70%' }}
            initial={{ opacity: 0, scale: 0.86, rotateX: 14, y: 60, filter: 'blur(18px)' }}
            animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 1.05, transition: { duration: 0.35 } }}
            transition={{ type: 'spring', stiffness: 150, damping: 22 }}
          >
            <div className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-[15px] font-semibold backdrop-blur-xl">
              <Check size={18} className="text-[#30d158]" /> Entsperrt
            </div>
            <div className="grid grid-cols-4 gap-5">
              {APPS.map(([a, b], i) => (
                <motion.div
                  key={i}
                  className="size-16 rounded-[22%] shadow-lg"
                  style={{ background: `linear-gradient(180deg, ${a}, ${b})` }}
                  initial={{ opacity: 0, scale: 0.6, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.04, type: 'spring', stiffness: 300, damping: 20 }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* controls */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 pb-[max(18px,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap justify-center gap-2 rounded-[22px] bg-black/35 p-2 backdrop-blur-2xl">
          <button className="flex h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 text-[14px] font-medium active:bg-white/30" onClick={() => setAuto(!auto)} aria-pressed={auto}>
            {auto ? <Pause size={15} /> : <Play size={15} />} {auto ? 'Automatik an' : 'Automatik aus'}
          </button>
          <button className="flex h-11 items-center gap-1.5 rounded-full bg-[#30d158] px-4 text-[14px] font-semibold active:opacity-80" onClick={() => (setAuto(false), run('success'))}>
            <Check size={15} /> Erkannt
          </button>
          <button className="flex h-11 items-center gap-1.5 rounded-full bg-[#ff453a] px-4 text-[14px] font-semibold active:opacity-80" onClick={() => (setAuto(false), run('fail'))}>
            <X size={15} /> Nicht erkannt
          </button>
          <button className="flex h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 text-[14px] font-medium active:bg-white/30" onClick={() => void toggleCamera()}>
            {camera === 'on' ? <CameraOff size={15} /> : <Camera size={15} />} {camera === 'on' ? 'Kamera aus' : 'Kamera als Hintergrund'}
          </button>
        </div>
        <div className="px-4 text-center text-[11px] text-white/60" data-testid="demo-note">
          {camera === 'blocked'
            ? 'Kamera hier nicht erlaubt – die Demo läuft trotzdem.'
            : 'Simulation: Hier wird kein Gesicht erkannt. Die Animationen sind die echten aus Aurora OS. Bilder der Kamera verlassen das Gerät nie.'}
        </div>
      </div>
    </div>
  );
}
