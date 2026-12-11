import { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1, Volume1, Volume2, Music2, Search } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useMusic, TRACKS, trackLength } from '../../stores/music';
import { useSettings } from '../../stores/settings';
import { useSplitView } from '../../os/hooks';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Cover({ i, size, playing }: { i: number; size: number; playing?: boolean }) {
  const t = TRACKS[i];
  return (
    <motion.div
      className="relative flex shrink-0 items-center justify-center overflow-hidden text-white shadow-lg"
      style={{ width: size, height: size, borderRadius: size * 0.08, background: `linear-gradient(135deg, ${t.color[0]}, ${t.color[1]})` }}
      animate={{ scale: playing === false ? 0.92 : 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
    >
      <div className="absolute -right-[20%] -top-[20%] h-[70%] w-[70%] rounded-full bg-white/20" />
      <div className="absolute -bottom-[25%] -left-[10%] h-[60%] w-[60%] rounded-full bg-black/10" />
      <Music2 size={size * 0.38} className="relative" />
    </motion.div>
  );
}

export default function MusicApp(_: WindowProps) {
  const m = useMusic();
  const volume = useSettings((s) => s.volume);
  const setSettings = useSettings((s) => s.set);
  const mobile = useSplitView();
  const [query, setQuery] = useState('');
  const [scrub, setScrub] = useState<number | null>(null);
  const t = TRACKS[m.index];
  const len = trackLength(t);
  const pos = scrub ?? m.position;
  const list = TRACKS.map((tr, i) => ({ tr, i })).filter(({ tr }) => (tr.title + ' ' + tr.artist).toLowerCase().includes(query.toLowerCase()));

  const playTrack = (i: number) => {
    if (i === m.index) return m.toggle();
    m.select(i);
    if (!useMusic.getState().playing) useMusic.getState().play();
  };

  return (
    <div className="flex h-full flex-col max-sm:overflow-auto sm:flex-row">
      {/* Now playing */}
      <div
        className="flex shrink-0 flex-col items-center justify-center gap-4 p-6 text-white sm:w-[340px]"
        style={{ background: `linear-gradient(160deg, ${t.color[1]}, #1c1c1e 85%)` }}
      >
        <Cover i={m.index} size={mobile ? 180 : 220} playing={m.playing} />
        <div className="w-full text-center">
          <div className="truncate text-[18px] font-bold">{t.title}</div>
          <div className="truncate text-[13px] opacity-75">{t.artist}</div>
        </div>
        <div className="w-full">
          <input
            aria-label="Position"
            type="range"
            min={0}
            max={len}
            step={0.5}
            value={pos}
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={() => {
              if (scrub !== null) m.seek(scrub);
              setScrub(null);
            }}
            onKeyUp={() => {
              if (scrub !== null) m.seek(scrub);
              setScrub(null);
            }}
            className="range w-full"
            style={{ background: `linear-gradient(90deg, #fff ${(pos / len) * 100}%, rgba(255,255,255,.25) 0)` }}
          />
          <div className="mt-1 flex justify-between text-[11px] tabular-nums opacity-70">
            <span>{fmt(pos)}</span>
            <span>-{fmt(len - pos)}</span>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <button aria-label="Zufallswiedergabe" className={m.shuffle ? 'text-white' : 'text-white/45'} onClick={m.toggleShuffle}>
            <Shuffle size={18} />
          </button>
          <button aria-label="Vorheriger Titel" className="active:scale-90" onClick={m.prev}>
            <SkipBack size={26} fill="#fff" />
          </button>
          <button aria-label={m.playing ? 'Pause' : 'Wiedergabe'} className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black active:scale-95" onClick={m.toggle}>
            {m.playing ? <Pause size={26} fill="#000" /> : <Play size={26} fill="#000" className="ml-1" />}
          </button>
          <button aria-label="Nächster Titel" className="active:scale-90" onClick={m.next}>
            <SkipForward size={26} fill="#fff" />
          </button>
          <button aria-label={`Wiederholen: ${m.repeat}`} className={m.repeat === 'off' ? 'text-white/45' : 'text-white'} onClick={m.cycleRepeat}>
            {m.repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </button>
        </div>
        <div className="flex w-full items-center gap-2">
          <Volume1 size={15} className="opacity-70" />
          <input
            aria-label="Lautstärke"
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => setSettings({ volume: Number(e.target.value) })}
            className="range flex-1"
            style={{ background: `linear-gradient(90deg, #fff ${volume}%, rgba(255,255,255,.25) 0)` }}
          />
          <Volume2 size={15} className="opacity-70" />
        </div>
        <div className="flex h-8 items-end gap-1">
          {m.levels.concat(m.levels.slice().reverse()).map((l, i) => (
            <div key={i} className="w-1.5 rounded-full bg-white/80" style={{ height: Math.max(3, l * 32), transition: 'height .12s' }} />
          ))}
        </div>
      </div>

      {/* Library */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 p-3">
          <div className="text-[20px] font-bold">Bibliothek</div>
          <div className="relative ml-auto w-[180px]">
            <Search size={13} className="muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input className="input !h-9 pl-7" placeholder="Titel suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <div className="muted px-4 pb-2 text-[11px]">Alle Titel werden live im Browser synthetisiert – keine Audiodateien, keine Downloads.</div>
        <div className="scroll flex-1 px-2 pb-3">
          {list.map(({ tr, i }, n) => {
            const active = i === m.index;
            return (
              <button
                key={tr.title}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${active ? 'bg-[var(--active)]' : 'hover:bg-[var(--hover)]'}`}
                onClick={() => playTrack(i)}
              >
                <span className="muted w-5 text-right text-[12px] tabular-nums">{active && m.playing ? '♪' : n + 1}</span>
                <Cover i={i} size={40} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[13px] font-semibold ${active ? 'text-[var(--accent)]' : ''}`}>{tr.title}</span>
                  <span className="muted block truncate text-[12px]">{tr.artist} · {tr.bpm} BPM</span>
                </span>
                <span className="muted text-[12px] tabular-nums">{fmt(trackLength(tr))}</span>
              </button>
            );
          })}
          {list.length === 0 && <div className="muted mt-8 text-center text-[12px]">Keine Titel gefunden</div>}
        </div>
      </div>
    </div>
  );
}
