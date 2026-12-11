/**
 * Karten: OpenStreetMap tiles via Leaflet (BSD-2). Search uses Nominatim (OpenStreetMap's
 * geocoder) – only on an explicit search, as its usage policy asks. Saved places stay local.
 */
import { userLocalStorage } from '../../os/accounts';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Search, Star, LocateFixed, CloudSun, Trash2, X, Navigation, ChevronLeft, List } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { uid } from '../../os/utils';
import { openApp } from '../../stores/windows';
import { useWeather } from '../../stores/weather';
import { useSplitView } from '../../os/hooks';

export interface MapPlace {
  id: string;
  name: string;
  detail: string;
  lat: number;
  lon: number;
}
interface MapsState {
  saved: MapPlace[];
  view: { lat: number; lon: number; zoom: number };
  save: (p: MapPlace) => void;
  remove: (id: string) => void;
  setView: (v: MapsState['view']) => void;
}
export const useMaps = create<MapsState>()(
  persist(
    (set) => ({
      saved: [{ id: 'home', name: 'Brandenburger Tor', detail: 'Pariser Platz, Berlin', lat: 52.5163, lon: 13.3777 }],
      view: { lat: 52.5163, lon: 13.3777, zoom: 13 },
      save: (p) => set((s) => ({ saved: s.saved.some((x) => x.id === p.id) ? s.saved : [...s.saved, p] })),
      remove: (id) => set((s) => ({ saved: s.saved.filter((p) => p.id !== id) })),
      setView: (view) => set({ view }),
    }),
    { name: 'aurora.maps', storage: createJSONStorage(() => userLocalStorage), partialize: ({ saved, view }) => ({ saved, view }) },
  ),
);

/** Geocode free text with Nominatim. Throws when offline. */
export async function geocode(q: string): Promise<MapPlace[]> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=de&q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = (await r.json()) as { place_id: number; name: string; display_name: string; lat: string; lon: string }[];
  return j.map((x) => ({
    id: `osm-${x.place_id}`,
    name: x.name || x.display_name.split(',')[0],
    detail: x.display_name.split(',').slice(1, 4).join(',').trim(),
    lat: Number(x.lat),
    lon: Number(x.lon),
  }));
}

const pinIcon = (color: string) =>
  L.divIcon({
    className: '',
    iconSize: [30, 40],
    iconAnchor: [15, 38],
    html: `<svg width="30" height="40" viewBox="0 0 30 40"><path d="M15 39C15 39 28 24 28 14A13 13 0 0 0 2 14C2 24 15 39 15 39Z" fill="${color}" stroke="white" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="white"/></svg>`,
  });

export default function Maps({ params }: WindowProps) {
  const st = useMaps();
  const mobile = useSplitView();
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<MapPlace[] | null>(null);
  const [selected, setSelected] = useState<MapPlace | null>(null);
  const [status, setStatus] = useState('');
  const [tilesOk, setTilesOk] = useState<boolean | null>(null);
  const [showSide, setShowSide] = useState(!mobile);

  /* ---- create the map once ---- */
  useEffect(() => {
    if (!holder.current) return;
    const v = useMaps.getState().view;
    const map = L.map(holder.current, { zoomControl: false, attributionControl: true }).setView([v.lat, v.lon], v.zoom);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
    }).addTo(map);
    let loaded = 0;
    let failed = 0;
    tiles.on('tileload', () => (loaded++, setTilesOk(true)));
    tiles.on('tileerror', () => {
      failed++;
      if (!loaded && failed >= 4) setTilesOk(false);
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('moveend', () => {
      const c = map.getCenter();
      useMaps.getState().setView({ lat: c.lat, lon: c.lng, zoom: map.getZoom() });
    });
    // long-press / right-click drops a pin
    map.on('contextmenu', (e: L.LeafletMouseEvent) => {
      setSelected({ id: uid('pin'), name: 'Markierter Ort', detail: `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`, lat: e.latlng.lat, lon: e.latlng.lng });
    });
    mapRef.current = map;
    // the window can resize (split view, rotation, window resize)
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(holder.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  /* ---- markers ---- */
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    st.saved.forEach((p) => L.marker([p.lat, p.lon], { icon: pinIcon('#ff9f0a'), title: p.name }).on('click', () => setSelected(p)).addTo(layer));
    results?.filter((p) => !st.saved.some((x) => x.id === p.id)).forEach((p) => L.marker([p.lat, p.lon], { icon: pinIcon('#8e8e93'), title: p.name }).on('click', () => setSelected(p)).addTo(layer));
    if (selected && !st.saved.some((s) => s.id === selected.id)) L.marker([selected.lat, selected.lon], { icon: pinIcon('#ff3b30'), title: selected.name }).addTo(layer);
  }, [st.saved, results, selected]);

  const fly = (p: MapPlace, zoom = 15) => {
    setSelected(p);
    mapRef.current?.flyTo([p.lat, p.lon], zoom, { duration: 0.8 });
    if (mobile) setShowSide(false);
  };

  const search = async (text = q) => {
    if (!text.trim()) return;
    setStatus('Suche …');
    try {
      const r = await geocode(text.trim());
      setResults(r);
      setStatus(r.length ? '' : 'Nichts gefunden');
      if (r[0]) fly(r[0], 14);
    } catch {
      setResults([]);
      setStatus('Suche braucht Internet – hier gerade nicht verfügbar.');
    }
  };

  useEffect(() => {
    if (typeof params?.query === 'string' && params.query) {
      setQ(params.query);
      void search(params.query);
    }
    if (typeof params?.lat === 'number' && typeof params?.lon === 'number') {
      fly({ id: uid('pin'), name: (params.name as string) ?? 'Ort', detail: '', lat: params.lat, lon: params.lon }, 14);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const locate = () => {
    if (!navigator.geolocation) return setStatus('Standort wird hier nicht unterstützt.');
    setStatus('Standort wird bestimmt …');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStatus('');
        fly({ id: uid('pin'), name: 'Mein Standort', detail: `± ${Math.round(pos.coords.accuracy)} m`, lat: pos.coords.latitude, lon: pos.coords.longitude }, 16);
      },
      () => setStatus('Standort nicht verfügbar – erlaube ihn in Safari (aA → Website-Einstellungen).'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const isSaved = selected && st.saved.some((s) => s.id === selected.id);

  return (
    <div className="relative flex h-full">
      {showSide && (
        <div className={`sidebar z-[500] flex shrink-0 flex-col gap-1 p-2 ${mobile ? 'absolute inset-0' : 'w-[260px]'}`}>
          <div className="flex items-center gap-2">
            <form className="relative flex-1" onSubmit={(e) => (e.preventDefault(), void search())}>
              <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input className="input pl-8" placeholder="Ort oder Adresse" aria-label="Karte durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
            {mobile && (
              <button className="icon-btn" aria-label="Karte zeigen" onClick={() => setShowSide(false)}>
                <X size={17} />
              </button>
            )}
          </div>
          {status && <div className="muted px-1 py-1 text-[12px]" data-testid="maps-status">{status}</div>}
          {results && results.length > 0 && (
            <>
              <div className="sidebar-title">Ergebnisse</div>
              {results.map((p) => (
                <button key={p.id} className="sidebar-item !h-auto !py-1.5" onClick={() => fly(p)}>
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-[13px] font-medium">{p.name}</span>
                    <span className="muted block truncate text-[11px]">{p.detail}</span>
                  </span>
                </button>
              ))}
            </>
          )}
          <div className="sidebar-title">Gesicherte Orte</div>
          {st.saved.map((p) => (
            <button key={p.id} className="sidebar-item !h-auto !py-1.5" onClick={() => fly(p)}>
              <Star size={14} className="shrink-0 text-[#ff9f0a]" fill="#ff9f0a" />
              <span className="min-w-0 text-left">
                <span className="block truncate text-[13px] font-medium">{p.name}</span>
                <span className="muted block truncate text-[11px]">{p.detail}</span>
              </span>
            </button>
          ))}
          {!st.saved.length && <div className="muted px-2 text-[12px]">Noch keine. Wähle einen Ort und tippe auf „Sichern“.</div>}
          <div className="muted mt-auto px-1 text-[10px] leading-snug">Lange auf die Karte drücken setzt eine Markierung. Kartendaten © OpenStreetMap-Mitwirkende.</div>
        </div>
      )}

      <div className="relative min-w-0 flex-1">
        <div ref={holder} className="absolute inset-0" data-testid="map" style={{ background: '#e8eef2' }} />
        <div className="absolute left-3 top-3 z-[450] flex gap-2">
          {!showSide && (
            <button className="glass flex size-11 items-center justify-center rounded-full shadow" aria-label="Suche und Orte" onClick={() => setShowSide(true)}>
              {mobile ? <List size={18} /> : <ChevronLeft size={18} className="rotate-180" />}
            </button>
          )}
          {showSide && !mobile && (
            <button className="glass flex size-11 items-center justify-center rounded-full shadow" aria-label="Seitenleiste ausblenden" onClick={() => setShowSide(false)}>
              <ChevronLeft size={18} />
            </button>
          )}
          <button className="glass flex size-11 items-center justify-center rounded-full shadow" aria-label="Mein Standort" onClick={locate}>
            <LocateFixed size={18} />
          </button>
        </div>
        {tilesOk === false && (
          <div className="absolute inset-0 z-[440] flex items-center justify-center p-6">
            <div className="card max-w-[340px] p-4 text-center text-[13px]" data-testid="maps-offline">
              <b>Karte braucht Internet.</b>
              <div className="muted mt-1">Die Kartenbilder kommen von OpenStreetMap. In dieser Ansicht ist das Internet gesperrt – in Safari oder als Home-Bildschirm-App funktioniert die Karte.</div>
            </div>
          </div>
        )}
        {selected && (
          <div className="glass absolute inset-x-3 bottom-3 z-[460] mx-auto max-w-[440px] rounded-2xl p-3 shadow-lg" data-testid="maps-card">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[16px] font-semibold">{selected.name}</div>
                <div className="muted truncate text-[12px]">{selected.detail || `${selected.lat.toFixed(4)}, ${selected.lon.toFixed(4)}`}</div>
              </div>
              <button className="icon-btn" aria-label="Schließen" onClick={() => setSelected(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {isSaved ? (
                <button className="btn" onClick={() => (st.remove(selected.id), setSelected(null))}>
                  <Trash2 size={14} /> Entfernen
                </button>
              ) : (
                <button className="btn btn-primary" onClick={() => st.save(selected)}>
                  <Star size={14} /> Sichern
                </button>
              )}
              <button
                className="btn"
                onClick={() => {
                  const w = useWeather.getState();
                  const id = `map-${selected.lat.toFixed(2)}-${selected.lon.toFixed(2)}`;
                  w.addPlace({ id, name: selected.name, region: selected.detail, lat: selected.lat, lon: selected.lon });
                  openApp('weather', { placeId: id });
                }}
              >
                <CloudSun size={14} /> Wetter hier
              </button>
              <a className="btn" href={`https://maps.apple.com/?daddr=${selected.lat},${selected.lon}`} target="_blank" rel="noopener noreferrer">
                <Navigation size={14} /> Route in Karten-App
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
