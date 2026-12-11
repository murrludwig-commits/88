/**
 * Datensicherung: all data of the signed-in account as one JSON file, and restoring it.
 * Not included, on purpose:
 *  - Passwörter, Tagebuch and the API key – they are encrypted with a key that never leaves this
 *    device, so a copy would be unreadable elsewhere (and should not travel in a plain file),
 *  - the Face ID pattern (biometric data stays on the device).
 */
import { kvEntries, kvSet, kvClear, userLocalStorage, activeUserId } from './accounts';
import { APP_VERSION } from './releases';

const SKIP = [/^aurora\.vault\./, /^aurora\.secret\./, /^aurora\.faceid/];
const skipped = (k: string) => SKIP.some((r) => r.test(k));

const toB64 = async (blob: Blob) =>
  new Promise<string>((res) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.readAsDataURL(blob);
  });

export interface BackupFile {
  format: 'aurora-backup';
  version: 1;
  app: string;
  created: string;
  account: string;
  local: Record<string, string>;
  db: { key: string; value: unknown }[];
}

export async function createBackup(): Promise<{ file: BackupFile; bytes: number }> {
  const local: Record<string, string> = {};
  for (const k of userLocalStorage.keys()) if (!skipped(k)) local[k] = userLocalStorage.getItem(k) as string;
  const db: BackupFile['db'] = [];
  for (const [key, value] of await kvEntries()) {
    const k = String(key);
    if (skipped(k)) continue;
    if (value instanceof Blob) db.push({ key: k, value: { __blob: await toB64(value) } });
    else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || (value && typeof value === 'object' && !(value instanceof CryptoKey))) db.push({ key: k, value });
  }
  const file: BackupFile = { format: 'aurora-backup', version: 1, app: APP_VERSION, created: new Date().toISOString(), account: activeUserId, local, db };
  return { file, bytes: JSON.stringify(file).length };
}

/** Offer the backup as a download (Safari: opens the share sheet / Files). */
export async function downloadBackup() {
  const { file, bytes } = await createBackup();
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Aurora-Backup-${file.created.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return { bytes, items: Object.keys(file.local).length + file.db.length };
}

/** Replace this account's data with a backup file, then restart. */
export async function restoreBackup(text: string) {
  const f = JSON.parse(text) as BackupFile;
  if (f?.format !== 'aurora-backup' || f.version !== 1) throw new Error('Das ist keine Aurora-Datensicherung.');
  // keep the things a backup never contains
  const keep: [string, unknown][] = (await kvEntries()).filter(([k]) => skipped(String(k))).map(([k, v]) => [String(k), v]);
  for (const k of userLocalStorage.keys()) if (!skipped(k)) userLocalStorage.removeItem(k);
  await kvClear();
  for (const [k, v] of keep) await kvSet(k, v);
  for (const [k, v] of Object.entries(f.local)) userLocalStorage.setItem(k, v);
  for (const { key, value } of f.db) {
    const blob = value && typeof value === 'object' && '__blob' in (value as object) ? await (await fetch((value as { __blob: string }).__blob)).blob() : value;
    await kvSet(key, blob);
  }
  location.reload();
}
