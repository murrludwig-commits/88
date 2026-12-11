import { useState } from 'react';
import { Star, Shield, ExternalLink, Gamepad2, Newspaper, CloudSun, ChefHat, LifeBuoy, Search } from 'lucide-react';
import { openApp } from '../../stores/windows';
import { useGame, highscore } from '../../stores/game';
import { ACHIEVEMENTS } from '../quest/data';
import { AuroraLogo } from '../../os/Logo';

export interface PageProps {
  url: string;
  navigate: (url: string) => void;
  favorites: { url: string; title: string }[];
}

export interface SitePage {
  title: string;
  render: (p: PageProps) => React.ReactElement;
  keywords: string;
  description: string;
}

const L = ({ to, navigate, children, className = '' }: { to: string; navigate: (u: string) => void; children: React.ReactNode; className?: string }) => (
  <a
    href={to}
    className={`cursor-pointer text-[var(--accent)] hover:underline ${className}`}
    onClick={(e) => {
      e.preventDefault();
      navigate(to);
    }}
  >
    {children}
  </a>
);

const Article = ({ children }: { children: React.ReactNode }) => <div className="mx-auto max-w-[720px] px-6 py-8 text-[15px] leading-relaxed">{children}</div>;

const SITE_ICONS: Record<string, { icon: React.ComponentType<{ size?: number }>; color: string }> = {
  'aurora://news': { icon: Newspaper, color: '#ff375f' },
  'aurora://quest': { icon: Gamepad2, color: '#5c6cff' },
  'aurora://wetter': { icon: CloudSun, color: '#40a8ff' },
  'aurora://rezepte': { icon: ChefHat, color: '#ff9f0a' },
  'aurora://hilfe': { icon: LifeBuoy, color: '#30d158' },
};

export const PAGES: Record<string, SitePage> = {
  'aurora://start': {
    title: 'Startseite',
    keywords: 'start home',
    description: 'Favoriten und häufig besuchte Seiten',
    render: ({ navigate, favorites }) => {
      const hour = new Date().getHours();
      return (
        <div className="min-h-full px-6 py-10" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--accent) 10%, transparent), transparent 60%)' }}>
          <div className="mx-auto max-w-[720px]">
            <div className="mb-8 text-center text-[28px] font-bold">{hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend'} 👋</div>
            <div className="mb-2 text-[15px] font-bold">Favoriten</div>
            <div className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-4">
              {favorites.map((f) => {
                const meta = SITE_ICONS[f.url];
                const Icon = meta?.icon ?? Star;
                return (
                  <button key={f.url} className="flex flex-col items-center gap-1.5" onClick={() => navigate(f.url)}>
                    <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[14px] text-white shadow" style={{ background: meta?.color ?? '#8e8e93' }}>
                      <Icon size={26} />
                    </span>
                    <span className="max-w-full truncate text-[12px]">{f.title}</span>
                  </button>
                );
              })}
            </div>
            <div className="card flex items-start gap-3 p-4">
              <Shield size={22} className="mt-0.5 shrink-0 text-[#30d158]" />
              <div>
                <div className="text-[14px] font-semibold">Datenschutzbericht</div>
                <div className="muted text-[13px]">
                  Navigator zeigt ausschließlich lokale Offline-Seiten. Es wurden <b>0 Tracker</b> geladen und <b>keine Daten</b> an externe Server übertragen.
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    },
  },
  'aurora://news': {
    title: 'Aurora News',
    keywords: 'news nachrichten aktuell technik',
    description: 'Fiktive Nachrichten aus der digitalen Welt',
    render: ({ navigate }) => (
      <Article>
        <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[#ff375f]">Aurora News · Fiktive Meldungen</div>
        <h1 className="mb-6 text-[30px] font-bold leading-tight">Roboter erobert den Schreibtisch</h1>
        {[
          ['Desktop Quest knackt Rekord', 'Ein kleiner Roboter sammelt in fünf Level Münzen und schaltet dabei neue Hintergründe frei. Spieler berichten von einem „überraschend flüssigen“ Spielgefühl.', 'aurora://quest'],
          ['Dynamic Island jetzt interaktiv', 'Die schwarze Insel am oberen Bildschirmrand zeigt Musik, App-Starts, Benachrichtigungen und Spielstände – und reagiert auf Klick und Doppelklick.', 'aurora://hilfe'],
          ['Wetter bleibt simuliert', 'Aus Datenschutzgründen zeigt das Wetter-Widget Demo-Daten, die lokal berechnet werden.', 'aurora://wetter'],
        ].map(([t, b, link]) => (
          <div key={t} className="mb-6 border-b border-[var(--border)] pb-6">
            <h2 className="mb-1 text-[19px] font-semibold">{t}</h2>
            <p className="muted mb-2">{b}</p>
            <L to={link} navigate={navigate}>
              Weiterlesen →
            </L>
          </div>
        ))}
      </Article>
    ),
  },
  'aurora://quest': {
    title: 'Desktop Quest Wiki',
    keywords: 'quest spiel game roboter level münzen erfolge wiki',
    description: 'Alles über das integrierte Spiel',
    render: () => <QuestWiki />,
  },
  'aurora://wetter': {
    title: 'Wetter',
    keywords: 'wetter temperatur regen sonne',
    description: 'Demo-Wetterdaten ohne Netzwerk',
    render: () => (
      <Article>
        <h1 className="mb-4 text-[28px] font-bold">Wetter (Demo)</h1>
        <p className="muted mb-4">Diese Seite und das Wetter-Widget verwenden simulierte Daten, die lokal aus Stadt und Datum berechnet werden – ohne externe Datenquelle.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {['Berlin', 'Hamburg', 'München', 'Wien'].map((c, i) => (
            <div key={c} className="rounded-2xl p-4 text-white" style={{ background: 'linear-gradient(180deg,#3a7bd5,#6aa9ff)' }}>
              <div className="font-semibold">{c}</div>
              <div className="text-[34px] font-light">{[4, 6, 2, 5][i]}°</div>
              <div className="text-[20px]">{['⛅️', '🌧️', '❄️', '☀️'][i]}</div>
            </div>
          ))}
        </div>
      </Article>
    ),
  },
  'aurora://rezepte': {
    title: 'Rezepte',
    keywords: 'rezept kochen essen pasta pfannkuchen',
    description: 'Einfache Rezepte',
    render: () => (
      <Article>
        <h1 className="mb-4 text-[28px] font-bold">Schnelle Pfannkuchen 🥞</h1>
        <h2 className="mb-1 font-semibold">Zutaten (4 Stück)</h2>
        <ul className="mb-4 list-disc pl-6">
          <li>200 g Mehl</li>
          <li>300 ml Milch</li>
          <li>2 Eier</li>
          <li>1 Prise Salz, etwas Butter</li>
        </ul>
        <h2 className="mb-1 font-semibold">Zubereitung</h2>
        <ol className="list-decimal pl-6">
          <li>Mehl, Milch, Eier und Salz glatt rühren, 10 Minuten ruhen lassen.</li>
          <li>Butter in der Pfanne erhitzen, eine Kelle Teig hineingeben.</li>
          <li>Von beiden Seiten goldbraun backen.</li>
        </ol>
      </Article>
    ),
  },
  'aurora://hilfe': {
    title: 'Aurora-Hilfe',
    keywords: 'hilfe tastatur kurzbefehle anleitung fenster dock island',
    description: 'Bedienung und Tastaturkurzbefehle',
    render: () => (
      <Article>
        <div className="mb-4 flex items-center gap-3">
          <AuroraLogo size={40} />
          <h1 className="text-[28px] font-bold">Aurora-Hilfe</h1>
        </div>
        <h2 className="mb-1 mt-4 text-[18px] font-semibold">Fenster</h2>
        <p className="muted">Titelleiste ziehen zum Verschieben, Ränder ziehen zum Skalieren. An den linken/rechten Bildschirmrand ziehen teilt den Bildschirm, an den oberen Rand ziehen maximiert. Doppelklick auf die Titelleiste zoomt.</p>
        <h2 className="mb-1 mt-4 text-[18px] font-semibold">Dynamic Island</h2>
        <p className="muted">Klick öffnet die erweiterte Ansicht (Musik & Aktionen), Doppelklick die Detailansicht mit Systeminfos. Benachrichtigungen in der Insel öffnen per Klick die zugehörige App.</p>
        <h2 className="mb-1 mt-4 text-[18px] font-semibold">Widgets</h2>
        <p className="muted">Rechtsklick auf ein Widget für Größe und Optionen. Über „Darstellung → Desktop-Widgets bearbeiten“ lassen sich Widgets hinzufügen.</p>
        <h2 id="tastatur" className="mb-2 mt-4 text-[18px] font-semibold">Tastaturkurzbefehle</h2>
        <table className="w-full text-[14px]">
          <tbody>
            {[
              ['⌘/Strg + Leertaste', 'Aurora-Suche'],
              ['F4 oder ⌥ + L', 'Launchpad'],
              ['⌘/Strg + ⌥ + Q', 'Bildschirm sperren'],
              ['⌘/Strg + S', 'In TextEdit sichern'],
              ['Pfeiltasten/WASD + Leertaste', 'Desktop Quest steuern'],
              ['P oder Esc', 'Desktop Quest pausieren'],
            ].map(([k, v]) => (
              <tr key={k} className="border-b border-[var(--border)]">
                <td className="py-1.5 font-mono text-[13px]">{k}</td>
                <td className="muted py-1.5">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Article>
    ),
  },
};

function QuestWiki() {
  const g = useGame();
  return (
    <Article>
      <div className="mb-6 rounded-2xl p-6 text-white" style={{ background: 'linear-gradient(135deg,#1c2b6b,#0b1033)' }}>
        <div className="text-[12px] font-semibold uppercase tracking-wider text-[#5cf2ff]">Wiki</div>
        <h1 className="text-[30px] font-bold">Desktop Quest</h1>
        <p className="opacity-80">Ein kleiner Roboter erkundet eine digitale Welt aus Pixeln und Plattformen.</p>
        <button className="mt-3 rounded-full bg-white px-4 py-1.5 text-[13px] font-semibold text-black" onClick={() => openApp('quest')}>
          Jetzt spielen
        </button>
      </div>
      <p className="mb-4">Dein aktueller Highscore: <b>{highscore(g.levels)}</b> · Münzen gesamt: <b>{g.stats.coinsTotal}</b></p>
      <h2 className="mb-2 text-[18px] font-semibold">Erfolge</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => (
          <div key={a.id} className={`card flex items-center gap-3 p-3 ${g.achievements[a.id] ? '' : 'opacity-50'}`}>
            <span className="text-2xl">{a.icon}</span>
            <div>
              <div className="text-[14px] font-semibold">{a.name}</div>
              <div className="muted text-[12px]">{a.description}</div>
            </div>
          </div>
        ))}
      </div>
    </Article>
  );
}

export function SearchPage({ query, navigate }: { query: string; navigate: (u: string) => void }) {
  const q = query.toLowerCase();
  const hits = Object.entries(PAGES).filter(([url, p]) => url !== 'aurora://start' && (p.title + ' ' + p.keywords + ' ' + p.description).toLowerCase().split(/\s+/).some((w) => q.split(/\s+/).some((t) => t && w.includes(t))));
  return (
    <Article>
      <div className="mb-6 flex items-center gap-2 text-[13px] muted">
        <Search size={14} /> Ergebnisse für „{query}“ · lokale Suche
      </div>
      {hits.length === 0 && <p className="muted">Keine lokalen Seiten gefunden.</p>}
      {hits.map(([url, p]) => (
        <div key={url} className="mb-5">
          <div className="muted text-[12px]">{url}</div>
          <L to={url} navigate={navigate} className="text-[18px]">
            {p.title}
          </L>
          <div className="muted text-[13px]">{p.description}</div>
        </div>
      ))}
      <div className="card mt-6 p-4 text-[13px]">
        Im Web suchen? Navigator überträgt keine Daten automatisch.
        <button className="btn mt-2" onClick={() => window.open(`https://duckduckgo.com/?q=${encodeURIComponent(query)}`, '_blank', 'noopener,noreferrer')}>
          <ExternalLink size={13} /> Im echten Browser suchen
        </button>
      </div>
    </Article>
  );
}

export function OfflinePage({ url }: { url: string }) {
  const [opened, setOpened] = useState(false);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-[48px]">🛰️</div>
      <div className="text-[20px] font-semibold">Seite ist offline nicht verfügbar</div>
      <div className="muted max-w-[420px] text-[13px]">
        Navigator ist ein simulierter Browser und lädt keine externen Inhalte, damit keine Daten ungefragt übertragen werden. Du kannst die Adresse ausdrücklich im echten Browser öffnen.
      </div>
      <div className="mono rounded bg-[var(--input-bg)] px-2 py-1 text-[12px]">{url}</div>
      <button
        className="btn btn-primary"
        onClick={() => {
          window.open(url, '_blank', 'noopener,noreferrer');
          setOpened(true);
        }}
      >
        <ExternalLink size={13} /> Im echten Browser öffnen
      </button>
      {opened && <div className="muted text-[12px]">In neuem Browser-Tab geöffnet.</div>}
    </div>
  );
}
