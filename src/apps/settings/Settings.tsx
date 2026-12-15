import { Users, UserPlus, ShieldCheck as ShieldIcon, DownloadCloud, CheckCircle2, Loader2, Upload, FileDown, History, AlertTriangle } from 'lucide-react';
import { currentAccount, listAccounts, saveAccounts, upsertAccount, switchUser, deleteAccountData, activeUserId, isAdmin, GUEST_ID, type Account, type Role } from '../../os/accounts';
import { eraseDevice } from '../../os/actions';
import { useUpdates, checkForUpdates, installUpdate, CHECK_INTERVALS, useDisplayVersion, refreshBlocker, migrateTo, formatGB } from '../../stores/updates';
import { useDevice, DEVICES, deviceById, diskFigures, freeUpSpace, resetSimulation, SIM_RELEASES, LAST_SIM_VERSION, type SimRelease } from '../../stores/device';
import { DeviceGlyph } from '../../shell/UpdateScreens';
import { APP_VERSION, BUILD_ID, BUILD_DATE, RELEASES } from '../../os/releases';
import { downloadBackup, restoreBackup } from '../../os/backup';
import { relativeTime } from '../../os/utils';
import { useEffect, useRef, useState } from 'react';
import { User, Palette, Image as ImageIcon, PanelBottom, Monitor, Sparkles, HardDrive, Info, RotateCcw, Lock, Check, ChevronLeft, Search } from 'lucide-react';
import type { WindowProps, AppId } from '../../os/types';
import { useSettings } from '../../stores/settings';
import { useGame, isUnlocked, describeUnlock } from '../../stores/game';
import { useFs, nodeSize, ROOT, TRASH } from '../../stores/fs';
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
import { AnimatePresence, motion } from 'framer-motion';
import { FaceEnroll } from '../../shell/FaceEnroll';
import { deleteFace } from '../../os/faceid';
import { toggleBrowserFullscreen, useBrowserFullscreen, isStandalone } from '../../os/fullscreen';
import { SHORTCUTS, EXTRA_SHORTCUTS } from '../../os/shortcuts';
import { useViewport, safeArea } from '../../os/hooks';
import { Mic } from 'lucide-react';
import { useStages } from '../../stores/stages';
import { useAssistant, usePrefs } from '../../stores/assistant';
import { saveAiAccess, hasStoredApiKey, forgetApiKey, loadAiAccess, maskKey, type AiAccess } from '../../os/secret';
import { PROVIDERS, providerById, detectProvider, listModels, pickModel, type ProviderId } from '../../os/assistant/providers';
import { askPlain } from '../../os/assistant/brain';
import { listGeminiModels } from '../../os/assistant/gemini';
import { canListen, speak, prepareVoice } from '../../os/assistant/voice';

type Pane = 'profile' | 'users' | 'updates' | 'ipad' | 'island' | 'assistant' | 'appearance' | 'wallpaper' | 'dock' | 'desktop' | 'animations' | 'storage' | 'about' | 'reset';
type Section = 'Konto' | 'Allgemein' | 'Darstellung' | 'Funktionen';

const PANES: { id: Pane; label: string; icon: React.ComponentType<{ size?: number }>; color: string; section: Section; about: string }[] = [
  { id: 'profile', label: 'Benutzerprofil', icon: User, color: '#8e8e93', section: 'Konto', about: 'Name, Profilbild, PIN, Face ID und geschützte Apps.' },
  { id: 'users', label: 'Benutzer & Konten', icon: Users, color: '#5e5ce6', section: 'Konto', about: 'Weitere Personen auf diesem iPad, Administratoren und Gastzugang.' },
  { id: 'updates', label: 'Softwareupdate', icon: DownloadCloud, color: '#0a84ff', section: 'Allgemein', about: 'Neue Versionen, automatische Updates, Datensicherung und alle Neuerungen.' },
  { id: 'about', label: 'Info', icon: Info, color: '#5d636c', section: 'Allgemein', about: 'Version, Gerät und System.' },
  { id: 'storage', label: 'Speicher', icon: HardDrive, color: '#8e8e93', section: 'Allgemein', about: 'Was wie viel Platz belegt.' },
  { id: 'reset', label: 'Zurücksetzen', icon: RotateCcw, color: '#ff3b30', section: 'Allgemein', about: 'Einstellungen, Daten oder das ganze iPad zurücksetzen.' },
  { id: 'appearance', label: 'Erscheinungsbild', icon: Palette, color: '#1d1d1f', section: 'Darstellung', about: 'Hell, dunkel, Akzentfarbe und Transparenz.' },
  { id: 'wallpaper', label: 'Hintergrundbild', icon: ImageIcon, color: '#40c8e0', section: 'Darstellung', about: 'Hintergründe – auch freigespielte aus Desktop Quest.' },
  { id: 'dock', label: 'Dock', icon: PanelBottom, color: '#0a84ff', section: 'Darstellung', about: 'Größe, Verhalten und Apps im Dock.' },
  { id: 'desktop', label: 'Schreibtisch & Widgets', icon: Monitor, color: '#30d158', section: 'Darstellung', about: 'Symbole und Widgets auf dem Schreibtisch.' },
  { id: 'animations', label: 'Animationen', icon: Sparkles, color: '#a259ff', section: 'Darstellung', about: 'Bewegungen im ganzen System.' },
  { id: 'island', label: 'Dynamic Island & Fokus', icon: Sparkles, color: '#000000', section: 'Funktionen', about: 'Aktivitäten, Mitteilungen und Fokusmodi.' },
  { id: 'assistant', label: 'KI-Assistent (Aurora)', icon: Mic, color: '#7a5cff', section: 'Funktionen', about: 'Zugang zur KI (Claude, ChatGPT, Gemini …), Stimme und Internetsuche.' },
  { id: 'ipad', label: 'iPad & Vollbild', icon: Tablet, color: '#0a84ff', section: 'Funktionen', about: 'Vollbild, Gesten, Fenstergruppen und Tastatur.' },
];
const SECTIONS: Section[] = ['Konto', 'Allgemein', 'Darstellung', 'Funktionen'];

/** Individual settings for the search (label → pane). */
const SEARCH_INDEX: [string, Pane][] = [
  ['Name', 'profile'], ['Profilbild', 'profile'], ['Sperrbildschirm-PIN', 'profile'], ['Face ID', 'profile'], ['Face-ID-Demo ohne Kamera', 'profile'], ['Mit Face ID geschützte Apps', 'profile'],
  ['Benutzer hinzufügen', 'users'], ['Gastzugang', 'users'], ['Administrator', 'users'],
  ['Nach Updates suchen', 'updates'], ['Automatisch nach Updates suchen', 'updates'], ['Suchen alle', 'updates'], ['Beim Sperren automatisch installieren', 'updates'], ['Datensicherung erstellen', 'updates'], ['Datensicherung wiederherstellen', 'updates'], ['Was ist neu', 'updates'], ['Update-Verlauf', 'updates'],
  ['Darstellung hell dunkel automatisch', 'appearance'], ['Akzentfarbe', 'appearance'], ['Transparenz', 'appearance'],
  ['Hintergrundbild', 'wallpaper'], ['Dock-Größe', 'dock'], ['Dock automatisch ausblenden', 'dock'], ['Dock-Design', 'dock'],
  ['Schreibtischsymbole', 'desktop'], ['Widgets', 'desktop'], ['Animationen', 'animations'],
  ['Fokus', 'island'], ['Nicht stören', 'island'], ['Island-Größe', 'island'], ['Animationstempo der Island', 'island'], ['Mitteilungen in der Island', 'island'],
  ['API-Schlüssel', 'assistant'], ['Internetsuche', 'assistant'], ['Antworten vorlesen', 'assistant'], ['Sprechtempo', 'assistant'],
  ['iPad-Vollbild', 'ipad'], ['Fenstergruppen', 'ipad'], ['Tastaturkürzel', 'ipad'], ['Gesten', 'ipad'],
  ['Speicherbelegung', 'storage'], ['Speicher freigeben', 'storage'], ['Gerät upgraden', 'storage'], ['Simulierte Systemupdates', 'updates'], ['Einstellungen zurücksetzen', 'reset'], ['Alle Daten löschen', 'reset'], ['Version', 'about'],
];

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-4 border-b border-[var(--border)] px-4 py-2.5 transition-colors last:border-0" data-setting={label}>
      <div className="min-w-0">
        <div className="text-[14px]">{label}</div>
        {hint && <div className="muted mt-0.5 text-[12px] leading-snug">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
const Group = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <div className="mb-6">
    {title && <div className="muted mb-1.5 px-4 text-[11px] font-semibold uppercase tracking-[0.06em]">{title}</div>}
    <div className="card overflow-hidden !rounded-2xl">{children}</div>
  </div>
);
const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />
);
const Tile = ({ color, Icon, size = 22 }: { color: string; Icon: React.ComponentType<{ size?: number }>; size?: number }) => (
  <span className="flex shrink-0 items-center justify-center rounded-[28%] text-white shadow-sm" style={{ width: size, height: size, background: `linear-gradient(180deg, color-mix(in srgb, ${color} 80%, white), ${color})` }}>
    <Icon size={Math.round(size * 0.6)} />
  </span>
);

/** Things worth doing next – shown at the top of the sidebar. */
function useSuggestions(): { id: string; text: string; pane: Pane; tone: string }[] {
  const user = useSettings((s) => s.user);
  const upd = useUpdates((u) => (u.status === 'available' ? u.remote?.version : null));
  const out: { id: string; text: string; pane: Pane; tone: string }[] = [];
  if (upd) out.push({ id: 'upd', text: `Update auf Aurora OS ${upd} verfügbar`, pane: 'updates', tone: '#0a84ff' });
  if (!user.passwordHash) out.push({ id: 'pin', text: 'PIN festlegen, um dein iPad zu schützen', pane: 'profile', tone: '#ff9f0a' });
  else if (!user.faceId) out.push({ id: 'face', text: 'Face ID einrichten', pane: 'profile', tone: '#30d158' });
  return out;
}

export default function Settings({ params }: WindowProps) {
  const [pane, setPane] = useState<Pane>((params?.pane as Pane) ?? 'updates');
  const [query, setQuery] = useState('');
  const [mobileList, setMobileList] = useState(!params?.pane);
  const mobile = useSplitView();
  const updateReady = useUpdates((u) => u.status === 'available');
  const suggestions = useSuggestions();

  useEffect(() => {
    if (params?.pane) {
      setPane(params.pane as Pane);
      setMobileList(false);
    }
  }, [params]);

  const go = (p: Pane, setting?: string) => {
    setPane(p);
    setMobileList(false);
    setQuery('');
    if (setting)
      // scroll to the setting and let it light up briefly
      setTimeout(() => {
        const el = [...document.querySelectorAll<HTMLElement>('[data-setting]')].find((e) => e.dataset.setting?.toLowerCase().includes(setting.toLowerCase().split(' ')[0]));
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.classList.add('setting-flash');
        setTimeout(() => el?.classList.remove('setting-flash'), 1600);
      }, 350);
  };

  const q = query.trim().toLowerCase();
  const hits = q
    ? [
        ...PANES.filter((p) => p.label.toLowerCase().includes(q)).map((p) => ({ label: p.label, pane: p.id, setting: undefined as string | undefined })),
        ...SEARCH_INDEX.filter(([l]) => l.toLowerCase().includes(q)).map(([l, p]) => ({ label: l, pane: p, setting: l })),
      ].slice(0, 30)
    : [];
  const showList = !mobile || mobileList;
  const showPane = !mobile || !mobileList;
  const meta = PANES.find((p) => p.id === pane)!;

  return (
    <div className="flex h-full">
      {showList && (
        <div className={`sidebar scroll flex shrink-0 flex-col gap-0.5 p-2.5 ${mobile ? 'w-full' : 'w-[260px]'}`} data-testid="settings-sidebar">
          <div className="relative mb-2">
            <Search size={14} className="muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input className="input !h-10 !rounded-xl pl-8" placeholder="Einstellungen durchsuchen" aria-label="Einstellungen durchsuchen" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {q ? (
            <div className="flex flex-col gap-0.5" data-testid="settings-search-results">
              {hits.map((h, i) => {
                const m = PANES.find((p) => p.id === h.pane)!;
                return (
                  <button key={i} className="sidebar-item !h-auto !py-2" onClick={() => go(h.pane, h.setting)}>
                    <Tile color={m.color} Icon={m.icon} />
                    <span className="min-w-0 text-left">
                      <span className="block truncate text-[13px] font-medium">{h.label}</span>
                      {h.setting && <span className="muted block truncate text-[11px]">in {m.label}</span>}
                    </span>
                  </button>
                );
              })}
              {!hits.length && <div className="muted px-2 py-4 text-center text-[13px]">Keine Treffer</div>}
            </div>
          ) : (
            <>
              <ProfileCard onClick={() => go('profile')} />
              {suggestions.map((s) => (
                <button key={s.id} className="mb-1 flex items-center gap-2 rounded-xl px-3 py-2 text-left text-[12px] font-medium" style={{ background: `color-mix(in srgb, ${s.tone} 14%, transparent)` }} onClick={() => go(s.pane)}>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: s.tone }} />
                  <span className="flex-1">{s.text}</span>
                  <ChevronLeft size={14} className="rotate-180 opacity-50" />
                </button>
              ))}
              {SECTIONS.map((sec) => (
                <div key={sec} className="mt-2">
                  <div className="sidebar-title !mt-1">{sec}</div>
                  {PANES.filter((p) => p.section === sec && p.id !== 'profile').map((p) => (
                    <button key={p.id} className={`sidebar-item !h-10 ${pane === p.id && !mobile ? 'selected-accent' : ''}`} onClick={() => go(p.id)}>
                      <Tile color={p.color} Icon={p.icon} size={26} />
                      <span className="flex-1 truncate text-left">{p.label}</span>
                      {p.id === 'updates' && updateReady && <span className="flex size-5 items-center justify-center rounded-full bg-[#ff3b30] text-[11px] font-bold text-white" aria-label="Update verfügbar">1</span>}
                    </button>
                  ))}
                </div>
              ))}
            </>
          )}
        </div>
      )}
      {showPane && (
        <div className="scroll min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pane} className="mx-auto max-w-[720px] px-6 pb-10 pt-5 max-sm:px-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
              <div className="mb-6 flex items-center gap-3">
                {mobile && (
                  <button className="icon-btn" aria-label="Zurück" onClick={() => setMobileList(true)}>
                    <ChevronLeft size={18} />
                  </button>
                )}
                <Tile color={meta.color} Icon={meta.icon} size={48} />
                <div className="min-w-0">
                  <h1 className="text-[26px] font-bold leading-tight tracking-[-0.01em]">{meta.label}</h1>
                  <div className="muted text-[13px]">{meta.about}</div>
                </div>
              </div>
              {pane === 'profile' && <ProfilePane />}
              {pane === 'users' && <UsersPane />}
              {pane === 'updates' && <UpdatesPane />}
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
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function ProfileCard({ onClick }: { onClick: () => void }) {
  const user = useSettings((s) => s.user);
  const role = currentAccount()?.role;
  return (
    <button className="card mb-2 flex items-center gap-3 !rounded-2xl p-3 text-left transition hover:brightness-[1.03]" onClick={onClick} data-testid="settings-profile-card">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full text-[24px] shadow-sm" style={{ background: user.avatarColor }}>
        {user.avatar}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{user.name}</span>
        <span className="muted block text-[12px]">{role === 'admin' ? 'Administrator' : role === 'guest' ? 'Gast' : 'Standardkonto'} · Profil, PIN & Face ID</span>
      </span>
      <ChevronLeft size={16} className="rotate-180 opacity-40" />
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
  const dev = useDevice();
  const device = deviceById(dev.deviceId);
  const disk = diskFigures(dev, files + trash);
  const DISK_CAPACITY = disk.capacity;
  const used = disk.used;
  const segments = [
    { label: 'System', value: disk.system, color: '#8e8e93' },
    { label: 'Apps', value: disk.apps, color: '#5e5ce6' },
    { label: 'Update-Reste', value: disk.leftovers, color: '#bf5af2' },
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
      <Group title={`${device.name} · ${device.storageGB >= 1024 ? device.storageGB / 1024 + ' TB' : device.storageGB + ' GB'} (virtuell)`}>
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
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
            {segments.map((sg) => (
              <span key={sg.label} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: sg.color }} /> {sg.label} ({formatBytes(sg.value)})
              </span>
            ))}
          </div>
        </div>
      </Group>
      <Group title="Speicher freigeben">
        <Row label="Speicher freigeben" hint={dev.leftoversGB > 0 ? `Entfernt Reste früherer Updates (${formatGB(dev.leftoversGB)}). Deine Dateien bleiben.` : 'Keine Update-Reste vorhanden.'}>
          <button
            className="btn"
            disabled={dev.leftoversGB <= 0}
            onClick={() => {
              const gb = freeUpSpace();
              refreshBlocker();
              islandPush({ kind: 'system', icon: '🧹', title: `${formatGB(gb)} freigegeben`, body: 'Update-Reste entfernt' });
            }}
          >
            Aufräumen
          </button>
        </Row>
      </Group>
      <Group title="Gerät">
        <DeviceUpgradeList />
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
  const version = useDisplayVersion();
  const dev = deviceById(useDevice((d) => d.deviceId));
  const sim = SIM_RELEASES.find((r) => r.version === version);
  const windowsCount = APP_LIST.length;
  return (
    <div className="flex flex-col items-center">
      <AuroraLogo size={84} glow />
      <div className="mt-3 text-[24px] font-semibold">Aurora OS</div>
      <div className="muted text-[13px]">Version {version} „{sim?.codename ?? 'Polarlicht'}“ · Build {BUILD_ID.split('-')[0]}</div>
      <div className="card mt-5 w-full max-w-[420px]">
        <Row label="Gerät"><span className="muted text-[12px]">{dev.name} ({dev.year})</span></Row>
        <Row label="Chip"><span className="muted text-[12px]">{dev.chip}</span></Row>
        <Row label="Speicher"><span className="muted text-[12px]">{dev.storageGB >= 1024 ? `${dev.storageGB / 1024} TB` : `${dev.storageGB} GB`}</span></Row>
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
  const [current, setCurrent] = useState<AiAccess | null>(null);
  const [stored, setStored] = useState(false);
  const [provider, setProvider] = useState<ProviderId>('anthropic');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  /** Gemini through the user's own server (server/gemini-proxy): the Google key stays there */
  const [viaServer, setViaServer] = useState(false);
  const geminiProxy = () => (provider === 'gemini' && viaServer ? baseUrl.trim() : undefined);
  const [test, setTest] = useState<{ state: 'idle' | 'running' | 'ok' | 'error'; text: string }>({ state: 'idle', text: '' });
  const [detected, setDetected] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [chooseModel, setChooseModel] = useState(false);
  // "selbst wählen": load the models the stored key may use
  useEffect(() => {
    if (!chooseModel || models.length || provider === 'anthropic' || provider === 'custom') return;
    const k = key.trim() || (current?.provider === provider ? current.key : '');
    if (!k) return;
    (provider === 'gemini' ? listGeminiModels({ key: k, proxy: geminiProxy() }, AbortSignal.timeout(8000)) : listModels(providerById(provider).baseUrl, k, AbortSignal.timeout(8000))).then(setModels).catch(() => undefined);
  }, [chooseModel, provider, current, key, models.length]);
  const prov = providerById(provider);
  const reload = async () => {
    const a = await loadAiAccess();
    setCurrent(a);
    if (a) {
      setProvider(a.provider);
      setModel(a.model ?? '');
      setBaseUrl(a.baseUrl ?? '');
      setViaServer(a.provider === 'gemini' && !!a.baseUrl);
    }
    setStored(await hasStoredApiKey());
    await refresh();
  };
  useEffect(() => {
    prepareVoice();
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = async () => {
    // keep the stored key when only provider settings (model, address) change
    const k = key.trim() || (current?.provider === provider ? current.key : '');
    if (provider === 'custom') {
      if (!/^https?:\/\/\S+$/.test(baseUrl.trim())) return void (await dialogs.alert('Adresse fehlt', 'Gib die Adresse des Anbieters an, z. B. http://192.168.1.20:11434/v1 für Ollama.'));
      if (!model.trim()) return void (await dialogs.alert('Modell fehlt', 'Gib den Namen des Modells an, z. B. llama3.2.'));
    } else if (provider === 'gemini' && viaServer) {
      if (!/^https:\/\/\S+$/.test(baseUrl.trim())) return void (await dialogs.alert('Server-Adresse fehlt', 'Gib die Adresse deines Servers an, z. B. https://aurora-gemini.dein-name.workers.dev (Anleitung: server/gemini-proxy/README.md).'));
      if (!k) return void (await dialogs.alert('Zugangscode fehlt', 'Gib den Zugangscode ein, den du beim Einrichten des Servers als AURORA_TOKEN festgelegt hast.'));
    } else if (!k) {
      return void (await dialogs.alert('Schlüssel fehlt', `Du bekommst ihn unter ${prov.getKey}.`));
    } else if (prov.keyPattern && !prov.keyPattern.test(k)) {
      if (!(await dialogs.confirm(`Das sieht nicht nach einem ${prov.name}-Schlüssel aus`, { message: `Erwartet wird etwa „${prov.keyHint}“. Trotzdem speichern?`, confirmLabel: 'Trotzdem speichern' }))) return;
    }
    let chosen = model.trim();
    if (provider !== 'anthropic' && provider !== 'custom' && !chosen) {
      // the key holds no model – ask the provider which ones this key may use and take a good one
      try {
        if (provider === 'gemini') {
          // newest working Flash from Google's own list (models are retired often)
          const avail = await listGeminiModels({ key: k, proxy: geminiProxy() }, AbortSignal.timeout(8000));
          setModels(avail);
          chosen = avail[0] ?? '';
        } else {
          const avail = await listModels(prov.baseUrl, k, AbortSignal.timeout(8000));
          setModels(avail);
          chosen = (avail.includes(prov.defaultModel) ? prov.defaultModel : pickModel(provider, avail)) ?? '';
        }
      } catch {
        chosen = ''; // list not reachable: the provider's default is used
      }
    }
    const access: AiAccess = {
      provider,
      key: k,
      ...(provider !== 'anthropic' && chosen ? { model: chosen } : {}),
      ...(provider === 'custom' || (provider === 'gemini' && viaServer) ? { baseUrl: baseUrl.trim() } : {}),
    };
    await saveAiAccess(access, remember);
    setKey('');
    setTest({ state: 'idle', text: '' });
    await reload();
    setChooseModel(false);
    setDetected(null);
    notify({ title: `${prov.name} eingerichtet`, body: `${chosen ? `Modell ${chosen} · ` : ''}${remember ? 'verschlüsselt gespeichert' : 'nur für diese Sitzung'}`, appId: 'settings' });
  };
  const runTest = async () => {
    const t0 = Date.now();
    setTest({ state: 'running', text: 'Verbindung wird geprüft …' });
    // show that something is happening; give up after 60 s at the latest
    const tick = window.setInterval(() => setTest((t) => (t.state === 'running' ? { state: 'running', text: `Verbindung wird geprüft … ${Math.round((Date.now() - t0) / 1000)} s` } : t)), 1000);
    const ctl = new AbortController();
    const stop = window.setTimeout(() => ctl.abort(), 60_000);
    try {
      const answer = await askPlain('Antworte nur mit dem Wort: Bereit', ctl.signal);
      setTest({ state: 'ok', text: `Verbindung klappt (${((Date.now() - t0) / 1000).toFixed(1)} s) – Antwort: „${answer.slice(0, 60)}“` });
    } catch (e) {
      setTest({ state: 'error', text: ctl.signal.aborted ? 'Nach 60 Sekunden keine Antwort – die Verbindung zum Anbieter hängt. Bitte später noch einmal testen.' : (e as Error).message });
    } finally {
      clearInterval(tick);
      clearTimeout(stop);
    }
  };
  const status =
    backend === 'artifact'
      ? ['Über dein Claude-Konto', 'Aurora OS läuft in Claude. Antworten zählen zu deiner normalen Claude-Nutzung; beim ersten Mal fragt Claude um Erlaubnis.', '#30d158']
      : backend === 'api'
        ? [`Eigener Schlüssel · ${providerById(current?.provider ?? 'anthropic').name}`, `Anfragen gehen direkt von diesem iPad an ${providerById(current?.provider ?? 'anthropic').name} und werden über deinen Schlüssel abgerechnet.`, '#30d158']
        : backend === 'none'
          ? ['Nicht eingerichtet', 'Öffne Aurora OS in Claude oder hinterlege unten einen eigenen API-Schlüssel.', '#ff9f0a']
          : ['Wird geprüft …', '', '#8e8e93'];
  return (
    <>
      <Group title="Zugang zur KI">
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
            <Row
              label={`${providerById(current.provider).name} · ${maskKey(current.key)}`}
              hint={`${current.model || providerById(current.provider).defaultModel}${current.baseUrl ? ' · ' + current.baseUrl : ''} · ${stored ? 'verschlüsselt gespeichert' : 'nur im Arbeitsspeicher'}`}
            >
              <span className="flex gap-2">
                <button className="btn" disabled={test.state === 'running'} onClick={() => void runTest()}>
                  Testen
                </button>
                <button className="btn" onClick={async () => (await forgetApiKey(), setTest({ state: 'idle', text: '' }), await reload())}>
                  Entfernen
                </button>
              </span>
            </Row>
          )}
          {test.state !== 'idle' && (
            <div className={`px-4 py-2 text-[12px] ${test.state === 'error' ? 'text-[#ff453a]' : test.state === 'ok' ? 'text-[#248a3d]' : 'muted'}`} data-testid="ai-test">
              {test.text}
            </div>
          )}
          <div className="flex flex-col gap-2 px-3 py-3">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Anbieter">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={provider === p.id}
                  className={`rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${provider === p.id ? 'border-transparent bg-[var(--accent)] text-white' : 'border-[var(--border)]'}`}
                  onClick={() => {
                    setProvider(p.id);
                    setModel(current?.provider === p.id ? (current.model ?? '') : '');
                    setBaseUrl(current?.provider === p.id ? (current.baseUrl ?? '') : '');
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
            {provider === 'gemini' && (
              <div className="segmented" role="radiogroup" aria-label="Wo liegt der Google-Schlüssel?">
                <button className={!viaServer ? 'on' : ''} onClick={() => (setViaServer(false), setBaseUrl(''), setModels([]))}>Schlüssel auf diesem iPad</button>
                <button className={viaServer ? 'on' : ''} onClick={() => (setViaServer(true), setModels([]))}>Über meinen Server</button>
              </div>
            )}
            <input
              className="input"
              type="password"
              autoComplete="off"
              placeholder={provider === 'gemini' && viaServer ? 'Zugangscode deines Servers (AURORA_TOKEN)' : current?.provider === provider ? 'Neuer Schlüssel (leer lassen = alten behalten)' : prov.keyHint}
              aria-label="API-Schlüssel"
              value={key}
              onChange={(e) => {
                const v = e.target.value;
                setKey(v);
                // the key's prefix tells the provider – switch to it automatically
                const d = detectProvider(v);
                if (d && d !== provider) {
                  setProvider(d);
                  setModel('');
                  setBaseUrl('');
                  setModels([]);
                }
                setDetected(d ? providerById(d).name : null);
              }}
            />
            {provider === 'gemini' && viaServer && (
              <input className="input" placeholder="Adresse deines Servers, z. B. https://aurora-gemini.dein-name.workers.dev" aria-label="Server-Adresse" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} autoCapitalize="off" spellCheck={false} />
            )}
            {provider === 'custom' && (
              <input className="input" placeholder="Adresse, z. B. http://192.168.1.20:11434/v1" aria-label="Adresse des Anbieters" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} autoCapitalize="off" spellCheck={false} />
            )}
            {detected && key.trim() && <div className="px-1 text-[12px] text-[#248a3d]" data-testid="ai-detected">✓ Erkannt: {detected}-Schlüssel</div>}
            {provider === 'custom' ? (
              <input className="input" placeholder="Modell, z. B. llama3.2" aria-label="Modell" value={model} onChange={(e) => setModel(e.target.value)} autoCapitalize="off" spellCheck={false} />
            ) : provider !== 'anthropic' && (chooseModel ? (
              models.length ? (
                <select className="input" aria-label="Modell" value={model} onChange={(e) => setModel(e.target.value)}>
                  <option value="">Automatisch (empfohlen)</option>
                  {models.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <input className="input" placeholder={`Modell (leer = automatisch, z. B. ${prov.defaultModel})`} aria-label="Modell" value={model} onChange={(e) => setModel(e.target.value)} autoCapitalize="off" spellCheck={false} />
              )
            ) : (
              <button className="self-start px-1 text-[12px] text-[var(--accent)]" onClick={() => setChooseModel(true)}>
                Modell: {model || (current?.provider === provider && current.model) || 'wird automatisch gewählt'} · selbst wählen
              </button>
            ))}
            <div className="flex items-center justify-between gap-2">
              <div className="segmented">
                <button className={remember ? 'on' : ''} onClick={() => setRemember(true)}>Verschlüsselt speichern</button>
                <button className={!remember ? 'on' : ''} onClick={() => setRemember(false)}>Nur diese Sitzung</button>
              </div>
              <button className="btn btn-primary" disabled={!key.trim() && current?.provider !== provider && provider !== 'custom'} onClick={save}>
                Sichern
              </button>
            </div>
            <div className="muted text-[11px] leading-snug">
              {provider === 'gemini' && viaServer
                ? 'Der Google-Schlüssel liegt nur auf deinem Server (GEMINI_API_KEY). Dieses iPad kennt nur den Zugangscode für den Server – wer die Seite öffnet, kommt ohne den Code nicht an deine KI. Anleitung: server/gemini-proxy/README.md.'
                : <>Schlüssel bekommst du hier: {prov.getKey}. Er wird nur an {provider === 'custom' ? 'die angegebene Adresse' : new URL(prov.baseUrl).host} gesendet.</>}
              {provider !== 'anthropic' && ' Mit diesem Anbieter kann Aurora alle Aktionen ausführen, aber nicht im Internet suchen – das geht nur mit Claude.'}
              {' '}Tipp: Lege einen eigenen Schlüssel mit Ausgabenlimit nur für Aurora an.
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
          hint={
            backend === 'api' && current?.provider === 'anthropic'
              ? 'Aurora sucht bei aktuellen Fragen im Web (Anthropic-Websuche, kostet etwa 1 Cent pro Suche)'
              : backend === 'api'
                ? `Mit ${providerById(current?.provider ?? 'anthropic').name} nicht verfügbar – nur mit einem Claude-Schlüssel`
                : 'Nur selbst gehostet mit eigenem Claude-Schlüssel – in Claude kann die Seite nicht ins Internet'
          }
        >
          <Switch label="Internetsuche" on={prefs.webSearch && backend === 'api' && current?.provider === 'anthropic'} onChange={(v) => backend === 'api' && current?.provider === 'anthropic' && prefs.set({ webSearch: v })} />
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

const KIND_LABEL: Record<SimRelease['kind'], { label: string; color: string }> = {
  major: { label: 'Großes Update', color: '#bf5af2' },
  minor: { label: 'Funktionsupdate', color: '#0a84ff' },
  patch: { label: 'Fehlerbehebung', color: '#30d158' },
};
const gbLabel = (gb: number) => (gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`);

/** Newer virtual devices; `minGen` / `needGB` mark which ones solve a blocked update. */
function DeviceUpgradeList({ minGen = 0, needGB = 0 }: { minGen?: number; needGB?: number }) {
  const dev = useDevice();
  const cur = deviceById(dev.deviceId);
  const nodes = useFs((f) => f.nodes);
  const used = diskFigures(dev, nodeSize(nodes, ROOT) + nodeSize(nodes, TRASH)).used / 1024 ** 3 - dev.leftoversGB;
  const options = DEVICES.filter((d) => d.gen > cur.gen);
  const fits = (d: (typeof DEVICES)[number]) => d.gen >= minGen && d.storageGB - used >= needGB;
  const recommended = minGen || needGB ? options.find(fits)?.id : undefined;
  return (
    <>
      <Row label="Dein Gerät" hint={`${cur.chip} · ${gbLabel(cur.storageGB)} · ${cur.year}`}>
        <span className="flex items-center gap-2 text-[13px] font-semibold">
          <DeviceGlyph kind={cur.kind} size={28} /> {cur.name}
        </span>
      </Row>
      {options.map((d) => (
        <Row key={d.id} label={`${d.name} (${d.year})`} hint={`${d.chip} · ${gbLabel(d.storageGB)}${d.id === recommended ? ' · reicht für das nächste Update' : ''}`}>
          <span className="flex items-center gap-2">
            {d.id === recommended && <span className="rounded-full bg-[#30d158]/15 px-2 py-0.5 text-[11px] font-semibold text-[#248a3d]">Empfohlen</span>}
            <button
              className={d.id === recommended ? 'btn btn-primary' : 'btn'}
              aria-label={`Auf ${d.name} upgraden`}
              onClick={async () => {
                if (!(await dialogs.confirm(`Auf ${d.name} upgraden?`, { message: `Alle Apps, Daten und Einstellungen ziehen auf das neue Gerät um (${d.chip}, ${gbLabel(d.storageGB)}). Das ist eine Simulation – dein echtes iPad bleibt unverändert.`, confirmLabel: 'Upgraden' }))) return;
                void migrateTo(d.id);
              }}
            >
              Upgraden
            </button>
          </span>
        </Row>
      ))}
      {!options.length && <div className="muted p-4 text-center text-[13px]">Du hast schon das stärkste Gerät.</div>}
    </>
  );
}

function SimRoadmap() {
  const dev = useDevice();
  const u = useUpdates();
  const now = Date.now();
  const total = SIM_RELEASES.length;
  const done = dev.installed + 1;
  const next = SIM_RELEASES[done];
  const wait = Math.max(0, dev.nextAt - now);
  return (
    <Group title="Systemupdates bis 20.1.1">
      <Row label="Simulierte Systemupdates" hint="Große und kleine Updates bis Aurora OS 20.1.1. Jedes braucht Speicher – irgendwann musst du aufräumen oder auf ein neues Gerät umziehen. Alles nur simuliert, dein iPad bleibt unverändert.">
        <Switch label="Simulierte Systemupdates" on={dev.enabled} onChange={(v) => (dev.set({ enabled: v }), v ? void checkForUpdates({ silent: true }) : u.set({ sim: null, blocked: null, status: 'idle' }))} />
      </Row>
      <div className="px-4 py-3" data-testid="sim-roadmap">
        <div className="mb-1.5 flex justify-between text-[12px]">
          <span className="font-semibold">{done} von {total} Updates installiert</span>
          <span className="muted">Ziel: {LAST_SIM_VERSION}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
          <div className="h-full rounded-full" style={{ width: `${(done / total) * 100}%`, background: 'linear-gradient(90deg,#5e5ce6,#0a84ff,#40c8e0)' }} />
        </div>
        <div className="muted mt-2 text-[12px]">
          {!next
            ? 'Geschafft – Aurora OS 20.1.1 ist installiert.'
            : u.sim
              ? `Bereit: Aurora OS ${next.version}`
              : wait > 0
                ? `Nächstes Update (${next.version}) in etwa ${Math.ceil(wait / 60000)} Min.`
                : `Nächstes Update (${next.version}) erscheint bei der nächsten Suche.`}
          {dev.upgrades.length > 0 && ` · ${dev.upgrades.length}× Gerät gewechselt`}
        </div>
      </div>
      <Row label="Simulation zurücksetzen" hint="Zurück auf die installierte Aurora-OS-Version und das erste Gerät (32 GB).">
        <button
          className="btn"
          onClick={async () => {
            if (!(await dialogs.confirm('Simulation zurücksetzen?', { message: 'Version, Gerät und Speicher der Simulation fangen von vorn an. Deine Daten bleiben.', confirmLabel: 'Zurücksetzen', danger: true }))) return;
            resetSimulation();
            u.set({ sim: null, blocked: null, status: 'idle' });
          }}
        >
          Zurücksetzen
        </button>
      </Row>
    </Group>
  );
}

function UpdatesPane() {
  const u = useUpdates();
  const version = useDisplayVersion();
  const device = deviceById(useDevice((d) => d.deviceId));
  const leftovers = useDevice((d) => d.leftoversGB);
  const simInstalled = SIM_RELEASES.find((r) => r.version === version);
  const [releaseQuery, setReleaseQuery] = useState('');
  const [openRelease, setOpenRelease] = useState<string | null>(RELEASES[0].version);
  const [backupInfo, setBackupInfo] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const built = new Date(BUILD_DATE);

  const status = (() => {
    switch (u.status) {
      case 'checking':
        return { icon: <Loader2 size={18} className="animate-spin" />, title: 'Suche nach Updates …', tone: 'var(--accent)' };
      case 'current':
        return { icon: <CheckCircle2 size={18} />, title: 'Aurora OS ist auf dem neuesten Stand', tone: '#30d158' };
      case 'available':
        return { icon: <DownloadCloud size={18} />, title: `Aurora OS ${u.sim?.version ?? u.remote?.version} ist verfügbar`, tone: '#0a84ff' };
      case 'downloading':
        return { icon: <Loader2 size={18} className="animate-spin" />, title: `Update wird geladen … ${Math.round(u.progress * 100)} %`, tone: '#0a84ff' };
      case 'installing':
        return { icon: <Loader2 size={18} className="animate-spin" />, title: `Wird installiert … ${u.sim ? Math.round(u.progress * 100) + ' %' : ''}`, tone: '#0a84ff' };
      case 'unreachable':
        return { icon: <AlertTriangle size={18} />, title: 'Update-Prüfung hier nicht möglich', tone: '#ff9f0a' };
      default:
        return { icon: <DownloadCloud size={18} />, title: 'Noch nicht nach Updates gesucht', tone: 'var(--text)' };
    }
  })();

  const allReleases = [
    ...SIM_RELEASES.slice(0, SIM_RELEASES.indexOf(simInstalled!) + 1).reverse(),
    ...RELEASES,
  ];
  const releases = allReleases.filter((r) => !releaseQuery || `${r.version} ${r.title} ${r.highlights.map((h) => h.text).join(' ')}`.toLowerCase().includes(releaseQuery.toLowerCase()));

  return (
    <>
      {/* hero */}
      <div className="mb-6 overflow-hidden rounded-[22px] text-white shadow-[0_12px_40px_rgba(10,132,255,.25)]" style={{ background: 'linear-gradient(135deg, #3a2fd6 0%, #0a84ff 55%, #40c8e0 100%)' }} data-testid="update-hero">
        <div className="flex items-center gap-4 p-5">
          <AuroraLogo size={64} />
          <div className="min-w-0 flex-1">
            <div className="text-[22px] font-bold leading-tight" data-testid="update-version">Aurora OS {version}</div>
            <div className="text-[12px] opacity-80">
              „{simInstalled?.codename ?? 'Polarlicht'}“ · {device.name} · Build {BUILD_ID.split('-')[0]} vom {built.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 bg-black/15 px-5 py-3.5 backdrop-blur">
          <span className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: u.status === 'unreachable' ? '#ffd68a' : '#fff' }} data-testid="update-status">
            {status.icon} {status.title}
          </span>
          <span className="ml-auto flex gap-2">
            {u.status === 'available' ? (
              <button className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-[#0a84ff] shadow active:scale-95" onClick={() => void installUpdate()}>
                Jetzt installieren
              </button>
            ) : (
              <button
                className="rounded-full bg-white/20 px-4 py-2 text-[14px] font-semibold backdrop-blur active:scale-95 disabled:opacity-50"
                disabled={u.status === 'checking' || u.status === 'downloading' || u.status === 'installing'}
                onClick={() => void checkForUpdates()}
              >
                Nach Updates suchen
              </button>
            )}
          </span>
        </div>
        {u.status === 'downloading' && (
          <div className="h-1.5 bg-black/20">
            <motion.div className="h-full bg-white" animate={{ width: `${Math.round(u.progress * 100)}%` }} />
          </div>
        )}
      </div>

      {u.status === 'available' && u.sim && (
        <Group title="Verfügbares Update">
          <div className="p-4" data-testid="sim-update">
            <div className="flex items-start gap-3">
              <span className="flex h-11 min-w-[64px] items-center justify-center rounded-xl px-2 text-[14px] font-bold text-white" style={{ background: KIND_LABEL[u.sim.kind].color }}>
                {u.sim.version}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">{u.sim.title}</div>
                <div className="muted text-[12px]">
                  {KIND_LABEL[u.sim.kind].label} · {formatGB(u.sim.sizeGB)} · braucht {formatGB(Math.round(u.sim.sizeGB * 12) / 10)} frei zum Installieren
                </div>
              </div>
              <button className="btn btn-primary" onClick={() => void installUpdate()}>
                Installieren
              </button>
            </div>
            <div className="mt-3 flex flex-col gap-1.5">
              {u.sim.highlights.map((h, i) => (
                <div key={i} className="flex items-start gap-2 text-[13px] leading-snug">
                  <span>{h.icon}</span>
                  <span>{h.text}</span>
                </div>
              ))}
            </div>
          </div>
          {u.blocked && (
            <div className="border-t border-[var(--border)] bg-[#ff453a]/8 p-4 text-[13px] leading-snug" data-testid="update-blocked">
              <div className="mb-1 flex items-center gap-2 font-semibold text-[#ff453a]">
                <AlertTriangle size={16} /> {u.blocked.reason === 'chip' ? 'Dein Gerät ist zu alt' : 'Nicht genügend Speicher'}
              </div>
              {u.blocked.reason === 'chip' ? (
                <span>
                  Aurora OS {u.sim.version} braucht mindestens einen {DEVICES.find((d) => d.gen === (u.blocked as { needGen: number }).needGen)?.chip}-Chip. Dein {device.name} hat einen {device.chip}. Zeit für ein neues Gerät.
                </span>
              ) : (
                <span>
                  Zum Installieren brauchst du {formatGB(u.blocked.needGB)} freien Speicher, frei sind nur {formatGB(u.blocked.freeGB)}.{' '}
                  {leftovers > 0 ? `Mit „Speicher freigeben“ holst du ${formatGB(leftovers)} zurück` : 'Aufräumen reicht nicht mehr'} – sonst hilft nur ein Gerät mit mehr Speicher.
                </span>
              )}
              {u.blocked.reason === 'storage' && leftovers > 0 && (
                <button
                  className="btn mt-3"
                  onClick={() => {
                    const gb = freeUpSpace();
                    refreshBlocker();
                    islandPush({ kind: 'system', icon: '🧹', title: `${formatGB(gb)} freigegeben`, body: 'Update-Reste entfernt' });
                  }}
                >
                  Speicher freigeben ({formatGB(leftovers)})
                </button>
              )}
            </div>
          )}
          {u.blocked && <DeviceUpgradeList minGen={u.blocked.reason === 'chip' ? u.blocked.needGen : 0} needGB={u.sim.sizeGB * 1.2} />}
        </Group>
      )}

      {u.status === 'available' && !u.sim && u.remote && (
        <Group title="Verfügbares Update">
          <Row label={`Aurora OS ${u.remote.version}`} hint={`Build ${u.remote.build.split('-')[0]} · veröffentlicht ${new Date(u.remote.date).toLocaleString('de-DE')}`}>
            <button className="btn btn-primary" onClick={() => void installUpdate()}>
              Installieren
            </button>
          </Row>
          <Row label="Vorher sichern?" hint="Updates behalten deine Daten. Wer ganz sicher gehen will, erstellt vorher eine Datensicherung.">
            <button className="btn" onClick={async () => setBackupInfo(`Gesichert: ${(await downloadBackup()).items} Einträge`)}>
              Sichern
            </button>
          </Row>
          {u.error && <div className="px-4 pb-3 text-[12px] text-[#ff453a]">{u.error}</div>}
        </Group>
      )}

      {u.status === 'unreachable' && (
        <div className="mb-6 rounded-2xl bg-[#ff9f0a]/12 p-4 text-[13px] leading-snug">
          Aurora OS konnte die Versionsdatei nicht abrufen{u.error ? ` (${u.error})` : ''}. In der Claude-Ansicht ist das normal: Dort kommt jede neue Version automatisch, sobald sie veröffentlicht wird. Auf deiner eigenen Adresse (z. B. github.io) funktioniert die Prüfung.
        </div>
      )}

      <Group title="Automatische Updates">
        <Row label="Automatisch nach Updates suchen" hint={u.lastCheck ? `Zuletzt geprüft ${relativeTime(u.lastCheck)}` : `Beim Start und alle ${u.checkInterval} Minuten`}>
          <Switch label="Automatisch nach Updates suchen" on={u.autoCheck} onChange={(v) => u.set({ autoCheck: v })} />
        </Row>
        {u.autoCheck && (
          <Row label="Suchen alle" hint="Wie oft Aurora OS im Hintergrund nach Updates sucht. Die simulierten Systemupdates erscheinen in diesem Abstand nacheinander; echte neue Programmversionen, sobald sie veröffentlicht sind.">
            <div className="segmented">
              {CHECK_INTERVALS.map((n) => (
                <button key={n} className={u.checkInterval === n ? 'on' : ''} onClick={() => u.set({ checkInterval: n })}>
                  {n === 60 ? '1 Std.' : `${n} Min.`}
                </button>
              ))}
            </div>
          </Row>
        )}
        <Row label="Beim Sperren automatisch installieren" hint="Ein verfügbares Update wird installiert, wenn du das iPad sperrst – so stört es nie.">
          <Switch label="Beim Sperren automatisch installieren" on={u.autoInstall} onChange={(v) => u.set({ autoInstall: v })} />
        </Row>
        <Row label="Mitteilung bei neuen Updates">
          <Switch label="Mitteilung bei neuen Updates" on={u.notifyOnUpdate} onChange={(v) => u.set({ notifyOnUpdate: v })} />
        </Row>
      </Group>

      <SimRoadmap />

      <Group title="Datensicherung">
        <Row label="Datensicherung erstellen" hint={backupInfo || 'Alle Daten dieses Kontos als Datei (Dateien, Notizen, Termine, Kontakte, Spielstände, Einstellungen). Passwörter, Tagebuch, API-Schlüssel und Face ID bleiben aus Sicherheitsgründen draußen.'}>
          <button className="btn" onClick={async () => setBackupInfo(`Gesichert: ${(await downloadBackup()).items} Einträge`)}>
            <FileDown size={14} /> Sichern
          </button>
        </Row>
        <Row label="Datensicherung wiederherstellen" hint="Ersetzt die Daten dieses Kontos durch die Sicherung und startet neu.">
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Datei wählen
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Datensicherung wählen"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (!(await dialogs.confirm('Datensicherung wiederherstellen?', { message: `„${f.name}“ ersetzt alle Daten dieses Kontos. Aurora OS startet danach neu.`, confirmLabel: 'Wiederherstellen', danger: true }))) return;
              try {
                await restoreBackup(await f.text());
              } catch (err) {
                await dialogs.alert('Wiederherstellen nicht möglich', (err as Error).message);
              }
            }}
          />
        </Row>
      </Group>

      <Group title="Was ist neu">
        <div className="border-b border-[var(--border)] p-3">
          <input className="input !h-9" placeholder="Neuerungen durchsuchen" aria-label="Neuerungen durchsuchen" value={releaseQuery} onChange={(e) => setReleaseQuery(e.target.value)} />
        </div>
        {releases.slice(0, releaseQuery ? 200 : 25).map((r) => {
          const installed = simInstalled ? r.version === version : APP_VERSION.startsWith(r.version);
          const open = openRelease === r.version || !!releaseQuery;
          return (
            <div key={r.version} className="border-b border-[var(--border)] last:border-0" data-testid="release">
              <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpenRelease(open && !releaseQuery ? null : r.version)} aria-expanded={open}>
                <span className="flex h-9 min-w-[52px] items-center justify-center rounded-xl bg-[var(--accent)]/12 px-2 text-[13px] font-bold text-[var(--accent)]">{r.version}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{r.title}</span>
                  <span className="muted block text-[12px]">{r.highlights.length} Neuerungen</span>
                </span>
                {installed && <span className="rounded-full bg-[#30d158]/15 px-2 py-0.5 text-[11px] font-semibold text-[#248a3d]">Installiert</span>}
                <ChevronLeft size={16} className={`opacity-40 transition-transform ${open ? '-rotate-90' : 'rotate-180'}`} />
              </button>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="flex flex-col gap-2 px-4 pb-4">
                      {r.highlights.map((h, i) => (
                        <div key={i} className="flex items-start gap-2.5 text-[13px] leading-snug">
                          <span className="text-[16px]">{h.icon}</span>
                          <span>{h.text}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
        {!releases.length && <div className="muted p-4 text-center text-[13px]">Nichts gefunden</div>}
      </Group>

      <Group title="Update-Verlauf auf diesem Gerät">
        {u.history.map((h, i) => (
          <Row key={h.build} label={`Aurora OS ${h.version}`} hint={`${h.build.startsWith('sim-') ? 'Systemupdate' : 'Build ' + h.build.split('-')[0]} · ${h.build.startsWith('sim-') ? 'installiert' : 'zuerst gestartet'} ${new Date(h.firstSeen).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}>
            {i === 0 ? (
              <span className="rounded-full bg-[#30d158]/15 px-2 py-0.5 text-[11px] font-semibold text-[#248a3d]">Aktuell</span>
            ) : (
              <History size={15} className="muted" />
            )}
          </Row>
        ))}
      </Group>
    </>
  );
}
