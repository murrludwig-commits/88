import { motion } from 'framer-motion';
import { Play, Pause, RotateCcw, SkipForward } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useNow } from '../../os/hooks';
import { usePomodoro, finishPhase, applyFocus, pomodoroLeft as left, POMO_LABEL as LABEL, POMO_COLOR as COLOR, type Phase } from '../../stores/pomodoro';

export default function Pomodoro(_: WindowProps) {
  const st = usePomodoro();
  useNow(250);
  const ms = left(st);
  const total = st.lengths[st.phase] * 60_000;
  const running = !!st.endAt;
  const doneToday = st.day === new Date().toDateString() ? st.done : 0;


  const start = () => {
    st.set({ endAt: Date.now() + ms });
    if (st.phase === 'work') applyFocus(true);
  };
  const pause = () => st.set({ endAt: null, remaining: ms });
  const reset = () => (st.set({ endAt: null, remaining: total }), st.phase === 'work' && applyFocus(false));

  const r = 120;
  const c = 2 * Math.PI * r;
  const mm = Math.floor(ms / 60000);
  const ss = Math.floor((ms % 60000) / 1000);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-4">
      <div className="segmented">
        {(['work', 'short', 'long'] as Phase[]).map((p) => (
          <button key={p} className={st.phase === p ? 'on' : ''} onClick={() => !running && st.set({ phase: p, remaining: st.lengths[p] * 60_000 })}>
            {LABEL[p]}
          </button>
        ))}
      </div>
      <div className="relative" style={{ width: 280, height: 280 }}>
        <svg width="280" height="280" viewBox="0 0 280 280" className="-rotate-90">
          <circle cx="140" cy="140" r={r} fill="none" stroke="var(--input-bg)" strokeWidth="14" />
          <motion.circle cx="140" cy="140" r={r} fill="none" stroke={COLOR[st.phase]} strokeWidth="14" strokeLinecap="round" strokeDasharray={c} animate={{ strokeDashoffset: c * (1 - ms / total) }} transition={{ duration: 0.25, ease: 'linear' }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-[60px] font-thin tabular-nums" data-testid="pomodoro-time">
            {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
          </div>
          <div className="text-[14px] font-medium" style={{ color: COLOR[st.phase] }}>
            {LABEL[st.phase]}
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        <button className="icon-btn !size-12" aria-label="Zurücksetzen" onClick={reset}>
          <RotateCcw size={20} />
        </button>
        <button className="flex size-16 items-center justify-center rounded-full text-white shadow-lg" style={{ background: COLOR[st.phase] }} aria-label={running ? 'Pause' : 'Start'} onClick={running ? pause : start}>
          {running ? <Pause size={26} fill="#fff" /> : <Play size={26} fill="#fff" />}
        </button>
        <button className="icon-btn !size-12" aria-label="Phase überspringen" onClick={finishPhase}>
          <SkipForward size={20} />
        </button>
      </div>
      <div className="flex items-center gap-1.5" aria-label={`${doneToday} Runden heute`}>
        {Array.from({ length: Math.max(4, doneToday) }).map((_, i) => (
          <span key={i} className="text-[18px]" style={{ opacity: i < doneToday ? 1 : 0.2 }}>
            🍅
          </span>
        ))}
      </div>
      <div className="flex items-center gap-2 text-[12px]">
        {(['work', 'short', 'long'] as Phase[]).map((p) => (
          <label key={p} className="muted flex items-center gap-1">
            {LABEL[p]}
            <input
              className="input !h-8 w-14 text-center"
              type="number"
              min={1}
              max={120}
              value={st.lengths[p]}
              onChange={(e) => {
                const v = Math.min(120, Math.max(1, Number(e.target.value) || 1));
                st.set({ lengths: { ...st.lengths, [p]: v }, ...(st.phase === p && !running ? { remaining: v * 60_000 } : {}) });
              }}
            />
          </label>
        ))}
      </div>
      <div className="muted text-center text-[11px]">Während einer Fokus-Runde ist der Fokusmodus „Arbeit“ aktiv.</div>
    </div>
  );
}
