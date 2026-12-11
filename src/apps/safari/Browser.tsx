import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, RotateCw, Plus, X, Star, Home, Lock, Search, Share } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindowCtx } from '../../shell/Window';
import { localStore } from '../../os/storage';
import { uid } from '../../os/utils';
import { PAGES, SearchPage, OfflinePage } from './pages';
import { islandPush } from '../../stores/island';
import { useSettings } from '../../stores/settings';

interface Fav {
  url: string;
  title: string;
}
const useBrowserData = create<{ favorites: Fav[]; toggleFav: (f: Fav) => void }>()(
  persist(
    (set) => ({
      favorites: [
        { url: 'aurora://news', title: 'Aurora News' },
        { url: 'aurora://quest', title: 'Desktop Quest' },
        { url: 'aurora://wetter', title: 'Wetter' },
        { url: 'aurora://rezepte', title: 'Rezepte' },
        { url: 'aurora://hilfe', title: 'Hilfe' },
      ],
      toggleFav: (f) => set((s) => ({ favorites: s.favorites.some((x) => x.url === f.url) ? s.favorites.filter((x) => x.url !== f.url) : [...s.favorites, f] })),
    }),
    { name: 'aurora.browser', storage: localStore },
  ),
);

interface Tab {
  id: string;
  history: string[];
  index: number;
}

const HOME = 'aurora://start';

/** Turn whatever the user typed into a URL. */
function normalize(input: string) {
  const v = input.trim();
  if (!v) return HOME;
  if (/^aurora:\/\//i.test(v)) return v.toLowerCase();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v)) return `https://${v}`;
  return `aurora://suche?q=${encodeURIComponent(v)}`;
}

function titleOf(url: string) {
  const base = url.split('#')[0];
  if (base.startsWith('aurora://suche')) return `Suche: ${decodeURIComponent(base.split('q=')[1] ?? '')}`;
  return PAGES[base]?.title ?? url.replace(/^https?:\/\//, '').split('/')[0];
}

export default function Browser({ params }: WindowProps) {
  const { setTitle } = useWindowCtx();
  const { favorites, toggleFav } = useBrowserData();
  const wifiOn = useSettings((st) => st.wifiOn);
  const initial = (params?.url as string) ?? HOME;
  const [tabs, setTabs] = useState<Tab[]>([{ id: uid('t'), history: [initial], index: 0 }]);
  const [active, setActive] = useState(tabs[0].id);
  const [address, setAddress] = useState('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const tab = tabs.find((t) => t.id === active) ?? tabs[0];
  const url = tab.history[tab.index];
  const base = url.split('#')[0];
  const isFav = favorites.some((f) => f.url === base);

  useEffect(() => {
    setTitle(titleOf(url));
    if (!editing) setAddress(url === HOME ? '' : url);
  }, [url, editing, setTitle]);

  // Re-opened with a URL (e.g. from help menu or search)
  useEffect(() => {
    if (params?.url && params.url !== url) navigate(params.url as string);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const hash = url.split('#')[1];
    setTimeout(() => {
      if (hash) void contentRef.current?.querySelector(`#${hash}`)?.scrollIntoView({ behavior: 'smooth' });
      else void contentRef.current?.scrollTo({ top: 0 });
    }, 50);
  }, [url]);

  const updateTab = (patch: Partial<Tab>) => setTabs((ts) => ts.map((t) => (t.id === tab.id ? { ...t, ...patch } : t)));

  function navigate(target: string) {
    const u = normalize(target);
    setLoading(true);
    setTimeout(() => setLoading(false), 350);
    const h = tab.history.slice(0, tab.index + 1);
    if (h[h.length - 1] !== u) h.push(u);
    updateTab({ history: h, index: h.length - 1 });
    setEditing(false);
  }

  const newTab = () => {
    const t = { id: uid('t'), history: [HOME], index: 0 };
    setTabs((ts) => [...ts, t]);
    setActive(t.id);
  };
  const closeTab = (id: string) => {
    if (tabs.length === 1) return updateTab({ history: [HOME], index: 0 });
    const idx = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    if (id === active) setActive(rest[Math.max(0, idx - 1)].id);
  };

  let page: React.ReactNode;
  if (base.startsWith('aurora://suche')) page = <SearchPage query={decodeURIComponent(base.split('q=')[1] ?? '')} navigate={navigate} />;
  else if (PAGES[base]) page = PAGES[base].render({ url, navigate, favorites });
  else if (base.startsWith('aurora://')) page = <div className="muted flex h-full items-center justify-center">Seite „{base}“ existiert nicht.</div>;
  else page = <OfflinePage url={url} />;

  return (
    <div className="flex h-full flex-col">
      <div className="toolbar flex h-[46px] shrink-0 items-center gap-1 px-2">
        <button className="icon-btn" aria-label="Zurück" disabled={tab.index === 0} onClick={() => updateTab({ index: tab.index - 1 })}>
          <ChevronLeft size={18} />
        </button>
        <button className="icon-btn" aria-label="Vorwärts" disabled={tab.index >= tab.history.length - 1} onClick={() => updateTab({ index: tab.index + 1 })}>
          <ChevronRight size={18} />
        </button>
        <button className="icon-btn max-sm:hidden" aria-label="Startseite" onClick={() => navigate(HOME)}>
          <Home size={16} />
        </button>
        <form
          className="relative mx-auto flex max-w-[560px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(address);
            (document.activeElement as HTMLElement)?.blur();
          }}
        >
          {url.startsWith('aurora://') && !editing ? <Lock size={11} className="muted absolute left-3 top-1/2 -translate-y-1/2" /> : <Search size={12} className="muted absolute left-3 top-1/2 -translate-y-1/2" />}
          <input
            aria-label="Adresse"
            className="input !h-8 rounded-[10px] pl-8 pr-8 text-center focus:text-left"
            value={address}
            placeholder="Suchen oder Adresse eingeben"
            onFocus={(e) => {
              setEditing(true);
              e.target.select();
            }}
            onBlur={() => setEditing(false)}
            onChange={(e) => setAddress(e.target.value)}
          />
          <button type="button" className="muted absolute right-2 top-1/2 -translate-y-1/2" aria-label="Neu laden" onClick={() => navigate(url)}>
            <RotateCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
          {loading && <motion.div className="absolute bottom-0 left-2 h-[2px] rounded bg-[var(--accent)]" initial={{ width: 0 }} animate={{ width: 'calc(100% - 16px)' }} transition={{ duration: 0.35 }} />}
        </form>
        <button className={`icon-btn ${isFav ? '!text-[#ff9f0a]' : ''}`} aria-label="Favorit" onClick={() => (toggleFav({ url: base, title: titleOf(base) }), islandPush({ kind: 'system', icon: isFav ? '☆' : '⭐️', title: isFav ? 'Favorit entfernt' : 'Zu Favoriten hinzugefügt', body: titleOf(base) }))}>
          <Star size={16} fill={isFav ? 'currentColor' : 'none'} />
        </button>
        <button
          className="icon-btn max-sm:hidden"
          aria-label="Link kopieren"
          onClick={() => {
            Promise.resolve(navigator.clipboard?.writeText(url))
              .then(() => islandPush({ kind: 'system', icon: '🔗', title: 'Link kopiert', body: url }))
              .catch(() => islandPush({ kind: 'system', icon: '⚠️', title: 'Kopieren nicht erlaubt', body: url }));
          }}
        >
          <Share size={15} />
        </button>
        <button className="icon-btn" aria-label="Neuer Tab" onClick={newTab}>
          <Plus size={18} />
        </button>
      </div>
      {/* favorites bar */}
      <div className="toolbar flex h-7 shrink-0 items-center gap-1 overflow-x-auto px-2 text-[12px]">
        {favorites.map((f) => (
          <button key={f.url} className="shrink-0 rounded px-2 py-0.5 hover:bg-[var(--hover)]" onClick={() => navigate(f.url)}>
            {f.title}
          </button>
        ))}
      </div>
      {tabs.length > 1 && (
        <div className="toolbar flex h-8 shrink-0 gap-1 px-2 py-1">
          <AnimatePresence initial={false}>
            {tabs.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                className={`group relative flex min-w-0 flex-1 items-center justify-center rounded-md px-6 text-[12px] ${t.id === active ? 'bg-[var(--panel-solid)] shadow-sm' : 'hover:bg-[var(--hover)]'}`}
                onClick={() => setActive(t.id)}
              >
                <button aria-label="Tab schließen" className="absolute left-1 hidden rounded p-0.5 hover:bg-[var(--active)] group-hover:block" onClick={(e) => (e.stopPropagation(), closeTab(t.id))}>
                  <X size={11} />
                </button>
                <span className="truncate">{titleOf(t.history[t.index])}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      {!wifiOn && (
        <div className="shrink-0 bg-[#ff9f0a]/15 px-3 py-1 text-center text-[12px] text-[#c46a00]">Offline – WLAN ist aus. Lokale Seiten funktionieren, Downloads warten.</div>
      )}
      <div ref={contentRef} className="scroll relative min-h-0 flex-1" style={{ background: 'var(--window-solid)' }}>
        <motion.div key={url} className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
          {page}
        </motion.div>
      </div>
    </div>
  );
}
