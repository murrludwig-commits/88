import { deleteAllAccounts, activeUserId, GUEST_ID, listAccounts, switchUser } from './accounts';
import { useFs, TRASH, DESKTOP, type FsNode } from '../stores/fs';
import { openApp, useWindows } from '../stores/windows';
import { dialogs, useUI } from '../stores/ui';
import { notify } from '../stores/notifications';
import { wipeAllData } from './storage';

export function openNode(node: FsNode) {
  if (node.kind === 'folder') openApp('finder', { folderId: node.id });
  else openApp('textedit', { fileId: node.id });
}

export async function renameNode(node: FsNode) {
  if (node.system) return;
  const name = await dialogs.prompt('Umbenennen', { defaultValue: node.name, confirmLabel: 'Umbenennen' });
  if (name && name.trim()) useFs.getState().rename(node.id, name);
}

export async function newFolder(parentId: string = DESKTOP) {
  const name = await dialogs.prompt('Neuer Ordner', { defaultValue: 'Neuer Ordner', confirmLabel: 'Erstellen' });
  if (name && name.trim()) return useFs.getState().createFolder(parentId, name.trim());
  return null;
}

export async function newTextFile(parentId: string = DESKTOP) {
  const name = await dialogs.prompt('Neues Textdokument', { defaultValue: 'Unbenannt.txt', confirmLabel: 'Erstellen' });
  if (!name || !name.trim()) return null;
  const finalName = name.includes('.') ? name.trim() : `${name.trim()}.txt`;
  const id = useFs.getState().createFile(parentId, finalName, '');
  return id;
}

export async function emptyTrash() {
  const count = Object.values(useFs.getState().nodes).filter((n) => n.parentId === TRASH).length;
  if (!count) return;
  const ok = await dialogs.confirm('Papierkorb entleeren?', {
    message: `${count} Objekt${count === 1 ? '' : 'e'} werden endgültig gelöscht. Dies kann nicht widerrufen werden.`,
    confirmLabel: 'Entleeren',
    danger: true,
  });
  if (ok) {
    useFs.getState().emptyTrash();
    notify({ title: 'Papierkorb entleert', body: `${count} Objekt${count === 1 ? '' : 'e'} gelöscht.`, appId: 'finder', icon: '🗑️' });
  }
}

export function lockScreen() {
  useUI.getState().closeAllOverlays();
  useUI.getState().set({ manualLock: true });
  useUI.getState().setPhase('locked');
}

export async function restartSystem() {
  const ok = await dialogs.confirm('Neustart?', { message: 'Alle Fenster werden geschlossen. Deine Daten bleiben gespeichert.', confirmLabel: 'Neu starten' });
  if (!ok) return;
  useUI.getState().closeAllOverlays();
  useUI.getState().setPhase('shutdown');
  setTimeout(() => {
    useWindows.setState({ windows: [], focusedId: null });
    useUI.getState().setPhase('boot');
  }, 900);
}

export async function eraseEverything() {
  const ok = await dialogs.confirm('Alle Daten dieses Kontos löschen?', {
    message: 'Dateien, Notizen, Termine, Passwörter, Spielstände, Einstellungen und das Profil dieses Kontos werden unwiderruflich entfernt. Andere Benutzer bleiben unberührt.',
    confirmLabel: 'Alles löschen',
    danger: true,
  });
  if (!ok) return;
  await wipeAllData();
  location.reload();
}

/** Admins only: remove every account and all data from this device. */
export async function eraseDevice() {
  const ok = await dialogs.confirm('Ganzes iPad zurücksetzen?', {
    message: 'Alle Benutzerkonten mit sämtlichen Daten werden von diesem Gerät gelöscht. Danach startet Aurora OS wie neu.',
    confirmLabel: 'Alles löschen',
    danger: true,
  });
  if (!ok) return;
  await deleteAllAccounts();
  location.reload();
}

/** "Abmelden": leave this account and show the lock screen with the account picker. */
export function logOut() {
  if (activeUserId === GUEST_ID) {
    const next = listAccounts().find((a) => a.role === 'admin') ?? listAccounts().find((a) => a.id !== GUEST_ID);
    void switchUser(next?.id ?? 'main');
    return;
  }
  lockScreen();
}
