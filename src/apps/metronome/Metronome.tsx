import { useEffect, useRef, useState } from 'react';
import { Play, Square, Minus, Plus } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useSettings } from '../../stores/settings';

const TEMPO_NAMES: [number, string][] = [[40, 'Grave'], [60, 'Largo'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [999, 'Prestissimo']];

/** Sample-accurate metronome: clicks are scheduled ahead on the Web Audio clock. */
export default function Metronome({ minimized }: WindowProps) {
  const [bpm, setBpm] = useState(100);
  const [beats, setBeats] = useState(4);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const ctx = useRef<AudioContext | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const next = useRef({ time: 0, n: 0 });
  const taps = useRef<number[]>([]);
  const cfg = useRef({ bpm, beats });
  cfg.current = { bpm, beats };
  const volume = useSettings((s) => s.volume);

  const click = (time: number, accent: boolean) => {
    const c = ctx.current!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = accent ? 1600 : 1000;
    g.gain.setValueAtTime((volume / 100) * (accent ? 0.9 : 0.55), time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    o.connect(g).connect(c.destination);
    o.start(time);
    o.stop(time + 0.06);
  };

  const start = async () => {
    ctx.current ??= new AudioContext();
    await ctx.current.resume();
    next.current = { time: ctx.current.currentTime + 0.08, n: 0 };
    const schedule = () => {
      const c = ctx.current!;
      while (next.current.time < c.currentTime + 0.12) {
        const n = next.current.n % cfg.current.beats;
        click(next.current.time, n === 0);
        const at = next.current.time;
        setTimeout(() => setBeat(n), Math.max(0, (at - c.currentTime) * 1000));
        next.current.time += 60 / cfg.current.bpm;
        next.current.n++;
      }
    };
    schedule();
    timer.current = window.setInterval(schedule, 25);
    setRunning(true);
  };
  const stop = () => {
    clearInterval(timer.current);
    setRunning(false);
    setBeat(-1);
  };
  useEffect(() => () => (clearInterval(timer.current), void ctx.current?.close()), []);
  useEffect(() => {
    if (minimized && running) stop();
  }, [minimized]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now].slice(-6);
    if (taps.current.length >= 2) {
      const gaps = taps.current.slice(1).map((t, i) => t - taps.current[i]);
      setBpm(Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)));
    }
  };
  const name = TEMPO_NAMES.find(([max]) => bpm < max)![1];
  const clamp = (v: number) => Math.min(240, Math.max(30, v));

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-6">
      <div className="flex gap-3" aria-hidden>
        {Array.from({ length: beats }).map((_, i) => (
          <span key={i} className="size-6 rounded-full transition-transform duration-75" style={{ background: beat === i ? (i === 0 ? '#ff9f0a' : 'var(--accent)') : 'var(--input-bg)', transform: beat === i ? 'scale(1.35)' : 'scale(1)' }} />
        ))}
      </div>
      <div className="text-center">
        <div className="text-[84px] font-thin leading-none tabular-nums" data-testid="bpm">
          {bpm}
        </div>
        <div className="muted text-[14px]">BPM · {name}</div>
      </div>
      <div className="flex w-full max-w-[420px] items-center gap-3">
        <button className="icon-btn" aria-label="Langsamer" onClick={() => setBpm((b) => clamp(b - 1))}>
          <Minus size={18} />
        </button>
        <input type="range" min={30} max={240} value={bpm} aria-label="Tempo" className="range flex-1" onChange={(e) => setBpm(Number(e.target.value))} />
        <button className="icon-btn" aria-label="Schneller" onClick={() => setBpm((b) => clamp(b + 1))}>
          <Plus size={18} />
        </button>
      </div>
      <div className="segmented">
        {[2, 3, 4, 6].map((b) => (
          <button key={b} className={beats === b ? 'on' : ''} onClick={() => setBeats(b)}>
            {b}/4
          </button>
        ))}
      </div>
      <div className="flex gap-3">
        <button className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-lg" aria-label={running ? 'Stopp' : 'Start'} onClick={() => (running ? stop() : void start())}>
          {running ? <Square size={24} fill="#fff" /> : <Play size={26} fill="#fff" />}
        </button>
        <button className="h-16 rounded-full bg-[var(--input-bg)] px-6 text-[15px] font-semibold active:scale-95" onClick={tap}>
          Tippen
        </button>
      </div>
    </div>
  );
}
