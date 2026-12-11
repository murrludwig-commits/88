import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Play, Pause, Trash2, Pencil } from 'lucide-react';
import { kvGet as get, kvSet as set } from '../../os/accounts';
import type { WindowProps } from '../../os/types';
import { uid } from '../../os/utils';
import { dialogs } from '../../stores/ui';

interface Memo {
  id: string;
  name: string;
  created: number;
  duration: number;
  type: string;
}
const LIST_KEY = 'aurora.memos';
const blobKey = (id: string) => `aurora.memo.${id}`;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function Memos(_: WindowProps) {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(40).fill(0));
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState('');
  const rec = useRef<{ mr: MediaRecorder; stream: MediaStream; ctx: AudioContext; chunks: Blob[]; start: number; raf: number } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    void get<Memo[]>(LIST_KEY).then((m) => setMemos(m ?? []));
    return () => {
      stop(true);
      audio.current?.pause();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveList = (m: Memo[]) => (setMemos(m), void set(LIST_KEY, m));

  const start = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setError('Aufnehmen wird hier nicht unterstützt.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const r = { mr, stream, ctx, chunks, start: Date.now(), raf: 0 };
      const tick = () => {
        an.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        setLevels((l) => [...l.slice(1), peak / 128]);
        setElapsed((Date.now() - r.start) / 1000);
        r.raf = requestAnimationFrame(tick);
      };
      mr.start(250);
      rec.current = r;
      setRecording(true);
      tick();
    } catch (e) {
      setError((e as Error).name === 'NotAllowedError' ? 'Mikrofon nicht erlaubt – in Safari unter „aA → Website-Einstellungen“ erlauben.' : 'Kein Mikrofon verfügbar (in der claude.ai-Vorschau gesperrt).');
    }
  };

  const stop = (discard = false) => {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    cancelAnimationFrame(r.raf);
    r.mr.onstop = async () => {
      r.stream.getTracks().forEach((t) => t.stop());
      void r.ctx.close();
      if (discard || !r.chunks.length) return;
      const blob = new Blob(r.chunks, { type: r.mr.mimeType || 'audio/mp4' });
      const m: Memo = { id: uid('m'), name: `Aufnahme ${new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`, created: Date.now(), duration: (Date.now() - r.start) / 1000, type: blob.type };
      await set(blobKey(m.id), blob);
      setMemos((list) => {
        const next = [m, ...list];
        void set(LIST_KEY, next);
        return next;
      });
    };
    r.mr.stop();
    setRecording(false);
    setLevels(Array(40).fill(0));
  };

  const play = async (m: Memo) => {
    if (playing === m.id) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    audio.current?.pause();
    const blob = await get<Blob>(blobKey(m.id));
    if (!blob) return setError('Aufnahme nicht gefunden.');
    const a = new Audio(URL.createObjectURL(blob));
    a.onended = () => setPlaying(null);
    audio.current = a;
    setPlaying(m.id);
    await a.play().catch(() => setPlaying(null));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="scroll flex-1">
        {memos.map((m) => (
          <div key={m.id} className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
            <button className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white" aria-label={playing === m.id ? 'Pause' : 'Abspielen'} onClick={() => void play(m)}>
              {playing === m.id ? <Pause size={16} fill="#fff" /> : <Play size={16} fill="#fff" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium">{m.name}</div>
              <div className="muted text-[12px]">
                {new Date(m.created).toLocaleDateString('de-DE')} · {fmt(m.duration)}
              </div>
            </div>
            <button
              className="icon-btn"
              aria-label="Umbenennen"
              onClick={async () => {
                const n = await dialogs.prompt('Aufnahme umbenennen', { defaultValue: m.name });
                if (n?.trim()) saveList(memos.map((x) => (x.id === m.id ? { ...x, name: n.trim() } : x)));
              }}
            >
              <Pencil size={15} />
            </button>
            <button
              className="icon-btn"
              aria-label="Löschen"
              onClick={async () => {
                if (!(await dialogs.confirm(`„${m.name}“ löschen?`, { confirmLabel: 'Löschen', danger: true }))) return;
                await set(blobKey(m.id), undefined);
                saveList(memos.filter((x) => x.id !== m.id));
              }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {!memos.length && !recording && <div className="muted p-10 text-center text-[14px]">Noch keine Aufnahmen. Tippe auf den roten Knopf.</div>}
      </div>
      <div className="flex flex-col items-center gap-3 border-t border-[var(--border)] bg-[var(--input-bg)]/40 px-4 py-4">
        {recording && (
          <>
            <div className="flex h-12 w-full max-w-[420px] items-center gap-[3px]" aria-hidden>
              {levels.map((l, i) => (
                <span key={i} className="flex-1 rounded-full bg-[#ff3b30]" style={{ height: `${Math.max(6, l * 100)}%` }} />
              ))}
            </div>
            <div className="text-[22px] font-light tabular-nums">{fmt(elapsed)}</div>
          </>
        )}
        {error && <div className="text-center text-[12px] text-[#ff453a]">{error}</div>}
        <button
          aria-label={recording ? 'Aufnahme beenden' : 'Aufnahme starten'}
          className="flex size-16 items-center justify-center rounded-full border-4 border-[var(--border-strong)]"
          onClick={() => (recording ? stop() : void start())}
        >
          {recording ? <Square size={22} fill="#ff3b30" color="#ff3b30" /> : <span className="size-11 rounded-full bg-[#ff3b30]" />}
        </button>
        {!recording && (
          <div className="muted flex items-center gap-1 text-[11px]">
            <Mic size={11} /> Aufnahmen bleiben auf diesem Gerät
          </div>
        )}
      </div>
    </div>
  );
}
