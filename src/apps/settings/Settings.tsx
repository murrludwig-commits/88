import { Users, UserPlus, ShieldCheck as ShieldIcon } from 'lucide-react';
import { listAccounts, saveAccounts, upsertAccount, switchUser, deleteAccountData, activeUserId, isAdmin, GUEST_ID, type Account, type Role } from '../../os/accounts';
import { eraseDevice } from '../../os/actions';
import { useEffect, useState } from 'react';
import { User, Palette, Image as ImageIcon, PanelBottom, Monitor, Sparkles, HardDrive, Info, RotateCcw, Lock, Check, ChevronLeft, Search } from 'lucide-react';
import type { WindowProps, AppId } from '../../os/types';
import { useSettings } from '../../stores/settings';
import { useGame, isUnlocked, describeUnlock } from '../../stores/game';
import { useFs, nodeSize, ROOT, TRASH, DISK_CAPACITY, SYSTEM_USAGE } from '../../stores/fs';
import { useNotes } from '../../stores/notes';
import { useCalendar } from '../../stores/calendar';
import { useWidgets } from '../../stores/widgets';
import { WALLPAPERS, ACCENTS, DOCK_THEMES, wallpaperCss } from '../../os/themes';
import { APP_LIST, APPS } from '../../os/registry';
import { AppIcon } from '../../os/AppIcon';
import { AuroraLogo } from '../../os/Logo';
import { formatBytes, hashPassword, uid } from '../../os/utils';
import { storageBreakdown } from '../../os/storage';
import { dialogs } from '../../stores/ui';
import { islandPush } from '../../stores/island';
import { eraseEverything } from '../../os/actions';
import { useSplitView } from '../../os/hooks';
import { useBattery } from '../../os/system';
import { ACTIVITY_LABELS, type ActivityType } from '../../stores/activities';
import { FOCUS_LABELS, notify } from '../../stores/notifications';
import { DEFAULT_ISLAND } from '../../stores/settings';
import type { FocusMode } from '../../os/events';
import { ArrowUp, ArrowDown, Tablet } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { FaceEnroll } from '../../shell/FaceEnroll';
import { deleteFace } from '../../os/faceid';
import { toggleBrowserFullscreen, useBrowserFullscreen, isStandalone } from '../../os/fullscreen';
import { SHORTCUTS, EXTRA_SHORTCUTS } from '../../os/shortcuts';
import { useViewport, safeArea } from '../../os/hooks';
import { Mic } from 'lucide-react';
import { useStages } from '../../stores/stages';
import { useAssistant, usePrefs } from '../../stores/assistant';
import { saveApiKey, hasStoredApiKey, forgetApiKey, loadApiKey, maskKey } from '../../os/secret';
import { canListen, speak, prepareVoice } from '../../os/assistant/voice';

type Pane = 'profile' | 'users' | 'ipad' | 'island' | 'assistant' | 'appearance' | 'wallpaper' | 'dock' | 'desktop' | 'animations' | 'storage' | 'about' | 'reset';

const PANES: { id: Pane; label: string; icon: React.ComponentType<{ size?: number }>; color: string }[] = [
  { id: 'profile', label: 'Benutzerprofil', icon: User, color: '#8e8e93' },
  { id: 'users', label: 'Benutzer & Konten', icon: Users, color: '#5e5ce6' },
  { id: 'ipad', label: 'iPad & Vollbild', icon: Tablet, color: '#0a84ff' },
  { id: 'island', label: 'Dynamic Island & Fokus', icon: Sparkles, color: '#000000' },
  { id: 'assistant', label: 'KI-Assistent (Aurora)', icon: Mic, color: '#7a5cff' },
  { id: 'appearance', label: 'Erscheinungsbild', icon: Palette, color: '#1d1d1f' },
  { id: 'wallpaper', label: 'Hintergrundbild', icon: ImageIcon, color: '#40c8e0' },
  { id: 'dock', label: 'Dock', icon: PanelBottom, color: '#0a84ff' },
  { id: 'desktop', label: 'Schreibtisch & Widgets', icon: Monitor, color: '#30d158' },
  { id: 'animations', label: 'Animationen', icon: Sparkles, color: '#a259ff' },
  { id: 'storage', label: 'Speicher', icon: HardDrive, color: '#8e8e93' },
  { id: 'about', label: 'Info', icon: Info, color: '#5d636c' },
  { id: 'reset', label: 'Zurücksetzen', icon: RotateCcw, color: '#ff3b30' },
];

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-3 py-2.5 last:border-0">
      <div className="min-w-0">
        <div className="text-[13px]">{label}</div>
        {hint && <div className="muted text-[11px]">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
const Group = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <div className="mb-5">
    {title && <div className="muted mb-1.5 px-1 text-[12px] font-semibold">{title}</div>}
    <div className="card">{children}</div>
  </div>
);
const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />
);

export default function Settings({ params }: WindowProps) {
  const [pane, setPane] = useState<Pane>((params?.pane as Pane) ?? 'appearance');
  const [query, setQuery] = useState('');
  const [mobileList, setMobileList] = useState(!params?.pane);
  const mobile = useSplitView();

  useEffect(() => {
    if (params?.pane) {
      setPane(params.pane as Pane);
      setMobileList(false);
    }
  }, [params]);

  const panes = PANES.filter((p) => p.label.toLowerCase().includes(query.toLowerCase()));
  const showList = !mobile || mobileList;
  const showPane = !mobile || !mobileList;

  return (
    <div className="flex h-full">
      {showList && (
        <div className={`sidebar flex shrink-0 flex-col gap-0.5 p-2 ${mobile ? 'w-full' : 'w-[210px]'}`}>
          <div className="relative mb-2">
            <Search size={13} className="muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input className="input !h-9 pl-7" placeholder="Suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <ProfileCard onClick={() => (setPane('profile'), setMobileList(false))} />
          {panes.map((p) => (
            <button key={p.id} className={`sidebar-item ${pane === p.id && !mobile ? 'selected-accent' : ''}`} onClick={() => (setPane(p.id), setMobileList(false))}>
              <span className="flex h-[22px] w-[22px] items-center justify-center rounded-md text-white" style={{ background: p.color }}>
                <p.icon size={13} />
              </span>
              {p.label}
            </button>
          ))}
        </div>
      )}
      {showPane && (
        <div className="scroll min-w-0 flex-1 px-6 py-4 max-sm:px-3">
          <div className="mb-4 flex items-center gap-2">
            {mobile && (
              <button className="icon-btn" aria-label="Zurück" onClick={() => setMobileList(true)}>
                <ChevronLeft size={18} />
              </button>
            )}
            <h1 className="text-[20px] font-bold">{PANES.find((p) => p.id === pane)?.label}</h1>
          </div>
          {pane === 'profile' && <ProfilePane />}
          {pane === 'users' && <UsersPane />}
          {pane === 'ipad' && <IPadPane />}
          {pane === 'island' && <IslandPane />}
          {pane === 'assistant' && <AssistantPane />}
          {pane === 'appearance' && <AppearancePane />}
          {pane === 'wallpaper' && <WallpaperPane />}
          {pane === 'dock' && <DockPane />}
          {pane === 'desktop' && <DesktopPane />}
          {pane === 'animations' && <AnimationsPane />}
          {pane === 'storage' && <StoragePane />}
          {pane === 'about' && <AboutPane />}
          {pane === 'reset' && <ResetPane />}
        </div>
      )}
    </div>
  );
}

function ProfileCard({ onClick }: { onClick: () => void }) {
  const user = useSettings((s) => s.user);
  return (
    <button className="mb-2 flex items-center gap-2.5 rounded-lg p-2 text-left hover:bg-[var(--hover)]" onClick={onClick}>
      <span className="flex h-10 w-10 items-center justify-center rounded-full text-[20px]" style={{ background: user.avatarColor }}>
        {user.avatar}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold">{user.name}</span>
        <span className="muted block text-[11px]">Lokales Konto</span>
      </span>
    </button>
  );
}

const AVATARS = ['🧑‍💻', '👩‍🚀', '🦊', '🐼', '🤖', '🦄', '🐧', '🌸', '⚡️', '🎮'];
const AVATAR_COLORS = ['#0a84ff', '#a259ff', '#ff375f', '#ff9f0a', '#30d158', '#40c8e0', '#8e8e93'];

function ProfilePane() {
  const { user, setUser, faceIdDemo, set: setSettings } = useSettings();
  const [name, setName] = useState(user.name);
  const [enroll, setEnroll] = useState(false);

  const setPin = async () => {
    const pin = await dialogs.prompt('PIN festlegen', { message: '4–8 Ziffern. Der PIN wird nur als gesalzener Hash (PBKDF2) lokal gespeichert.', placeholder: 'PIN', confirmLabel: 'Weiter', secure: true, numeric: true });
    if (pin === null) return;
    if (!/^\d{4,8}$/.test(pin)) return dialogs.alert('Ungültiger PIN', 'Der PIN muss aus 4 bis 8 Ziffern bestehen.');
    const confirm = await dialogs.prompt('PIN bestätigen', { placeholder: 'PIN wiederholen', confirmLabel: 'Festlegen', secure: true, numeric: true });
    if (confirm !== pin) return dialogs.alert('PINs stimmen nicht überein');
    const salt = uid('salt');
    setUser({ salt, passwordHash: await hashPassword(pin, salt) });
    islandPush({ kind: 'system', icon: '🔐', title: 'PIN festgelegt', body: 'Der Sperrbildschirm ist jetzt geschützt' });
  };

  const removePin = async () => {
    if (await dialogs.confirm('PIN entfernen?', { message: 'Der Sperrbildschirm lässt sich danach ohne PIN entsperren.', confirmLabel: 'Entfernen', danger: true })) {
      setUser({ salt: null, passwordHash: null });
      islandPush({ kind: 'system', icon: '🔓', title: 'PIN entfernt' });
    }
  };

  return (
    <>
      <div className="mb-5 flex flex-col items-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full text-[40px] shadow-md" style={{ background: user.avatarColor }}>
          {user.avatar}
        </div>
        <div className="mt-2 text-[17px] font-semibold">{user.name}</div>
      </div>
      <Group title="Profil">
        <Row label="Name">
          <input
            className="input !w-[180px]"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && setUser({ name: name.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </Row>
        <Row label="Profilbild">
          <div className="flex max-w-[220px] flex-wrap justify-end gap-1">
            {AVATARS.map((a) => (
              <button key={a} className={`h-7 w-7 rounded-full text-[15px] ${user.avatar === a ? 'ring-2 ring-[var(--accent)]' : 'hover:bg-[var(--hover)]'}`} onClick={() => setUser({ avatar: a })}>
                {a}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Farbe">
          <div className="flex gap-1.5">
            {AVATAR_COLORS.map((c) => (
              <button key={c} aria-label={`Farbe ${c}`} className="h-5 w-5 rounded-full" style={{ background: c, outline: user.avatarColor === c ? `2px solid ${c}` : 'none', outlineOffset: 2 }} onClick={() => setUser({ avatarColor: c })} />
            ))}
          </div>
        </Row>
      </Group>
      <Group title="Sicherheit">
        <Row label="Sperrbildschirm-PIN" hint={user.passwordHash ? 'Aktiv – gespeichert als gesalzener Hash' : 'Kein PIN festgelegt'}>
          <div className="flex gap-2">
            {user.passwordHash && (
              <button className="btn" onClick={removePin}>
                Entfernen
              </button>
            )}
            <button className="btn btn-primary" onClick={setPin}>
              {user.passwordHash ? 'Ändern …' : 'PIN festlegen …'}
            </button>
          </div>
        </Row>
        <Row
          label="Face ID"
          hint={
            !user.passwordHash
              ? 'Lege zuerst einen PIN fest – er bleibt die Alternative zu Face ID'
              : user.faceId
                ? 'Aktiv – Entsperren mit deinem Gesicht'
                : 'Mit dem Gesicht entsperren (Kamera, läuft nur auf diesem iPad)'
          }
        >
          <div className="flex gap-2">
            {user.faceId && (
              <button
                className="btn"
                onClick={async () => {
                  await deleteFace();
                  setUser({ faceId: false });
                  notify({ title: 'Face ID entfernt', body: 'Das gespeicherte Gesichtsmuster wurde gelöscht.', appId: 'settings', priority: 'low' });
                }}
              >
                Entfernen
              </button>
            )}
            <button className="btn btn-primary" disabled={!user.passwordHash} onClick={() => setEnroll(true)}>
              {user.faceId ? 'Neu einrichten …' : 'Einrichten …'}
            </button>
          </div>
        </Row>
      </Group>
      <Group title="Face-ID-Demo">
        <Row
          label="Face-ID-Demo ohne Kamera"
          hint={
            faceIdDemo
              ? 'An: Ist Face ID nicht eingerichtet oder die Kamera gesperrt (z. B. in der Claude-Ansicht), läuft am Sperrbildschirm und bei geschützten Apps ein simulierter Face-ID-Scan, der entsperrt. Achtung: Dein PIN schützt dann nicht mehr.'
              : 'Aus: Ohne echtes Face ID wird mit dem PIN entsperrt.'
          }
        >
          <Switch label="Face-ID-Demo" on={faceIdDemo} onChange={(v) => setSettings({ faceIdDemo: v })} />
        </Row>
      </Group>
      <ProtectedAppsGroup />
      <AnimatePresence>{enroll && <FaceEnroll onClose={() => setEnroll(false)} />}</AnimatePresence>
    </>
  );
}

function IslandPane() {
  const s = useSettings();
  const isl = s.island;
  const types = Object.keys(ACTIVITY_LABELS) as ActivityType[];
  const move = (t: ActivityType, dir: -1 | 1) => {
    const list = [...isl.priorities];
    const i = list.indexOf(t);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    s.setIsland({ priorities: list });
  };
  const seg = <K extends string>(value: K, options: [K, string][], onChange: (v: K) => void) => (
    <div className="segmented">
      {options.map(([k, l]) => (
        <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <Group title="Fokus">
        <div className="grid grid-cols-5 gap-1.5 p-3 max-sm:grid-cols-3">
          {(Object.keys(FOCUS_LABELS) as FocusMode[]).map((f) => (
            <button key={f} className={`flex flex-col items-center gap-1 rounded-xl p-2 text-[12px] font-medium ${s.focus === f ? 'bg-[var(--accent)] text-white' : 'bg-[var(--input-bg)]'}`} onClick={() => s.set({ focus: f })}>
              <span className="text-[20px]">{FOCUS_LABELS[f].icon}</span>
              {FOCUS_LABELS[f].label}
            </button>
          ))}
        </div>
        <div className="muted border-t border-[var(--border)] px-3 py-2 text-[12px]">{FOCUS_LABELS[s.focus].description}. Gefilterte Mitteilungen landen still in der Mitteilungszentrale.</div>
        <Row label="Nicht stören" hint="Unterdrückt alles außer kritischen Meldungen (Wecker, Timer)">
          <Switch label="Nicht stören" on={s.doNotDisturb} onChange={(v) => s.set({ doNotDisturb: v })} />
        </Row>
      </Group>
      <Group title="Darstellung">
        <Row label="Größe">{seg(isl.size, [['s', 'Klein'], ['m', 'Mittel'], ['l', 'Groß']], (v) => s.setIsland({ size: v }))}</Row>
        <Row label="Animationstempo">{seg(isl.speed, [['slow', 'Langsam'], ['normal', 'Normal'], ['fast', 'Schnell']], (v) => s.setIsland({ speed: v }))}</Row>
        <Row label="Live-Aktivität" hint="Erweitert zeigt zusätzlich den Titel in der Insel">{seg(isl.display, [['compact', 'Kompakt'], ['extended', 'Erweitert']], (v) => s.setIsland({ display: v }))}</Row>
        <Row label="Vorschau beim Darüberfahren" hint="Mit Trackpad oder Maus am iPad: Zeiger über die Insel zeigt Details">
          <Switch label="Hover-Vorschau" on={isl.hoverPeek} onChange={(v) => s.setIsland({ hoverPeek: v })} />
        </Row>
      </Group>
      <Group title="Aktivitäten: Anzeige, Farbe & Priorität">
        {isl.priorities.map((t, i) => (
          <Row key={t} label={`${i + 1}. ${ACTIVITY_LABELS[t]}`} hint={i === 0 ? 'Höchste Priorität – erscheint zuerst' : undefined}>
            <div className="flex items-center gap-2">
              <input aria-label={`Farbe ${ACTIVITY_LABELS[t]}`} type="color" value={isl.colors[t]} onChange={(e) => s.setIsland({ colors: { ...isl.colors, [t]: e.target.value } })} className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0" />
              <button className="icon-btn" aria-label="Höher priorisieren" disabled={i === 0} onClick={() => move(t, -1)}>
                <ArrowUp size={14} />
              </button>
              <button className="icon-btn" aria-label="Niedriger priorisieren" disabled={i === isl.priorities.length - 1} onClick={() => move(t, 1)}>
                <ArrowDown size={14} />
              </button>
              <Switch label={`${ACTIVITY_LABELS[t]} anzeigen`} on={isl.show[t]} onChange={(v) => s.setIsland({ show: { ...isl.show, [t]: v } })} />
            </div>
          </Row>
        ))}
        {types.filter((t) => !isl.priorities.includes(t)).length > 0 && (
          <div className="p-2">
            <button className="btn" onClick={() => s.setIsland({ priorities: DEFAULT_ISLAND.priorities })}>
              Prioritäten zurücksetzen
            </button>
          </div>
        )}
      </Group>
      <Group title="Mitteilungen in der Island">
        <Row label="Mitteilungen anzeigen">
          <Switch label="Mitteilungen in der Island" on={isl.notifications.enabled} onChange={(v) => s.setIsland({ notifications: { ...isl.notifications, enabled: v } })} />
        </Row>
        <Row label="Anzeigedauer" hint={`${isl.notifications.duration} Sekunden (kritische Meldungen doppelt so lange)`}>
          <input aria-label="Anzeigedauer" type="range" min={2} max={10} value={isl.notifications.duration} onChange={(e) => s.setIsland({ notifications: { ...isl.notifications, duration: Number(e.target.value) } })} className="range w-[150px]" />
        </Row>
        <Row label="Inhalt anzeigen" hint="Aus: nur „Mitteilung“ statt Vorschautext">
          <Switch label="Vorschau" on={isl.notifications.preview} onChange={(v) => s.setIsland({ notifications: { ...isl.notifications, preview: v } })} />
        </Row>
        <Row label="Mehrere Meldungen einer App gruppieren">
          <Switch label="Gruppieren" on={isl.notifications.group} onChange={(v) => s.setIsland({ notifications: { ...isl.notifications, group: v } })} />
        </Row>
        <Row label="Testmitteilung">
          <button className="btn" onClick={() => notify({ title: 'Testmitteilung', body: 'So sieht eine Mitteilung in der Dynamic Island aus.', appId: 'settings' })}>
            Senden
          </button>
        </Row>
      </Group>
      <button className="btn" onClick={() => s.setIsland(DEFAULT_ISLAND)}>
        Island-Einstellungen zurücksetzen
      </button>
    </>
  );
}

function AppearancePane() {
  const s = useSettings();
  return (
    <>
      <Group title="Darstellung">
        <div className="flex justify-around p-4">
          {(['light', 'dark', 'auto'] as const).map((t) => (
            <button key={t} className="flex flex-col items-center gap-2" onClick={() => s.set({ theme: t })}>
              <div
                className={`h-[60px] w-[86px] overflow-hidden rounded-lg border-2 ${s.theme === t ? 'border-[var(--accent)]' : 'border-transparent'}`}
                style={{ background: t === 'light' ? '#e8ebf0' : t === 'dark' ? '#1c1c20' : 'linear-gradient(90deg,#e8ebf0 50%,#1c1c20 50%)' }}
              >
                <div className="m-2 h-3 w-12 rounded" style={{ background: t === 'dark' ? '#3a3a40' : '#fff' }} />
                <div className="mx-2 h-6 w-16 rounded" style={{ background: t === 'dark' ? '#2c2c31' : '#fff', opacity: 0.85 }} />
              </div>
              <span className="text-[12px] font-medium">{{ light: 'Hell', dark: 'Dunkel', auto: 'Automatisch' }[t]}</span>
            </button>
          ))}
        </div>
        <div className="muted border-t border-[var(--border)] px-3 py-2 text-[11px]">„Automatisch“ folgt dem Gerät bzw. wechselt zwischen 19 und 7 Uhr in den Dunkelmodus.</div>
      </Group>
      <Group title="Akzentfarbe">
        <div className="flex flex-wrap gap-3 p-3">
          {ACCENTS.map((a) => (
            <button key={a.id} className="flex flex-col items-center gap-1" onClick={() => s.set({ accent: a.color })}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: a.color }}>
                {s.accent === a.color && <span className="h-2 w-2 rounded-full bg-white" />}
              </span>
              <span className="text-[10px]">{a.name}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group title="Transparenz">
        <Row label="Transparenz reduzieren" hint="Fenster und Menüs werden deckend dargestellt">
          <Switch label="Transparenz reduzieren" on={s.reduceTransparency} onChange={(v) => s.set({ reduceTransparency: v })} />
        </Row>
      </Group>
    </>
  );
}

function WallpaperPane() {
  const s = useSettings();
  const game = useGame();
  const groups = [
    { title: 'Standard', list: WALLPAPERS.filter((w) => w.unlock.type === 'free') },
    { title: 'Desktop Quest – freischaltbar', list: WALLPAPERS.filter((w) => w.unlock.type !== 'free') },
  ];
  return (
    <>
      {groups.map((g) => (
        <div key={g.title} className="mb-5">
          <div className="muted mb-2 px-1 text-[12px] font-semibold">{g.title}</div>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
            {g.list.map((w) => {
              const unlocked = isUnlocked(w.unlock, game);
              return (
                <button
                  key={w.id}
                  disabled={!unlocked}
                  className="group text-left"
                  onClick={() => {
                    s.set({ wallpaper: w.id });
                    islandPush({ kind: 'system', icon: '🖼️', title: 'Hintergrund geändert', body: w.name });
                  }}
                >
                  <div className={`relative aspect-[16/10] overflow-hidden rounded-lg border-2 ${s.wallpaper === w.id ? 'border-[var(--accent)]' : 'border-transparent'}`}>
                    <div className="absolute inset-0" style={{ background: wallpaperCss(w) }} />
                    {!unlocked && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 p-2 text-center text-[10px] text-white backdrop-blur-sm">
                        <Lock size={16} />
                        {describeUnlock(w.unlock)}
                      </div>
                    )}
                    {s.wallpaper === w.id && (
                      <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[12px] font-medium">{w.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function DockPane() {
  const s = useSettings();
  const game = useGame();
  return (
    <>
      <Group title="Verhalten">
        <Row label="Größe">
          <input aria-label="Dock-Größe" type="range" min={52} max={84} value={Math.max(52, s.dockSize)} onChange={(e) => s.set({ dockSize: Number(e.target.value) })} className="range w-[160px]" />
        </Row>
        <Row label="Dock automatisch ein- und ausblenden" hint="Einblenden: vom unteren Rand nach oben wischen">
          <Switch label="Automatisch ausblenden" on={s.dockAutohide} onChange={(v) => s.set({ dockAutohide: v })} />
        </Row>
      </Group>
      <div className="muted mb-2 px-1 text-[12px] font-semibold">Dock-Theme (Münzen aus Desktop Quest schalten Themes frei)</div>
      <div className="mb-5 grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
        {DOCK_THEMES.map((t) => {
          const ok = isUnlocked(t.unlock, game);
          return (
            <button
              key={t.id}
              disabled={!ok}
              className={`card relative overflow-hidden p-2 text-left ${s.dockTheme === t.id ? 'ring-2 ring-[var(--accent)]' : ''}`}
              onClick={() => s.set({ dockTheme: t.id })}
            >
              <div className="flex h-12 items-center justify-center rounded-md" style={{ background: 'linear-gradient(135deg,#3a6fd1,#a259ff)' }}>
                <div className="flex h-7 items-center gap-1 rounded-lg px-2" style={{ background: t.style.background, border: `1px solid ${t.style.border}`, boxShadow: t.style.shadow }}>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-4 w-4 rounded bg-white/80" />
                  ))}
                </div>
              </div>
              <div className="mt-1 text-[12px] font-medium">{t.name}</div>
              {!ok && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 p-2 text-center text-[10px] text-white backdrop-blur-sm">
                  <Lock size={14} />
                  {describeUnlock(t.unlock)}
                  <span className="opacity-75">({game.stats.coinsTotal} gesammelt)</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
      <Group title="Apps im Dock">
        {APP_LIST.map((a) => (
          <Row key={a.id} label={a.name}>
            <div className="flex items-center gap-2">
              <AppIcon spec={a.icon} size={22} />
              <Switch label={`${a.name} im Dock`} on={s.pinnedApps.includes(a.id)} onChange={(v) => (v ? s.pinApp(a.id) : s.unpinApp(a.id))} />
            </div>
          </Row>
        ))}
      </Group>
    </>
  );
}

function DesktopPane() {
  const s = useSettings();
  const widgets = useWidgets();
  return (
    <>
      <Group title="Schreibtischsymbole">
        <Row label="Symbolgröße">
          <div className="segmented">
            {[48, 64, 80].map((n) => (
              <button key={n} className={s.desktopIconSize === n ? 'on' : ''} onClick={() => s.set({ desktopIconSize: n })}>
                {{ 48: 'Klein', 64: 'Mittel', 80: 'Groß' }[n]}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Sortierung">
          <div className="segmented">
            {(['manual', 'name', 'type'] as const).map((k) => (
              <button key={k} className={s.desktopSort === k ? 'on' : ''} onClick={() => s.set({ desktopSort: k })}>
                {{ manual: 'Manuell', name: 'Name', type: 'Art' }[k]}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Symbole aufräumen" hint="Setzt manuell verschobene Positionen zurück">
          <button className="btn" onClick={() => s.set({ iconPositions: {} })}>
            Aufräumen
          </button>
        </Row>
      </Group>
      <Group title="Apps auf dem Schreibtisch">
        {APP_LIST.map((a) => (
          <Row key={a.id} label={a.name}>
            <Switch
              label={`${a.name} auf dem Schreibtisch`}
              on={s.desktopApps.includes(a.id)}
              onChange={(v) => s.set({ desktopApps: v ? [...s.desktopApps, a.id as AppId] : s.desktopApps.filter((x) => x !== a.id) })}
            />
          </Row>
        ))}
      </Group>
      <Group title="Widgets">
        <Row label={`${widgets.widgets.length} Widgets auf dem Schreibtisch`} hint="Verschieben, Größe ändern, hinzufügen und entfernen">
          <button className="btn btn-primary" onClick={() => widgets.setEditing(true)}>
            Widgets bearbeiten
          </button>
        </Row>
      </Group>
    </>
  );
}

function AnimationsPane() {
  const s = useSettings();
  return (
    <Group title="Bewegung">
      <Row label="Fenster- und Systemanimationen" hint="Öffnen, Schließen, Minimieren ins Dock, Launchpad, Dynamic Island">
        <Switch label="Animationen" on={s.animations} onChange={(v) => s.set({ animations: v })} />
      </Row>
    </Group>
  );
}

function IPadPane() {
  const browserFull = useBrowserFullscreen();
  const standalone = isStandalone();
  const vp = useViewport();
  const ins = safeArea();
  const portrait = vp.h > vp.w;
  return (
    <>
      <Group title="Vollbild">
        <Row label="iPad-Vollbild" hint={standalone ? 'Läuft als Web-App vom Home-Bildschirm – ohne Safari-Leisten' : browserFull ? 'Aktiv – Safari-Leisten ausgeblendet' : 'Blendet die Safari-Leisten aus (Fullscreen API)'}>
          <button className="btn btn-primary" onClick={() => void toggleBrowserFullscreen()} disabled={standalone}>
            {browserFull ? 'Beenden' : 'Vollbild'}
          </button>
        </Row>
        <Row label="Als App installieren" hint="Safari → Teilen → „Zum Home-Bildschirm“. Danach startet Aurora OS randlos wie eine eigene App.">
          <span className="muted text-[12px]">{standalone ? 'Installiert ✓' : 'Nicht installiert'}</span>
        </Row>
        <Row label="App-Vollbild" hint="Blendet Menüleiste und Dock für das aktive Fenster aus – ⌥F oder grünen Knopf lange drücken">
          <span className="muted text-[12px]">pro Fenster</span>
        </Row>
      </Group>
      <Group title="Multitasking">
        <Row label="Fenstergruppen" hint="Wie Stage Manager: Neue Apps starten eine eigene Gruppe, wartende Gruppen stehen links – antippen zum Wechseln, lange drücken zum Zusammenführen. ⌥G">
          <StagesSwitch />
        </Row>
        <Row label="Dateien ziehen" hint="Datei im Finder oder auf dem Schreibtisch kurz halten und ziehen – auf ein App-Fenster, ein Dock-Symbol, einen Ordner oder den Papierkorb">
          <span className="muted text-[12px]">mit dem Finger</span>
        </Row>
        <Row label="Apple Pencil" hint="In Zeichnen: Druckstärke, Neigung beim Textmarker, „Nur Stift“ ignoriert den Handballen">
          <span className="muted text-[12px]">automatisch</span>
        </Row>
      </Group>
      <Group title="Bildschirm">
        <Row label="Ausrichtung">
          <span className="muted text-[12px]">{portrait ? 'Hochformat' : 'Querformat'} · {vp.w} × {vp.h} pt</span>
        </Row>
        <Row label="Safe Areas" hint="Statusleiste & Home-Indikator werden freigehalten">
          <span className="muted text-[12px] tabular-nums">
            oben {ins.top} · unten {ins.bottom} · links {ins.left} · rechts {ins.right}
          </span>
        </Row>
      </Group>
      <Group title="Gesten">
        {[
          ['Vom oberen Rand rechts nach unten wischen', 'Kontrollzentrum'],
          ['Vom oberen Rand links nach unten wischen', 'Mitteilungszentrale'],
          ['Vom oberen Rand Mitte nach unten wischen', 'Dynamic Island – Vollansicht'],
          ['Vom unteren Rand nach oben wischen', 'Home (alle Fenster ausblenden)'],
          ['Lange drücken', 'Kontextmenü'],
          ['Island nach unten ziehen / nach oben schieben', 'Aufklappen / zuklappen'],
          ['Grünen Fensterknopf lange drücken', 'Vollbild, links/rechts anordnen'],
          ['Fenster an den Bildschirmrand ziehen', 'Halbe Bildschirmbreite / maximieren'],
        ].map(([g, a]) => (
          <Row key={g} label={g}>
            <span className="muted text-[12px]">{a}</span>
          </Row>
        ))}
      </Group>
      <Group title="Externe Tastatur">
        {[...SHORTCUTS.map((s) => [s.keys, s.label]), ...EXTRA_SHORTCUTS].map(([k, l]) => (
          <Row key={k + l} label={l}>
            <kbd className="rounded-md bg-[var(--input-bg)] px-2 py-0.5 font-sans text-[12px] font-semibold">{k}</kbd>
          </Row>
        ))}
      </Group>
    </>
  );
}

function StoragePane() {
  const nodes = useFs((f) => f.nodes);
  const notes = useNotes((n) => n.notes);
  const events = useCalendar((c) => c.events);
  const [breakdown, setBreakdown] = useState<Record<string, number>>({});
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number }>({});

  useEffect(() => {
    void storageBreakdown().then(setBreakdown);
    void navigator.storage?.estimate?.().then((e) => setEstimate(e));
  }, [nodes, notes, events]);

  const files = nodeSize(nodes, ROOT);
  const trash = nodeSize(nodes, TRASH);
  const used = SYSTEM_USAGE + files + trash;
  const segments = [
    { label: 'System', value: SYSTEM_USAGE, color: '#8e8e93' },
    { label: 'Dokumente', value: files, color: '#0a84ff' },
    { label: 'Papierkorb', value: trash, color: '#ff9f0a' },
  ];
  const labels: Record<string, string> = {
    'aurora.fs': 'Dateisystem',
    'aurora.notes': 'Notizen',
    'aurora.calendar': 'Kalender',
    'aurora.game': 'Spielstände',
    'aurora.notifications': 'Mitteilungen',
    'aurora.settings': 'Einstellungen',
    'aurora.widgets': 'Widgets',
  };
  return (
    <>
      <Group title="Aurora HD (virtuell)">
        <div className="p-3">
          <div className="mb-2 flex justify-between text-[13px]">
            <span className="font-semibold">{formatBytes(used)} belegt</span>
            <span className="muted">{formatBytes(DISK_CAPACITY - used)} von {formatBytes(DISK_CAPACITY)} frei</span>
          </div>
          <div className="flex h-3 overflow-hidden rounded-full bg-[var(--border)]">
            {segments.map((sg) => (
              <div key={sg.label} style={{ width: `${Math.max(sg.value > 0 ? 0.6 : 0, (sg.value / DISK_CAPACITY) * 100)}%`, background: sg.color }} />
            ))}
          </div>
          <div className="mt-2 flex gap-4 text-[11px]">
            {segments.map((sg) => (
              <span key={sg.label} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: sg.color }} /> {sg.label} ({formatBytes(sg.value)})
              </span>
            ))}
          </div>
        </div>
      </Group>
      <Group title="Tatsächlich im Browser gespeichert">
        {Object.entries(breakdown).map(([k, v]) => (
          <Row key={k} label={labels[k] ?? k} hint={k.startsWith('aurora.settings') || k === 'aurora.widgets' ? 'LocalStorage' : 'IndexedDB'}>
            <span className="muted text-[12px] tabular-nums">{formatBytes(v)}</span>
          </Row>
        ))}
        {estimate.usage !== undefined && (
          <Row label="Gesamt laut Browser" hint="navigator.storage.estimate()">
            <span className="muted text-[12px] tabular-nums">
              {formatBytes(estimate.usage)} {estimate.quota ? `von ${formatBytes(estimate.quota)}` : ''}
            </span>
          </Row>
        )}
      </Group>
      <Group title="Inhalte">
        <Row label="Dateien & Ordner"><span className="muted text-[12px]">{Object.keys(nodes).length}</span></Row>
        <Row label="Notizen"><span className="muted text-[12px]">{notes.length}</span></Row>
        <Row label="Termine"><span className="muted text-[12px]">{events.length}</span></Row>
      </Group>
    </>
  );
}

function AboutPane() {
  const battery = useBattery();
  const windowsCount = APP_LIST.length;
  return (
    <div className="flex flex-col items-center">
      <AuroraLogo size={84} glow />
      <div className="mt-3 text-[24px] font-semibold">Aurora OS</div>
      <div className="muted text-[13px]">Version 1.0 „Polarlicht“</div>
      <div className="card mt-5 w-full max-w-[420px]">
        <Row label="Plattform"><span className="muted text-[12px]">Web-App (React, TypeScript)</span></Row>
        <Row label="Browser-Kerne"><span className="muted text-[12px]">{navigator.hardwareConcurrency ?? '–'}</span></Row>
        <Row label="Bildschirm"><span className="muted text-[12px]">{screen.width}×{screen.height} @{window.devicePixelRatio}x</span></Row>
        <Row label="Akku"><span className="muted text-[12px]">{Math.round(battery.level * 100)} % {battery.simulated ? '(simuliert)' : '(Gerät)'}</span></Row>
        <Row label="Installierte Apps"><span className="muted text-[12px]">{windowsCount}</span></Row>
        <Row label="Sprache"><span className="muted text-[12px]">Deutsch</span></Row>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {APP_LIST.map((a) => (
          <AppIcon key={a.id} spec={APPS[a.id].icon} size={28} />
        ))}
      </div>
      <p className="muted mt-4 max-w-[420px] text-center text-[11px] leading-relaxed">
        Aurora OS ist ein simuliertes Betriebssystem im Browser. Alle Daten bleiben lokal auf diesem Gerät (IndexedDB &amp; LocalStorage). Es werden keine echten Systemdateien verändert und keine Daten übertragen.
      </p>
    </div>
  );
}

function ResetPane() {
  const s = useSettings();
  const game = useGame();
  const fs = useFs();
  return (
    <>
      <Group title="Einstellungen">
        <Row label="Einstellungen zurücksetzen" hint="Darstellung, Dock, Schreibtisch – Profil & Daten bleiben erhalten">
          <button
            className="btn"
            onClick={async () => {
              if (await dialogs.confirm('Einstellungen zurücksetzen?', { confirmLabel: 'Zurücksetzen' })) {
                s.reset();
                islandPush({ kind: 'system', icon: '⚙️', title: 'Einstellungen zurückgesetzt' });
              }
            }}
          >
            Zurücksetzen
          </button>
        </Row>
      </Group>
      <Group title="Daten">
        <Row label="Dateisystem zurücksetzen" hint="Stellt die Beispieldateien wieder her">
          <button
            className="btn"
            onClick={async () => {
              if (await dialogs.confirm('Dateisystem zurücksetzen?', { message: 'Alle eigenen Dateien gehen verloren.', danger: true, confirmLabel: 'Zurücksetzen' })) fs.reset();
            }}
          >
            Zurücksetzen
          </button>
        </Row>
        <Row label="Spielfortschritt löschen" hint="Level, Erfolge, Statistiken in Desktop Quest">
          <button
            className="btn"
            onClick={async () => {
              if (await dialogs.confirm('Spielfortschritt löschen?', { message: 'Freigeschaltete Hintergründe & Themes werden wieder gesperrt.', danger: true, confirmLabel: 'Löschen' })) {
                game.resetProgress();
                s.set({ dockTheme: 'glass', wallpaper: WALLPAPERS.find((w) => w.id === s.wallpaper)?.unlock.type === 'free' ? s.wallpaper : 'dynamic' });
              }
            }}
          >
            Löschen
          </button>
        </Row>
      </Group>
      <Group title="Alles löschen">
        {isAdmin() && (
          <Row label="Ganzes iPad zurücksetzen" hint="Löscht alle Benutzerkonten mit sämtlichen Daten – nur für Administratoren">
            <button className="btn btn-danger" onClick={eraseDevice}>
              Alle Benutzer löschen …
            </button>
          </Row>
        )}
        <Row label="Alle Daten dieses Kontos entfernen" hint="Datenschutz: entfernt alles, was dieses Konto gespeichert hat – andere Benutzer bleiben">
          <button className="btn btn-danger" onClick={eraseEverything}>
            Alles löschen …
          </button>
        </Row>
      </Group>
    </>
  );
}

function AssistantPane() {
  const prefs = usePrefs();
  const backend = useAssistant((a) => a.backend);
  const refresh = useAssistant((a) => a.refreshBackend);
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(true);
  const [current, setCurrent] = useState<string | null>(null);
  const [stored, setStored] = useState(false);
  const reload = async () => {
    setCurrent(await loadApiKey());
    setStored(await hasStoredApiKey());
    await refresh();
  };
  useEffect(() => {
    prepareVoice();
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = async () => {
    const k = key.trim();
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) {
      await dialogs.alert('Das sieht nicht nach einem Anthropic-API-Schlüssel aus', 'Er beginnt mit „sk-ant-“. Du bekommst ihn in der Claude Console unter „API Keys“.');
      return;
    }
    await saveApiKey(k, remember);
    setKey('');
    await reload();
    notify({ title: 'API-Schlüssel gespeichert', body: remember ? 'Verschlüsselt auf diesem Gerät' : 'Nur für diese Sitzung', appId: 'settings' });
  };
  const status =
    backend === 'artifact'
      ? ['Über dein Claude-Konto', 'Aurora OS läuft in Claude. Antworten zählen zu deiner normalen Claude-Nutzung; beim ersten Mal fragt Claude um Erlaubnis.', '#30d158']
      : backend === 'api'
        ? ['Eigener API-Schlüssel', 'Anfragen gehen direkt von diesem iPad an die Anthropic-API und werden über deinen Schlüssel abgerechnet.', '#30d158']
        : backend === 'none'
          ? ['Nicht eingerichtet', 'Öffne Aurora OS in Claude oder hinterlege unten einen eigenen API-Schlüssel.', '#ff9f0a']
          : ['Wird geprüft …', '', '#8e8e93'];
  return (
    <>
      <Group title="Zugang zu Claude">
        <div className="flex items-start gap-3 px-3 py-3">
          <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: status[2] }} />
          <div>
            <div className="text-[13px] font-semibold" data-testid="assistant-backend">{status[0]}</div>
            <div className="muted text-[12px]">{status[1]}</div>
          </div>
        </div>
      </Group>
      {backend !== 'artifact' && (
        <Group title="Eigener API-Schlüssel (selbst gehostet)">
          {current && (
            <Row label={maskKey(current)} hint={stored ? 'Verschlüsselt gespeichert (AES-GCM, Schlüssel nicht auslesbar)' : 'Nur im Arbeitsspeicher – weg nach dem Neuladen'}>
              <button className="btn" onClick={async () => (await forgetApiKey(), await reload())}>
                Entfernen
              </button>
            </Row>
          )}
          <div className="flex flex-col gap-2 px-3 py-3">
            <input className="input" type="password" autoComplete="off" placeholder="sk-ant-…" aria-label="API-Schlüssel" value={key} onChange={(e) => setKey(e.target.value)} />
            <div className="flex items-center justify-between gap-2">
              <div className="segmented">
                <button className={remember ? 'on' : ''} onClick={() => setRemember(true)}>Verschlüsselt speichern</button>
                <button className={!remember ? 'on' : ''} onClick={() => setRemember(false)}>Nur diese Sitzung</button>
              </div>
              <button className="btn btn-primary" disabled={!key.trim()} onClick={save}>
                Sichern
              </button>
            </div>
            <div className="muted text-[11px] leading-snug">
              Den Schlüssel bekommst du in der Claude Console (console.anthropic.com → API Keys). Er wird nur an api.anthropic.com gesendet. Tipp: Lege einen eigenen Schlüssel mit Ausgabenlimit nur für Aurora an.
            </div>
          </div>
        </Group>
      )}
      <Group title="Antworten">
        <Row label="Antwortstil" hint="Schnell antwortet sofort; Gründlich denkt länger nach (besser bei kniffligen Fragen)">
          <div className="segmented">
            <button className={!prefs.thorough ? 'on' : ''} onClick={() => prefs.set({ thorough: false })}>Schnell</button>
            <button className={prefs.thorough ? 'on' : ''} onClick={() => prefs.set({ thorough: true })}>Gründlich</button>
          </div>
        </Row>
        <Row
          label="Internetsuche"
          hint={backend === 'api' ? 'Aurora sucht bei aktuellen Fragen im Web (Anthropic-Websuche, kostet etwa 1 Cent pro Suche)' : 'Nur selbst gehostet mit eigenem API-Schlüssel – in Claude kann die Seite nicht ins Internet'}
        >
          <Switch label="Internetsuche" on={prefs.webSearch && backend === 'api'} onChange={(v) => backend === 'api' && prefs.set({ webSearch: v })} />
        </Row>
        <Row label="Antworten vorlesen">
          <Switch label="Antworten vorlesen" on={prefs.speakReplies} onChange={(v) => prefs.set({ speakReplies: v })} />
        </Row>
        <Row label="Sprechtempo" hint={`${prefs.rate.toFixed(1)}×`}>
          <div className="flex items-center gap-2">
            <input type="range" min={0.7} max={1.5} step={0.1} value={prefs.rate} aria-label="Sprechtempo" onChange={(e) => prefs.set({ rate: Number(e.target.value) })} />
            <button className="btn" onClick={() => void speak('Hallo, ich bin Aurora. So klinge ich.', prefs.rate)}>
              Probe
            </button>
          </div>
        </Row>
        <Row label="Spracheingabe" hint={canListen() ? 'Verfügbar – beim ersten Mal fragt das iPad nach dem Mikrofon' : 'In dieser Ansicht nicht verfügbar – tippen geht immer'}>
          <span className="muted text-[12px]">{canListen() ? 'Bereit' : '—'}</span>
        </Row>
      </Group>
      <Group title="So startest du Aurora">
        <div className="flex flex-col gap-1 px-3 py-3 text-[13px]">
          <div>• Dynamic Island <b>gedrückt halten</b> und loslassen – dann sprechen</div>
          <div>• Island antippen → „Aurora fragen“</div>
          <div>• Externe Tastatur: <b>⌥ A</b></div>
          <div className="muted mt-1 text-[12px]">Beispiele: „Stell einen Timer auf 5 Minuten“, „Was steht morgen an?“, „Schreib eine Notiz: Milch kaufen“, „Mach den Dunkelmodus an“, „Spiel Musik“.</div>
        </div>
      </Group>
      <Group title="Datenschutz">
        <div className="muted px-3 py-3 text-[12px] leading-snug">
          Nur was du Aurora fragst, die letzten Gesprächsrunden und – wenn nötig – die abgefragten Systemdaten (z. B. Termine oder Dateinamen) gehen an Claude. Gespräche werden nicht gespeichert und sind nach dem Neuladen weg.
          Die Spracherkennung übernimmt dein Browser bzw. Claude.
          <button className="btn mt-2" onClick={() => useAssistant.getState().clear()}>
            Aktuelles Gespräch löschen
          </button>
        </div>
      </Group>
    </>
  );
}

function StagesSwitch() {
  const on = useStages((s) => s.enabled);
  return <Switch label="Fenstergruppen" on={on} onChange={(v) => useStages.getState().setEnabled(v)} />;
}

function ProtectedAppsGroup() {
  const s = useSettings();
  const hasPin = !!s.user.passwordHash;
  return (
    <Group title="Mit Face ID geschützte Apps">
      <div className="muted px-3 pt-2.5 text-[12px] leading-snug">
        {hasPin
          ? `Geschützte Apps zeigen ihren Inhalt erst nach Face ID${s.user.faceId ? '' : ' (noch nicht eingerichtet – bis dahin per PIN)'}. Sie sperren sich wieder, wenn das iPad gesperrt oder das Fenster geschlossen wird. Aurora kann ihre Daten nur lesen, solange die App entsperrt offen ist.`
          : 'Lege zuerst oben einen PIN fest – er bleibt die Alternative zu Face ID.'}
      </div>
      <div className="grid grid-cols-2 gap-x-4 p-2 max-sm:grid-cols-1">
        {APP_LIST.filter((a) => a.id !== 'settings').map((a) => (
          <label key={a.id} className={`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 ${hasPin ? '' : 'opacity-50'}`}>
            <AppIcon spec={a.icon} size={26} />
            <span className="min-w-0 flex-1 truncate text-[13px]">{a.name}</span>
            <Switch
              label={`${a.name} schützen`}
              on={s.protectedApps.includes(a.id)}
              onChange={(v) => hasPin && s.set({ protectedApps: v ? [...s.protectedApps, a.id] : s.protectedApps.filter((x) => x !== a.id) })}
            />
          </label>
        ))}
      </div>
    </Group>
  );
}

function UsersPane() {
  const [accounts, setAccounts] = useState<Account[]>(listAccounts);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: '', avatar: AVATARS[1], color: AVATAR_COLORS[1], role: 'standard' as Role });
  const admin = isAdmin();
  useEffect(() => {
    const on = () => setAccounts(listAccounts());
    window.addEventListener('aurora-accounts', on);
    return () => window.removeEventListener('aurora-accounts', on);
  }, []);
  const people = accounts.filter((a) => a.role !== 'guest');
  const guestOn = accounts.some((a) => a.id === GUEST_ID);
  const admins = accounts.filter((a) => a.role === 'admin').length;

  const create = () => {
    const name = draft.name.trim();
    if (!name) return;
    const a: Account = { id: uid('u'), name, avatar: draft.avatar, avatarColor: draft.color, role: draft.role, salt: null, passwordHash: null, faceId: false, created: Date.now() };
    upsertAccount(a);
    setAdding(false);
    setDraft({ name: '', avatar: AVATARS[1], color: AVATAR_COLORS[1], role: 'standard' });
    notify({ title: 'Benutzer angelegt', body: `${name} kann sich jetzt am Sperrbildschirm anmelden und dort einen eigenen PIN festlegen.`, appId: 'settings' });
  };
  const remove = async (a: Account) => {
    const ok = await dialogs.confirm(`„${a.name}“ löschen?`, { message: 'Das Konto und alle seine Daten (Dateien, Notizen, Passwörter, Spielstände, Einstellungen) werden unwiderruflich gelöscht.', confirmLabel: 'Konto löschen', danger: true });
    if (!ok) return;
    await deleteAccountData(a.id);
    saveAccounts(listAccounts().filter((x) => x.id !== a.id));
    islandPush({ kind: 'system', icon: '🗑️', title: `${a.name} gelöscht` });
  };
  const setRole = (a: Account, role: Role) => upsertAccount({ ...a, role });
  const toggleGuest = async (on: boolean) => {
    if (on) upsertAccount({ id: GUEST_ID, name: 'Gast', avatar: '👤', avatarColor: '#8e8e93', role: 'guest', salt: null, passwordHash: null, created: Date.now() });
    else {
      await deleteAccountData(GUEST_ID);
      saveAccounts(listAccounts().filter((x) => x.id !== GUEST_ID));
    }
  };

  return (
    <>
      <Group title={`Benutzer auf diesem iPad (${people.length})`}>
        {people.map((a) => {
          const me = a.id === activeUserId;
          return (
            <div key={a.id} className="flex items-center gap-3 border-b border-[var(--border)] px-3 py-2.5 last:border-0" data-testid="account-row">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full text-[20px]" style={{ background: a.avatarColor }}>
                {a.avatar}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
                  {a.name}
                  {me && <span className="rounded-full bg-[var(--accent)] px-1.5 text-[10px] font-semibold text-white">Du</span>}
                </div>
                <div className="muted text-[12px]">
                  {a.role === 'admin' ? 'Administrator' : 'Standard'} · {a.passwordHash ? (a.faceId ? 'PIN und Face ID' : 'PIN') : 'kein PIN'}
                </div>
              </div>
              {admin && !me && (
                <>
                  <button
                    className="btn !h-8"
                    title="Administratoren dürfen Benutzer verwalten"
                    disabled={a.role === 'admin' && admins <= 1}
                    onClick={() => setRole(a, a.role === 'admin' ? 'standard' : 'admin')}
                  >
                    <ShieldIcon size={13} /> {a.role === 'admin' ? 'Admin entziehen' : 'Zum Admin'}
                  </button>
                  <button className="btn !h-8 !text-[#ff3b30]" onClick={() => void remove(a)}>
                    Löschen
                  </button>
                </>
              )}
              {!me && (
                <button className="btn btn-primary !h-8" onClick={() => void switchUser(a.id)}>
                  Wechseln
                </button>
              )}
            </div>
          );
        })}
        {admin &&
          (adding ? (
            <div className="flex flex-col gap-2 border-t border-[var(--border)] p-3">
              <input className="input" autoFocus placeholder="Name" aria-label="Name des neuen Benutzers" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && create()} />
              <div className="flex flex-wrap gap-1.5">
                {AVATARS.map((av) => (
                  <button key={av} aria-label={`Bild ${av}`} className={`flex size-9 items-center justify-center rounded-full text-[18px] ${draft.avatar === av ? 'ring-2 ring-[var(--accent)]' : ''}`} style={{ background: draft.color }} onClick={() => setDraft({ ...draft, avatar: av })}>
                    {av}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {AVATAR_COLORS.map((c) => (
                  <button key={c} aria-label={`Farbe ${c}`} className="size-7 rounded-full" style={{ background: c, outline: draft.color === c ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }} onClick={() => setDraft({ ...draft, color: c })} />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="segmented">
                  <button className={draft.role === 'standard' ? 'on' : ''} onClick={() => setDraft({ ...draft, role: 'standard' })}>
                    Standard
                  </button>
                  <button className={draft.role === 'admin' ? 'on' : ''} onClick={() => setDraft({ ...draft, role: 'admin' })}>
                    Administrator
                  </button>
                </div>
                <div className="flex gap-2">
                  <button className="btn" onClick={() => setAdding(false)}>
                    Abbrechen
                  </button>
                  <button className="btn btn-primary" disabled={!draft.name.trim()} onClick={create}>
                    Anlegen
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button className="flex w-full items-center gap-2 border-t border-[var(--border)] px-3 py-2.5 text-[14px] text-[var(--accent)]" onClick={() => setAdding(true)}>
              <UserPlus size={16} /> Benutzer hinzufügen …
            </button>
          ))}
      </Group>
      <Group title="Gastzugang">
        <Row label="Gäste dürfen Aurora OS benutzen" hint="Ein Gast bekommt ein leeres Konto ohne PIN. Beim Abmelden wird alles gelöscht, was der Gast gemacht hat.">
          <Switch label="Gastzugang" on={guestOn} onChange={(v) => admin && void toggleGuest(v)} />
        </Row>
      </Group>
      <div className="muted px-1 text-[12px] leading-snug">
        {admin
          ? 'Jedes Konto hat getrennte Daten: Dateien, Notizen, Kalender, Passwörter, Tagebuch, Spielstände und Einstellungen. Neue Benutzer legen ihren PIN und Face ID beim ersten Anmelden selbst fest (Einstellungen → Benutzerprofil). Benutzer wechselst du am Sperrbildschirm.'
          : 'Nur Administratoren können Benutzer anlegen oder löschen. Benutzer wechselst du am Sperrbildschirm.'}
      </div>
    </>
  );
}
