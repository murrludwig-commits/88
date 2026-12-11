import { useEffect, useRef, useState } from 'react';
import { RotateCw, ExternalLink, Info } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindowCtx } from '../../shell/Window';
import { useWindows } from '../../stores/windows';

/**
 * Signalpult 8.5 – the user's own soundboard & tournament app, embedded unchanged.
 * It runs as its own document (public/apps/signalpult.html) so its storage keys,
 * audio engine and beamer/remote features stay exactly as they are.
 */
const SRC = './apps/signalpult.html';

export default function Signalpult({ focused }: WindowProps) {
  const { id } = useWindowCtx();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [info, setInfo] = useState(false);

  // Clicks inside an iframe never reach Aurora: when focus moves into this frame, bring the window to front.
  useEffect(() => {
    const onBlur = () => {
      setTimeout(() => {
        if (document.activeElement === frameRef.current) useWindows.getState().focus(id);
      });
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [id]);

  // When the window gets focus via the title bar, hand keyboard focus to the app (for its shortcuts).
  useEffect(() => {
    if (focused && loaded) frameRef.current?.focus();
  }, [focused, loaded]);

  return (
    <div className="relative flex h-full flex-col bg-[#eef1f6]">
      <div className="toolbar flex h-8 shrink-0 items-center gap-1 px-2 text-[12px]">
        <span className="muted mr-auto truncate">Signalpult 8.5 · Soundboard &amp; Turnier-Pult</span>
        <button className="icon-btn !h-8 !w-7" aria-label="Info" onClick={() => setInfo(!info)}>
          <Info size={14} />
        </button>
        <button
          className="icon-btn !h-8 !w-7"
          aria-label="Neu laden"
          onClick={() => {
            setLoaded(false);
            setReloadKey((k) => k + 1);
          }}
        >
          <RotateCw size={14} />
        </button>
        <a className="icon-btn !h-8 !w-7" aria-label="In eigenem Tab öffnen" href={SRC} target="_blank" rel="noopener noreferrer" title="In eigenem Browser-Tab öffnen">
          <ExternalLink size={14} />
        </a>
      </div>
      {info && (
        <div className="border-b border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-[12px] leading-snug">
          Signalpult läuft unverändert als eigene Seite in diesem Fenster. Einmal hineintippen, damit der Browser Ton erlaubt. Für Mikrofon-Aufnahmen
          (Teamnamen) und den Beamer auf einem zweiten Bildschirm funktioniert es am zuverlässigsten im eigenen Tab (Pfeil-Symbol oben rechts). Alle
          Einstellungen speichert Signalpult wie gewohnt auf diesem Gerät.
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <iframe
          key={reloadKey}
          ref={frameRef}
          title="Signalpult"
          src={SRC}
          className="absolute inset-0 h-full w-full border-0"
          allow="autoplay; microphone; fullscreen; clipboard-write"
          onLoad={() => setLoaded(true)}
        />
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#eef1f6] text-[#333]">
            <div className="h-6 w-6 rounded-full border-2 border-black/15 border-t-[#16a34a]" style={{ animation: 'spin-slow .8s linear infinite' }} />
            <span className="text-[12px]">Signalpult wird geladen …</span>
          </div>
        )}
      </div>
    </div>
  );
}
