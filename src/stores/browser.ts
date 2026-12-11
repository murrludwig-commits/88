import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localStore } from '../os/storage';
import { uid } from '../os/utils';

export interface Fav {
  url: string;
  title: string;
}
export interface HistoryEntry {
  url: string;
  title: string;
  time: number;
}
export interface Tab {
  id: string;
  history: string[];
  index: number;
  title?: string;
}
export interface WindowTabs {
  tabs: Tab[];
  active: string;
}

export type SearchEngine = 'duckduckgo' | 'bing' | 'ecosia' | 'startpage' | 'wikipedia';
export const SEARCH_ENGINES: Record<SearchEngine, { name: string; url: (q: string) => string }> = {
  duckduckgo: { name: 'DuckDuckGo', url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
  bing: { name: 'Bing', url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  ecosia: { name: 'Ecosia', url: (q) => `https://www.ecosia.org/search?q=${encodeURIComponent(q)}` },
  startpage: { name: 'Startpage', url: (q) => `https://www.startpage.com/do/search?q=${encodeURIComponent(q)}` },
  wikipedia: { name: 'Wikipedia', url: (q) => `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}` },
};

export const HOME = 'aurora://start';

interface BrowserState {
  favorites: Fav[];
  history: HistoryEntry[];
  searchEngine: SearchEngine;
  /** open tabs per browser window id – restored after a restart */
  windows: Record<string, WindowTabs>;
  toggleFav: (f: Fav) => void;
  removeFav: (url: string) => void;
  addHistory: (url: string, title: string) => void;
  clearHistory: () => void;
  removeHistory: (time: number) => void;
  setEngine: (e: SearchEngine) => void;
  setWindowTabs: (windowId: string, t: WindowTabs) => void;
  dropWindow: (windowId: string) => void;
}

export const useBrowser = create<BrowserState>()(
  persist(
    (set) => ({
      favorites: [
        { url: 'aurora://downloads', title: 'Download-Center' },
        { url: 'aurora://apps', title: 'App-Galerie' },
        { url: 'https://de.wikipedia.org/wiki/IPad_Pro', title: 'Wikipedia: iPad Pro' },
        { url: 'https://www.openstreetmap.org/export/embed.html?bbox=13.3,52.49,13.45,52.54&layer=mapnik', title: 'OpenStreetMap Berlin' },
        { url: 'aurora://quest', title: 'Desktop Quest' },
        { url: 'aurora://hilfe', title: 'Hilfe' },
      ],
      history: [],
      searchEngine: 'duckduckgo',
      windows: {},
      toggleFav: (f) => set((s) => ({ favorites: s.favorites.some((x) => x.url === f.url) ? s.favorites.filter((x) => x.url !== f.url) : [...s.favorites, f] })),
      removeFav: (url) => set((s) => ({ favorites: s.favorites.filter((f) => f.url !== url) })),
      addHistory: (url, title) =>
        set((s) => {
          if (url.startsWith('aurora://start')) return s;
          const last = s.history[0];
          if (last && last.url === url && Date.now() - last.time < 60_000) return s;
          return { history: [{ url, title, time: Date.now() }, ...s.history].slice(0, 300) };
        }),
      clearHistory: () => set({ history: [] }),
      removeHistory: (time) => set((s) => ({ history: s.history.filter((h) => h.time !== time) })),
      setEngine: (searchEngine) => set({ searchEngine }),
      setWindowTabs: (windowId, t) => set((s) => ({ windows: { ...s.windows, [windowId]: t } })),
      dropWindow: (windowId) =>
        set((s) => {
          const next = { ...s.windows };
          delete next[windowId];
          return { windows: next };
        }),
    }),
    {
      name: 'aurora.browser',
      storage: localStore,
      version: 2,
      migrate: (p) => {
        const old = p as Partial<BrowserState>;
        return { favorites: old.favorites ?? [], history: [], searchEngine: 'duckduckgo', windows: {} } as unknown as BrowserState;
      },
    },
  ),
);

export const newTab = (url = HOME): Tab => ({ id: uid('t'), history: [url], index: 0 });

/** Turn whatever was typed into a URL: aurora://, http(s)://, a domain, or a search. */
export function normalizeInput(input: string, engine: SearchEngine) {
  const v = input.trim();
  if (!v) return HOME;
  if (/^aurora:\/\//i.test(v)) return v.toLowerCase();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(v)) return `http://${v}`;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(v) && !/\s/.test(v)) return `https://${v}`;
  return SEARCH_ENGINES[engine].url(v);
}

/** YouTube pages forbid embedding, its official embed player does not → rewrite video links. */
export function embeddableUrl(url: string) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtube.com' && u.pathname === '/watch' && u.searchParams.get('v')) return `https://www.youtube-nocookie.com/embed/${u.searchParams.get('v')}`;
    if (host === 'youtu.be' && u.pathname.length > 1) return `https://www.youtube-nocookie.com/embed${u.pathname}`;
  } catch {
    /* not a URL */
  }
  return url;
}

/** Sites that normally forbid being shown inside other pages (X-Frame-Options / CSP frame-ancestors). */
const USUALLY_BLOCKED = ['google.', 'youtube.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'github.com', 'amazon.', 'apple.com', 'linkedin.com', 'netflix.com', 'paypal.com', 'whatsapp.com', 'tiktok.com', 'reddit.com', 'microsoft.com', 'live.com', 'outlook.com', 'chatgpt.com', 'claude.ai'];
export function usuallyBlocked(url: string) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '');
    if (h === 'youtube-nocookie.com') return false;
    return USUALLY_BLOCKED.some((b) => (b.endsWith('.') ? h.startsWith(b) || h.includes(`.${b}`) : h === b || h.endsWith(`.${b}`)));
  } catch {
    return false;
  }
}

/* ---- live loading state (not persisted) → Dynamic Island activity ---- */
export interface WebLoad {
  id: string; // tab id
  host: string;
  url: string;
  started: number;
}
export const useWebLoads = create<{ loads: Record<string, WebLoad>; start: (l: WebLoad) => void; finish: (id: string) => void }>()((set) => ({
  loads: {},
  start: (l) => set((s) => ({ loads: { ...s.loads, [l.id]: l } })),
  finish: (id) =>
    set((s) => {
      if (!s.loads[id]) return s;
      const next = { ...s.loads };
      delete next[id];
      return { loads: next };
    }),
}));
