import { FaceIdHud } from './FaceIdHud';
import { listAccounts, switchUser, activeUserId } from '../os/accounts';
import { useEffect, useRef, useState } from 'react';
import { FaceIdGlyph, type FaceIdState } from './FaceIdGlyph';
import { faceIdSupported, stopCamera, verifyFace } from '../os/faceid';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { ArrowRight, Delete, Lock, Unlock, Music2, Pause, Play, SkipForward } from 'lucide-react';
import { useSettings } from '../stores/settings';
import { useUI } from '../stores/ui';
import { useNotifications } from '../stores/notifications';
import { useMusic, TRACKS } from '../stores/music';
import { useNow } from '../os/hooks';
import { hashPassword, relativeTime } from '../os/utils';
import { BatteryGlyph, useBattery } from '../os/system';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { Wallpaper } from './Wallpaper';
import { islandPush } from '../stores/island';

export function LockScreen() {
  const user = useSettings((s) => s.user);
  const now = useNow(1000);
  const battery = useBattery();
  const notifications = useNotifications((n) => n.items).slice(0, 3);
  const music = useMusic();
  const hasPin = !!user.passwordHash;
  const [entering, setEntering] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);
  const shake = useAnimationControls();

  const animations = useSettings((s) => s.animations);
  /** set while the 3D unlock animation plays */
  const [leaving, setLeaving] = useState(false);
  const unlock = (via?: 'face') => {
    if (leaving) return;
    const done = () => {
      useUI.getState().setPhase('desktop');
      islandPush({ kind: 'system', icon: via === 'face' ? '🙂' : '🔓', title: `Willkommen, ${user.name}`, body: via === 'face' ? 'Mit Face ID entsperrt' : 'Entsperrt' });
    };
    if (!animations) return done();
    setLeaving(true);
    navigator.vibrate?.(12);
    // the desktop starts rising while the lock screen is still flying apart
    setTimeout(done, 360);
  };

  /* ---------- Face ID ---------- */
  const faceOn = hasPin && !!user.faceId && faceIdSupported();
  const [face, setFace] = useState<FaceIdState>('idle');
  const [faceMsg, setFaceMsg] = useState('');
  const faceVideo = useRef<HTMLVideoElement>(null);
  const faceStream = useRef<MediaStream | null>(null);
  const faceRun = useRef(false);
  const faceFails = useRef(0);

  const scanFace = async () => {
    if (!faceOn || faceRun.current) return;
    faceRun.current = true;
    setFace('scanning');
    setFaceMsg('Face ID …');
    try {
      const matched = await verifyFace(faceVideo.current!, {
        isCancelled: () => !faceRun.current,
        onStatus: (st) => setFaceMsg(st === 'looking' ? 'Schau auf das iPad' : st === 'checking' ? 'Gesicht wird geprüft …' : 'Face ID …'),
      });
      if (!faceRun.current) return;
      if (matched) {
        setFace('success');
        setFaceMsg('Erkannt');
        setTimeout(() => unlock('face'), 750);
        return;
      }
      faceFails.current += 1;
      setFace('fail');
      setFaceMsg(faceFails.current >= 3 ? 'Face ID nicht erkannt – bitte PIN eingeben' : 'Nicht erkannt – tippe auf das Symbol für einen neuen Versuch');
      if (faceFails.current >= 3) setEntering(true);
      setTimeout(() => setFace((f) => (f === 'fail' ? 'idle' : f)), 1600);
    } catch (e) {
      stopCamera(faceStream.current);
      setFace('idle');
      setFaceMsg((e as Error).name === 'NotAllowedError' ? 'Kamera nicht erlaubt – tippe für Face ID oder nutze den PIN' : 'Tippe auf das Symbol für Face ID');
    } finally {
      faceRun.current = false;
    }
  };

  // start scanning as soon as the lock screen appears (like raising an iPad)
  useEffect(() => {
    if (!faceOn) return;
    const t = setTimeout(() => void scanFace(), 500);
    return () => {
      clearTimeout(t);
      faceRun.current = false;
      stopCamera(faceStream.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tryPin = async (value: string) => {
    if (!user.salt || checking) return;
    setChecking(true);
    const h = await hashPassword(value, user.salt);
    setChecking(false);
    if (h === user.passwordHash) unlock();
    else {
      setError(true);
      setPin('');
      void shake.start({ x: [0, -14, 12, -8, 6, 0], transition: { duration: 0.4 } });
    }
  };

  const press = (d: string) => {
    if (checking) return;
    setError(false);
    const next = (pin + d).slice(0, 8);
    setPin(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!hasPin) {
        if (e.key === 'Enter' || e.key === ' ') unlock();
        return;
      }
      setEntering(true);
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
      if (e.key === 'Enter' && pin.length >= 4) void tryPin(pin);
      if (e.key === 'Escape') (setEntering(false), setPin(''));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // the tap that skipped the boot animation must not also unlock: ignore taps right after appearing
  const shownAt = useRef(Date.now());
  const onSurface = () => {
    if (Date.now() - shownAt.current < 600) return;
    if (hasPin) setEntering(true);
    else unlock();
  };

  return (
    <motion.div
      className="absolute inset-0 z-[9900] overflow-hidden text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={animations ? { opacity: 0, transition: { duration: 0.35, ease: 'easeOut' } } : { y: '-100%', opacity: 0.4, transition: { duration: 0.55, ease: [0.6, 0, 0.2, 1] } }}
      transition={{ duration: 0.5 }}
      style={{ perspective: 1100 }}
      drag={hasPin || leaving ? false : 'y'}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.6, bottom: 0 }}
      onDragEnd={(_, info) => info.offset.y < -120 && unlock()}
    >
      <motion.div
        className="absolute inset-0"
        animate={leaving ? { scale: 1.45, opacity: 0, filter: 'blur(22px)' } : { scale: 1, opacity: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.75, ease: [0.4, 0, 0.2, 1] }}
      >
        <Wallpaper />
      </motion.div>
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,.05) 40%, rgba(0,0,0,.45) 100%)', backdropFilter: entering ? 'blur(30px)' : 'blur(0px)', transition: 'backdrop-filter .4s' }} />

      {/* status */}
      <div className="absolute right-4 top-3 flex items-center gap-2 text-[13px] font-medium">
        <span className="tabular-nums">{Math.round(battery.level * 100)} %</span>
        <BatteryGlyph level={battery.level} charging={battery.charging} color="#fff" />
      </div>
      <div className="absolute left-4 top-3 flex items-center gap-1.5 text-[13px] font-medium opacity-80">
        <Lock size={13} /> Aurora OS
      </div>

      <div className="relative flex h-full flex-col items-center" onClick={onSurface}>
        <motion.div
          className="mt-[9vh] text-center"
          style={{ transformOrigin: '50% 100%' }}
          animate={
            leaving
              ? { scale: 0.7, y: -260, rotateX: 62, opacity: 0, filter: 'blur(10px)' }
              : { scale: entering ? 0.82 : 1, y: entering ? -20 : 0, rotateX: 0, opacity: 1, filter: 'blur(0px)' }
          }
          transition={leaving ? { duration: 0.55, ease: [0.55, 0, 0.3, 1] } : { type: 'spring', stiffness: 260, damping: 28 }}
        >
          <div className="text-[19px] font-medium opacity-90">{now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <div className="mt-[-6px] text-[clamp(76px,16vw,124px)] font-[600] leading-none tracking-[-0.03em] tabular-nums [text-shadow:0_2px_30px_rgba(0,0,0,.25)]" style={{ fontFeatureSettings: '"tnum"' }}>
            {now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </motion.div>

        {!entering && (
          <motion.div
            className="mt-6 flex w-[min(380px,90vw)] flex-col gap-2"
            style={{ transformOrigin: '50% 0%' }}
            initial={{ opacity: 0, y: 20 }}
            animate={leaving ? { opacity: 0, y: -200, rotateX: 48, scale: 0.85 } : { opacity: 1, y: 0, rotateX: 0, scale: 1 }}
            transition={leaving ? { duration: 0.5, delay: 0.06, ease: [0.55, 0, 0.3, 1] } : { delay: 0.2 }}
          >
            {music.position > 0 || music.playing ? (
              <div className="flex items-center gap-3 rounded-2xl bg-white/15 p-3 backdrop-blur-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: `linear-gradient(135deg, ${TRACKS[music.index].color[0]}, ${TRACKS[music.index].color[1]})` }}>
                  <Music2 size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{TRACKS[music.index].title}</div>
                  <div className="truncate text-[11px] opacity-70">{TRACKS[music.index].artist}</div>
                </div>
                <button aria-label="Abspielen/Pause" onClick={music.toggle}>{music.playing ? <Pause size={20} fill="#fff" /> : <Play size={20} fill="#fff" />}</button>
                <button aria-label="Weiter" onClick={music.next}><SkipForward size={18} fill="#fff" /></button>
              </div>
            ) : null}
            {notifications.map((n) => (
              <div key={n.id} className="flex items-center gap-3 rounded-2xl bg-white/15 p-3 backdrop-blur-xl">
                {n.appId ? <AppIcon spec={APPS[n.appId].icon} size={32} /> : <span className="text-2xl">{n.icon ?? '🔔'}</span>}
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2 text-[12px]">
                    <span className="truncate font-semibold">{n.title}</span>
                    <span className="shrink-0 opacity-60">{relativeTime(n.time)}</span>
                  </div>
                  <div className="truncate text-[12px] opacity-75">{n.body}</div>
                </div>
              </div>
            ))}
          </motion.div>
        )}

        {entering && hasPin && (
          <motion.div
            className="mt-4 flex flex-col items-center"
            initial={{ opacity: 0, y: 30 }}
            animate={leaving ? { opacity: 0, y: 80, scale: 0.85, rotateX: -30 } : { opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            transition={leaving ? { duration: 0.4, ease: 'easeIn' } : undefined}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[15px] font-medium">PIN eingeben</div>
            <motion.div animate={shake} className="my-4 flex h-4 gap-3">
              {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                <div key={i} className={`h-3.5 w-3.5 rounded-full border-[1.5px] border-white ${i < pin.length ? 'bg-white' : ''}`} />
              ))}
            </motion.div>
            <div className="h-4 text-[12px] text-[#ffb4ae]">{error ? 'Falscher PIN – bitte erneut versuchen' : ''}</div>
            <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button key={d} onClick={() => press(d)} className="h-[68px] w-[68px] rounded-full bg-white/15 text-[28px] font-light backdrop-blur-xl transition active:bg-white/40">
                  {d}
                </button>
              ))}
              <button onClick={() => (setEntering(false), setPin(''))} className="text-[13px] font-medium">
                Abbrechen
              </button>
              <button onClick={() => press('0')} className="h-[68px] w-[68px] rounded-full bg-white/15 text-[28px] font-light backdrop-blur-xl active:bg-white/40">
                0
              </button>
              {pin.length >= 4 ? (
                <button aria-label="Entsperren" onClick={() => tryPin(pin)} className="flex items-center justify-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black">
                    {checking ? <span className="h-4 w-4 rounded-full border-2 border-black/20 border-t-black" style={{ animation: 'spin-slow .7s linear infinite' }} /> : <ArrowRight size={20} />}
                  </span>
                </button>
              ) : (
                <button aria-label="Löschen" onClick={() => setPin((p) => p.slice(0, -1))} className="flex items-center justify-center">
                  <Delete size={22} />
                </button>
              )}
            </div>
          </motion.div>
        )}

        <motion.div
          className="absolute bottom-[6vh] flex flex-col items-center gap-2"
          animate={leaving ? { y: 140, opacity: 0, scale: 0.8 } : { y: 0, opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.55, 0, 0.3, 1] }}
        >
          {faceOn && !entering && (
            <button
              aria-label="Mit Face ID entsperren"
              className="mb-3 flex flex-col items-center gap-2"
              onClick={(e) => {
                e.stopPropagation();
                void scanFace();
              }}
            >
              <FaceIdGlyph state={face} size={64} />
              <span className="min-h-[18px] text-[13px] font-medium opacity-85">{face === 'idle' ? faceMsg : ''}</span>
            </button>
          )}
          {/* hidden camera feed for Face ID – frames are only analysed in memory, never stored */}
          <video ref={faceVideo} className="hidden" playsInline muted />
          <div className="flex h-14 w-14 items-center justify-center rounded-full text-[28px] shadow-lg ring-2 ring-white/40" style={{ background: user.avatarColor }}>
            {user.avatar}
          </div>
          <div className="text-[15px] font-semibold">{user.name}</div>
          {!entering && (
            <motion.div className="flex items-center gap-1.5 text-[12px] opacity-75" animate={{ opacity: [0.45, 0.9, 0.45] }} transition={{ repeat: Infinity, duration: 2.4 }}>
              {hasPin ? <Lock size={12} /> : <Unlock size={12} />}
              {hasPin ? 'Tippen, um den PIN einzugeben' : 'Nach oben wischen oder tippen zum Entsperren'}
            </motion.div>
          )}
        </motion.div>
      </div>
      {/* other accounts on this iPad – tap to switch */}
      {!leaving && <AccountPicker />}

      {/* Face ID HUD in the centre while scanning */}
      <AnimatePresence>
        {face !== 'idle' && !entering && !leaving && (
          <motion.div
            key="hud"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.1, transition: { duration: 0.2 } }}
          >
            <FaceIdHud state={face === 'success' ? 'success' : face === 'fail' ? 'fail' : 'scanning'} label={faceMsg} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{leaving && <UnlockBurst />}</AnimatePresence>
    </motion.div>
  );
}

/** The centre piece of the unlock: a glowing padlock springs open, a light ring and a glass sweep follow. */
function UnlockBurst() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden data-testid="unlock-burst">
      {/* expanding light rings */}
      {[0, 0.12].map((d) => (
        <motion.span
          key={d}
          className="absolute rounded-full"
          style={{ width: 160, height: 160, border: '2px solid rgba(255,255,255,.85)', boxShadow: '0 0 40px rgba(140,190,255,.8), inset 0 0 30px rgba(140,190,255,.5)' }}
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: [0.3, 1, 5.5], opacity: [0, 1, 0] }}
          transition={{ duration: 0.85, delay: 0.08 + d, times: [0, 0.25, 1], ease: 'easeOut' }}
        />
      ))}
      {/* diagonal glass sweep */}
      <motion.span
        className="absolute inset-y-[-20%] w-[38%]"
        style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,.35), transparent)', filter: 'blur(8px)', rotate: '12deg' }}
        initial={{ left: '-45%' }}
        animate={{ left: '110%' }}
        transition={{ duration: 0.7, delay: 0.1, ease: [0.4, 0, 0.2, 1] }}
      />
      {/* padlock: appears, shackle opens, then flies towards the viewer */}
      <motion.div
        className="relative"
        style={{ filter: 'drop-shadow(0 0 24px rgba(150,200,255,.9))' }}
        initial={{ scale: 0.5, opacity: 0, z: 0 }}
        animate={{ scale: [0.5, 1.05, 1, 2.6], opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.8, times: [0, 0.25, 0.55, 1], ease: 'easeInOut' }}
      >
        <svg width="72" height="88" viewBox="0 0 72 88">
          <defs>
            <linearGradient id="lockBody" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#c9dcff" />
            </linearGradient>
          </defs>
          {/* shackle: lifts and swings open */}
          <motion.path
            d="M18 40 V26 A18 18 0 0 1 54 26 V40"
            fill="none"
            stroke="url(#lockBody)"
            strokeWidth="8"
            strokeLinecap="round"
            style={{ originX: '54px', originY: '40px' }}
            initial={{ y: 0, rotate: 0 }}
            animate={{ y: [0, 0, -9, -9], rotate: [0, 0, 0, -28] }}
            transition={{ duration: 0.45, times: [0, 0.3, 0.6, 1], ease: 'easeOut' }}
          />
          <rect x="8" y="38" width="56" height="44" rx="12" fill="url(#lockBody)" />
          <circle cx="36" cy="58" r="5" fill="#7aa2ff" />
          <rect x="34" y="60" width="4" height="10" rx="2" fill="#7aa2ff" />
        </svg>
      </motion.div>
    </div>
  );
}

function AccountPicker() {
  const [accounts, setAccounts] = useState(listAccounts);
  useEffect(() => {
    const on = () => setAccounts(listAccounts());
    window.addEventListener('aurora-accounts', on);
    return () => window.removeEventListener('aurora-accounts', on);
  }, []);
  if (accounts.length < 2) return null;
  const sorted = [...accounts].sort((a, b) => (a.role === 'guest' ? 1 : b.role === 'guest' ? -1 : a.created - b.created));
  return (
    <motion.div
      className="absolute bottom-[5vh] left-5 flex max-h-[50vh] flex-col gap-1.5 overflow-y-auto"
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.3 }}
      onClick={(e) => e.stopPropagation()}
      data-testid="account-picker"
    >
      <div className="px-2 text-[11px] font-semibold uppercase tracking-wide text-white/60">Benutzer</div>
      {sorted.map((a) => {
        const me = a.id === activeUserId;
        return (
          <button
            key={a.id}
            aria-label={me ? `${a.name} (angemeldet)` : `Zu ${a.name} wechseln`}
            className={`flex items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left transition ${me ? 'bg-white/25' : 'bg-white/10 active:bg-white/30'}`}
            style={{ backdropFilter: 'blur(20px)' }}
            onClick={() => !me && void switchUser(a.id)}
          >
            <span className="flex size-9 items-center justify-center rounded-full text-[18px] ring-2 ring-white/30" style={{ background: a.avatarColor }}>
              {a.avatar}
            </span>
            <span className="min-w-0">
              <span className="block max-w-[150px] truncate text-[13px] font-semibold">{a.name}</span>
              <span className="block text-[11px] text-white/65">{me ? 'Angemeldet' : a.role === 'guest' ? 'Gastzugang' : a.passwordHash ? (a.faceId ? 'PIN · Face ID' : 'PIN') : 'Ohne PIN'}</span>
            </span>
          </button>
        );
      })}
    </motion.div>
  );
}
