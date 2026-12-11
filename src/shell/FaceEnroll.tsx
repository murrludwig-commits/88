import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { FaceIdGlyph } from './FaceIdGlyph';
import { faceIdSupported, loadFaceModels, startCamera, stopCamera, sampleFace, averageDescriptor, saveFace } from '../os/faceid';
import { faceStats } from '../os/faceid';
import { useSettings } from '../stores/settings';
import { notify } from '../stores/notifications';

const SAMPLES = 8;
const TICKS = 48;

type Phase = 'intro' | 'loading' | 'scanning' | 'success' | 'error';

/** Face ID set-up sheet: circular camera preview with a tick ring that fills as good samples are captured. */
export function FaceEnroll({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const running = useRef(false);
  const [phase, setPhase] = useState<Phase>('intro');
  const [count, setCount] = useState(0);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (phase !== 'loading') return;
    setWaited(0);
    const t = setInterval(() => setWaited((w) => w + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(
    () => () => {
      running.current = false;
      stopCamera(stream.current);
    },
    [],
  );

  const start = async () => {
    if (!faceIdSupported()) {
      setError('In dieser Umgebung ist keine Kamera verfügbar (z. B. in der claude.ai-Vorschau oder ohne HTTPS). Öffne Aurora OS direkt in Safari oder als Web-App vom Home-Bildschirm.');
      setPhase('error');
      return;
    }
    setPhase('loading');
    try {
      await loadFaceModels();
      stream.current = await startCamera(video.current!);
    } catch (e) {
      const name = (e as Error).name;
      setError(
        name === 'NotAllowedError'
          ? 'Der Kamerazugriff wurde nicht erlaubt. Erlaube ihn in Safari über „aA“ → Website-Einstellungen → Kamera.'
          : name === 'NotFoundError'
            ? 'Es wurde keine Kamera gefunden.'
            : `Face ID konnte nicht starten (${(e as Error).message}).`,
      );
      setPhase('error');
      return;
    }
    setPhase('scanning');
    running.current = true;
    const samples: Float32Array[] = [];
    while (running.current && samples.length < SAMPLES) {
      const s = await sampleFace(video.current!).catch(() => null);
      if (!running.current) return;
      if (!s) setHint('Kein Gesicht erkannt – schau in die Kamera');
      else if (s.box.w < 0.22) setHint('Etwas näher an das iPad kommen');
      else if (Math.abs(s.box.x + s.box.w / 2 - 0.5) > 0.22 || Math.abs(s.box.y + s.box.h / 2 - 0.5) > 0.25) setHint('Gesicht in den Kreis bringen');
      else {
        samples.push(s.descriptor);
        setCount(samples.length);
        setHint(samples.length < SAMPLES ? 'Kopf langsam etwas im Kreis bewegen …' : '');
      }
      await new Promise((r) => setTimeout(r, 180));
    }
    if (!running.current) return;
    await saveFace(averageDescriptor(samples));
    useSettings.getState().setUser({ faceId: true });
    stopCamera(stream.current);
    setPhase('success');
    notify({ title: 'Face ID eingerichtet', body: 'Du kannst Aurora OS jetzt mit deinem Gesicht entsperren.', appId: 'settings', icon: '🙂' });
    setTimeout(onClose, 1800);
  };

  const lit = Math.round((count / SAMPLES) * TICKS);

  return (
    <motion.div className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="relative flex w-[min(420px,100%)] flex-col items-center gap-4 rounded-[28px] bg-[#111] p-6 text-center text-white shadow-2xl" initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }}>
        <button aria-label="Schließen" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/10" onClick={onClose}>
          <X size={16} />
        </button>
        <div className="text-[20px] font-semibold">Face ID einrichten</div>

        <div className="relative h-[260px] w-[260px]">
          {/* tick ring */}
          <svg className="absolute inset-0" viewBox="0 0 260 260">
            {Array.from({ length: TICKS }).map((_, i) => {
              const a = (i / TICKS) * Math.PI * 2 - Math.PI / 2;
              const on = i < lit || phase === 'success';
              return (
                <line
                  key={i}
                  x1={130 + Math.cos(a) * 112}
                  y1={130 + Math.sin(a) * 112}
                  x2={130 + Math.cos(a) * 126}
                  y2={130 + Math.sin(a) * 126}
                  stroke={on ? '#30d158' : 'rgba(255,255,255,.25)'}
                  strokeWidth={4}
                  strokeLinecap="round"
                  style={{ transition: 'stroke .25s' }}
                />
              );
            })}
          </svg>
          {/* circular, mirrored camera preview */}
          <div className="absolute inset-[24px] overflow-hidden rounded-full bg-[#222]">
            <video ref={video} className="h-full w-full object-cover" style={{ transform: 'scaleX(-1)', opacity: phase === 'scanning' ? 1 : 0.25, transition: 'opacity .3s' }} playsInline muted />
          </div>
          {phase !== 'scanning' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <FaceIdGlyph state={phase === 'success' ? 'success' : phase === 'error' ? 'fail' : phase === 'loading' ? 'scanning' : 'idle'} size={110} />
            </div>
          )}
        </div>

        <div className="min-h-[44px] max-w-[340px] text-[14px] leading-snug text-white/75">
          {phase === 'intro' && 'Die Erkennung läuft vollständig auf diesem iPad. Gespeichert wird nur ein Zahlenmuster deines Gesichts – kein Foto.'}
          {phase === 'loading' && (waited < 10 ? 'Kamera und Erkennungsmodell werden gestartet …' : `Das Erkennungsmodell (ca. 7 MB) lädt noch … ${waited} s – bei langsamem Internet kann das eine Minute dauern.`)}
          {phase === 'scanning' && (hint || `Aufnahme ${count} von ${SAMPLES}`)}
          {phase === 'success' && 'Face ID ist eingerichtet.'}
          {phase === 'scanning' && (
            <div className="mt-1 text-[11px] text-white/45" data-testid="face-stats">
              {faceStats.frames - faceStats.darkFrames === 0 && faceStats.frames > 5
                ? 'Die Kamera liefert noch kein Bild – Kamera-Erlaubnis in Safari prüfen („aA“ → Website-Einstellungen).'
                : `Bilder geprüft: ${faceStats.frames} · Gesicht gefunden: ${faceStats.faces} · Rechenweg: ${faceStats.backend === 'cpu' ? 'Prozessor' : 'Grafik'}`}
            </div>
          )}
          {phase === 'error' && error}
        </div>

        {phase === 'intro' && (
          <button className="h-11 w-full rounded-2xl bg-[#0a84ff] text-[16px] font-semibold" onClick={start}>
            Los geht's
          </button>
        )}
        {phase === 'error' && (
          <button className="h-11 w-full rounded-2xl bg-white/15 text-[16px] font-semibold" onClick={onClose}>
            Schließen
          </button>
        )}
        <div className="text-[11px] leading-snug text-white/40">Hinweis: Ohne Tiefenkamera ist dies eine Komfortfunktion und weniger sicher als Apples Face ID. Dein PIN bleibt immer als Alternative.</div>
      </motion.div>
    </motion.div>
  );
}
