import { useEffect, useState } from 'react';
import { Compass, RotateCcw } from 'lucide-react';
import type { WindowProps } from '../../os/types';

type Perm = 'unknown' | 'granted' | 'denied' | 'unsupported';
const DIRS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

/** Spirit level + compass from the iPad's motion sensors (DeviceOrientation). */
export default function Level(_: WindowProps) {
  const [perm, setPerm] = useState<Perm>(typeof DeviceOrientationEvent === 'undefined' ? 'unsupported' : 'unknown');
  const [o, setO] = useState({ beta: 0, gamma: 0, heading: null as number | null });
  const [zero, setZero] = useState({ beta: 0, gamma: 0 });
  const [seen, setSeen] = useState(false);
  const [mode, setMode] = useState<'level' | 'compass'>('level');

  const listen = () => {
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta === null && e.gamma === null) return;
      setSeen(true);
      const h = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null);
      setO({ beta: e.beta ?? 0, gamma: e.gamma ?? 0, heading: h });
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  };

  useEffect(() => {
    if (perm === 'granted') return listen();
    // browsers without a permission prompt deliver events right away
    const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (perm === 'unknown' && !req) setPerm('granted');
  }, [perm]);

  // iPadOS needs a tap before it shares motion data
  const ask = async () => {
    const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    try {
      setPerm(req ? ((await req()) === 'granted' ? 'granted' : 'denied') : 'granted');
    } catch {
      setPerm('denied');
    }
  };

  const bx = Math.max(-45, Math.min(45, o.gamma - zero.gamma));
  const by = Math.max(-45, Math.min(45, o.beta - zero.beta));
  const level = Math.abs(bx) < 1 && Math.abs(by) < 1;
  const angle = Math.round(Math.hypot(bx, by));

  if (perm !== 'granted' || !seen)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-[44px]">📐</div>
        {perm === 'unsupported' || perm === 'denied' ? (
          <div className="muted max-w-[340px] text-[14px]">
            {perm === 'denied' ? 'Bewegungsdaten wurden nicht erlaubt. In Safari: aA → Website-Einstellungen → Bewegung & Ausrichtung.' : 'Dieses Gerät liefert keine Bewegungsdaten.'}
          </div>
        ) : perm === 'unknown' ? (
          <>
            <div className="muted max-w-[340px] text-[14px]">Die Wasserwaage nutzt die Lagesensoren des iPads. Dafür fragt Safari einmal um Erlaubnis.</div>
            <button className="btn btn-primary" onClick={() => void ask()}>
              Sensoren erlauben
            </button>
          </>
        ) : (
          <div className="muted max-w-[340px] text-[14px]">Warte auf Sensordaten … Auf einem Computer ohne Lagesensor bleibt diese Anzeige leer.</div>
        )}
      </div>
    );

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-4" style={{ background: level && mode === 'level' ? '#30d158' : undefined, transition: 'background .3s' }}>
      <div className="segmented">
        <button className={mode === 'level' ? 'on' : ''} onClick={() => setMode('level')}>
          Wasserwaage
        </button>
        <button className={mode === 'compass' ? 'on' : ''} onClick={() => setMode('compass')}>
          Kompass
        </button>
      </div>
      {mode === 'level' ? (
        <>
          <div className="relative size-[260px] rounded-full border-4 border-[var(--border-strong)]">
            <div className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-[var(--border-strong)]" />
            <div className="absolute left-1/2 top-1/2 size-10 rounded-full bg-white shadow-[0_0_20px_rgba(0,0,0,.3)]" style={{ transform: `translate(calc(-50% + ${bx * 2.6}px), calc(-50% + ${by * 2.6}px))`, transition: 'transform .08s linear' }} />
          </div>
          <div className="text-[56px] font-thin tabular-nums">{angle}°</div>
          <button className="btn" onClick={() => setZero({ beta: o.beta, gamma: o.gamma })}>
            <RotateCcw size={14} /> Kalibrieren (aktuelle Lage = 0°)
          </button>
        </>
      ) : o.heading === null ? (
        <div className="muted flex items-center gap-2 text-[14px]">
          <Compass size={16} /> Kein Kompass verfügbar
        </div>
      ) : (
        <>
          <div className="relative size-[260px] rounded-full border-4 border-[var(--border-strong)]" style={{ transform: `rotate(${-o.heading}deg)`, transition: 'transform .15s linear' }}>
            {DIRS.map((d, i) => (
              <span key={d} className={`absolute left-1/2 top-1/2 text-[15px] font-bold ${d === 'N' ? 'text-[#ff453a]' : ''}`} style={{ transform: `rotate(${i * 45}deg) translateY(-112px) rotate(${-i * 45}deg) translate(-50%, -50%)` }}>
                {d}
              </span>
            ))}
          </div>
          <div className="text-[48px] font-thin tabular-nums">
            {Math.round(o.heading)}° {DIRS[Math.round(o.heading / 45) % 8]}
          </div>
        </>
      )}
    </div>
  );
}
