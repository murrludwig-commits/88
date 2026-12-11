import { motion, useAnimationControls } from 'framer-motion';
import { useEffect } from 'react';

export type FaceIdState = 'idle' | 'scanning' | 'success' | 'fail';

const CORNERS = ['M10 32 V18 Q10 10 18 10 H32', 'M68 10 H82 Q90 10 90 18 V32', 'M90 68 V82 Q90 90 82 90 H68', 'M32 90 H18 Q10 90 10 82 V68'];

/** Face ID-style glyph with scanning / success / failure animations. */
export function FaceIdGlyph({ state, size = 84, color = '#fff' }: { state: FaceIdState; size?: number; color?: string }) {
  const shake = useAnimationControls();
  useEffect(() => {
    if (state === 'fail') void shake.start({ x: [0, -12, 10, -7, 5, 0], transition: { duration: 0.45 } });
  }, [state, shake]);

  const c = state === 'success' ? '#30d158' : state === 'fail' ? '#ff453a' : color;
  const done = state === 'success';

  return (
    <motion.svg width={size} height={size} viewBox="0 0 100 100" animate={shake} aria-label={`Face ID: ${{ idle: 'bereit', scanning: 'scannt', success: 'erkannt', fail: 'nicht erkannt' }[state]}`}>
      {/* corner brackets – pulse while scanning, fade into a circle on success */}
      {CORNERS.map((d, i) => (
        <motion.path
          key={i}
          d={d}
          fill="none"
          stroke={c}
          strokeWidth={5}
          strokeLinecap="round"
          style={{ transformOrigin: '50px 50px' }}
          animate={
            done
              ? { opacity: 0, scale: 0.7 }
              : state === 'scanning'
                ? { opacity: [1, 0.55, 1], scale: [1, 0.93, 1] }
                : { opacity: 1, scale: 1 }
          }
          transition={state === 'scanning' ? { repeat: Infinity, duration: 1.1, delay: i * 0.08 } : { duration: 0.35 }}
        />
      ))}

      {/* rotating scan ring */}
      {state === 'scanning' && (
        <motion.circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke={c}
          strokeWidth={2}
          strokeDasharray="6 10"
          strokeLinecap="round"
          style={{ transformOrigin: '50px 50px', opacity: 0.6 }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 2.4, ease: 'linear' }}
        />
      )}

      {/* face */}
      <motion.g animate={{ opacity: done ? 0 : 1, scale: done ? 0.6 : 1 }} style={{ transformOrigin: '50px 50px' }} transition={{ duration: 0.3 }}>
        <motion.line
          x1="36"
          y1="38"
          x2="36"
          y2="46"
          stroke={c}
          strokeWidth={5}
          strokeLinecap="round"
          animate={state === 'scanning' ? { scaleY: [1, 1, 0.15, 1] } : { scaleY: 1 }}
          style={{ transformOrigin: '36px 42px' }}
          transition={{ repeat: state === 'scanning' ? Infinity : 0, duration: 2, times: [0, 0.85, 0.9, 1] }}
        />
        <motion.line
          x1="64"
          y1="38"
          x2="64"
          y2="46"
          stroke={c}
          strokeWidth={5}
          strokeLinecap="round"
          animate={state === 'scanning' ? { scaleY: [1, 1, 0.15, 1] } : { scaleY: 1 }}
          style={{ transformOrigin: '64px 42px' }}
          transition={{ repeat: state === 'scanning' ? Infinity : 0, duration: 2, times: [0, 0.85, 0.9, 1] }}
        />
        <path d="M50 38 V56 Q50 59 46 59" fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" />
        <path d={state === 'fail' ? 'M36 72 Q50 64 64 72' : 'M36 66 Q50 76 64 66'} fill="none" stroke={c} strokeWidth={5} strokeLinecap="round" />
      </motion.g>

      {/* success: circle + check mark draw in */}
      {done && (
        <>
          <motion.circle cx="50" cy="50" r="40" fill="none" stroke={c} strokeWidth={5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, ease: 'easeOut' }} style={{ rotate: -90, transformOrigin: '50px 50px' }} />
          <motion.path d="M32 51 L45 63 L69 38" fill="none" stroke={c} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.3, ease: 'easeOut' }} />
        </>
      )}
    </motion.svg>
  );
}
