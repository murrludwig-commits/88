import { useEffect, useState } from 'react';

export interface BatteryInfo {
  level: number; // 0..1
  charging: boolean;
  simulated: boolean;
}

type BatteryManagerLike = { level: number; charging: boolean; addEventListener: (t: string, cb: () => void) => void; removeEventListener: (t: string, cb: () => void) => void };

let simulated: BatteryInfo = { level: 0.87, charging: false, simulated: true };
const listeners = new Set<(b: BatteryInfo) => void>();
let simTimer: number | undefined;

function startSimulation() {
  if (simTimer) return;
  simTimer = window.setInterval(() => {
    const delta = simulated.charging ? 0.01 : -0.002;
    let level = Math.min(1, Math.max(0.05, simulated.level + delta));
    let charging = simulated.charging;
    if (level <= 0.2) charging = true; // virtual charger plugs in
    if (level >= 1) charging = false;
    level = Math.round(level * 1000) / 1000;
    simulated = { level, charging, simulated: true };
    listeners.forEach((l) => l(simulated));
  }, 30_000);
}

/** Uses the real Battery Status API where available, otherwise a simulated battery. */
export function useBattery(): BatteryInfo {
  const [info, setInfo] = useState<BatteryInfo>(simulated);
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    let mgr: BatteryManagerLike | null = null;
    const onChange = () => mgr && setInfo({ level: mgr.level, charging: mgr.charging, simulated: false });
    if (nav.getBattery) {
      nav.getBattery().then((m) => {
        mgr = m;
        onChange();
        m.addEventListener('levelchange', onChange);
        m.addEventListener('chargingchange', onChange);
      }).catch(() => undefined);
    } else {
      startSimulation();
      listeners.add(setInfo);
    }
    return () => {
      listeners.delete(setInfo);
      mgr?.removeEventListener('levelchange', onChange);
      mgr?.removeEventListener('chargingchange', onChange);
    };
  }, []);
  return info;
}

export function BatteryGlyph({ level, charging, color = 'currentColor' }: { level: number; charging: boolean; color?: string }) {
  const fill = level <= 0.2 && !charging ? '#ff453a' : charging ? '#30d158' : color;
  return (
    <svg width="25" height="12" viewBox="0 0 25 12" aria-label={`Akku ${Math.round(level * 100)} %`}>
      <rect x="0.5" y="0.5" width="21" height="11" rx="3" fill="none" stroke={color} strokeOpacity=".45" />
      <rect x="2" y="2" width={Math.max(1, 18 * level)} height="8" rx="1.6" fill={fill} />
      <path d="M23 4 v4 a1.6 1.6 0 0 0 0-4z" fill={color} fillOpacity=".45" />
      {charging && <path d="M12 1.5 L8 6.5 H11 L10 10.5 L14 5.5 H11Z" fill="#fff" stroke="rgba(0,0,0,.4)" strokeWidth=".4" />}
    </svg>
  );
}
