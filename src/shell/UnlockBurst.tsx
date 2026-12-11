import { motion } from 'framer-motion';

/** The centre piece of the unlock: a glowing padlock springs open, a light ring and a glass sweep follow. */
export function UnlockBurst() {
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
