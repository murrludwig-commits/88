import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useSettings } from '../../stores/settings';

const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
// semitone offsets of white keys and the black keys after them
const WHITE_SEMI = [0, 2, 4, 5, 7, 9, 11];
const HAS_BLACK = [true, true, false, true, true, true, false];
const KEYMAP = 'awsedftgzhujkolpöä'; // German keyboard row: white + black keys
const INSTRUMENTS = { piano: 'Klavier', organ: 'Orgel', synth: 'Synth' } as const;
type Instr = keyof typeof INSTRUMENTS;

export default function Piano(_: WindowProps) {
  const [octave, setOctave] = useState(4);
  const [instr, setInstr] = useState<Instr>('piano');
  const [down, setDown] = useState<Set<number>>(new Set());
  const ctx = useRef<AudioContext | null>(null);
  const voices = useRef(new Map<number, { stop: () => void }>());
  const volume = useSettings((s) => s.volume);

  const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
  const noteOn = (midi: number) => {
    ctx.current ??= new AudioContext();
    void ctx.current.resume();
    const c = ctx.current;
    voices.current.get(midi)?.stop();
    const g = c.createGain();
    const out = c.createGain();
    out.gain.value = (volume / 100) * 0.35;
    const t = c.currentTime;
    const oscs: OscillatorNode[] = [];
    const add = (mult: number, type: OscillatorType, level: number) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = freq(midi) * mult;
      const og = c.createGain();
      og.gain.value = level;
      o.connect(og).connect(g);
      o.start(t);
      oscs.push(o);
    };
    if (instr === 'piano') {
      add(1, 'triangle', 1);
      add(2, 'sine', 0.35);
      add(3, 'sine', 0.12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    } else if (instr === 'organ') {
      add(1, 'sine', 1);
      add(2, 'sine', 0.5);
      add(4, 'sine', 0.25);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.8, t + 0.02);
    } else {
      add(1, 'sawtooth', 0.6);
      add(1.005, 'sawtooth', 0.6);
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(3000, t + 0.15);
      g.disconnect();
      g.connect(f).connect(out);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.7, t + 0.02);
    }
    if (instr !== 'synth') g.connect(out);
    out.connect(c.destination);
    voices.current.set(midi, {
      stop: () => {
        const now = c.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (instr === 'piano' ? 0.35 : 0.12));
        oscs.forEach((o) => o.stop(now + 0.4));
        voices.current.delete(midi);
      },
    });
    setDown((d) => new Set(d).add(midi));
  };
  const noteOff = (midi: number) => {
    voices.current.get(midi)?.stop();
    setDown((d) => {
      const n = new Set(d);
      n.delete(midi);
      return n;
    });
  };

  // two octaves of keys
  const base = 12 * (octave + 1);
  const keys: { midi: number; black: boolean; label: string; pos: number }[] = [];
  for (let o = 0; o < 2; o++)
    WHITE.forEach((n, i) => {
      keys.push({ midi: base + o * 12 + WHITE_SEMI[i], black: false, label: `${n}${octave + o}`, pos: o * 7 + i });
      if (HAS_BLACK[i]) keys.push({ midi: base + o * 12 + WHITE_SEMI[i] + 1, black: true, label: '', pos: o * 7 + i });
    });
  const whites = keys.filter((k) => !k.black);
  const blacks = keys.filter((k) => k.black);

  // computer keyboard: a w s e d f t g z h u j k o l p ö ä → chromatic from C
  useEffect(() => {
    const held = new Set<string>();
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea')) return;
      const i = KEYMAP.indexOf(e.key.toLowerCase());
      if (i < 0) return;
      held.add(e.key.toLowerCase());
      noteOn(base + i);
    };
    const onUp = (e: KeyboardEvent) => {
      const i = KEYMAP.indexOf(e.key.toLowerCase());
      if (i >= 0) noteOff(base + i);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => (window.removeEventListener('keydown', onDown), window.removeEventListener('keyup', onUp));
  });
  useEffect(() => () => (voices.current.forEach((v) => v.stop()), void ctx.current?.close()), []);

  // multi-touch: every pointer plays its own key; sliding a finger changes key
  const active = useRef(new Map<number, number>());
  const keyAt = (x: number, y: number) => Number((document.elementFromPoint(x, y) as HTMLElement | null)?.closest('[data-midi]')?.getAttribute('data-midi') ?? NaN);
  const onPointer = (e: React.PointerEvent) => {
    const m = keyAt(e.clientX, e.clientY);
    const prev = active.current.get(e.pointerId);
    if (e.type === 'pointerdown') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (e.type === 'pointerup' || e.type === 'pointercancel') {
      if (prev !== undefined) noteOff(prev);
      active.current.delete(e.pointerId);
      return;
    }
    if (e.type === 'pointermove' && prev === undefined) return;
    if (Number.isNaN(m) || m === prev) return;
    if (prev !== undefined) noteOff(prev);
    active.current.set(e.pointerId, m);
    noteOn(m);
  };

  return (
    <div className="flex h-full flex-col bg-[#1c1c1e] text-white">
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="segmented">
          {(Object.keys(INSTRUMENTS) as Instr[]).map((k) => (
            <button key={k} className={instr === k ? 'on' : ''} onClick={() => setInstr(k)}>
              {INSTRUMENTS[k]}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button className="icon-btn !text-white" aria-label="Oktave tiefer" disabled={octave <= 1} onClick={() => setOctave(octave - 1)}>
            <ChevronLeft size={18} />
          </button>
          <span className="w-20 text-center text-[13px]">Oktave {octave}</span>
          <button className="icon-btn !text-white" aria-label="Oktave höher" disabled={octave >= 6} onClick={() => setOctave(octave + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="relative mx-2 mb-2 flex-1 select-none" style={{ touchAction: 'none' }} onPointerDown={onPointer} onPointerMove={onPointer} onPointerUp={onPointer} onPointerCancel={onPointer} data-testid="piano-keys">
        <div className="absolute inset-0 flex gap-[2px]">
          {whites.map((k) => (
            <div
              key={k.midi}
              data-midi={k.midi}
              aria-label={k.label}
              className="flex flex-1 items-end justify-center rounded-b-lg pb-2 text-[11px] font-medium text-[#888] transition-colors"
              style={{ background: down.has(k.midi) ? 'linear-gradient(#d6e6ff,#b5d0ff)' : 'linear-gradient(#fafafa,#e8e8ea)' }}
            >
              {k.label}
            </div>
          ))}
        </div>
        {blacks.map((k) => (
          <div
            key={k.midi}
            data-midi={k.midi}
            className="absolute top-0 z-10 h-[60%] rounded-b-md shadow-lg transition-colors"
            style={{ left: `calc(${((k.pos + 1) / whites.length) * 100}% - ${100 / whites.length / 3}%)`, width: `${(100 / whites.length) * 0.62}%`, background: down.has(k.midi) ? '#3a5a9a' : 'linear-gradient(#333,#111)' }}
          />
        ))}
      </div>
    </div>
  );
}
