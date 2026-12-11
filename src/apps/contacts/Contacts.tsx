import { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Star, MessageCircle, Phone, Mail, MapPin, Cake, Trash2, ChevronLeft, Pencil } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useContacts, fullName, initials, sortKey, sectionOf, CONTACT_COLORS, type Contact } from '../../stores/contacts';
import { useSplitView } from '../../os/hooks';
import { dialogs, useUI } from '../../stores/ui';
import { openApp } from '../../stores/windows';

export function Avatar({ c, size = 40 }: { c: Contact; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(180deg, ${c.color}cc, ${c.color})` }}
      aria-hidden
    >
      {initials(c)}
    </span>
  );
}

const FIELDS: [keyof Contact, string, string][] = [
  ['first', 'Vorname', 'text'],
  ['last', 'Nachname', 'text'],
  ['company', 'Firma', 'text'],
  ['phone', 'Telefon', 'tel'],
  ['email', 'E-Mail', 'email'],
  ['birthday', 'Geburtstag', 'date'],
  ['address', 'Adresse', 'text'],
];

export default function Contacts({ params }: WindowProps) {
  const st = useContacts();
  const mobile = useSplitView();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>((params?.contactId as string) ?? null);
  const [editing, setEditing] = useState(false);
  const openMenu = useUI((u) => u.openContextMenu);

  useEffect(() => {
    if (params?.contactId) setSel(params.contactId as string);
    if (params?.new) {
      setSel(st.add());
      setEditing(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('de');
    return [...st.contacts]
      .filter((c) => !s || [fullName(c), c.company, c.phone, c.email, c.address].join(' ').toLocaleLowerCase('de').includes(s))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b), 'de'));
  }, [st.contacts, q]);
  const favorites = list.filter((c) => c.favorite);
  const sections = useMemo(() => {
    const m = new Map<string, Contact[]>();
    list.forEach((c) => m.set(sectionOf(c), [...(m.get(sectionOf(c)) ?? []), c]));
    return [...m.entries()];
  }, [list]);

  const current = st.contacts.find((c) => c.id === sel);

  const create = () => {
    const id = st.add();
    setSel(id);
    setEditing(true);
  };
  const remove = async (c: Contact) => {
    if (await dialogs.confirm(`„${fullName(c)}“ löschen?`, { confirmLabel: 'Löschen', danger: true })) {
      st.remove(c.id);
      setSel(null);
      setEditing(false);
    }
  };

  const row = (c: Contact) => (
    <button
      key={c.id}
      className={`sidebar-item !h-auto !py-1.5 ${sel === c.id && !mobile ? 'selected-accent' : ''}`}
      onClick={() => (setSel(c.id), setEditing(false))}
      onContextMenu={(e) => {
        e.preventDefault();
        openMenu(e.clientX, e.clientY, [
          { label: 'Nachricht senden', onClick: () => openApp('messages', { contactId: c.id }) },
          { label: c.favorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten', onClick: () => st.update(c.id, { favorite: !c.favorite }) },
          { separator: true },
          { label: 'Löschen …', danger: true, onClick: () => void remove(c) },
        ]);
      }}
    >
      <Avatar c={c} size={30} />
      <span className="min-w-0 truncate">
        {c.first && <span>{c.first} </span>}
        <b>{c.last || (!c.first ? fullName(c) : '')}</b>
      </span>
    </button>
  );

  const listPane = (
    <div className={`sidebar flex shrink-0 flex-col ${mobile ? 'w-full' : 'w-[270px]'}`}>
      <div className="flex items-center gap-2 p-2">
        <div className="relative flex-1">
          <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-8" placeholder="Suchen" aria-label="Kontakte suchen" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="icon-btn" aria-label="Neuer Kontakt" onClick={create}>
          <Plus size={18} />
        </button>
      </div>
      <div className="scroll flex-1 px-2 pb-2">
        {favorites.length > 0 && !q && (
          <>
            <div className="sidebar-title">Favoriten</div>
            <div className="mb-2 flex flex-wrap gap-3 px-1">
              {favorites.map((c) => (
                <button key={c.id} className="flex w-14 flex-col items-center gap-1 text-[11px]" onClick={() => (setSel(c.id), setEditing(false))}>
                  <Avatar c={c} size={46} />
                  <span className="w-full truncate text-center">{c.first || fullName(c)}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {sections.map(([letter, items]) => (
          <div key={letter}>
            <div className="sidebar-title">{letter}</div>
            {items.map(row)}
          </div>
        ))}
        {!list.length && <div className="muted p-4 text-center text-[13px]">Keine Kontakte gefunden</div>}
      </div>
      <div className="muted border-t border-[var(--border)] px-3 py-2 text-center text-[11px]">{st.contacts.length} Kontakte · nur auf diesem Gerät</div>
    </div>
  );

  const detailPane = current ? (
    <div className="scroll min-w-0 flex-1">
      <div className="mx-auto flex max-w-[560px] flex-col items-center gap-3 px-5 py-6">
        <div className="flex w-full items-center justify-between">
          {mobile ? (
            <button className="icon-btn" aria-label="Zurück" onClick={() => (setSel(null), setEditing(false))}>
              <ChevronLeft size={18} />
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button className="btn" onClick={() => setEditing(!editing)}>
              {editing ? 'Fertig' : (<><Pencil size={13} /> Bearbeiten</>)}
            </button>
          </div>
        </div>
        <Avatar c={current} size={96} />
        <div className="text-center">
          <div className="text-[24px] font-semibold" data-testid="contact-name">{fullName(current)}</div>
          {current.company && (current.first || current.last) && <div className="muted text-[14px]">{current.company}</div>}
        </div>
        {!editing && (
          <div className="flex gap-2">
            {[
              [MessageCircle, 'Nachricht', () => openApp('messages', { contactId: current.id }), true],
              [Phone, 'Anrufen', () => (location.href = `tel:${current.phone.replace(/[^\d+]/g, '')}`), !!current.phone],
              [Mail, 'E-Mail', () => (location.href = `mailto:${current.email}`), !!current.email],
              [MapPin, 'Karte', () => openApp('maps', { query: current.address }), !!current.address],
            ].map(([Icon, label, run, enabled]) => {
              const I = Icon as React.ComponentType<{ size?: number }>;
              return (
                <button
                  key={label as string}
                  disabled={!enabled}
                  className="card flex w-[76px] flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-[var(--accent)] disabled:opacity-40"
                  onClick={run as () => void}
                >
                  <I size={18} /> {label as string}
                </button>
              );
            })}
          </div>
        )}
        {editing ? (
          <div className="card w-full">
            {FIELDS.map(([key, label, type]) => (
              <label key={key} className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-1.5 last:border-0">
                <span className="muted w-24 shrink-0 text-[12px]">{label}</span>
                <input
                  className="input !border-0 !bg-transparent !px-0"
                  type={type}
                  value={current[key] as string}
                  aria-label={label}
                  onChange={(e) => st.update(current.id, { [key]: e.target.value })}
                />
              </label>
            ))}
            <label className="flex items-start gap-3 px-3 py-2">
              <span className="muted w-24 shrink-0 pt-1 text-[12px]">Notizen</span>
              <textarea className="input min-h-20 !border-0 !bg-transparent !px-0" value={current.notes} aria-label="Notizen" onChange={(e) => st.update(current.id, { notes: e.target.value })} />
            </label>
            <div className="flex items-center gap-2 border-t border-[var(--border)] px-3 py-2.5">
              <span className="muted w-24 shrink-0 text-[12px]">Farbe</span>
              {CONTACT_COLORS.map((col) => (
                <button key={col} aria-label={`Farbe ${col}`} className="size-7 rounded-full" style={{ background: col, outline: current.color === col ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }} onClick={() => st.update(current.id, { color: col })} />
              ))}
            </div>
          </div>
        ) : (
          <div className="card w-full">
            {current.phone && <InfoRow label="Telefon" value={current.phone} href={`tel:${current.phone.replace(/[^\d+]/g, '')}`} />}
            {current.email && <InfoRow label="E-Mail" value={current.email} href={`mailto:${current.email}`} />}
            {current.address && <InfoRow label="Adresse" value={current.address} onClick={() => openApp('maps', { query: current.address })} />}
            {current.birthday && (
              <InfoRow
                label="Geburtstag"
                icon={<Cake size={13} />}
                value={new Date(current.birthday + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}
              />
            )}
            {current.notes && <InfoRow label="Notizen" value={current.notes} />}
            {!current.phone && !current.email && !current.address && !current.birthday && !current.notes && <div className="muted px-3 py-3 text-[13px]">Noch keine Angaben – tippe auf „Bearbeiten“.</div>}
          </div>
        )}
        <div className="flex w-full gap-2">
          <button className="btn flex-1" onClick={() => st.update(current.id, { favorite: !current.favorite })}>
            <Star size={14} fill={current.favorite ? 'currentColor' : 'none'} /> {current.favorite ? 'Favorit' : 'Zu Favoriten'}
          </button>
          <button className="btn flex-1 !text-[#ff3b30]" onClick={() => void remove(current)}>
            <Trash2 size={14} /> Löschen
          </button>
        </div>
      </div>
    </div>
  ) : (
    <div className="muted flex flex-1 flex-col items-center justify-center gap-2 text-[14px]">
      Kein Kontakt ausgewählt
      <button className="btn" onClick={create}>
        <Plus size={14} /> Neuer Kontakt
      </button>
    </div>
  );

  return <div className="flex h-full">{mobile ? (current ? detailPane : listPane) : (<>{listPane}{detailPane}</>)}</div>;
}

function InfoRow({ label, value, href, onClick, icon }: { label: string; value: string; href?: string; onClick?: () => void; icon?: React.ReactNode }) {
  const v = href ? (
    <a className="text-[15px] text-[var(--accent)]" href={href}>
      {value}
    </a>
  ) : onClick ? (
    <button className="text-left text-[15px] text-[var(--accent)]" onClick={onClick}>
      {value}
    </button>
  ) : (
    <span className="whitespace-pre-wrap text-[15px]">{value}</span>
  );
  return (
    <div className="border-b border-[var(--border)] px-3 py-2 last:border-0">
      <div className="muted flex items-center gap-1 text-[11px]">
        {icon} {label}
      </div>
      {v}
    </div>
  );
}
