import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindows } from '../../stores/windows';
import { useActivities } from '../../stores/activities';
import { APPS } from '../../os/registry';
import { AppIcon } from '../../os/AppIcon';
import { formatBytes } from '../../os/utils';

const started = Date.now();

/** Aktivitätsanzeige: real numbers from this browser tab – frame rate, memory, storage, windows. */
export default function Activity(_: WindowProps) {
  const windows = useWindows((w) => w.windows);
  const acts = useActivities((a) => Object.keys(a.activities).length);
  const [fps, setFps] = useState<number[]>([]);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [mem, setMem] = useState<number | null>(null);
  const frames = useRef(0);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      frames.current++;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const t = setInterval(() => {
      setFps((f) => [...f.slice(-59), frames.current]);
      frames.current = 0;
      const pm = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      setMem(pm ? pm.usedJSHeapSize : null);
    }, 1000);
    void navigator.storage?.estimate?.().then((e) => setStorage({ usage: e.usage ?? 0, quota: e.quota ?? 0 }));
    return () => (cancelAnimationFrame(raf), clearInterval(t));
  }, []);

  const cur = fps[fps.length - 1] ?? 0;
  const uptime = Math.floor((Date.now() - started) / 1000);
  const max = Math.max(60, ...fps);
  const pts = fps.map((v, i) => `${(i / 59) * 300},${60 - (v / max) * 56}`).join(' ');

  return (
    <div className="scroll h-full p-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          ['Bildrate', `${cur} fps`],
          ['JS-Speicher', mem === null ? 'n. v. (Safari)' : formatBytes(mem)],
          ['Gespeichert', storage ? formatBytes(storage.usage) : '…'],
          ['Laufzeit', `${Math.floor(uptime / 60)} min ${uptime % 60} s`],
        ].map(([l, v]) => (
          <div key={l} className="card p-3">
            <div className="muted text-[11px] uppercase">{l}</div>
            <div className="text-[20px] font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <div className="card mt-3 p-3">
        <div className="muted mb-1 text-[12px]">Bildrate der letzten Minute</div>
        <svg viewBox="0 0 300 60" className="h-24 w-full" preserveAspectRatio="none" aria-label="Verlauf der Bildrate">
          <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      {storage && storage.quota > 0 && (
        <div className="card mt-3 p-3">
          <div className="muted mb-1 flex justify-between text-[12px]">
            <span>Browser-Speicher für Aurora OS</span>
            <span>
              {formatBytes(storage.usage)} von {formatBytes(storage.quota)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--input-bg)]">
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.max(1, (storage.usage / storage.quota) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="mt-3 flex items-baseline justify-between">
        <h3 className="text-[15px] font-semibold">Offene Fenster ({windows.length})</h3>
        <span className="muted text-[12px]">{acts} Live-Aktivitäten in der Island</span>
      </div>
      <div className="card mt-1">
        {windows.map((w) => (
          <div key={w.id} className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-2 last:border-0">
            <AppIcon spec={APPS[w.appId].icon} size={26} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium">{w.title}</div>
              <div className="muted text-[11px]">
                {APPS[w.appId].name} · {w.minimized ? 'minimiert' : w.fullscreen ? 'Vollbild' : `${Math.round(w.w)} × ${Math.round(w.h)}`}
              </div>
            </div>
            <button className="btn !h-8" onClick={() => useWindows.getState().close(w.id)}>
              <X size={13} /> Beenden
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
