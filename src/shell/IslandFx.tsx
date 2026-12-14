/**
 * Animations for the Dynamic Island: padlock (lock / unlock), HUDs (volume, brightness, focus …),
 * confetti, ripple, animated system icons, a soft sheen and the long-press ring.
 * Everything respects the "Animationen" setting (no motion when it is off).
 */
import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Volume1, Volume2, VolumeX, Sun, SunDim, Moon, BellOff, Bell, Wifi, WifiOff, Bluetooth, BluetoothOff, Zap, Palette } from 'lucide-react';
import { useSettings } from '../stores/settings';
import type { IslandTransient } from '../stores/island';
import { FOCUS_LABELS } from '../stores/notifications';

export const useMotion = () => useSettings((s) => s.animations);

/* ------------------------------------------------------------------ padlock */

/** A padlock whose shackle lifts and swings open (open) or drops shut (closed). */
export function Padlock({ open, size = 20, color = '#fff', animateFrom }: { open: boolean; size?: number; color?: string; animateFrom?: boolean }) {
  const motionOn = useMotion();
  const from = animateFrom ?? !open;
  const shackle = (o: boolean) => (o ? { y: -3.5, rotate: -28, x: -1.5 } : { y: 0, rotate: 0, x: 0 });
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <motion.path
        d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        style={{ originX: '16.5px', originY: '11px' }}
        initial={motionOn ? shackle(from) : false}
        animate={shackle(open)}
        transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.12 }}
      />
      <motion.rect
        x="5"
        y="11"
        width="14"
        height="10"
        rx="2.6"
        fill={color}
        initial={motionOn ? { scale: 0.85 } : false}
        animate={{ scale: [0.85, 1.08, 1] }}
        transition={{ duration: 0.45, delay: 0.25 }}
        style={{ originX: '12px', originY: '16px' }}
      />
    </svg>
  );
}

export function LockView({ t }: { t: Extract<IslandTransient, { kind: 'lock' }> }) {
  const color = t.locked ? '#fff' : '#30d158';
  return (
    <div className="flex h-full items-center justify-between px-3" data-testid="island-lock">
      <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }}>
        <Padlock open={!t.locked} size={20} color={color} />
      </motion.span>
      <motion.span className="text-[12px] font-semibold" style={{ color }} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}>
        {t.label}
      </motion.span>
    </div>
  );
}

/* ------------------------------------------------------------------ HUD */

function hudIcon(t: Extract<IslandTransient, { kind: 'hud' }>) {
  const v = t.value ?? 0;
  switch (t.hud) {
    case 'volume':
      return v === 0 ? VolumeX : v < 50 ? Volume1 : Volume2;
    case 'brightness':
      return v < 50 ? SunDim : Sun;
    case 'dnd':
      return t.on ? BellOff : Bell;
    case 'focus':
      return Moon;
    case 'wifi':
      return t.on ? Wifi : WifiOff;
    case 'bluetooth':
      return t.on ? Bluetooth : BluetoothOff;
    case 'charging':
      return Zap;
    case 'theme':
      return t.on ? Moon : Palette;
  }
}
const HUD_COLOR: Record<string, string> = { volume: '#fff', brightness: '#ffd60a', dnd: '#5e5ce6', focus: '#bf5af2', wifi: '#0a84ff', bluetooth: '#0a84ff', charging: '#30d158', theme: '#64d2ff' };

export function HudView({ t }: { t: Extract<IslandTransient, { kind: 'hud' }> }) {
  const Icon = hudIcon(t);
  const color = t.on === false ? 'rgba(255,255,255,.55)' : HUD_COLOR[t.hud];
  const slider = t.hud === 'volume' || t.hud === 'brightness';
  return (
    <div className="flex h-full items-center gap-2.5 px-3" data-testid="island-hud">
      <motion.span
        key={`${t.hud}-${t.on}`}
        style={{ color }}
        initial={{ scale: 0.4, rotate: t.hud === 'dnd' || t.hud === 'focus' ? -40 : 0 }}
        animate={t.hud === 'dnd' && !t.on ? { scale: 1, rotate: [0, -18, 16, -10, 8, 0] } : { scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 14 }}
      >
        <Icon size={17} />
      </motion.span>
      {slider ? (
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/18">
          <motion.div className="h-full rounded-full" style={{ background: color }} animate={{ width: `${t.value ?? 0}%` }} transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
        </div>
      ) : t.hud === 'charging' ? (
        <ChargingBattery level={(t.value ?? 0) / 100} />
      ) : (
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{t.label}</span>
      )}
      <span className="text-[12px] font-semibold tabular-nums" style={{ color }}>
        {slider || t.hud === 'charging' ? `${Math.round(t.value ?? 0)} %` : t.on === undefined ? '' : t.on ? 'Ein' : 'Aus'}
      </span>
    </div>
  );
}

function ChargingBattery({ level }: { level: number }) {
  return (
    <div className="flex flex-1 items-center gap-1.5">
      <span className="text-[12px] font-semibold text-[#30d158]">Lädt</span>
      <div className="relative h-[13px] w-[28px] rounded-[4px] border border-white/45 p-[1.5px]">
        <motion.div className="h-full rounded-[2px] bg-[#30d158]" initial={{ width: '0%' }} animate={{ width: `${Math.max(8, level * 100)}%` }} transition={{ duration: 0.9, ease: 'easeOut' }} />
        <motion.div
          className="absolute inset-0 rounded-[3px]"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent)' }}
          initial={{ x: '-100%' }}
          animate={{ x: '120%' }}
          transition={{ duration: 0.9, delay: 0.5, ease: 'easeInOut' }}
        />
      </div>
    </div>
  );
}

export const focusLabel = (f: keyof typeof FOCUS_LABELS) => `${FOCUS_LABELS[f].icon} ${f === 'normal' ? 'Fokus aus' : FOCUS_LABELS[f].label}`;

/* ------------------------------------------------------------------ icons & effects */

/** System / game emoji with a small animation that fits its meaning. */
export function AnimatedEmoji({ icon, size = 20 }: { icon: string; size?: number }) {
  const motionOn = useMotion();
  const anim = (() => {
    if (!motionOn) return {};
    if (['⚠️', '💥', '💣'].includes(icon)) return { animate: { rotate: [0, -14, 12, -8, 6, 0] }, transition: { duration: 0.6 } };
    if (['⬇️', '📦', '💾', '📄'].includes(icon)) return { animate: { y: [-8, 2, 0] }, transition: { duration: 0.5, ease: 'easeOut' as const } };
    if (['🪙', '💰'].includes(icon)) return { animate: { rotateY: [0, 360] }, transition: { duration: 0.9 } };
    if (['🧹', '🗑️'].includes(icon)) return { animate: { rotate: [0, -20, 20, -12, 0], x: [0, -3, 3, 0] }, transition: { duration: 0.7 } };
    if (['🔒', '🔐', '🔓'].includes(icon)) return { animate: { scale: [0.6, 1.15, 1], rotate: [0, -8, 0] }, transition: { duration: 0.5 } };
    if (['🏆', '🏁', '🎉', '⭐', '🔥'].includes(icon)) return { animate: { scale: [0.3, 1.3, 1], rotate: [-25, 10, 0] }, transition: { type: 'spring' as const, stiffness: 400, damping: 10 } };
    return { initial: { scale: 0.4, rotate: -20 }, animate: { scale: 1, rotate: 0 }, transition: { type: 'spring' as const, stiffness: 400, damping: 12 } };
  })();
  if (icon === '✅')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <motion.circle cx="12" cy="12" r="11" fill="#30d158" initial={motionOn ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }} />
        <motion.path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" initial={motionOn ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.2 }} />
      </svg>
    );
  return (
    <motion.span className="inline-block" style={{ fontSize: size, lineHeight: 1 }} {...anim}>
      {icon}
    </motion.span>
  );
}

/** Ring that grows out of an icon once – new notification. */
export function Ripple({ color = '#fff', size = 38, radius = 10 }: { color?: string; size?: number; radius?: number }) {
  const motionOn = useMotion();
  if (!motionOn) return null;
  return (
    <>
      {[0, 0.25].map((d) => (
        <motion.span
          key={d}
          className="pointer-events-none absolute inset-0"
          style={{ border: `2px solid ${color}`, borderRadius: radius, width: size, height: size }}
          initial={{ scale: 1, opacity: 0.7 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 0.9, delay: d, ease: 'easeOut' }}
        />
      ))}
    </>
  );
}

const CONFETTI = ['#ff375f', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#ff9f0a'];
/** A short confetti burst under the island – achievements, level done, big updates. */
export function Confetti({ seed }: { seed: string }) {
  const motionOn = useMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const a = (Math.PI * (0.1 + 0.8 * ((i * 37 + seed.length * 13) % 100) / 100));
        const dist = 90 + ((i * 53) % 110);
        return { x: Math.cos(a) * dist * (i % 2 ? 1 : -1), y: Math.sin(a) * dist * 0.9 + 30, r: (i * 47) % 360, c: CONFETTI[i % CONFETTI.length], w: 5 + (i % 3) * 2, d: (i % 5) * 0.02 };
      }),
    [seed],
  );
  if (!motionOn) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[70%] z-[-1]" aria-hidden data-testid="island-confetti">
      {pieces.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-[2px]"
          style={{ width: p.w, height: p.w * 1.6, background: p.c }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.4 }}
          animate={{ x: p.x, y: [0, p.y * 0.6, p.y + 60], rotate: p.r + 540, opacity: [1, 1, 0], scale: 1 }}
          transition={{ duration: 1.3, delay: p.d, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

/** Soft light that glides over the idle island every few seconds. */
export function Sheen() {
  const motionOn = useMotion();
  if (!motionOn) return null;
  return (
    <motion.div
      className="pointer-events-none absolute inset-y-0 w-1/3"
      style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,.13), transparent)' }}
      initial={{ left: '-40%' }}
      animate={{ left: ['-40%', '130%'] }}
      transition={{ duration: 1.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: 7 }}
      aria-hidden
    />
  );
}

/** Ring that fills while the island is held – Aurora starts only when it is full. */
export function HoldRing({ ms }: { ms: number }) {
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 rounded-[inherit]"
      style={{ boxShadow: 'inset 0 0 0 2px rgba(122,92,255,.9)' }}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: [0, 1], scale: 1 }}
      transition={{ duration: ms / 1000, ease: 'linear' }}
      data-testid="island-hold"
    />
  );
}
