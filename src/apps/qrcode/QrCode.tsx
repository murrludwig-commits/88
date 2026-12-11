import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Save } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useFs, PICTURES } from '../../stores/fs';
import { islandPush } from '../../stores/island';

type Mode = 'text' | 'url' | 'wifi' | 'contact';

/** Escape for the WIFI: and MECARD: formats. */
const esc = (s: string) => s.replace(/([\;,:"])/g, '\\$1');

export default function QrCode(_: WindowProps) {
  const [mode, setMode] = useState<Mode>('url');
  const [text, setText] = useState('https://www.openstreetmap.org');
  const [ssid, setSsid] = useState('');
  const [pass, setPass] = useState('');
  const [sec, setSec] = useState('WPA');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [mail, setMail] = useState('');

  const payload =
    mode === 'wifi' ? `WIFI:T:${sec};S:${esc(ssid)};P:${esc(pass)};;` : mode === 'contact' ? `MECARD:N:${esc(name)};TEL:${esc(phone)};EMAIL:${esc(mail)};;` : text;

  const qr = useMemo(() => {
    if (!payload.trim()) return null;
    try {
      const q = qrcode(0, 'M');
      q.addData(payload, 'Byte');
      q.make();
      return q;
    } catch {
      return null; // too long for a QR code
    }
  }, [payload]);

  const svg = useMemo(() => {
    if (!qr) return '';
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }, [qr]);

  const savePng = async () => {
    if (!qr) return;
    const n = qr.getModuleCount() + 8;
    const scale = 12;
    const c = document.createElement('canvas');
    c.width = c.height = n * scale;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let y = 0; y < n - 8; y++) for (let x = 0; x < n - 8; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
    useFs.getState().createFile(PICTURES, `QR-Code ${new Date().toLocaleString('de-DE').replace(/[/:]/g, '-')}.png`, c.toDataURL('image/png'));
    islandPush({ kind: 'system', icon: '🖼️', title: 'QR-Code gesichert', body: 'Im Finder unter Bilder und in Fotos' });
  };

  return (
    <div className="scroll flex h-full flex-col items-center gap-4 p-4">
      <div className="segmented">
        {([['url', 'Link'], ['text', 'Text'], ['wifi', 'WLAN'], ['contact', 'Kontakt']] as [Mode, string][]).map(([m, l]) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
            {l}
          </button>
        ))}
      </div>
      <div className="flex w-full max-w-[420px] flex-col gap-2">
        {mode === 'url' || mode === 'text' ? (
          <textarea className="input min-h-20 py-2" aria-label="Inhalt" placeholder={mode === 'url' ? 'https://…' : 'Text'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        ) : mode === 'wifi' ? (
          <>
            <input className="input" placeholder="Netzwerkname (SSID)" aria-label="Netzwerkname" value={ssid} onChange={(e) => setSsid(e.target.value)} />
            <input className="input" placeholder="Passwort" aria-label="WLAN-Passwort" value={pass} onChange={(e) => setPass(e.target.value)} />
            <select className="input" aria-label="Verschlüsselung" value={sec} onChange={(e) => setSec(e.target.value)}>
              <option value="WPA">WPA/WPA2/WPA3</option>
              <option value="WEP">WEP</option>
              <option value="nopass">Offen</option>
            </select>
          </>
        ) : (
          <>
            <input className="input" placeholder="Name" aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="input" placeholder="Telefon" aria-label="Telefon" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <input className="input" placeholder="E-Mail" aria-label="E-Mail" value={mail} onChange={(e) => setMail(e.target.value)} />
          </>
        )}
      </div>
      <div className="flex size-[260px] items-center justify-center rounded-2xl bg-white p-2 shadow-lg" data-testid="qr">
        {qr ? <img alt="QR-Code" className="size-full" style={{ imageRendering: 'pixelated' }} src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} /> : <span className="text-center text-[13px] text-[#888]">{payload.trim() ? 'Zu lang für einen QR-Code' : 'Inhalt eingeben'}</span>}
      </div>
      <button className="btn btn-primary" disabled={!qr} onClick={() => void savePng()}>
        <Save size={14} /> Als Bild sichern
      </button>
      <div className="muted text-[11px]">Wird lokal erzeugt – nichts verlässt das Gerät.</div>
    </div>
  );
}
