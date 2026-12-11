import { useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import type { WindowProps } from '../../os/types';

/** factor = value of 1 unit in the base unit; temperature is handled separately. */
const CATEGORIES: Record<string, { label: string; units: Record<string, [string, number]> }> = {
  length: { label: 'Länge', units: { mm: ['Millimeter', 0.001], cm: ['Zentimeter', 0.01], m: ['Meter', 1], km: ['Kilometer', 1000], in: ['Zoll', 0.0254], ft: ['Fuß', 0.3048], yd: ['Yard', 0.9144], mi: ['Meile', 1609.344] } },
  mass: { label: 'Gewicht', units: { mg: ['Milligramm', 1e-6], g: ['Gramm', 0.001], kg: ['Kilogramm', 1], t: ['Tonne', 1000], oz: ['Unze', 0.028349523125], lb: ['Pfund (lb)', 0.45359237] } },
  temp: { label: 'Temperatur', units: { c: ['Celsius', 1], f: ['Fahrenheit', 1], k: ['Kelvin', 1] } },
  volume: { label: 'Volumen', units: { ml: ['Milliliter', 0.001], l: ['Liter', 1], m3: ['Kubikmeter', 1000], tsp: ['Teelöffel', 0.005], tbsp: ['Esslöffel', 0.015], cup: ['Tasse (US)', 0.2365882365], gal: ['Gallone (US)', 3.785411784] } },
  speed: { label: 'Geschwindigkeit', units: { ms: ['m/s', 1], kmh: ['km/h', 1 / 3.6], mph: ['mph', 0.44704], kn: ['Knoten', 0.514444] } },
  area: { label: 'Fläche', units: { cm2: ['cm²', 1e-4], m2: ['m²', 1], a: ['Ar', 100], ha: ['Hektar', 1e4], km2: ['km²', 1e6], acre: ['Acre', 4046.8564224] } },
  data: { label: 'Daten', units: { B: ['Byte', 1], KB: ['Kilobyte', 1e3], MB: ['Megabyte', 1e6], GB: ['Gigabyte', 1e9], TB: ['Terabyte', 1e12], KiB: ['Kibibyte', 1024], MiB: ['Mebibyte', 1024 ** 2], GiB: ['Gibibyte', 1024 ** 3] } },
  time: { label: 'Zeit', units: { s: ['Sekunden', 1], min: ['Minuten', 60], h: ['Stunden', 3600], d: ['Tage', 86400], w: ['Wochen', 604800], y: ['Jahre (365 d)', 31536000] } },
};

export function convert(cat: string, from: string, to: string, v: number) {
  if (cat === 'temp') {
    const c = from === 'c' ? v : from === 'f' ? ((v - 32) * 5) / 9 : v - 273.15;
    return to === 'c' ? c : to === 'f' ? (c * 9) / 5 + 32 : c + 273.15;
  }
  const u = CATEGORIES[cat].units;
  return (v * u[from][1]) / u[to][1];
}
const fmt = (n: number) => (!Number.isFinite(n) ? '–' : Math.abs(n) >= 1e9 || (Math.abs(n) < 1e-4 && n !== 0) ? n.toExponential(4).replace('.', ',') : n.toLocaleString('de-DE', { maximumFractionDigits: 6 }));

export default function Units(_: WindowProps) {
  const [cat, setCat] = useState('length');
  const keys = Object.keys(CATEGORIES[cat].units);
  const [from, setFrom] = useState('m');
  const [to, setTo] = useState('ft');
  const [value, setValue] = useState('1');
  const pick = (c: string) => {
    const k = Object.keys(CATEGORIES[c].units);
    setCat(c);
    setFrom(k[c === 'temp' ? 0 : 2] ?? k[0]);
    setTo(k[c === 'temp' ? 1 : k.length - 1]);
  };
  const v = Number(value.replace(',', '.'));
  const result = convert(cat, from, to, v);
  const sel = (u: string, set: (v: string) => void, label: string) => (
    <select className="input !h-11" aria-label={label} value={u} onChange={(e) => set(e.target.value)}>
      {keys.map((k) => (
        <option key={k} value={k}>
          {CATEGORIES[cat].units[k][0]}
        </option>
      ))}
    </select>
  );
  return (
    <div className="scroll flex h-full flex-col gap-4 p-4">
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(CATEGORIES).map(([k, c]) => (
          <button key={k} className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${cat === k ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`} onClick={() => pick(k)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="card flex flex-col gap-3 p-4">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input className="input !h-14 text-[28px] font-light" inputMode="decimal" aria-label="Wert" value={value} onChange={(e) => setValue(e.target.value)} />
          {sel(from, setFrom, 'Von')}
        </div>
        <button className="icon-btn self-center" aria-label="Tauschen" onClick={() => (setFrom(to), setTo(from), setValue(String(Number(result.toPrecision(10))).replace('.', ',')))}>
          <ArrowUpDown size={18} />
        </button>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div className="flex h-14 items-center rounded-[10px] bg-[var(--accent)]/10 px-3 text-[28px] font-semibold tabular-nums" data-testid="unit-result">
            {fmt(result)}
          </div>
          {sel(to, setTo, 'Nach')}
        </div>
      </div>
      <div className="card">
        {keys.filter((k) => k !== from).map((k) => (
          <div key={k} className="flex justify-between border-b border-[var(--border)] px-3 py-2 text-[14px] last:border-0">
            <span className="muted">{CATEGORIES[cat].units[k][0]}</span>
            <span className="tabular-nums">{fmt(convert(cat, from, k, v))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
