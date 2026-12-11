import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, RotateCw, X, Plus, Star, Home, Lock, Search, Ellipsis, Globe, Trash2, Clock, Bookmark, ExternalLink } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindowCtx } from '../../shell/Window';
import { PAGES, SearchPage } from './pages';
import { WebView } from './WebView';
import { useBrowser, useWebLoads, newTab, normalizeInput, embeddableUrl, HOME, SEARCH_ENGINES, type Tab, type SearchEngine } from '../../stores/browser';
import { useSettings } from '../../stores/settings';
import { useWindows } from '../../stores/windows';
import { useUI } from '../../stores/ui';
import { islandPush } from '../../stores/island';
import { notify } from '../../stores/notifications';
import { relativeTime } from '../../os/utils';

const isWeb = (u: string) => /^https?:\/\//i.test(u);

function titleOf(url: string, tabTitle?: string) {
  const base = url.split('#')[0];
  if (base.startsWith('aurora://suche')) return `Suche: ${decodeURIComponent(base.split('q=')[1] ?? '')}`;
  if (base === 'aurora://verlauf') return 'Verlauf';
  if (base === 'aurora://lesezeichen') return 'Lesezeichen';
  if (PAGES[base]) return PAGES[base].title;
  if (tabTitle) return tabTitle;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function Browser({ params, windowId }: WindowProps) {
  const { setTitle } = useWindowCtx();
  const store = useBrowser();
  const wifiOn = useSettings((s) => s.wifiOn);
  const loading = useWebLoads((w) => w.loads);
  const restored = useBrowser.getState().windows[windowId];
  const [tabs, setTabs] = useState<Tab[]>(() => (restored?.tabs?.length ? restored.tabs : [newTab((params?.url as string) ?? HOME)]));
  const [active, setActive] = useState<string>(() => restored?.active ?? tabs[0].id);
  const [address, setAddress] = useState('');
  const [editing, setEditing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const openMenu = useUI((u) => u.openContextMenu);

  const tab = tabs.find((t) => t.id === active) ?? tabs[0];
  const url = tab.history[tab.index];
  const base = url.split('#')[0];
  const isFav = store.favorites.some((f) => f.url === base);
  const isLoading = !!loading[tab.id];

  // Persist tabs per window → restored after reload / restart
  useEffect(() => {
    store.setWindowTabs(windowId, { tabs, active });
  }, [tabs, active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (restored && restored.tabs.length > 1) notify({ title: 'Tabs wiederhergestellt', body: `${restored.tabs.length} Tabs aus der letzten Sitzung`, appId: 'safari', priority: 'low' });
    // forget the tabs only when the window itself is closed (not on a page reload)
    return () => {
      if (!useWindows.getState().windows.some((w) => w.id === windowId)) useBrowser.getState().dropWindow(windowId);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTitle(titleOf(url, tab.title));
    if (!editing) setAddress(url === HOME ? '' : url);
  }, [url, editing, tab.title, setTitle]);

  // Re-opened with a URL (help menu, Spotlight, links)
  useEffect(() => {
    if (params?.url && params.url !== url) navigate(params.url as string);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const hash = url.split('#')[1];
    setTimeout(() => {
      const scroller = contentRef.current?.querySelector('[data-page-scroll]');
      if (hash && !isWeb(url)) void contentRef.current?.querySelector(`#${hash}`)?.scrollIntoView({ behavior: 'smooth' });
      else void scroller?.scrollTo({ top: 0 });
    }, 50);
  }, [url]);

  const updateTab = (patch: Partial<Tab>) => setTabs((ts) => ts.map((t) => (t.id === tab.id ? { ...t, ...patch } : t)));

  function navigate(target: string) {
    const u = embeddableUrl(normalizeInput(target, store.searchEngine));
    const h = tab.history.slice(0, tab.index + 1);
    if (h[h.length - 1] !== u) h.push(u);
    updateTab({ history: h, index: h.length - 1, title: undefined });
    setEditing(false);
    store.addHistory(u, titleOf(u));
  }

  const addTab = (u = HOME) => {
    const t = newTab(u);
    setTabs((ts) => [...ts, t]);
    setActive(t.id);
  };
  const closeTab = (id: string) => {
    useWebLoads.getState().finish(id);
    if (tabs.length === 1) return updateTab({ history: [HOME], index: 0, title: undefined });
    const idx = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    if (id === active) setActive(rest[Math.max(0, idx - 1)].id);
  };

  const menu = (x: number, y: number) =>
    openMenu(x, y, [
      { label: 'Neuer Tab', onClick: () => addTab() },
      { label: 'Lesezeichen', onClick: () => navigate('aurora://lesezeichen') },
      { label: 'Verlauf', onClick: () => navigate('aurora://verlauf') },
      { separator: true },
      { label: 'In Safari öffnen', disabled: !isWeb(url), onClick: () => window.open(url, '_blank', 'noopener,noreferrer') },
      {
        label: 'Link kopieren',
        onClick: () =>
          Promise.resolve(navigator.clipboard?.writeText(url))
            .then(() => islandPush({ kind: 'system', icon: '🔗', title: 'Link kopiert', body: url }))
            .catch(() => islandPush({ kind: 'system', icon: '⚠️', title: 'Kopieren nicht erlaubt', body: url })),
      },
      { label: 'Vollbild', shortcut: '⌥F', onClick: () => useWindows.getState().toggleFullscreen(windowId) },
      { separator: true },
      {
        label: 'Suchmaschine',
        submenu: (Object.keys(SEARCH_ENGINES) as SearchEngine[]).map((e) => ({ label: SEARCH_ENGINES[e].name, checked: store.searchEngine === e, onClick: () => store.setEngine(e) })),
      },
      { label: 'Verlauf löschen', danger: true, onClick: () => (store.clearHistory(), islandPush({ kind: 'system', icon: '🧹', title: 'Verlauf gelöscht' })) },
    ]);

  let page: React.ReactNode;
  if (isWeb(url)) page = <WebView url={url} tabId={tab.id} reloadKey={reloadKey} onLoaded={(host) => store.addHistory(url, host)} />;
  else if (base.startsWith('aurora://suche')) page = <SearchPage query={decodeURIComponent(base.split('q=')[1] ?? '')} navigate={navigate} />;
  else if (base === 'aurora://verlauf') page = <HistoryPage navigate={navigate} />;
  else if (base === 'aurora://lesezeichen') page = <BookmarksPage navigate={navigate} />;
  else if (PAGES[base]) page = PAGES[base].render({ url, navigate, favorites: store.favorites });
  else page = <div className="muted flex h-full items-center justify-center">Seite „{base}“ existiert nicht.</div>;

  return (
    <div className="flex h-full flex-col">
      <div className="toolbar flex h-[50px] shrink-0 items-center gap-1 px-2">
        <button className="icon-btn" aria-label="Zurück" disabled={tab.index === 0} onClick={() => updateTab({ index: tab.index - 1, title: undefined })}>
          <ChevronLeft size={20} />
        </button>
        <button className="icon-btn" aria-label="Vorwärts" disabled={tab.index >= tab.history.length - 1} onClick={() => updateTab({ index: tab.index + 1, title: undefined })}>
          <ChevronRight size={20} />
        </button>
        <button className="icon-btn max-sm:hidden" aria-label="Startseite" onClick={() => navigate(HOME)}>
          <Home size={17} />
        </button>
        <form
          className="relative mx-auto flex max-w-[620px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(address);
            // hide the iPad keyboard after "Go"
            addressRef.current?.blur();
            setTimeout(() => addressRef.current?.blur(), 50);
          }}
        >
          {isWeb(url) && !editing ? (
            url.startsWith('https://') ? <Lock size={12} className="muted absolute left-3 top-1/2 -translate-y-1/2" /> : <Globe size={12} className="muted absolute left-3 top-1/2 -translate-y-1/2" />
          ) : (
            <Search size={13} className="muted absolute left-3 top-1/2 -translate-y-1/2" />
          )}
          <input
            ref={addressRef}
            aria-label="Adresse"
            className="input !h-10 rounded-[12px] pl-8 pr-10 text-center focus:text-left"
            value={editing ? address : isWeb(url) ? titleOf(url) : address}
            placeholder={`Mit ${SEARCH_ENGINES[store.searchEngine].name} suchen oder Adresse eingeben`}
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onFocus={(e) => {
              setEditing(true);
              setAddress(url === HOME ? '' : url);
              const el = e.target;
              setTimeout(() => el.select());
            }}
            onBlur={() => setEditing(false)}
            onChange={(e) => setAddress(e.target.value)}
          />
          <button
            type="button"
            className="icon-btn absolute right-0.5 top-1/2 !h-9 !w-9 -translate-y-1/2"
            aria-label={isLoading ? 'Laden stoppen' : 'Neu laden'}
            onClick={() => {
              if (isLoading) {
                useWebLoads.getState().finish(tab.id);
                updateTab({ index: Math.max(0, tab.index - 1) });
              } else setReloadKey((k) => k + 1);
            }}
          >
            {isLoading ? <X size={15} /> : <RotateCw size={14} />}
          </button>
          {isLoading && <motion.div className="absolute bottom-0 left-3 h-[2px] rounded bg-[var(--accent)]" initial={{ width: '5%' }} animate={{ width: 'calc(90% - 24px)' }} transition={{ duration: 8, ease: 'easeOut' }} />}
        </form>
        <button
          className={`icon-btn ${isFav ? '!text-[#ff9f0a]' : ''}`}
          aria-label={isFav ? 'Lesezeichen entfernen' : 'Lesezeichen hinzufügen'}
          onClick={() => {
            store.toggleFav({ url: base, title: titleOf(base, tab.title) });
            islandPush({ kind: 'system', icon: isFav ? '☆' : '⭐️', title: isFav ? 'Lesezeichen entfernt' : 'Lesezeichen gespeichert', body: titleOf(base, tab.title) });
          }}
        >
          <Star size={17} fill={isFav ? 'currentColor' : 'none'} />
        </button>
        {isWeb(url) && (
          <a className="icon-btn" aria-label="In Safari öffnen" title="In Safari öffnen" href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} />
          </a>
        )}
        <button className="icon-btn" aria-label="Neuer Tab" onClick={() => addTab()}>
          <Plus size={19} />
        </button>
        <button className="icon-btn" aria-label="Mehr" onClick={(e) => menu(e.clientX, e.clientY)}>
          <Ellipsis size={18} />
        </button>
      </div>

      <div className="toolbar flex h-9 shrink-0 items-center gap-1 overflow-x-auto px-2 text-[13px]">
        {store.favorites.map((f) => (
          <button key={f.url} className="shrink-0 rounded-lg px-2.5 py-1 hover:bg-[var(--hover)]" onClick={() => navigate(f.url)}>
            {f.title}
          </button>
        ))}
      </div>

      {tabs.length > 1 && (
        <div className="toolbar flex h-10 shrink-0 gap-1 px-2 py-1">
          <AnimatePresence initial={false}>
            {tabs.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                className={`relative flex min-w-0 flex-1 items-center justify-center rounded-lg pl-9 pr-3 text-[13px] ${t.id === active ? 'bg-[var(--panel-solid)] shadow-sm' : 'hover:bg-[var(--hover)]'}`}
                onClick={() => setActive(t.id)}
              >
                <button aria-label="Tab schließen" className="absolute left-1 flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--active)]" onClick={(e) => (e.stopPropagation(), closeTab(t.id))}>
                  <X size={13} />
                </button>
                {loading[t.id] && <span className="mr-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-[var(--accent)]" />}
                <span className="truncate">{titleOf(t.history[t.index], t.title)}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {!wifiOn && <div className="shrink-0 bg-[#ff9f0a]/15 px-3 py-1 text-center text-[12px] text-[#c46a00]">Offline – WLAN ist in Aurora OS ausgeschaltet. Aurora-Seiten funktionieren weiter.</div>}

      {/* Background tabs with websites stay mounted, so several sites stay open at the same time */}
      <div ref={contentRef} className="relative min-h-0 flex-1" style={{ background: 'var(--window-solid)' }}>
        {tabs.map((t) => {
          const tUrl = t.history[t.index];
          if (t.id === tab.id)
            return (
              <motion.div key={t.id + url} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
                <div data-page-scroll className={isWeb(url) ? 'h-full' : 'scroll h-full'}>
                  {page}
                </div>
              </motion.div>
            );
          return isWeb(tUrl) ? (
            <div key={t.id} className="pointer-events-none invisible absolute inset-0" aria-hidden>
              <WebView url={tUrl} tabId={t.id} reloadKey={0} onLoaded={() => undefined} />
            </div>
          ) : null;
        })}
      </div>
    </div>
  );
}

function HistoryPage({ navigate }: { navigate: (u: string) => void }) {
  const { history, removeHistory, clearHistory } = useBrowser();
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const list = history.filter((h) => (h.title + h.url).toLowerCase().includes(q.toLowerCase()));
    const out = new Map<string, typeof list>();
    for (const h of list) {
      const d = new Date(h.time).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
      if (!out.has(d)) out.set(d, []);
      out.get(d)!.push(h);
    }
    return [...out.entries()];
  }, [history, q]);
  return (
    <div className="mx-auto max-w-[760px] px-6 py-6">
      <div className="mb-4 flex items-center gap-3">
        <Clock size={22} />
        <h1 className="flex-1 text-[26px] font-bold">Verlauf</h1>
        <button className="btn" disabled={!history.length} onClick={clearHistory}>
          <Trash2 size={14} /> Löschen
        </button>
      </div>
      <input className="input mb-4" placeholder="Verlauf durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} />
      {groups.length === 0 && <div className="muted py-10 text-center">Kein Verlauf</div>}
      {groups.map(([day, items]) => (
        <div key={day} className="mb-4">
          <div className="muted mb-1 text-[13px] font-semibold">{day}</div>
          <div className="card">
            {items.map((h) => (
              <div key={h.time} className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2 last:border-0">
                <button className="min-w-0 flex-1 text-left" onClick={() => navigate(h.url)}>
                  <div className="truncate text-[14px] font-medium">{h.title}</div>
                  <div className="muted truncate text-[12px]">{h.url}</div>
                </button>
                <span className="muted shrink-0 text-[11px]">{relativeTime(h.time)}</span>
                <button className="icon-btn" aria-label="Eintrag löschen" onClick={() => removeHistory(h.time)}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function BookmarksPage({ navigate }: { navigate: (u: string) => void }) {
  const { favorites, removeFav } = useBrowser();
  return (
    <div className="mx-auto max-w-[760px] px-6 py-6">
      <div className="mb-4 flex items-center gap-3">
        <Bookmark size={22} />
        <h1 className="text-[26px] font-bold">Lesezeichen</h1>
      </div>
      {favorites.length === 0 && <div className="muted py-10 text-center">Noch keine Lesezeichen – tippe auf den Stern in der Adresszeile.</div>}
      <div className="card">
        {favorites.map((f) => (
          <div key={f.url} className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2 last:border-0">
            <Star size={15} className="shrink-0 text-[#ff9f0a]" fill="currentColor" />
            <button className="min-w-0 flex-1 text-left" onClick={() => navigate(f.url)}>
              <div className="truncate text-[14px] font-medium">{f.title}</div>
              <div className="muted truncate text-[12px]">{f.url}</div>
            </button>
            <button className="icon-btn" aria-label="Lesezeichen entfernen" onClick={() => removeFav(f.url)}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
