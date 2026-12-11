/**
 * Weather from Open-Meteo (free, no API key, no account). Only the coordinates of the chosen
 * places are sent. Where the network is blocked (e.g. inside the claude.ai viewer) the app falls
 * back to clearly labelled demo data, so nothing breaks.
 */
import { userLocalStorage } from '../os/accounts';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { uid, toDateKey } from '../os/utils';

export interface Place {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}
export interface Forecast {
  demo: boolean;
  fetchedAt: number;
  current: { temp: number; feels: number; code: number; wind: number; humidity: number; isDay: boolean };
  hourly: { time: string; temp: number; code: number }[];
  daily: { date: string; code: number; max: number; min: number; rain: number }[];
}

/** WMO weather interpretation codes → German label + emoji */
export function describeCode(code: number, isDay = true): { label: string; icon: string } {
  if (code === 0) return { label: 'Klar', icon: isDay ? '☀️' : '🌙' };
  if (code <= 2) return { label: 'Teilweise bewölkt', icon: isDay ? '⛅️' : '☁️' };
  if (code === 3) return { label: 'Bewölkt', icon: '☁️' };
  if (code <= 48) return { label: 'Nebel', icon: '🌫️' };
  if (code <= 57) return { label: 'Nieselregen', icon: '🌦️' };
  if (code <= 67) return { label: 'Regen', icon: '🌧️' };
  if (code <= 77) return { label: 'Schnee', icon: '🌨️' };
  if (code <= 82) return { label: 'Regenschauer', icon: '🌦️' };
  if (code <= 86) return { label: 'Schneeschauer', icon: '🌨️' };
  return { label: 'Gewitter', icon: '⛈️' };
}

export const BERLIN: Place = { id: 'berlin', name: 'Berlin', region: 'Deutschland', lat: 52.52, lon: 13.405 };

/* ------------------------------------------------------------------ demo fallback */

function demoForecast(place: Place, now = new Date()): Forecast {
  let seed = [...(place.name + toDateKey(now))].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const month = now.getMonth();
  // rough climate: colder further north
  const base = [2, 3, 7, 12, 16, 20, 22, 21, 17, 12, 6, 3][month] + (50 - place.lat) * 0.6;
  const codes = base < 4 ? [0, 2, 3, 61, 71] : [0, 1, 2, 3, 61, 80];
  const at = (h: number) => Math.round(base + Math.sin(((h - 9) / 24) * Math.PI * 2) * 4 + (rnd() - 0.5) * 2);
  const hour = now.getHours();
  const hourly = Array.from({ length: 24 }).map((_, i) => {
    const d = new Date(now);
    d.setHours(hour + i, 0, 0, 0);
    return { time: d.toISOString(), temp: at(hour + i), code: codes[Math.floor(rnd() * codes.length)] };
  });
  const daily = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const mid = base + (rnd() - 0.5) * 6;
    return { date: toDateKey(d), code: codes[Math.floor(rnd() * codes.length)], max: Math.round(mid + 4), min: Math.round(mid - 4), rain: Math.round(rnd() * 80) };
  });
  return {
    demo: true,
    fetchedAt: Date.now(),
    current: { temp: hourly[0].temp, feels: hourly[0].temp - 2, code: hourly[0].code, wind: Math.round(5 + rnd() * 20), humidity: Math.round(50 + rnd() * 40), isDay: hour > 6 && hour < 19 },
    hourly,
    daily,
  };
}

/* ------------------------------------------------------------------ network */

async function fetchJson(url: string, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function fetchForecast(p: Place): Promise<Forecast> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}` +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day' +
    '&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    '&timezone=auto&forecast_days=7&forecast_hours=24';
  const j = await fetchJson(url);
  const c = j.current;
  return {
    demo: false,
    fetchedAt: Date.now(),
    current: { temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), code: c.weather_code, wind: Math.round(c.wind_speed_10m), humidity: Math.round(c.relative_humidity_2m), isDay: !!c.is_day },
    hourly: (j.hourly.time as string[]).map((time, i) => ({ time, temp: Math.round(j.hourly.temperature_2m[i]), code: j.hourly.weather_code[i] })),
    daily: (j.daily.time as string[]).map((date, i) => ({
      date,
      code: j.daily.weather_code[i],
      max: Math.round(j.daily.temperature_2m_max[i]),
      min: Math.round(j.daily.temperature_2m_min[i]),
      rain: Math.round(j.daily.precipitation_probability_max[i] ?? 0),
    })),
  };
}

/** Place search via Open-Meteo geocoding (German names). Throws when offline. */
export async function searchPlaces(q: string): Promise<Place[]> {
  const j = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=de&format=json`);
  return ((j.results ?? []) as { id: number; name: string; admin1?: string; country?: string; latitude: number; longitude: number }[]).map((r) => ({
    id: String(r.id),
    name: r.name,
    region: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/* ------------------------------------------------------------------ store */

interface WeatherState {
  places: Place[];
  selected: string;
  liveData: boolean;
  forecasts: Record<string, Forecast>;
  loading: Record<string, boolean>;
  addPlace: (p: Place) => void;
  removePlace: (id: string) => void;
  select: (id: string) => void;
  setLive: (v: boolean) => void;
  load: (id: string, force?: boolean) => Promise<Forecast>;
}

const FRESH_MS = 15 * 60_000;

export const useWeather = create<WeatherState>()(
  persist(
    (set, get) => ({
      places: [BERLIN],
      selected: BERLIN.id,
      liveData: true,
      forecasts: {},
      loading: {},
      addPlace: (p) => set((s) => ({ places: s.places.some((x) => x.id === p.id) ? s.places : [...s.places, p], selected: p.id })),
      removePlace: (id) =>
        set((s) => {
          const places = s.places.filter((p) => p.id !== id);
          return { places: places.length ? places : [BERLIN], selected: s.selected === id ? (places[0] ?? BERLIN).id : s.selected };
        }),
      select: (selected) => set({ selected }),
      setLive: (liveData) => set({ liveData, forecasts: {} }),
      load: async (id, force = false) => {
        const place = get().places.find((p) => p.id === id) ?? BERLIN;
        const cached = get().forecasts[id];
        if (cached && !force && Date.now() - cached.fetchedAt < FRESH_MS && (!cached.demo || !get().liveData)) return cached;
        set((s) => ({ loading: { ...s.loading, [id]: true } }));
        let f: Forecast;
        try {
          if (!get().liveData) throw new Error('offline by choice');
          f = await fetchForecast(place);
        } catch {
          f = demoForecast(place);
        }
        set((s) => ({ forecasts: { ...s.forecasts, [id]: f }, loading: { ...s.loading, [id]: false } }));
        return f;
      },
    }),
    {
      name: 'aurora.weather',
      storage: createJSONStorage(() => userLocalStorage),
      partialize: ({ places, selected, liveData }) => ({ places, selected, liveData }),
    },
  ),
);

/** Find a place for a free-text name: saved places first, then the geocoder. */
export async function resolvePlace(name: string): Promise<Place> {
  const q = name.trim().toLowerCase();
  const saved = useWeather.getState().places.find((p) => p.name.toLowerCase() === q || p.name.toLowerCase().includes(q));
  if (saved || !q) return saved ?? useWeather.getState().places[0] ?? BERLIN;
  const found = await searchPlaces(name).catch(() => []);
  if (!found[0]) throw new Error(`Ort „${name}“ nicht gefunden (ohne Internet kenne ich nur gespeicherte Orte)`);
  return found[0];
}

export const newPlaceId = () => uid('pl');
