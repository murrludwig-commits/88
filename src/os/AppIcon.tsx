import {
  Calculator, Compass, FileText, Settings, Terminal, KeyRound, BookHeart, Workflow, Languages, AudioLines, StickyNote, ListChecks, Wallet, ChefHat, Ruler, Gauge, Piano,
  Hourglass, Crosshair, Activity, QrCode, Grid3x3, Brain, Bomb, Hash,
} from 'lucide-react';
import type { IconSpec } from './types';
import { imageSrc, type FsNode } from '../stores/fs';

const LUCIDE = {
  Calculator, Compass, FileText, Settings, Terminal, KeyRound, BookHeart, Workflow, Languages, AudioLines, StickyNote, ListChecks, Wallet, ChefHat, Ruler, Gauge, Piano,
  Hourglass, Crosshair, Activity, QrCode, Grid3x3, Brain, Bomb, Hash,
};

function Glyph({ spec, size }: { spec: IconSpec; size: number }) {
  const g = spec.glyph;
  if (g === 'finder')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <path d="M50 0 H100 V100 H50 C56 72 44 40 50 0Z" fill="#eaf4ff" opacity=".95" />
        <path d="M30 36 v10 M70 36 v10" stroke="#103a7a" strokeWidth="6" strokeLinecap="round" />
        <path d="M50 18 C46 40 42 52 52 58 H46" stroke="#103a7a" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M26 70 Q50 86 74 70" stroke="#103a7a" strokeWidth="5" fill="none" strokeLinecap="round" />
      </svg>
    );
  if (g === 'notes')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <rect x="0" y="0" width="100" height="26" fill="#ffd84a" />
        <rect x="0" y="26" width="100" height="74" fill="#fffdf2" />
        {[44, 60, 76].map((y) => (
          <line key={y} x1="14" x2="86" y1={y} y2={y} stroke="#d8d2bd" strokeWidth="2.5" />
        ))}
        <line x1="0" x2="100" y1="26" y2="26" stroke="#e6b800" strokeWidth="2" />
      </svg>
    );
  if (g === 'calendar') {
    const d = new Date();
    const wd = d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '').toUpperCase();
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <text x="50" y="30" textAnchor="middle" fontSize="18" fontWeight="600" fill="#ff3b30" fontFamily="var(--font-sans)">
          {wd}
        </text>
        <text x="50" y="82" textAnchor="middle" fontSize="52" fontWeight="300" fill="#1d1d1f" fontFamily="var(--font-sans)">
          {d.getDate()}
        </text>
      </svg>
    );
  }
  if (g === 'gamecenter')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle cx="38" cy="40" r="20" fill="rgba(255,255,255,.55)" />
        <circle cx="64" cy="34" r="14" fill="rgba(255,255,255,.4)" />
        <circle cx="62" cy="66" r="18" fill="rgba(255,255,255,.5)" />
        <circle cx="34" cy="72" r="10" fill="rgba(255,255,255,.35)" />
      </svg>
    );
  if (g === 'quest')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <rect x="0" y="78" width="100" height="22" fill="#2a3f9a" />
        <rect x="0" y="78" width="100" height="4" fill="#5cf2ff" />
        <circle cx="80" cy="24" r="6" fill="#ffd166" />
        <line x1="50" y1="14" x2="50" y2="24" stroke="#c9d3e6" strokeWidth="4" />
        <circle cx="50" cy="12" r="5" fill="#ff5fa2" />
        <rect x="30" y="24" width="40" height="32" rx="9" fill="#e6ecf7" />
        <rect x="36" y="32" width="28" height="12" rx="5" fill="#0b1033" />
        <rect x="41" y="35" width="6" height="6" rx="1.5" fill="#5cf2ff" />
        <rect x="53" y="35" width="6" height="6" rx="1.5" fill="#5cf2ff" />
        <rect x="35" y="56" width="30" height="18" rx="5" fill="#9fb0d1" />
        <rect x="37" y="72" width="9" height="6" rx="2" fill="#6a7ca3" />
        <rect x="54" y="72" width="9" height="6" rx="2" fill="#6a7ca3" />
      </svg>
    );
  if (g === 'signalpult')
    return (
      <svg viewBox="0 0 32 32" width="100%" height="100%">
        <rect x="7.5" y="13" width="4" height="11" rx="2" fill="#f59e0b" />
        <rect x="14" y="8" width="4" height="16" rx="2" fill="#16a34a" />
        <rect x="20.5" y="16" width="4" height="8" rx="2" fill="#dc2626" />
      </svg>
    );
  if (g === 'music')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <path d="M40 28 L74 20 V64" stroke="#fff" strokeWidth="7" fill="none" strokeLinejoin="round" />
        <path d="M40 28 V72" stroke="#fff" strokeWidth="7" />
        <ellipse cx="31" cy="72" rx="11" ry="9" fill="#fff" />
        <ellipse cx="65" cy="64" rx="11" ry="9" fill="#fff" />
      </svg>
    );
  if (g === 'clock') {
    const d = new Date();
    const h = d.getHours() % 12, m = d.getMinutes();
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle cx="50" cy="50" r="38" fill="#fff" />
        {Array.from({ length: 12 }).map((_, i) => (
          <line key={i} x1="50" y1="15" x2="50" y2={i % 3 ? 19 : 22} stroke="#1d1d1f" strokeWidth={i % 3 ? 1.5 : 3} transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <line x1="50" y1="50" x2="50" y2="30" stroke="#1d1d1f" strokeWidth="5" strokeLinecap="round" transform={`rotate(${(h + m / 60) * 30} 50 50)`} />
        <line x1="50" y1="50" x2="50" y2="20" stroke="#1d1d1f" strokeWidth="3" strokeLinecap="round" transform={`rotate(${m * 6} 50 50)`} />
        <circle cx="50" cy="50" r="3.5" fill="#ff9f0a" />
      </svg>
    );
  }
  if (g === 'reminders')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        {[['#0a84ff', 28], ['#ff3b30', 50], ['#ff9f0a', 72]].map(([c, y]) => (
          <g key={y as number}>
            <circle cx="28" cy={y as number} r="7" fill={c as string} />
            <rect x="42" y={(y as number) - 3} width="38" height="6" rx="3" fill="#c7c7cc" />
          </g>
        ))}
      </svg>
    );
  if (g === 'photos')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        {['#ff9f0a', '#ffd60a', '#30d158', '#40c8e0', '#0a84ff', '#a259ff', '#ff375f', '#ff6b3d'].map((c, i) => (
          <ellipse key={c} cx="50" cy="31" rx="10" ry="19" fill={c} opacity=".88" transform={`rotate(${i * 45} 50 50)`} style={{ mixBlendMode: 'multiply' }} />
        ))}
      </svg>
    );
  if (g === 'draw')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <path d="M22 74 C 30 60, 44 78, 52 62 S 70 50, 78 58" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" />
        <g transform="rotate(40 60 40)">
          <rect x="54" y="12" width="12" height="40" rx="3" fill="#fff" />
          <rect x="54" y="12" width="12" height="8" rx="3" fill="#1d1d1f" opacity=".6" />
          <path d="M54 52 L60 64 L66 52Z" fill="#3a2a1a" />
        </g>
      </svg>
    );
  if (g === 'messages')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <ellipse cx="50" cy="47" rx="32" ry="26" fill="#fff" />
        <path d="M28 64 Q26 76 16 80 Q34 80 42 70Z" fill="#fff" />
      </svg>
    );
  if (g === 'contacts')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <rect x="0" y="0" width="16" height="100" fill="#8b8b95" />
        <circle cx="58" cy="40" r="15" fill="#fff" />
        <path d="M30 80 Q32 58 58 58 Q84 58 86 80Z" fill="#fff" />
      </svg>
    );
  if (g === 'maps')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <path d="M0 62 L100 30 V46 L0 78Z" fill="#fff" opacity=".9" />
        <path d="M40 0 H54 L46 100 H32Z" fill="#ffd60a" />
        <path d="M70 18 C60 18 54 26 54 34 C54 46 70 60 70 60 C70 60 86 46 86 34 C86 26 80 18 70 18Z" fill="#ff3b30" stroke="#fff" strokeWidth="3" />
        <circle cx="70" cy="34" r="5" fill="#fff" />
      </svg>
    );
  if (g === 'weather')
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle cx="40" cy="40" r="17" fill="#ffd60a" />
        <path d="M34 76 H74 A13 13 0 0 0 72 50 A18 18 0 0 0 38 56 A10 10 0 0 0 34 76Z" fill="#fff" />
      </svg>
    );
  const Icon = LUCIDE[g as keyof typeof LUCIDE] ?? FileText;
  return <Icon size={size * 0.56} color={spec.fg} strokeWidth={1.8} />;
}

export function AppIcon({ spec, size = 56, className = '' }: { spec: IconSpec; size?: number; className?: string }) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.235,
        background: spec.bg,
        boxShadow: `0 ${size * 0.04}px ${size * 0.12}px rgba(0,0,0,.28), inset 0 0 0 0.5px rgba(255,255,255,.35)`,
      }}
    >
      <Glyph spec={spec} size={size} />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 45%)', borderRadius: 'inherit' }}
      />
    </div>
  );
}

export function FolderIcon({ size = 56, tint = '#5aaaf5' }: { size?: number; tint?: string }) {
  return (
    <svg viewBox="0 0 100 80" width={size} height={size * 0.8} style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.25))' }}>
      <path d="M4 12 Q4 6 10 6 H36 L44 14 H90 Q96 14 96 20 V24 H4Z" fill={tint} style={{ filter: 'brightness(.85)' }} />
      <rect x="4" y="20" width="92" height="56" rx="6" fill={tint} />
      <rect x="4" y="20" width="92" height="10" rx="4" fill="rgba(255,255,255,.25)" />
    </svg>
  );
}

export function FileIcon({ name, size = 56, content }: { name: string; size?: number; content?: string }) {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  const src = content ? imageSrc({ id: '', name, kind: 'file', parentId: null, content, created: 0, modified: 0 } as FsNode) : null;
  if (src)
    return (
      <div
        style={{ width: size, height: size * 0.8 }}
        className="flex items-center justify-center"
      >
        <img
          src={src}
          alt=""
          draggable={false}
          style={{ maxWidth: size, maxHeight: size * 0.8, borderRadius: 4, boxShadow: '0 2px 6px rgba(0,0,0,.3)', border: '2px solid white' }}
        />
      </div>
    );
  const label = (ext || 'DOC').toUpperCase().slice(0, 4);
  return (
    <svg viewBox="0 0 80 100" width={size * 0.8} height={size} style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.25))' }}>
      <path d="M8 4 H54 L74 24 V92 Q74 96 70 96 H12 Q8 96 8 92Z" fill="#fff" stroke="#d6d6db" strokeWidth="1" />
      <path d="M54 4 V20 Q54 24 58 24 H74" fill="#ececf0" stroke="#d6d6db" strokeWidth="1" />
      {[38, 48, 58].map((y) => (
        <line key={y} x1="18" x2="64" y1={y} y2={y} stroke="#dcdce2" strokeWidth="3" strokeLinecap="round" />
      ))}
      <text x="41" y="84" textAnchor="middle" fontSize="13" fontWeight="700" fill={ext === 'md' ? '#a259ff' : '#8e8e93'} fontFamily="var(--font-sans)">
        {label}
      </text>
    </svg>
  );
}

export function TrashIcon({ full, size = 56 }: { full: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <linearGradient id="tg" x1="0" x2="1">
          <stop offset="0" stopColor="#dfe3ea" />
          <stop offset=".5" stopColor="#f7f8fa" />
          <stop offset="1" stopColor="#cfd4dc" />
        </linearGradient>
      </defs>
      {full && (
        <g>
          <rect x="30" y="8" width="22" height="26" rx="2" fill="#fff" transform="rotate(-12 40 20)" stroke="#ccc" />
          <rect x="48" y="6" width="22" height="28" rx="2" fill="#f4f4f6" transform="rotate(10 58 20)" stroke="#ccc" />
        </g>
      )}
      <path d="M20 24 H80 L74 92 Q73 97 68 97 H32 Q27 97 26 92Z" fill="url(#tg)" stroke="rgba(0,0,0,.18)" />
      {[34, 50, 66].map((x) => (
        <line key={x} x1={x} y1="34" x2={x + (x - 50) * 0.1} y2="88" stroke="rgba(0,0,0,.14)" strokeWidth="3" strokeLinecap="round" />
      ))}
      <rect x="16" y="20" width="68" height="7" rx="3" fill="#e9ecf1" stroke="rgba(0,0,0,.15)" />
    </svg>
  );
}

export function LaunchpadIcon({ size = 56 }: { size?: number }) {
  const colors = ['#ff5f57', '#ffbd2e', '#28c840', '#0a84ff', '#a259ff', '#ff375f', '#40c8e0', '#ff9f0a', '#30d158'];
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.235,
        background: 'linear-gradient(180deg,#6b6f7a,#2d2f36)',
        boxShadow: `0 ${size * 0.04}px ${size * 0.12}px rgba(0,0,0,.28)`,
      }}
      className="grid grid-cols-3 place-items-center p-[16%]"
    >
      {colors.map((c) => (
        <div key={c} style={{ width: size * 0.15, height: size * 0.15, borderRadius: size * 0.04, background: c }} />
      ))}
    </div>
  );
}
