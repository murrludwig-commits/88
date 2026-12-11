import { userLocalStorage } from '../os/accounts';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ask, detectBackend, AssistantError, type Backend, type Turn } from '../os/assistant/brain';
import { listen, speak, stopSpeaking, prepareVoice, type Listener } from '../os/assistant/voice';
import { bus } from '../os/events';

export type AssistantPhase = 'idle' | 'listening' | 'thinking' | 'answering' | 'error';
export interface ToolChip {
  label: string;
  ok: boolean;
}

interface AssistantPrefs {
  speakReplies: boolean;
  rate: number;
  thorough: boolean;
  webSearch: boolean;
}
export const usePrefs = create<AssistantPrefs & { set: (p: Partial<AssistantPrefs>) => void }>()(
  persist((set) => ({ speakReplies: true, rate: 1, thorough: false, webSearch: true, set: (p) => set(p) }), {
    name: 'aurora.assistant',
    storage: createJSONStorage(() => userLocalStorage),
    partialize: ({ speakReplies, rate, thorough, webSearch }) => ({ speakReplies, rate, thorough, webSearch }),
  }),
);

interface AssistantState {
  open: boolean;
  phase: AssistantPhase;
  backend: Backend | null;
  /** live transcript while listening, or the question being answered */
  heard: string;
  answer: string;
  chips: ToolChip[];
  error: string | null;
  speaking: boolean;
  turns: Turn[];
  show: () => void;
  hide: () => void;
  startListening: () => void;
  stopListening: () => void;
  send: (text: string) => void;
  cancel: () => void;
  clear: () => void;
  refreshBackend: () => Promise<Backend>;
}

let ctl: AbortController | null = null;
let listener: Listener | null = null;
let heardFinal = '';

export const useAssistant = create<AssistantState>()((set, get) => ({
  open: false,
  phase: 'idle',
  backend: null,
  heard: '',
  answer: '',
  chips: [],
  error: null,
  speaking: false,
  turns: [],

  refreshBackend: async () => {
    const b = await detectBackend();
    set({ backend: b });
    return b;
  },

  show: () => {
    prepareVoice();
    set({ open: true });
    if (get().backend === null) void get().refreshBackend();
  },

  hide: () => {
    get().cancel();
    set({ open: false, phase: 'idle', heard: '', error: null });
  },

  startListening: () => {
    get().cancel();
    heardFinal = '';
    set({ open: true, phase: 'listening', heard: '', answer: '', chips: [], error: null });
    listener = listen({
      onPartial: (text) => set({ heard: text }),
      onFinal: (text) => {
        heardFinal = text;
        set({ heard: text });
      },
      onEnd: (err) => {
        listener = null;
        if (get().phase !== 'listening') return;
        const text = (heardFinal || get().heard).trim();
        if (text) get().send(text);
        else set({ phase: err ? 'error' : 'idle', error: err ?? null });
      },
    });
    if (!listener) set({ phase: 'idle', error: 'Spracheingabe ist hier nicht verfügbar – tippe deine Frage.' });
  },

  stopListening: () => listener?.stop(),

  send: (raw) => {
    const text = raw.trim().slice(0, 2000);
    if (!text) return;
    listener?.stop();
    listener = null;
    ctl?.abort();
    stopSpeaking();
    const c = new AbortController();
    ctl = c;
    const turns: Turn[] = [...get().turns, { role: 'user', content: text }];
    set({ open: true, phase: 'thinking', heard: text, answer: '', chips: [], error: null, turns, speaking: false });
    void (async () => {
      const backend = get().backend ?? (await get().refreshBackend());
      const prefs = usePrefs.getState();
      try {
        const answer = await ask(backend, turns, {
          signal: c.signal,
          thorough: prefs.thorough,
          webSearch: prefs.webSearch,
          onText: (t) => {
            if (ctl === c) set({ phase: 'answering', answer: t });
          },
          onTool: (label, ok) => {
            if (ctl === c) set((s) => ({ chips: [...s.chips, { label, ok }] }));
          },
        });
        if (ctl !== c) return;
        set((s) => ({ phase: 'answering', answer, turns: [...s.turns, { role: 'assistant' as const, content: answer }].slice(-12) }));
        bus.emit('assistant:answer', { question: text });
        if (prefs.speakReplies && get().open) {
          set({ speaking: true });
          await speak(answer, prefs.rate);
          if (ctl === c) set({ speaking: false });
        }
      } catch (e) {
        if (ctl !== c) return;
        const err = e instanceof AssistantError ? e : new AssistantError('upstream_error', 'Etwas ist schiefgelaufen.');
        if (err.code === 'cancelled') {
          set({ phase: 'idle' });
          return;
        }
        // drop the unanswered question so the next try starts clean
        set((s) => ({ phase: 'error', error: err.message, answer: err.partial ?? '', turns: s.turns.slice(0, -1) }));
      } finally {
        if (ctl === c) ctl = null;
      }
    })();
  },

  cancel: () => {
    listener?.stop();
    listener = null;
    ctl?.abort();
    ctl = null;
    stopSpeaking();
    const p = get().phase;
    set({ speaking: false, phase: p === 'thinking' || p === 'listening' ? 'idle' : p });
  },

  clear: () => {
    get().cancel();
    set({ turns: [], answer: '', heard: '', chips: [], error: null, phase: 'idle' });
  },
}));
