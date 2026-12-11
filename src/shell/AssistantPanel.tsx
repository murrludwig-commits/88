import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, Square, Send, X, Volume2, VolumeX, RotateCcw, Check, AlertTriangle, Settings2 } from 'lucide-react';
import { useAssistant, usePrefs, type AssistantPhase } from '../stores/assistant';
import { canListen } from '../os/assistant/voice';
import { openApp } from '../stores/windows';

/** Glowing orb: calm when idle, breathing while listening, swirling while thinking. */
export function AssistantOrb({ phase, size = 44, speaking = false }: { phase: AssistantPhase; size?: number; speaking?: boolean }) {
  const active = phase === 'listening' || phase === 'thinking' || speaking;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden>
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: 'conic-gradient(from 0deg, #5ac8fa, #a259ff, #ff375f, #ff9f0a, #30d158, #5ac8fa)',
          filter: `blur(${size / 7}px)`,
        }}
        animate={{ rotate: 360, scale: phase === 'listening' ? [0.9, 1.12, 0.9] : speaking ? [0.95, 1.05, 0.95] : 0.85, opacity: active ? 0.95 : 0.55 }}
        transition={{
          rotate: { duration: phase === 'thinking' ? 1.6 : 6, repeat: Infinity, ease: 'linear' },
          scale: { duration: phase === 'listening' ? 1.1 : 0.7, repeat: Infinity, ease: 'easeInOut' },
          opacity: { duration: 0.3 },
        }}
      />
      <div className="absolute rounded-full bg-black/55 backdrop-blur-sm" style={{ inset: size * 0.2 }} />
      <motion.div
        className="absolute rounded-full"
        style={{ inset: size * 0.3, background: 'radial-gradient(circle at 35% 30%, #fff, #b7c8ff 45%, #7a5cff)' }}
        animate={phase === 'thinking' ? { scale: [1, 0.75, 1] } : { scale: 1 }}
        transition={{ duration: 0.9, repeat: phase === 'thinking' ? Infinity : 0 }}
      />
    </div>
  );
}

const STATUS: Record<AssistantPhase, string> = {
  idle: 'Frag mich etwas',
  listening: 'Ich höre zu …',
  thinking: 'Denke nach …',
  answering: 'Aurora',
  error: 'Hoppla',
};

export function AssistantPanel() {
  const a = useAssistant();
  const prefs = usePrefs();
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const micAvailable = canListen();

  useEffect(() => {
    answerRef.current?.scrollTo({ top: answerRef.current.scrollHeight });
  }, [a.answer]);

  const submit = () => {
    if (!draft.trim()) return;
    a.send(draft);
    setDraft('');
    inputRef.current?.blur();
  };

  const busy = a.phase === 'thinking' || a.phase === 'listening';
  const noBackend = a.backend === 'none';

  return (
    <div className="flex flex-col gap-3 p-4 text-white" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} data-testid="assistant-panel">
      <div className="flex items-center gap-3">
        <AssistantOrb phase={a.phase} speaking={a.speaking} />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{STATUS[a.phase]}</div>
          {a.heard && <div className="line-clamp-2 text-[13px] text-white/65">„{a.heard}“</div>}
          {!a.heard && a.phase === 'idle' && !noBackend && (
            <div className="text-[12px] text-white/55">{micAvailable ? 'Tippe aufs Mikrofon oder schreib.' : 'Schreib deine Frage.'}</div>
          )}
        </div>
        <button
          aria-label={prefs.speakReplies ? 'Sprachausgabe aus' : 'Sprachausgabe an'}
          className="flex size-10 items-center justify-center rounded-full bg-white/10 active:bg-white/25"
          onClick={() => {
            if (prefs.speakReplies) useAssistant.getState().cancel();
            prefs.set({ speakReplies: !prefs.speakReplies });
          }}
        >
          {prefs.speakReplies ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
        <button aria-label="Assistent schließen" className="flex size-10 items-center justify-center rounded-full bg-white/10 active:bg-white/25" onClick={() => a.hide()}>
          <X size={17} />
        </button>
      </div>

      {noBackend && (
        <div className="rounded-2xl bg-white/10 p-3 text-[13px] leading-snug text-white/85">
          Für Antworten braucht Aurora Zugang zu Claude. In Claude geöffnet passiert das automatisch über dein Konto. Selbst gehostet trägst du in den Einstellungen deinen eigenen API-Schlüssel ein.
          <button className="mt-2 flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold active:bg-white/25" onClick={() => (openApp('settings', { pane: 'assistant' }), a.hide())}>
            <Settings2 size={14} /> KI-Einstellungen öffnen
          </button>
        </div>
      )}

      {a.chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {a.chips.map((c, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium ${c.ok ? 'bg-[#30d158]/20 text-[#7dffa0]' : 'bg-[#ff453a]/20 text-[#ff9b94]'}`}
            >
              {c.ok ? <Check size={12} /> : <AlertTriangle size={12} />} {c.label}
            </motion.span>
          ))}
        </div>
      )}

      {(a.answer || a.error) && (
        <div ref={answerRef} className="max-h-[38vh] overflow-y-auto whitespace-pre-wrap text-[15px] leading-relaxed" data-testid="assistant-answer" aria-live="polite">
          {a.answer}
          {a.error && <div className="mt-1 text-[13px] text-[#ffb4ae]">{a.error}</div>}
        </div>
      )}

      <div className="flex items-center gap-2">
        {micAvailable && (
          <button
            aria-label={a.phase === 'listening' ? 'Zuhören beenden' : 'Sprechen'}
            className={`flex size-12 shrink-0 items-center justify-center rounded-full transition ${a.phase === 'listening' ? 'bg-[#ff375f]' : 'bg-[var(--accent)]'} active:scale-95`}
            onClick={() => (a.phase === 'listening' ? a.stopListening() : a.startListening())}
          >
            {a.phase === 'listening' ? <Square size={18} fill="#fff" /> : <Mic size={21} />}
          </button>
        )}
        <form
          className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-white/12 pl-4 pr-1.5"
          onSubmit={(e) => (e.preventDefault(), submit())}
        >
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Frag Aurora …"
            aria-label="Frage an Aurora"
            enterKeyHint="send"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-white/40"
            onKeyDown={(e) => e.stopPropagation()}
          />
          {busy && a.phase === 'thinking' ? (
            <button type="button" aria-label="Abbrechen" className="flex size-9 items-center justify-center rounded-full bg-white/15" onClick={() => a.cancel()}>
              <Square size={14} fill="#fff" />
            </button>
          ) : (
            <button type="submit" aria-label="Senden" disabled={!draft.trim()} className="flex size-9 items-center justify-center rounded-full bg-white/15 disabled:opacity-40">
              <Send size={15} />
            </button>
          )}
        </form>
        {a.turns.length > 0 && (
          <button aria-label="Neues Gespräch" title="Neues Gespräch" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10 active:bg-white/25" onClick={() => a.clear()}>
            <RotateCcw size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
