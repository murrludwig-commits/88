import { useEffect, useRef, useState } from 'react';
import { ExternalLink, WifiOff, ShieldAlert, Hourglass, X, Info } from 'lucide-react';
import { useSettings } from '../../stores/settings';
import { usuallyBlocked, useWebLoads } from '../../stores/browser';

type ViewState = 'loading' | 'loaded' | 'slow' | 'csp' | 'offline' | 'invalid';

/**
 * Real web pages via <iframe>. Honest about the limits of a web app:
 * - sites that forbid embedding (X-Frame-Options / CSP frame-ancestors) can't be detected reliably,
 *   so "In Safari öffnen" is always available;
 * - if *this* environment blocks frames (CSP frame-src), a securitypolicyviolation event tells us.
 * Sandbox without allow-top-navigation: an embedded page can never navigate Aurora OS away.
 */
export function WebView({ url, tabId, reloadKey, onLoaded }: { url: string; tabId: string; reloadKey: number; onLoaded: (host: string) => void }) {
  const [state, setState] = useState<ViewState>('loading');
  const [force, setForce] = useState(false);
  const [hint, setHint] = useState(true);
  const [inFrameNavs, setInFrameNavs] = useState(0);
  const loads = useRef(0);
  const wifi = useSettings((s) => s.wifiOn);
  const startLoad = useWebLoads((w) => w.start);
  const finishLoad = useWebLoads((w) => w.finish);

  let host = '';
  let valid = true;
  try {
    const u = new URL(url);
    host = u.hostname;
    valid = u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    valid = false;
  }
  const blockedGuess = usuallyBlocked(url) && !force;
  const online = wifi && (typeof navigator === 'undefined' || navigator.onLine !== false);
  const showFrame = valid && online && !blockedGuess;

  // (re)load lifecycle + Dynamic Island loading activity
  useEffect(() => {
    loads.current = 0;
    setInFrameNavs(0);
    setHint(true);
    if (!valid) return setState('invalid');
    if (!online) return setState('offline');
    if (blockedGuess) return;
    setState('loading');
    startLoad({ id: tabId, host, url, started: Date.now() });
    const slow = window.setTimeout(() => setState((s) => (s === 'loading' ? 'slow' : s)), 12000);
    return () => {
      clearTimeout(slow);
      finishLoad(tabId);
    };
  }, [url, reloadKey, online, blockedGuess]); // eslint-disable-line react-hooks/exhaustive-deps

  // CSP of the surrounding environment blocks frames → show a real error instead of a blank area
  useEffect(() => {
    const onViolation = (e: SecurityPolicyViolationEvent) => {
      if (!/frame-src|child-src|default-src/.test(e.effectiveDirective || e.violatedDirective)) return;
      try {
        if (e.blockedURI && new URL(e.blockedURI).hostname !== host) return;
      } catch {
        /* blockedURI may be just a scheme */
      }
      setState('csp');
      finishLoad(tabId);
    };
    document.addEventListener('securitypolicyviolation', onViolation);
    return () => document.removeEventListener('securitypolicyviolation', onViolation);
  }, [host, tabId, finishLoad]);

  const external = (
    <a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={14} /> In Safari öffnen
    </a>
  );

  if (state === 'invalid')
    return <ErrorPage icon={<Info size={40} />} title="Ungültige Adresse" text={`„${url}“ ist keine gültige Webadresse.`} />;
  if (state === 'offline')
    return (
      <ErrorPage
        icon={<WifiOff size={40} />}
        title="Keine Internetverbindung"
        text={wifi ? 'Das iPad ist offline. Prüfe die WLAN-Verbindung.' : 'WLAN ist in Aurora OS ausgeschaltet. Schalte es im Kontrollzentrum oder in der Dynamic Island wieder ein.'}
      />
    );
  if (blockedGuess)
    return (
      <ErrorPage
        icon={<ShieldAlert size={40} />}
        title={`${host} lässt sich hier meist nicht anzeigen`}
        text="Diese Website verbietet in der Regel, in anderen Seiten eingebettet zu werden (X-Frame-Options / Content-Security-Policy). Das ist eine Sicherheitsregel der Website, die eine Web-App nicht umgehen darf."
      >
        <div className="flex flex-wrap justify-center gap-2">
          {external}
          <button className="btn" onClick={() => setForce(true)}>
            Trotzdem versuchen
          </button>
        </div>
      </ErrorPage>
    );
  if (state === 'csp')
    return (
      <ErrorPage
        icon={<ShieldAlert size={40} />}
        title="Diese Umgebung erlaubt keine eingebetteten Websites"
        text="Aurora OS läuft gerade in einer Vorschau, deren Sicherheitsrichtlinie fremde Seiten blockiert. Öffne die Seite in Safari – oder starte Aurora OS direkt (z. B. als Web-App vom Home-Bildschirm)."
      >
        {external}
      </ErrorPage>
    );

  return (
    <div className="relative h-full w-full bg-white">
      {showFrame && (
        <iframe
          key={`${url}#${reloadKey}`}
          title={host}
          src={url}
          className="absolute inset-0 h-full w-full border-0"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-presentation"
          allow="fullscreen; autoplay; clipboard-write; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => {
            loads.current += 1;
            if (loads.current > 1) setInFrameNavs((n) => n + 1);
            setState('loaded');
            finishLoad(tabId);
            onLoaded(host);
          }}
        />
      )}
      {(state === 'loading' || state === 'slow') && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--window-solid)] text-[var(--text)]">
          <div className="h-7 w-7 rounded-full border-[3px] border-[var(--border-strong)] border-t-[var(--accent)]" style={{ animation: 'spin-slow .8s linear infinite' }} />
          <div className="text-[14px] font-medium">{host} wird geladen …</div>
          {state === 'slow' && (
            <div className="pointer-events-auto flex flex-col items-center gap-2">
              <div className="muted flex items-center gap-1 text-[13px]">
                <Hourglass size={13} /> Das dauert ungewöhnlich lange.
              </div>
              {external}
            </div>
          )}
        </div>
      )}
      {state === 'loaded' && hint && (
        <div className="glass absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl px-3 py-2 text-[12px] text-[var(--text)] shadow-lg">
          <Info size={15} className="shrink-0 text-[var(--accent)]" />
          <span className="min-w-0 flex-1">
            {inFrameNavs > 0
              ? 'Du bist innerhalb der Website weiternavigiert – die Adresse oben zeigt den Einstieg.'
              : 'Seite bleibt leer oder zeigt einen Fehler? Viele Websites verbieten das Einbetten.'}
          </span>
          <a className="btn !h-8 shrink-0" href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={13} /> Safari
          </a>
          <button aria-label="Hinweis ausblenden" className="icon-btn !h-8 !w-8 shrink-0" onClick={() => setHint(false)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function ErrorPage({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center" style={{ background: 'var(--window-solid)' }}>
      <div className="muted">{icon}</div>
      <div className="max-w-[480px] text-[20px] font-semibold">{title}</div>
      <div className="muted max-w-[480px] text-[14px] leading-relaxed">{text}</div>
      {children}
    </div>
  );
}
