import { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Trash2, RefreshCw, Wind, Droplets, Thermometer, ChevronLeft, MapPin } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWeather, describeCode, searchPlaces, type Place, type Forecast } from '../../stores/weather';
import { useSplitView } from '../../os/hooks';
import { useUI } from '../../stores/ui';

const WEEKDAY = (d: string, i: number) => (i === 0 ? 'Heute' : new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', ''));

/** Sky gradient matched to the weather and time of day */
function sky(f?: Forecast) {
  if (!f) return 'linear-gradient(180deg,#3a7bd5,#6aa9ff)';
  const { code, isDay } = f.current;
  if (!isDay) return 'linear-gradient(180deg,#0b1533,#28365f)';
  if (code >= 61 || (code >= 51 && code <= 57)) return 'linear-gradient(180deg,#4a5a70,#7d8ea6)';
  if (code >= 71 && code <= 86) return 'linear-gradient(180deg,#8fa3bd,#c9d6e6)';
  if (code >= 3) return 'linear-gradient(180deg,#5d7896,#9db3cc)';
  return 'linear-gradient(180deg,#2f80ed,#72b5ff)';
}

export default function Weather({ params }: WindowProps) {
  const w = useWeather();
  const mobile = useSplitView();
  const [showList, setShowList] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [searchError, setSearchError] = useState('');
  const openMenu = useUI((u) => u.openContextMenu);

  const place = w.places.find((p) => p.id === w.selected) ?? w.places[0];
  const f = w.forecasts[place.id];

  useEffect(() => {
    if (params?.placeId && typeof params.placeId === 'string') w.select(params.placeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    void w.load(place.id);
    const t = setInterval(() => void w.load(place.id), 15 * 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.id, w.liveData]);

  useEffect(() => {
    w.places.forEach((p) => void w.load(p.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.places.length]);

  const search = async () => {
    if (!query.trim()) return;
    setSearchError('');
    try {
      const r = await searchPlaces(query.trim());
      setResults(r);
      if (!r.length) setSearchError('Kein Ort gefunden');
    } catch {
      setResults([]);
      setSearchError('Ortssuche braucht Internet – hier gerade nicht verfügbar.');
    }
  };

  const hours = useMemo(() => (f ? f.hourly.slice(0, 24) : []), [f]);
  const range = useMemo(() => {
    if (!f) return [0, 1];
    return [Math.min(...f.daily.map((d) => d.min)), Math.max(...f.daily.map((d) => d.max))];
  }, [f]);

  const sidebar = (
    <div className={`sidebar flex shrink-0 flex-col gap-1 p-2 ${mobile ? 'w-full' : 'w-[250px]'}`}>
      <form className="relative mb-1" onSubmit={(e) => (e.preventDefault(), void search())}>
        <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input className="input pl-8" placeholder="Stadt suchen" aria-label="Stadt suchen" value={query} onChange={(e) => (setQuery(e.target.value), setResults(null))} />
      </form>
      {results && (
        <div className="card mb-2 overflow-hidden">
          {results.map((r) => (
            <button
              key={r.id}
              className="flex w-full items-center gap-2 border-b border-[var(--border)] px-3 py-2.5 text-left last:border-0 hover:bg-[var(--hover)]"
              onClick={() => (w.addPlace(r), setResults(null), setQuery(''), setShowList(false))}
            >
              <Plus size={14} className="text-[var(--accent)]" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">{r.name}</span>
                <span className="muted block truncate text-[11px]">{r.region}</span>
              </span>
            </button>
          ))}
          {searchError && <div className="muted px-3 py-2.5 text-[12px]">{searchError}</div>}
        </div>
      )}
      {w.places.map((p) => {
        const pf = w.forecasts[p.id];
        const d = pf && describeCode(pf.current.code, pf.current.isDay);
        return (
          <button
            key={p.id}
            className="relative overflow-hidden rounded-2xl p-3 text-left text-white shadow-sm"
            style={{ background: sky(pf), outline: p.id === place.id && !mobile ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }}
            onClick={() => (w.select(p.id), setShowList(false))}
            onContextMenu={(e) => {
              e.preventDefault();
              openMenu(e.clientX, e.clientY, [{ label: 'Ort entfernen', danger: true, disabled: w.places.length < 2, onClick: () => w.removePlace(p.id) }]);
            }}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[15px] font-semibold">{p.name}</div>
                <div className="text-[11px] opacity-80">{d?.label ?? '…'}</div>
              </div>
              <div className="text-[30px] font-light leading-none">{pf ? `${pf.current.temp}°` : '–'}</div>
            </div>
            {pf && (
              <div className="mt-2 text-[11px] opacity-85">
                H {pf.daily[0].max}° T {pf.daily[0].min}° {pf.demo && '· Demo'}
              </div>
            )}
          </button>
        );
      })}
      <label className="muted mt-auto flex items-center justify-between gap-2 px-1 pt-2 text-[11px]">
        <span>Echte Daten (Open-Meteo)</span>
        <button role="switch" aria-checked={w.liveData} aria-label="Echte Wetterdaten" className={`switch ${w.liveData ? 'on' : ''}`} onClick={() => w.setLive(!w.liveData)} />
      </label>
    </div>
  );

  const d = f && describeCode(f.current.code, f.current.isDay);
  const detail = (
    <div className="scroll relative min-w-0 flex-1 text-white" style={{ background: sky(f) }}>
      <div className="mx-auto flex max-w-[640px] flex-col gap-4 px-5 py-6">
        <div className="flex items-center justify-between">
          {mobile ? (
            <button className="flex size-10 items-center justify-center rounded-full bg-white/20" aria-label="Orte" onClick={() => setShowList(true)}>
              <ChevronLeft size={18} />
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {w.places.length > 1 && (
              <button className="flex size-10 items-center justify-center rounded-full bg-white/20" aria-label="Ort entfernen" onClick={() => w.removePlace(place.id)}>
                <Trash2 size={16} />
              </button>
            )}
            <button className="flex size-10 items-center justify-center rounded-full bg-white/20" aria-label="Aktualisieren" onClick={() => void w.load(place.id, true)}>
              <RefreshCw size={16} className={w.loading[place.id] ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 text-[26px] font-medium">
            <MapPin size={18} className="opacity-80" /> {place.name}
          </div>
          <div className="text-[86px] font-thin leading-none" data-testid="weather-temp">
            {f ? `${f.current.temp}°` : '–'}
          </div>
          <div className="text-[18px]">{d ? `${d.icon} ${d.label}` : 'Lädt …'}</div>
          {f && (
            <div className="text-[15px] opacity-90">
              H {f.daily[0].max}° · T {f.daily[0].min}°
            </div>
          )}
          {f?.demo && (
            <div className="mx-auto mt-2 w-fit rounded-full bg-black/25 px-3 py-1 text-[11px]" data-testid="weather-demo">
              Demo-Daten – {w.liveData ? 'keine Internetverbindung zu Open-Meteo' : 'echte Daten ausgeschaltet'}
            </div>
          )}
        </div>

        {f && (
          <>
            <div className="rounded-2xl bg-white/15 p-3 backdrop-blur-md">
              <div className="mb-2 border-b border-white/20 pb-2 text-[12px] opacity-90">Stündliche Vorhersage</div>
              <div className="scroll flex gap-4 overflow-x-auto pb-1">
                {hours.map((h, i) => {
                  const hd = describeCode(h.code, new Date(h.time).getHours() > 6 && new Date(h.time).getHours() < 19);
                  return (
                    <div key={h.time} className="flex shrink-0 flex-col items-center gap-1 text-[13px]">
                      <span className="opacity-85">{i === 0 ? 'Jetzt' : `${new Date(h.time).getHours()} Uhr`}</span>
                      <span className="text-[20px]">{hd.icon}</span>
                      <span className="font-semibold">{h.temp}°</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white/15 p-3 backdrop-blur-md">
              <div className="mb-1 border-b border-white/20 pb-2 text-[12px] opacity-90">7-Tage-Vorhersage</div>
              {f.daily.map((day, i) => {
                const dd = describeCode(day.code);
                const span = range[1] - range[0] || 1;
                return (
                  <div key={day.date} className="flex items-center gap-3 border-b border-white/10 py-2.5 text-[15px] last:border-0">
                    <span className="w-14 font-medium">{WEEKDAY(day.date, i)}</span>
                    <span className="flex w-14 flex-col items-center text-[20px] leading-none">
                      {dd.icon}
                      {day.rain >= 20 && <span className="text-[10px] font-semibold text-[#9fd8ff]">{day.rain} %</span>}
                    </span>
                    <span className="w-9 text-right opacity-75">{day.min}°</span>
                    <span className="relative h-1.5 flex-1 rounded-full bg-white/20">
                      <span
                        className="absolute h-full rounded-full"
                        style={{ left: `${((day.min - range[0]) / span) * 100}%`, right: `${100 - ((day.max - range[0]) / span) * 100}%`, background: 'linear-gradient(90deg,#7fd3ff,#ffd166,#ff8a3d)' }}
                      />
                    </span>
                    <span className="w-9 font-semibold">{day.max}°</span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                [Thermometer, 'Gefühlt', `${f.current.feels}°`],
                [Wind, 'Wind', `${f.current.wind} km/h`],
                [Droplets, 'Feuchte', `${f.current.humidity} %`],
              ].map(([Icon, label, value]) => {
                const I = Icon as React.ComponentType<{ size?: number }>;
                return (
                  <div key={label as string} className="rounded-2xl bg-white/15 p-3 backdrop-blur-md">
                    <div className="flex items-center gap-1 text-[11px] uppercase opacity-80">
                      <I size={12} /> {label as string}
                    </div>
                    <div className="mt-1 text-[24px] font-medium">{value as string}</div>
                  </div>
                );
              })}
            </div>
            <div className="text-center text-[11px] opacity-75">
              {f.demo ? 'Simulierte Werte' : `Daten: Open-Meteo.com · aktualisiert ${new Date(f.fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`}
            </div>
          </>
        )}
      </div>
    </div>
  );

  return <div className="flex h-full">{mobile ? (showList ? sidebar : detail) : (<>{sidebar}{detail}</>)}</div>;
}
