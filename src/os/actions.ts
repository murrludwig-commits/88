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
  const ok = await dialogs.confirm('Alle Daten löschen?', {
    message: 'Dateien, Notizen, Termine, Spielstände, Einstellungen und dein Profil werden unwiderruflich von diesem Gerät entfernt.',
    confirmLabel: 'Alles löschen',
    danger: true,
  });
  if (!ok) return;
  await wipeAllData();
  location.reload();
}
