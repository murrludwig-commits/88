import { useIsland } from '../stores/island';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Wifi, WifiOff, SlidersHorizontal, Maximize2, Minimize2 } from 'lucide-react';
import { useWindows, openApp, useAppFullscreen } from '../stores/windows';
import { toggleBrowserFullscreen, useBrowserFullscreen } from '../os/fullscreen';
import { useUI, type MenuItem } from '../stores/ui';
import { useSettings } from '../stores/settings';
import { APPS } from '../os/registry';
import { useSplitView, useNow } from '../os/hooks';
import { MenuList } from './ContextMenu';
import { AuroraLogo } from '../os/Logo';
import { BatteryGlyph, useBattery } from '../os/system';
import { lockScreen, restartSystem, logOut } from '../os/actions';
import { activeUserId, GUEST_ID } from '../os/accounts';
import { islandPush } from '../stores/island';
import { useWidgets } from '../stores/widgets';
import { FOCUS_LABELS } from '../stores/notifications';

type MenuKey = string | null;

export function MenuBar() {
  const [open, setOpen] = useState<MenuKey>(null);
  const focused = useWindows((s) => s.windows.find((w) => w.id === s.focusedId));
  const ui = useUI();
  const s = useSettings();
  const now = useNow(1000);
  const mobile = useSplitView();
  const battery = useBattery();
  const appFull = useAppFullscreen();
  const browserFull = useBrowserFullscreen();
  const app = focused ? APPS[focused.appId] : null;
  const appName = app?.name ?? 'Finder';
  const wm = useWindows.getState();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  const menus: { key: string; label: React.ReactNode; bold?: boolean; items: MenuItem[] }[] = [
    {
      key: 'logo',
      label: <AuroraLogo size={15} />,
      items: [
        { label: 'Über Aurora OS', onClick: () => ui.set({ aboutOpen: true }) },
        { separator: true },
        { label: 'Systemeinstellungen …', onClick: () => openApp('settings') },
        { label: 'Launchpad', onClick: () => ui.set({ launchpadOpen: true }) },
        { label: 'Kontrollzentrum', onClick: () => ui.set({ controlCenterOpen: true }) },
        { separator: true },
        { label: 'Bildschirm sperren', shortcut: '⌃⌘Q', onClick: lockScreen },
        { label: 'Neustart …', onClick: restartSystem },
        { label: activeUserId === GUEST_ID ? 'Gast abmelden (Daten werden gelöscht)' : `${s.user.name} abmelden …`, onClick: logOut },
      ],
    },
    {
      key: 'app',
      label: appName,
      bold: true,
      items: [
        { label: `Über ${appName}`, onClick: () => ui.set({ aboutOpen: true }) },
        { separator: true },
        { label: 'Einstellungen …', onClick: () => openApp('settings') },
        { separator: true },
        { label: `${appName} ausblenden`, disabled: !focused, onClick: () => focused && wm.windows.filter((w) => w.appId === focused.appId).forEach((w) => wm.minimize(w.id)) },
        { label: `${appName} beenden`, disabled: !focused, onClick: () => focused && wm.closeApp(focused.appId) },
      ],
    },
    {
      key: 'file',
      label: 'Ablage',
      items: [
        { label: 'Neues Fenster', disabled: !!app?.single, onClick: () => openApp(app?.id ?? 'finder') },
        { label: 'Neues Finder-Fenster', onClick: () => openApp('finder') },
        { separator: true },
        { label: 'Fenster schließen', disabled: !focused, onClick: () => focused && wm.close(focused.id) },
      ],
    },
    {
      key: 'view',
      label: 'Darstellung',
      items: [
        { label: 'Hell', checked: s.theme === 'light', onClick: () => s.set({ theme: 'light' }) },
        { label: 'Dunkel', checked: s.theme === 'dark', onClick: () => s.set({ theme: 'dark' }) },
        { label: 'Automatisch', checked: s.theme === 'auto', onClick: () => s.set({ theme: 'auto' }) },
        { separator: true },
        { label: 'Desktop-Widgets bearbeiten', onClick: () => useWidgets.getState().setEditing(true) },
      ],
    },
    {
      key: 'window',
      label: 'Fenster',
      items: [
        { label: 'Minimieren', shortcut: '⌥M', disabled: !focused, onClick: () => focused && wm.minimize(focused.id) },
        { label: focused?.fullscreen ? 'App-Vollbild beenden' : 'App-Vollbild', shortcut: '⌥F', disabled: !focused, onClick: () => focused && wm.toggleFullscreen(focused.id) },
        { label: 'Exposé – alle Fenster', shortcut: '⌥E', onClick: () => ui.set({ exposeOpen: true }) },
        { label: 'iPad-Vollbild (Safari)', onClick: () => void toggleBrowserFullscreen() },
        { label: focused?.maximized ? 'Verkleinern' : 'Zoomen', disabled: !focused, onClick: () => focused && wm.toggleMaximize(focused.id) },
        { separator: true },
        { label: 'Alle minimieren', onClick: () => wm.minimizeAll() },
        { separator: true },
        ...useWindows
          .getState()
          .windows.slice()
          .sort((a, b) => a.z - b.z)
          .map((w) => ({ label: w.title, checked: w.id === focused?.id, onClick: () => wm.focus(w.id) })),
      ],
    },
    {
      key: 'help',
      label: 'Hilfe',
      items: [
        { label: 'Aurora-Hilfe', onClick: () => openApp('safari', { url: 'aurora://hilfe' }) },
        { label: 'Tastaturkurzbefehle', onClick: () => openApp('safari', { url: 'aurora://hilfe#tastatur' }) },
      ],
    },
  ];

  const visibleMenus = mobile ? menus.slice(0, 1) : menus;
  const textCls = 'text-[var(--menubar-text)]';

  const toggleWifi = () => {
    const on = !s.wifiOn;
    s.set({ wifiOn: on });
    islandPush({ kind: 'system', icon: on ? '📶' : '🚫', title: on ? 'WLAN verbunden' : 'WLAN getrennt', body: on ? 'Aurora-Net (simuliert)' : 'Offline-Modus' });
  };

  return (
    <motion.div
      ref={barRef}
      className={`absolute inset-x-0 top-0 z-[7000] flex h-[30px] items-center justify-between px-2 text-[13px] ${textCls}`}
      style={{ background: 'var(--menubar-bg)', WebkitBackdropFilter: 'var(--blur)', backdropFilter: 'var(--blur)' }}
      initial={{ y: -30 }}
      animate={{ y: appFull ? -40 : 0 }}
      transition={{ delay: 0.35, type: 'spring', stiffness: 260, damping: 30 }}
    >
      <div className="flex items-center">
        {visibleMenus.map((m) => (
          <div key={m.key} className="relative">
            <button
              className={`flex h-[24px] items-center rounded-[5px] px-[9px] ${m.bold ? 'font-bold' : 'font-medium'} ${open === m.key ? 'bg-white/25 dark:bg-white/20' : ''}`}
              onClick={() => setOpen(open === m.key ? null : m.key)}
              onMouseEnter={() => open && setOpen(m.key)}
            >
              {m.label}
            </button>
            <AnimatePresence>
              {open === m.key && (
                <motion.div
                  className="absolute left-0 top-[27px] z-50"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.08 } }}
                  transition={{ duration: 0.12 }}
                >
                  <MenuList items={m.items} onClose={() => setOpen(null)} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-0.5">
        {!mobile && (
          <div className="flex items-center gap-1 px-2 text-[12px] font-medium tabular-nums">
            {Math.round(battery.level * 100)} %
          </div>
        )}
        <button data-menubar-toggle className="flex h-[24px] items-center rounded-[5px] px-1.5 hover:bg-white/20" aria-label="Akku" onClick={() => ui.set({ controlCenterOpen: !ui.controlCenterOpen })}>
          <BatteryGlyph level={battery.level} charging={battery.charging} />
        </button>
        {!mobile && (
          <button className="flex h-[24px] items-center rounded-[5px] px-1.5 hover:bg-white/20" aria-label="WLAN" onClick={toggleWifi}>
            {s.wifiOn ? <Wifi size={15} strokeWidth={2.2} /> : <WifiOff size={15} strokeWidth={2.2} className="opacity-60" />}
          </button>
        )}
        {!mobile && (
          <button className="flex h-[24px] items-center rounded-[5px] px-1.5 hover:bg-white/20" aria-label="Suche" onClick={() => useIsland.getState().setMode('search')}>
            <Search size={14} strokeWidth={2.4} />
          </button>
        )}
        <button
          className="flex h-[24px] items-center rounded-[5px] px-1.5 hover:bg-white/20"
          aria-label={browserFull ? 'Vollbild beenden' : 'Vollbild'}
          title={browserFull ? 'Vollbild beenden' : 'iPad-Vollbild'}
          onClick={() => void toggleBrowserFullscreen()}
        >
          {browserFull ? <Minimize2 size={14} strokeWidth={2.4} /> : <Maximize2 size={14} strokeWidth={2.4} />}
        </button>
        <button
          className="flex h-[24px] items-center rounded-[5px] px-1.5 hover:bg-white/20"
          aria-label="Kontrollzentrum"
          data-menubar-toggle
          onClick={() => ui.set({ controlCenterOpen: !ui.controlCenterOpen, notificationCenterOpen: false })}
        >
          <SlidersHorizontal size={14} strokeWidth={2.4} />
        </button>
        <button
          className="flex h-[24px] items-center rounded-[5px] px-1.5 hover:bg-white/20 max-md:hidden"
          aria-label="Benutzer"
          onClick={() => setOpen(open === 'user' ? null : 'user')}
        >
          <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-[11px]" style={{ background: s.user.avatarColor }}>
            {s.user.avatar}
          </span>
        </button>
        {(s.focus !== 'normal' || s.doNotDisturb) && (
          <span className="flex h-[24px] items-center rounded-[5px] px-1.5 text-[12px]" title={s.doNotDisturb ? 'Nicht stören' : `Fokus: ${FOCUS_LABELS[s.focus].label}`}>
            {s.doNotDisturb ? '🔕' : FOCUS_LABELS[s.focus].icon}
            {!mobile && <span className="ml-1 font-medium">{s.doNotDisturb ? 'Nicht stören' : FOCUS_LABELS[s.focus].label}</span>}
          </span>
        )}
        <button
          data-menubar-toggle
          aria-label="Mitteilungszentrale"
          className="flex h-[24px] items-center gap-1.5 rounded-[5px] px-2 font-medium tabular-nums hover:bg-white/20"
          onClick={() => ui.set({ notificationCenterOpen: !ui.notificationCenterOpen, controlCenterOpen: false })}
        >
          {!mobile && <span>{now.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}</span>}
          <span>{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
        </button>
        <AnimatePresence>
          {open === 'user' && (
            <motion.div className="absolute right-2 top-[30px] z-50" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <MenuList
                onClose={() => setOpen(null)}
                items={[
                  { label: `Angemeldet als ${s.user.name}`, disabled: true },
                  { separator: true },
                  { label: 'Profil bearbeiten …', onClick: () => openApp('settings', { pane: 'profile' }) },
                  { label: 'Game Center', onClick: () => openApp('gamecenter') },
                  { separator: true },
                  { label: 'Bildschirm sperren', onClick: lockScreen },
                ]}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
