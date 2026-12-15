import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';

export type HudState = 'scanning' | 'success' | 'fail';

/** Points on a sphere (Fibonacci lattice) – the "depth map" that rotates while Face ID scans. */
const POINTS = (() => {
  const n = 72;
  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const phi = i * Math.PI * (3 - Math.sqrt(5));
    out.push([Math.cos(phi) * r, y, Math.sin(phi) * r]);
  }
  return out;
})();

/**
 * Face ID HUD: a frosted square with a rotating 3D point cloud and a sweeping scan line.
 * Success: the points collapse into a ring that fills green and a check mark is drawn.
 * Failure: the cloud turns red and shakes.
 */
export function FaceIdHud({ state, size = 168, label, bare }: { state: HudState; size?: number; label?: string; /** no own frame – shown inside the island */ bare?: boolean }) {
  const [angle, setAngle] = useState(0);
  const shake = useAnimationControls();
  const raf = useRef(0);

  useEffect(() => {
    if (state !== 'scanning') return;
    let last = performance.now();
    const tick = (t: number) => {
      setAngle((a) => a + (t - last) * 0.0016);
      last = t;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [state]);

  useEffect(() => {
    if (state === 'fail') {
      navigator.vibrate?.([30, 40, 30]);
      void shake.start({ x: [0, -14, 12, -8, 6, 0], transition: { duration: 0.45 } });
    }
    if (state === 'success') navigator.vibrate?.(15);
  }, [state, shake]);

  const color = state === 'success' ? '#30d158' : state === 'fail' ? '#ff453a' : '#ffffff';
  const c = 50;
  const R = 30;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // slight tilt so the cloud reads as a face-shaped volume, not a flat disc
  const tilt = 0.35;

  return (
    <motion.div
      animate={shake}
      className="flex flex-col items-center gap-3"
      role="status"
      aria-label={`Face ID: ${{ scanning: 'scannt', success: 'erkannt', fail: 'nicht erkannt' }[state]}`}
      data-testid="faceid-hud"
    >
      <motion.div
        className="relative overflow-hidden rounded-[22%] shadow-[0_20px_60px_rgba(0,0,0,.45)]"
        style={bare ? { width: size, height: size, boxShadow: 'none' } : { width: size, height: size, background: 'rgba(28,28,32,.62)', backdropFilter: 'blur(24px) saturate(1.4)', WebkitBackdropFilter: 'blur(24px) saturate(1.4)' }}
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      >
        <svg viewBox="0 0 100 100" width="100%" height="100%">
          {/* point cloud */}
          {POINTS.map(([x, y, z], i) => {
            const rx = x * cos + z * sin;
            const rz = -x * sin + z * cos;
            const ry = y * Math.cos(tilt) - rz * Math.sin(tilt);
            const depth = (rz * Math.cos(tilt) + y * Math.sin(tilt) + 1) / 2; // 0 back … 1 front
            const px = c + rx * R * 0.82;
            const py = c + ry * R;
            // on success every point flies onto the ring
            const a = (i / POINTS.length) * Math.PI * 2;
            return (
              <motion.circle
                key={i}
                initial={false}
                animate={
                  state === 'success'
                    ? { cx: c + Math.cos(a) * 38, cy: c + Math.sin(a) * 38, r: 1.4, opacity: 0 }
                    : { cx: px, cy: py, r: 0.7 + depth * 1.3, opacity: 0.25 + depth * 0.75 }
                }
                transition={state === 'success' ? { duration: 0.35, ease: 'easeOut' } : { duration: 0 }}
                fill={color}
              />
            );
          })}

          {/* sweeping scan line */}
          {state === 'scanning' && (
            <motion.rect
              x="14"
              width="72"
              height="1.6"
              rx="0.8"
              fill="url(#scanGlow)"
              initial={{ y: 18 }}
              animate={{ y: [18, 82, 18] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
          <defs>
            <linearGradient id="scanGlow" x1="0" x2="1">
              <stop offset="0" stopColor="#5ac8fa" stopOpacity="0" />
              <stop offset=".5" stopColor="#5ac8fa" stopOpacity="1" />
              <stop offset="1" stopColor="#5ac8fa" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* success: ring fills, check mark draws */}
          {state === 'success' && (
            <>
              <motion.circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#30d158"
                strokeWidth="3.5"
                strokeLinecap="round"
                style={{ rotate: -90, transformOrigin: '50px 50px' }}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, delay: 0.15, ease: 'easeInOut' }}
              />
              <motion.path
                d="M34 51 L45 62 L67 39"
                fill="none"
                stroke="#30d158"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3, delay: 0.5 }}
              />
            </>
          )}
        </svg>
      </motion.div>
      {label && <div className="min-h-[18px] text-center text-[13px] font-medium text-white [text-shadow:0_1px_6px_rgba(0,0,0,.5)]">{label}</div>}
    </motion.div>
  );
}
