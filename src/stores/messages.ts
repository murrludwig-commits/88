/**
 * Nachrichten: local conversations.
 * - Chats with contacts are stored on this device only. Aurora OS cannot send real messages;
 *   a message can be handed over to the iPad's own Messages / Mail app (sms: / mailto: links).
 * - The "Aurora" chat is a real conversation with the assistant (same brain as in the island).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { idbStorage } from '../os/storage';
import { uid } from '../os/utils';
import { ask, detectBackend, AssistantError, type Turn } from '../os/assistant/brain';
import { usePrefs } from './assistant';
import { notify } from './notifications';

export const AURORA_THREAD = 'aurora';

export interface ChatMessage {
  id: string;
  from: 'me' | 'them';
  text: string;
  at: number;
  /** me → contact: local only, or handed to the real Messages/Mail app */
  handedOff?: 'sms' | 'mail';
  error?: boolean;
  chips?: string[];
}
export interface Thread {
  id: string; // contact id or AURORA_THREAD
  messages: ChatMessage[];
  unread: number;
  updated: number;
}

interface MessagesState {
  threads: Record<string, Thread>;
  typing: Record<string, boolean>;
  /** thread shown in the Messages window (drop target for files) */
  active: string | null;
  setActive: (id: string | null) => void;
  ensure: (id: string) => void;
  post: (threadId: string, m: Omit<ChatMessage, 'id' | 'at'>) => string;
  markHandedOff: (threadId: string, msgId: string, how: 'sms' | 'mail') => void;
  markRead: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  deleteMessage: (threadId: string, msgId: string) => void;
  askAurora: (text: string) => Promise<void>;
}

const now = Date.now();
let auroraCtl: AbortController | null = null;

export const useMessages = create<MessagesState>()(
  persist(
    (set, get) => ({
      threads: {
        [AURORA_THREAD]: {
          id: AURORA_THREAD,
          unread: 1,
          updated: now,
          messages: [{ id: uid('m'), from: 'them', at: now, text: 'Hallo! Ich bin Aurora. Schreib mir hier, was du wissen oder erledigen möchtest – genau wie in der Dynamic Island, nur leise.' }],
        },
      },
      typing: {},
      active: null,
      setActive: (active) => set({ active }),
      ensure: (id) => {
        if (get().threads[id]) return;
        set((s) => ({ threads: { ...s.threads, [id]: { id, messages: [], unread: 0, updated: Date.now() } } }));
      },
      post: (threadId, m) => {
        get().ensure(threadId);
        const msg: ChatMessage = { ...m, id: uid('m'), at: Date.now() };
        set((s) => {
          const t = s.threads[threadId];
          return { threads: { ...s.threads, [threadId]: { ...t, messages: [...t.messages, msg].slice(-300), updated: msg.at, unread: m.from === 'them' ? t.unread + 1 : t.unread } } };
        });
        return msg.id;
      },
      markHandedOff: (threadId, msgId, how) =>
        set((s) => {
          const t = s.threads[threadId];
          if (!t) return s;
          return { threads: { ...s.threads, [threadId]: { ...t, messages: t.messages.map((m) => (m.id === msgId ? { ...m, handedOff: how } : m)) } } };
        }),
      markRead: (threadId) =>
        set((s) => (s.threads[threadId]?.unread ? { threads: { ...s.threads, [threadId]: { ...s.threads[threadId], unread: 0 } } } : s)),
      deleteThread: (threadId) =>
        set((s) => {
          const threads = { ...s.threads };
          delete threads[threadId];
          return { threads };
        }),
      deleteMessage: (threadId, msgId) =>
        set((s) => {
          const t = s.threads[threadId];
          if (!t) return s;
          return { threads: { ...s.threads, [threadId]: { ...t, messages: t.messages.filter((m) => m.id !== msgId) } } };
        }),
      askAurora: async (text) => {
        const st = get();
        st.post(AURORA_THREAD, { from: 'me', text });
        auroraCtl?.abort();
        const c = new AbortController();
        auroraCtl = c;
        set((s) => ({ typing: { ...s.typing, [AURORA_THREAD]: true } }));
        const turns: Turn[] = get()
          .threads[AURORA_THREAD].messages.filter((m) => !m.error)
          .slice(-9)
          .map((m) => ({ role: m.from === 'me' ? 'user' : 'assistant', content: m.text }));
        const chips: string[] = [];
        try {
          const backend = await detectBackend();
          const prefs = usePrefs.getState();
          const answer = await ask(backend, turns, {
            signal: c.signal,
            thorough: prefs.thorough,
            webSearch: prefs.webSearch,
            onText: () => {},
            onTool: (label, ok) => ok && chips.push(label),
          });
          get().post(AURORA_THREAD, { from: 'them', text: answer, chips: chips.length ? chips : undefined });
        } catch (e) {
          if (c.signal.aborted) return;
          const msg = e instanceof AssistantError ? e.message : 'Etwas ist schiefgelaufen.';
          get().post(AURORA_THREAD, { from: 'them', text: msg, error: true });
        } finally {
          if (auroraCtl === c) auroraCtl = null;
          set((s) => ({ typing: { ...s.typing, [AURORA_THREAD]: false } }));
        }
        if (typeof document !== 'undefined' && document.hidden) notify({ title: 'Aurora', body: 'Neue Antwort in Nachrichten', appId: 'messages' });
      },
    }),
    {
      name: 'aurora.messages',
      storage: idbStorage,
      version: 1,
      partialize: ({ threads }) => ({ threads }) as unknown as MessagesState,
    },
  ),
);

/** sms: / mailto: links hand a message to the iPad's own apps (nothing is sent by Aurora OS). */
export const smsLink = (phone: string, text: string) => `sms:${phone.replace(/[^\d+]/g, '')}&body=${encodeURIComponent(text)}`;
export const mailLink = (email: string, text: string) => `mailto:${email}?body=${encodeURIComponent(text)}`;
