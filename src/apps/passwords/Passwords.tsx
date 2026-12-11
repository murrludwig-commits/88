import { useMemo, useState } from 'react';
import { KeyRound, Plus, Search, Copy, Eye, EyeOff, Trash2, RefreshCw, ShieldCheck, ChevronLeft, ExternalLink } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useVault } from '../../os/vault';
import { uid } from '../../os/utils';
import { useSplitView } from '../../os/hooks';
import { dialogs } from '../../stores/ui';
import { useSettings } from '../../stores/settings';
import { toggleProtected } from '../../stores/appLock';
import { islandPush } from '../../stores/island';

interface Entry {
  id: string;
  title: string;
  user: string;
  password: string;
  url: string;
  note: string;
  updated: number;
}

/** Random password from crypto.getRandomValues – no look-alike characters. */
export function generatePassword(length = 20, symbols = true) {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', symbols ? '-_.!?#%+=' : ''].filter(Boolean);
  const all = sets.join('');
  const rnd = crypto.getRandomValues(new Uint32Array(length));
  const out = Array.from(rnd, (n) => all[n % all.length]);
  // guarantee one of each set
  sets.forEach((set, i) => (out[i] = set[rnd[i] % set.length]));
  return out.sort(() => (crypto.getRandomValues(new Uint8Array(1))[0] > 127 ? 1 : -1)).join('');
}

/** Rough strength estimate (bits of entropy from the character classes used). */
export function strength(pw: string) {
  const pool = (/[a-z]/.test(pw) ? 26 : 0) + (/[A-Z]/.test(pw) ? 26 : 0) + (/\d/.test(pw) ? 10 : 0) + (/[^a-zA-Z0-9]/.test(pw) ? 20 : 0);
  const bits = pw.length * Math.log2(pool || 1);
  return bits >= 90 ? { label: 'Sehr stark', color: '#30d158', pct: 100 } : bits >= 65 ? { label: 'Stark', color: '#34c759', pct: 75 } : bits >= 45 ? { label: 'Mittel', color: '#ff9f0a', pct: 50 } : { label: 'Schwach', color: '#ff453a', pct: 25 };
}

export default function Passwords(_: WindowProps) {
  const [entries, setEntries, loaded] = useVault<Entry[]>('aurora.vault.passwords', []);
  const mobile = useSplitView();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const protectedOn = useSettings((s) => s.protectedApps.includes('passwords'));
  const hasPin = useSettings((s) => !!s.user.passwordHash);

  const list = useMemo(
    () => [...entries].filter((e) => !q || `${e.title} ${e.user} ${e.url}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.title.localeCompare(b.title, 'de')),
    [entries, q],
  );
  const cur = entries.find((e) => e.id === sel);
  const patch = (p: Partial<Entry>) => cur && setEntries((all) => all.map((e) => (e.id === cur.id ? { ...e, ...p, updated: Date.now() } : e)));
  const add = () => {
    const e: Entry = { id: uid('pw'), title: 'Neues Konto', user: '', password: generatePassword(), url: '', note: '', updated: Date.now() };
    setEntries((all) => [...all, e]);
    setSel(e.id);
    setReveal(true);
  };
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      islandPush({ kind: 'system', icon: '📋', title: `${what} kopiert`, body: 'Wird nach 60 s aus der Zwischenablage entfernt' });
      // clear it again after a minute if it still holds the password
      setTimeout(async () => {
        try {
          if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('');
        } catch {
          /* reading the clipboard may not be allowed – nothing to do */
        }
      }, 60_000);
    } catch {
      islandPush({ kind: 'system', icon: '⚠️', title: 'Kopieren nicht erlaubt' });
    }
  };

  const listPane = (
    <div className={`sidebar flex shrink-0 flex-col ${mobile ? 'w-full' : 'w-[260px]'}`}>
      <div className="flex items-center gap-2 p-2">
        <div className="relative flex-1">
          <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-8" placeholder="Suchen" aria-label="Passwörter suchen" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="icon-btn" aria-label="Neues Passwort" onClick={add}>
          <Plus size={18} />
        </button>
      </div>
      {!protectedOn && (
        <div className="mx-2 mb-2 rounded-xl bg-[var(--accent)]/12 p-2.5 text-[12px]">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck size={14} /> Mit Face ID schützen?
          </div>
          <div className="muted mt-0.5">{hasPin ? 'Dann öffnet sich die App nur nach Face ID oder PIN.' : 'Lege dafür zuerst in den Einstellungen einen PIN fest.'}</div>
          {hasPin && (
            <button className="btn btn-primary mt-1.5 !h-8" onClick={() => toggleProtected('passwords')}>
              Schützen
            </button>
          )}
        </div>
      )}
      <div className="scroll flex-1 px-2 pb-2">
        {list.map((e) => (
          <button key={e.id} className={`sidebar-item !h-auto !py-2 ${sel === e.id && !mobile ? 'selected-accent' : ''}`} onClick={() => (setSel(e.id), setReveal(false))}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--input-bg)] text-[14px] font-bold">{e.title[0]?.toUpperCase() ?? '?'}</span>
            <span className="min-w-0 text-left">
              <span className="block truncate text-[13px] font-medium">{e.title}</span>
              <span className="muted block truncate text-[11px]">{e.user || '—'}</span>
            </span>
          </button>
        ))}
        {loaded && !entries.length && <div className="muted p-4 text-center text-[13px]">Noch keine Passwörter. Tippe auf +.</div>}
      </div>
      <div className="muted border-t border-[var(--border)] px-3 py-2 text-center text-[11px]">🔒 AES-verschlüsselt, nur auf diesem Gerät</div>
    </div>
  );

  const s = cur ? strength(cur.password) : null;
  const detail = cur ? (
    <div className="scroll min-w-0 flex-1">
      <div className="mx-auto flex max-w-[540px] flex-col gap-3 px-5 py-5">
        <div className="flex items-center gap-2">
          {mobile && (
            <button className="icon-btn" aria-label="Zurück" onClick={() => setSel(null)}>
              <ChevronLeft size={18} />
            </button>
          )}
          <input className="input !h-11 flex-1 text-[20px] font-semibold" aria-label="Titel" value={cur.title} onChange={(e) => patch({ title: e.target.value })} />
        </div>
        <div className="card">
          <label className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-1.5">
            <span className="muted w-24 shrink-0 text-[12px]">Benutzer</span>
            <input className="input !border-0 !bg-transparent !px-0" aria-label="Benutzer" value={cur.user} onChange={(e) => patch({ user: e.target.value })} />
            <button className="icon-btn" aria-label="Benutzer kopieren" onClick={() => void copy(cur.user, 'Benutzername')}>
              <Copy size={15} />
            </button>
          </label>
          <label className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-1.5">
            <span className="muted w-24 shrink-0 text-[12px]">Passwort</span>
            <input
              className="input !border-0 !bg-transparent !px-0 font-mono"
              aria-label="Passwort"
              type={reveal ? 'text' : 'password'}
              autoComplete="off"
              value={cur.password}
              onChange={(e) => patch({ password: e.target.value })}
            />
            <button className="icon-btn" aria-label={reveal ? 'Verbergen' : 'Anzeigen'} onClick={() => setReveal(!reveal)}>
              {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <button className="icon-btn" aria-label="Passwort kopieren" onClick={() => void copy(cur.password, 'Passwort')}>
              <Copy size={15} />
            </button>
          </label>
          <label className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-1.5">
            <span className="muted w-24 shrink-0 text-[12px]">Website</span>
            <input className="input !border-0 !bg-transparent !px-0" aria-label="Website" value={cur.url} placeholder="https://…" onChange={(e) => patch({ url: e.target.value })} />
            {/^https:\/\//.test(cur.url) && (
              <a className="icon-btn" aria-label="Website öffnen" href={cur.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={15} />
              </a>
            )}
          </label>
          <label className="flex items-start gap-3 px-3 py-2">
            <span className="muted w-24 shrink-0 pt-1 text-[12px]">Notiz</span>
            <textarea className="input min-h-16 !border-0 !bg-transparent !px-0" aria-label="Notiz" value={cur.note} onChange={(e) => patch({ note: e.target.value })} />
          </label>
        </div>
        {s && (
          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--input-bg)]">
              <div className="h-full rounded-full transition-all" style={{ width: `${s.pct}%`, background: s.color }} />
            </div>
            <div className="mt-1 text-[12px]" style={{ color: s.color }}>
              {s.label} · {cur.password.length} Zeichen
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => (patch({ password: generatePassword() }), setReveal(true))}>
            <RefreshCw size={14} /> Neues starkes Passwort
          </button>
          <button
            className="btn !text-[#ff3b30]"
            onClick={async () => {
              if (await dialogs.confirm(`„${cur.title}“ löschen?`, { confirmLabel: 'Löschen', danger: true })) {
                setEntries((all) => all.filter((e) => e.id !== cur.id));
                setSel(null);
              }
            }}
          >
            <Trash2 size={14} /> Löschen
          </button>
        </div>
        <div className="muted text-[11px]">Zuletzt geändert {new Date(cur.updated).toLocaleString('de-DE')}</div>
      </div>
    </div>
  ) : (
    <div className="muted flex flex-1 flex-col items-center justify-center gap-2 text-[14px]">
      <KeyRound size={36} className="opacity-40" />
      Wähle einen Eintrag oder lege einen neuen an
    </div>
  );

  return <div className="flex h-full">{mobile ? (cur ? detail : listPane) : (<>{listPane}{detail}</>)}</div>;
}
