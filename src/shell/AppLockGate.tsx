import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, ScanFace } from 'lucide-react';
import type { AppId } from '../os/types';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { useSettings } from '../stores/settings';
import { useAppLock } from '../stores/appLock';
import { faceIdSupported, verifyFace, demoFaceScan } from '../os/faceid';
import { hashPassword } from '../os/utils';
import { FaceIdHud, type HudState } from './FaceIdHud';

/** Covers a protected app's window until Face ID or the PIN confirms the owner. */
export function AppLockGate({ appId, windowId }: { appId: AppId; windowId: string }) {
  const user = useSettings((s) => s.user);
  const realFace = !!user.faceId && faceIdSupported();
  const demo = useSettings((s) => s.faceIdDemo) && !realFace;
  // real Face ID, or the Face ID demo when it is not available
  const faceOn = realFace || demo;
  const [hud, setHud] = useState<HudState | null>(null);
  const [label, setLabel] = useState('');
  const [pinMode, setPinMode] = useState(!faceOn);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const running = useRef(false);
  const app = APPS[appId];

  const open = () => useAppLock.getState().unlock(windowId);

  const scan = async () => {
    if (running.current || !video.current) return;
    running.current = true;
    setHud('scanning');
    setLabel('Face ID …');
    try {
      const runReal = () =>
        verifyFace(video.current!, {
          isCancelled: () => !running.current,
          onStatus: (s) => setLabel(s === 'looking' ? 'Schau auf das iPad' : s === 'checking' ? 'Wird geprüft …' : 'Face ID …'),
        });
      const runDemo = () => (setLabel('Face ID (Demo) …'), demoFaceScan({ isCancelled: () => !running.current }));
      // a blocked camera falls back to the demo when it is switched on
      const ok = demo ? await runDemo() : await runReal().catch((e) => (useSettings.getState().faceIdDemo ? runDemo() : Promise.reject(e)));
      if (!running.current) return;
      if (ok) {
        setHud('success');
        setLabel(demo ? 'Erkannt (Demo)' : 'Erkannt');
        setTimeout(open, 900);
      } else {
        setHud('fail');
        setLabel('Nicht erkannt');
        setTimeout(() => (setHud(null), setPinMode(true)), 1100);
      }
    } catch (e) {
      setHud(null);
      setLabel((e as Error).name === 'NotAllowedError' ? 'Kamera nicht erlaubt' : 'Face ID nicht verfügbar');
      setPinMode(true);
    } finally {
      running.current = false;
    }
  };

  useEffect(() => {
    if (faceOn) {
      const t = setTimeout(() => void scan(), 250);
      return () => {
        clearTimeout(t);
        running.current = false;
      };
    }
    return () => {
      running.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const checkPin = async () => {
    if (!user.salt || pin.length < 4) return;
    if ((await hashPassword(pin, user.salt)) === user.passwordHash) open();
    else {
      setError('Falscher PIN');
      setPin('');
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 overflow-hidden text-white" data-testid="app-lock" onClick={(e) => e.stopPropagation()}>
      <div className="absolute inset-0" style={{ background: 'linear-gradient(160deg, rgba(20,24,40,.92), rgba(40,30,70,.92))', backdropFilter: 'blur(30px)' }} />
      <video ref={video} className="pointer-events-none absolute left-0 top-0 h-2 w-2 opacity-0" playsInline muted aria-hidden />
      <motion.div className="relative flex flex-col items-center gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="relative">
          <AppIcon spec={app.icon} size={64} />
          <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-black/70 ring-2 ring-white/30">
            <Lock size={12} />
          </span>
        </div>
        <div className="text-[17px] font-semibold">{app.name} ist geschützt</div>
        {hud ? (
          <FaceIdHud state={hud} size={140} label={label} />
        ) : pinMode ? (
          <form className="flex flex-col items-center gap-2" onSubmit={(e) => (e.preventDefault(), void checkPin())}>
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              autoComplete="off"
              aria-label="PIN"
              placeholder="PIN"
              className="h-11 w-44 rounded-full bg-white/15 text-center text-[20px] tracking-[0.4em] text-white outline-none placeholder:tracking-normal placeholder:text-white/40"
              value={pin}
              onChange={(e) => (setPin(e.target.value.replace(/\D/g, '').slice(0, 8)), setError(''))}
              onKeyDown={(e) => e.stopPropagation()}
            />
            <div className="h-4 text-[12px] text-[#ffb4ae]">{error || label}</div>
            <div className="flex gap-2">
              <button type="submit" disabled={pin.length < 4} className="rounded-full bg-white px-5 py-2 text-[14px] font-semibold text-black disabled:opacity-40">
                Öffnen
              </button>
              {faceOn && (
                <button type="button" className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-[14px]" onClick={() => (setPinMode(false), setLabel(''), void scan())}>
                  <ScanFace size={16} /> Face ID
                </button>
              )}
            </div>
          </form>
        ) : (
          <button className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-[14px]" onClick={() => void scan()}>
            <ScanFace size={16} /> Mit Face ID öffnen
          </button>
        )}
      </motion.div>
    </div>
  );
}
