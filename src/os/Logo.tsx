/** Aurora OS logo – an original mark: a soft ring with an aurora arc. */
export function AuroraLogo({ size = 16, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={glow ? { filter: 'drop-shadow(0 0 18px rgba(140,160,255,.65))' } : undefined}>
      <defs>
        <linearGradient id="al-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7cf2ff" />
          <stop offset=".5" stopColor="#8a7dff" />
          <stop offset="1" stopColor="#ff6fb1" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="25" fill="none" stroke="url(#al-g)" strokeWidth="6" />
      <path d="M14 40 C24 22, 40 22, 50 40" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="24" r="4" fill="currentColor" />
    </svg>
  );
}
