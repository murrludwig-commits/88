import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, SquarePen, ArrowUp, ChevronLeft, Info, Check } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useMessages, AURORA_THREAD, smsLink, mailLink, type Thread, type ChatMessage } from '../../stores/messages';
import { useContacts, fullName, type Contact } from '../../stores/contacts';
import { useSplitView } from '../../os/hooks';
import { useUI } from '../../stores/ui';
import { openApp } from '../../stores/windows';
import { Avatar } from '../contacts/Contacts';
import { AssistantOrb } from '../../shell/AssistantPanel';
import { relativeTime } from '../../os/utils';

function ThreadAvatar({ id, contact, size = 40 }: { id: string; contact?: Contact; size?: number }) {
  if (id === AURORA_THREAD) return <AssistantOrb phase="idle" size={size} />;
  if (contact) return <Avatar c={contact} size={size} />;
  return <span className="flex shrink-0 items-center justify-center rounded-full bg-[#8e8e93] text-white" style={{ width: size, height: size }}>?</span>;
}

const timeLabel = (at: number) => {
  const d = new Date(at);
  return new Date().toDateString() === d.toDateString() ? d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
};

export default function Messages({ params }: WindowProps) {
  const st = useMessages();
  const contacts = useContacts((c) => c.contacts);
  const mobile = useSplitView();
  const [sel, setSel] = useState<string | null>((params?.contactId as string) ?? (mobile ? null : AURORA_THREAD));
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState(false);
  const openMenu = useUI((u) => u.openContextMenu);

  useEffect(() => {
    if (typeof params?.contactId === 'string') {
      st.ensure(params.contactId);
      setSel(params.contactId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    useMessages.getState().setActive(sel);
    return () => useMessages.getState().setActive(null);
  }, [sel]);

  useEffect(() => {
    if (sel) st.markRead(sel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, sel && st.threads[sel]?.messages.length]);

  const byId = useMemo(() => Object.fromEntries(contacts.map((c) => [c.id, c])), [contacts]);
  const nameOf = (id: string) => (id === AURORA_THREAD ? 'Aurora' : byId[id] ? fullName(byId[id]) : 'Gelöschter Kontakt');
  const threads = useMemo(
    () =>
      Object.values(st.threads)
        .filter((t) => t.messages.length || t.id === sel)
        .filter((t) => !q || nameOf(t.id).toLowerCase().includes(q.toLowerCase()) || t.messages.some((m) => m.text.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => (a.id === AURORA_THREAD ? -1 : b.id === AURORA_THREAD ? 1 : b.updated - a.updated)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [st.threads, q, sel, byId],
  );

  const listPane = (
    <div className={`sidebar flex shrink-0 flex-col ${mobile ? 'w-full' : 'w-[290px]'}`}>
      <div className="flex items-center gap-2 p-2">
        <div className="relative flex-1">
          <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-8" placeholder="Suchen" aria-label="Nachrichten suchen" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="icon-btn" aria-label="Neue Nachricht" onClick={() => setPicking(!picking)}>
          <SquarePen size={17} />
        </button>
      </div>
      {picking && (
        <div className="card mx-2 mb-2 max-h-60 overflow-y-auto">
          <div className="muted px-3 pt-2 text-[11px] font-semibold">An:</div>
          {contacts.map((c) => (
            <button key={c.id} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)]" onClick={() => (st.ensure(c.id), setSel(c.id), setPicking(false))}>
              <Avatar c={c} size={26} /> {fullName(c)}
            </button>
          ))}
        </div>
      )}
      <div className="scroll flex-1 px-2 pb-2">
        {threads.map((t) => {
          const last = t.messages[t.messages.length - 1];
          return (
            <button
              key={t.id}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left ${sel === t.id && !mobile ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--hover)]'}`}
              onClick={() => setSel(t.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                openMenu(e.clientX, e.clientY, [{ label: 'Unterhaltung löschen', danger: true, onClick: () => (st.deleteThread(t.id), sel === t.id && setSel(null)) }]);
              }}
            >
              <ThreadAvatar id={t.id} contact={byId[t.id]} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[14px] font-semibold">{nameOf(t.id)}</span>
                  {last && <span className="shrink-0 text-[11px] opacity-60">{timeLabel(last.at)}</span>}
                </span>
                <span className="line-clamp-2 text-[12px] opacity-70">{last ? (last.from === 'me' ? 'Du: ' : '') + last.text : 'Neue Unterhaltung'}</span>
              </span>
              {t.unread > 0 && <span className="size-2.5 shrink-0 rounded-full bg-[var(--accent)]" aria-label="Ungelesen" />}
            </button>
          );
        })}
      </div>
    </div>
  );

  const chat = sel ? <ChatPane key={sel} thread={st.threads[sel] ?? { id: sel, messages: [], unread: 0, updated: 0 }} contact={byId[sel]} name={nameOf(sel)} onBack={() => setSel(null)} mobile={mobile} /> : (
    <div className="muted flex flex-1 items-center justify-center text-[14px]">Wähle eine Unterhaltung</div>
  );

  return <div className="flex h-full">{mobile ? (sel ? chat : listPane) : (<>{listPane}{chat}</>)}</div>;
}

function ChatPane({ thread, contact, name, onBack, mobile }: { thread: Thread; contact?: Contact; name: string; onBack: () => void; mobile: boolean }) {
  const st = useMessages();
  const typing = st.typing[thread.id];
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const isAurora = thread.id === AURORA_THREAD;
  const openMenu = useUI((u) => u.openContextMenu);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages.length, typing]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    if (isAurora) void st.askAurora(text);
    else st.post(thread.id, { from: 'me', text });
  };

  const handOff = (m: ChatMessage, how: 'sms' | 'mail') => {
    if (!contact) return;
    st.markHandedOff(thread.id, m.id, how);
    location.href = how === 'sms' ? smsLink(contact.phone, m.text) : mailLink(contact.email, m.text);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2">
        {mobile && (
          <button className="icon-btn" aria-label="Zurück" onClick={onBack}>
            <ChevronLeft size={18} />
          </button>
        )}
        <ThreadAvatar id={thread.id} contact={contact} size={32} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{name}</div>
          <div className="muted truncate text-[11px]">{isAurora ? (typing ? 'schreibt …' : 'KI-Assistentin') : 'Nur lokal – Senden per SMS/Mail übergibt an das iPad'}</div>
        </div>
        {contact && (
          <button className="icon-btn" aria-label="Kontakt anzeigen" onClick={() => openApp('contacts', { contactId: contact.id })}>
            <Info size={17} />
          </button>
        )}
      </div>
      <div className="scroll flex flex-1 flex-col gap-1.5 px-4 py-3">
        {thread.messages.map((m, i) => {
          const mine = m.from === 'me';
          const prev = thread.messages[i - 1];
          return (
            <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              {(!prev || m.at - prev.at > 30 * 60_000) && <div className="muted my-2 self-center text-[11px]">{relativeTime(m.at)}</div>}
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`max-w-[78%] whitespace-pre-wrap rounded-[20px] px-3.5 py-2 text-[15px] leading-snug ${mine ? 'bg-[var(--accent)] text-white' : m.error ? 'bg-[#ff453a]/15 text-[#ff453a]' : 'bg-[var(--input-bg)]'}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenu(e.clientX, e.clientY, [
                    { label: 'Kopieren', onClick: () => void navigator.clipboard?.writeText(m.text).catch(() => {}) },
                    ...(mine && contact?.phone ? [{ label: 'Per SMS/iMessage senden', onClick: () => handOff(m, 'sms') }] : []),
                    ...(mine && contact?.email ? [{ label: 'Per E-Mail senden', onClick: () => handOff(m, 'mail') }] : []),
                    { separator: true },
                    { label: 'Löschen', danger: true, onClick: () => st.deleteMessage(thread.id, m.id) },
                  ]);
                }}
              >
                {m.text}
              </motion.div>
              {m.chips && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {m.chips.map((c) => (
                    <span key={c} className="flex items-center gap-1 rounded-full bg-[#30d158]/15 px-2 py-0.5 text-[11px] text-[#248a3d] dark:text-[#7dffa0]">
                      <Check size={10} /> {c}
                    </span>
                  ))}
                </div>
              )}
              {mine && !isAurora && (
                <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                  {m.handedOff ? (
                    <span className="muted">An {m.handedOff === 'sms' ? 'Nachrichten' : 'Mail'} übergeben</span>
                  ) : (
                    <>
                      <span className="muted">Lokal gespeichert</span>
                      {contact?.phone && (
                        <button className="font-semibold text-[var(--accent)]" onClick={() => handOff(m, 'sms')}>
                          Per SMS senden
                        </button>
                      )}
                      {contact?.email && (
                        <button className="font-semibold text-[var(--accent)]" onClick={() => handOff(m, 'mail')}>
                          Per Mail
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {typing && (
          <div className="flex items-center gap-1 self-start rounded-[20px] bg-[var(--input-bg)] px-4 py-3" aria-label="Aurora schreibt">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="size-2 rounded-full bg-[var(--text)] opacity-40" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form className="flex items-end gap-2 border-t border-[var(--border)] p-2.5" onSubmit={(e) => (e.preventDefault(), send())}>
        <textarea
          rows={1}
          className="input max-h-32 min-h-[40px] flex-1 resize-none !rounded-[20px] py-2.5"
          placeholder={isAurora ? 'Frag Aurora …' : `Nachricht an ${name}`}
          aria-label="Nachricht"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), send());
          }}
        />
        <button type="submit" aria-label="Senden" disabled={!draft.trim()} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white disabled:opacity-40">
          <ArrowUp size={19} />
        </button>
      </form>
    </div>
  );
}
