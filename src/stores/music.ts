import { create } from 'zustand';
import { useSettings } from './settings';

/**
 * A tiny Web-Audio synthesizer. Tracks are generated procedurally – no audio files,
 * no network traffic. Each track is a chord progression + melody pattern.
 */
export interface Track {
  title: string;
  artist: string;
  bpm: number;
  color: [string, string];
  wave: OscillatorType;
  chords: number[][]; // MIDI notes per bar
  melody: (number | null)[]; // 16 steps per bar, MIDI or rest; cycles
  bars: number; // track length in bars
}

export const TRACKS: Track[] = [
  {
    title: 'Neon Sunrise',
    artist: 'Aurora Synths',
    bpm: 104,
    color: ['#ff5fa2', '#7a5cff'],
    wave: 'triangle',
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    melody: [76, null, 74, 72, null, 72, 74, null, 76, null, 79, null, 76, 74, null, null],
    bars: 24,
  },
  {
    title: 'Pixel Rain',
    artist: 'Lo-Fi Robot',
    bpm: 84,
    color: ['#40c8e0', '#1e7bff'],
    wave: 'sine',
    chords: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 48, 52, 55]],
    melody: [69, null, null, 72, null, 74, null, null, 72, null, 69, null, 67, null, null, null],
    bars: 20,
  },
  {
    title: 'Kernel Panic',
    artist: 'Desktop Quest OST',
    bpm: 132,
    color: ['#ffd166', '#ff6b3d'],
    wave: 'square',
    chords: [[45, 52, 57], [43, 50, 55], [41, 48, 53], [43, 50, 55]],
    melody: [81, 79, 76, 79, 81, null, 84, null, 81, 79, 76, 74, 76, null, null, null],
    bars: 32,
  },
  {
    title: 'Glass Horizon',
    artist: 'Aurora Synths',
    bpm: 96,
    color: ['#30d158', '#0fd3a0'],
    wave: 'sawtooth',
    chords: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]],
    melody: [71, null, 74, null, 76, null, 74, 71, null, null, 69, null, 71, null, null, null],
    bars: 24,
  },
];

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const trackLength = (t: Track) => (t.bars * 4 * 60) / t.bpm;

interface MusicState {
  index: number;
  playing: boolean;
  position: number; // seconds
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  select: (i: number) => void;
  setLevels: (l: number[]) => void;
  levels: number[];
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  seek: (seconds: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  /** Called by the engine when a track ends. */
  ended: () => void;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let analyser: AnalyserNode | null = null;
let schedTimer: number | undefined;
let uiTimer: number | undefined;
let nextStepTime = 0;
let step = 0;
let startedAt = 0;
let offset = 0;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    master.connect(analyser);
    analyser.connect(ctx.destination);
  }
  applyVolume();
  return ctx;
}

export function applyVolume() {
  if (master && ctx) master.gain.setTargetAtTime((useSettings.getState().volume / 100) * 0.35, ctx.currentTime, 0.05);
}

function note(freq: number, at: number, dur: number, type: OscillatorType, gain: number) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  o.connect(g).connect(master);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function kick(at: number) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(140, at);
  o.frequency.exponentialRampToValueAtTime(40, at + 0.18);
  g.gain.setValueAtTime(0.6, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
  o.connect(g).connect(master);
  o.start(at);
  o.stop(at + 0.25);
}

function schedule() {
  if (!ctx) return;
  const t = TRACKS[useMusic.getState().index];
  const stepDur = 60 / t.bpm / 4;
  while (nextStepTime < ctx.currentTime + 0.15) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = t.chords[bar % t.chords.length];
    if (s === 0) chord.forEach((n) => note(midiHz(n), nextStepTime, stepDur * 15, t.wave === 'square' ? 'triangle' : 'sine', 0.07));
    if (s % 4 === 0) kick(nextStepTime);
    if (s % 2 === 0) note(midiHz(chord[0] - 12), nextStepTime, stepDur * 1.6, 'sine', 0.12);
    const m = t.melody[s];
    if (m !== null) note(midiHz(m), nextStepTime, stepDur * 2.5, t.wave, t.wave === 'sine' ? 0.13 : 0.06);
    nextStepTime += stepDur;
    step++;
  }
}

function startEngine(fromSeconds: number) {
  const c = ensureCtx();
  void c.resume();
  const t = TRACKS[useMusic.getState().index];
  const stepDur = 60 / t.bpm / 4;
  step = Math.floor(fromSeconds / stepDur);
  nextStepTime = c.currentTime + 0.05;
  startedAt = c.currentTime;
  offset = fromSeconds;
  clearInterval(schedTimer);
  schedTimer = window.setInterval(schedule, 40);
  clearInterval(uiTimer);
  const data = new Uint8Array(32);
  uiTimer = window.setInterval(() => {
    if (!ctx) return;
    const pos = offset + (ctx.currentTime - startedAt);
    const len = trackLength(TRACKS[useMusic.getState().index]);
    if (pos >= len) {
      useMusic.getState().ended();
      return;
    }
    analyser?.getByteFrequencyData(data);
    const levels = [2, 5, 9, 14].map((i) => Math.min(1, data[i] / 200));
    useMusic.setState({ position: pos, levels });
  }, 120);
}

function stopEngine() {
  clearInterval(schedTimer);
  clearInterval(uiTimer);
  if (ctx) offset = offset + (ctx.currentTime - startedAt);
}

export const useMusic = create<MusicState>()((set, get) => ({
  index: 0,
  playing: false,
  position: 0,
  levels: [0, 0, 0, 0],
  play: () => {
    if (get().playing) return;
    set({ playing: true });
    startEngine(get().position);
  },
  pause: () => {
    if (!get().playing) return;
    stopEngine();
    set({ playing: false, levels: [0, 0, 0, 0], position: offset });
  },
  toggle: () => (get().playing ? get().pause() : get().play()),
  select: (index) => {
    const wasPlaying = get().playing;
    stopEngine();
    set({ index: (index + TRACKS.length) % TRACKS.length, position: 0 });
    offset = 0;
    if (wasPlaying) startEngine(0);
  },
  shuffle: false,
  repeat: 'all',
  next: () => {
    const { shuffle, index } = get();
    if (shuffle && TRACKS.length > 1) {
      let n = index;
      while (n === index) n = Math.floor(Math.random() * TRACKS.length);
      get().select(n);
    } else get().select(index + 1);
  },
  ended: () => {
    const { repeat, index, shuffle } = get();
    if (repeat === 'one') return get().select(index);
    if (repeat === 'off' && !shuffle && index === TRACKS.length - 1) {
      get().pause();
      set({ position: 0 });
      offset = 0;
      return;
    }
    get().next();
  },
  seek: (seconds) => {
    const len = trackLength(TRACKS[get().index]);
    const pos = Math.max(0, Math.min(len - 0.5, seconds));
    if (get().playing) {
      stopEngine();
      startEngine(pos);
      set({ position: pos });
    } else {
      offset = pos;
      set({ position: pos });
    }
  },
  toggleShuffle: () => set({ shuffle: !get().shuffle }),
  cycleRepeat: () => set({ repeat: get().repeat === 'all' ? 'one' : get().repeat === 'one' ? 'off' : 'all' }),
  prev: () => (get().position > 3 ? get().select(get().index) : get().select(get().index - 1)),
  setLevels: (levels) => set({ levels }),
}));

// React to volume changes from the control center
useSettings.subscribe((s, prev) => s.volume !== prev.volume && applyVolume());
