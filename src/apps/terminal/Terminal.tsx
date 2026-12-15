import { useEffect, useRef, useState } from 'react';
import type { WindowProps } from '../../os/types';
import { useFs, childrenOf, pathOf, nodeSize, isImage, ROOT, TRASH, DESKTOP, type FsNode } from '../../stores/fs';
import { useSettings } from '../../stores/settings';
import { openApp } from '../../stores/windows';
import { APPS } from '../../os/registry';
import type { AppId } from '../../os/types';
import { formatBytes } from '../../os/utils';
import { useGame, highscore } from '../../stores/game';
import { useWindows } from '../../stores/windows';
import { useClock, fmtDuration, timerRemaining } from '../../stores/clock';
import { useMusic, TRACKS } from '../../stores/music';
import { notify } from '../../stores/notifications';
import { lockScreen } from '../../os/actions';
import { useBattery } from '../../os/system';
import { displayVersion, codename, checkForUpdates, installUpdate, useUpdates } from '../../stores/updates';
import { currentDevice, diskFigures, useDevice } from '../../stores/device';
import { askPlain } from '../../os/assistant/brain';
import { calc } from '../../os/calc';

interface Line {
  text: string;
  kind: 'in' | 'out' | 'err';
}

const HELP = `Verfügbare Befehle (Details: man <befehl>):

Dateien
  ls [pfad]            Inhalt auflisten        cd <pfad>        Ordner wechseln
  pwd                  Aktueller Pfad          tree             Ordnerbaum
  cat <datei>          Datei ausgeben          head/tail [-n N] <datei>
  touch <datei>        Leere Datei             mkdir <ordner>   Ordner erstellen
  echo <text> > <d>    In Datei schreiben      cp <quelle> <ziel>  Kopieren
  mv <quelle> <ziel>   Verschieben/umbenennen  rm <pfad>        In den Papierkorb
  rmdir <ordner>       Leeren Ordner löschen   stat <pfad>      Details
  wc <datei>           Zeilen/Wörter/Zeichen   find <name>      Dateien suchen
  grep [-i] <muster> <datei|-r>  Text suchen   du               Belegung
  trash [list|restore <name>|empty]  Papierkorb

System
  ps                   Offene Fenster          kill <app>       App schließen
  apps                 Alle Apps               open <app|datei> Öffnen
  uname [-a], uptime, sw_vers, df, battery, neofetch
  wifi|bluetooth [on|off]   theme [hell|dunkel|auto]   lock
  softwareupdate [-l|-i]    Updates suchen/installieren

Werkzeuge
  calc <ausdruck>      Rechnen, z. B. calc (3+4)*2^3
  cal                  Kalender des Monats     timer <min> [name]  Timer starten
  music [play|pause|next|prev|list]            say <text>       Vorlesen
  notify <text>        Mitteilung senden       aurora <frage>   KI fragen
  random [n], fortune, cowsay <text>, history, whoami, date, clear, exit, help`;

const MAN: Record<string, string> = {
  ls: 'ls [pfad] – zeigt Dateien und Ordner. Ohne Pfad: aktueller Ordner.',
  cd: 'cd <pfad> – wechselt den Ordner. „..“ = eine Ebene hoch, „~“ = Schreibtisch, „/“ = ganz oben.',
  cp: 'cp <quelle> <ziel> – kopiert eine Datei oder einen ganzen Ordner. Ist das Ziel ein Ordner, landet die Kopie darin.',
  grep: 'grep [-i] <muster> <datei> – zeigt Zeilen, die das Muster enthalten. Mit -r statt Datei werden alle Dateien unter dem aktuellen Ordner durchsucht, -i ignoriert Groß/Klein.',
  find: 'find <name> – sucht Dateien und Ordner unter dem aktuellen Ordner, deren Name den Text enthält.',
  head: 'head [-n N] <datei> – die ersten N Zeilen (Standard 10).',
  tail: 'tail [-n N] <datei> – die letzten N Zeilen (Standard 10).',
  trash: 'trash – zeigt den Papierkorb. trash restore <name> holt etwas zurück, trash empty leert ihn endgültig.',
  calc: 'calc <ausdruck> – rechnet mit + - * / % ^ und Klammern, z. B. calc 19,99*3 oder calc 2^10.',
  timer: 'timer <minuten> [name] – startet einen Timer in der Uhr-App; er läuft auch in der Dynamic Island.',
  music: 'music play|pause|next|prev|list – steuert die Musik-App. Ohne Angabe: was gerade läuft.',
  aurora: 'aurora <frage> – fragt den KI-Assistenten (braucht Claude oder einen eigenen Schlüssel).',
  softwareupdate: 'softwareupdate -l sucht nach Updates, -i installiert das verfügbare Update.',
  kill: 'kill <app> – schließt alle Fenster einer App, z. B. kill notizen.',
  theme: 'theme hell|dunkel|auto – stellt das Erscheinungsbild um.',
  wifi: 'wifi on|off – schaltet das (simulierte) WLAN um. Ohne Angabe: Status.',
  say: 'say <text> – liest den Text mit der Systemstimme vor.',
};

const FORTUNES = [
  'Wer aufräumt, findet Speicher. – Aurora-Weisheit',
  'Ein Neustart am Morgen vertreibt Kummer und Sorgen.',
  'Heute ist ein guter Tag, um Level 5 zu schaffen.',
  'Das beste Backup ist das, das du gestern gemacht hast.',
  'Auch 20.1.1 fing einmal mit 2.1 an.',
  'Pausen sind keine verlorene Zeit – starte doch einen Fokus-Timer.',
];

const bootTime = Date.now();

export default function Terminal({ windowId }: WindowProps) {
  const battery = useBattery();
  const userName = useSettings((s) => s.user.name);
  const [cwd, setCwd] = useState(DESKTOP);
  const [lines, setLines] = useState<Line[]>([{ text: 'Aurora OS Terminal – gib „help“ ein für eine Befehlsübersicht.', kind: 'out' }]);
  const [input, setInput] = useState('');
  const [hist, setHist] = useState<string[]>([]);
  const [hIdx, setHIdx] = useState(-1);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView();
  }, [lines]);

  const nodes = () => useFs.getState().nodes;
  const pathStr = (id: string) => {
    const p = pathOf(nodes(), id);
    return p[0]?.id === TRASH ? '/.Papierkorb' + (p.length > 1 ? '/' + p.slice(1).map((n) => n.name).join('/') : '') : '/' + p.slice(1).map((n) => n.name).join('/');
  };
  const short = (id: string) => (id === DESKTOP ? '~' : pathStr(id).split('/').pop() || '/');

  const resolve = (path: string, from = cwd): FsNode | null => {
    const all = nodes();
    let cur: string | null = path.startsWith('/') ? ROOT : path.startsWith('~') ? DESKTOP : from;
    const parts = path.replace(/^~\/?/, '').split('/').filter(Boolean);
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..') {
        cur = all[cur!]?.parentId ?? cur;
        continue;
      }
      if (part === '.Papierkorb' && cur === ROOT) {
        cur = TRASH;
        continue;
      }
      const child: FsNode | undefined = childrenOf(all, cur!).find((c) => c.name.toLowerCase() === part.toLowerCase());
      if (!child) return null;
      cur = child.id;
    }
    return all[cur!] ?? null;
  };

  const splitParent = (path: string) => {
    const idx = path.lastIndexOf('/');
    return idx === -1 ? { dir: cwd, name: path } : { dir: resolve(path.slice(0, idx) || '/')?.id ?? null, name: path.slice(idx + 1) };
  };

  /** async commands append their answer later */
  const later = (p: Promise<string>, pending = '…') => {
    p.then((t) => setLines((l) => [...l, { text: t, kind: 'out' }])).catch((e) => setLines((l) => [...l, { text: (e as Error).message, kind: 'err' }]));
    return pending ? [{ text: pending, kind: 'out' as const }] : [];
  };
  const fileArg = (rest: string[]) => {
    const n = rest.includes('-n') ? Math.max(0, parseInt(rest[rest.indexOf('-n') + 1], 10) || 10) : 10;
    const name = rest.filter((x, i) => x !== '-n' && rest[i - 1] !== '-n')[0];
    return { n, name };
  };
  const copyTree = (id: string, dest: string, name?: string): void => {
    const fs = useFs.getState();
    const src = fs.nodes[id];
    if (src.kind === 'file') {
      fs.createFile(dest, name ?? src.name, src.content ?? '');
      return;
    }
    const nf = fs.createFolder(dest, name ?? src.name);
    for (const c of childrenOf(useFs.getState().nodes, id)) copyTree(c.id, nf);
  };
  const descendants = (id: string): FsNode[] => childrenOf(nodes(), id).flatMap((c) => [c, ...(c.kind === 'folder' ? descendants(c.id) : [])]);

  const run = (raw: string): Line[] => {
    const out = (text: string): Line[] => [{ text, kind: 'out' }];
    const err = (text: string): Line[] => [{ text, kind: 'err' }];
    const args = raw.match(/"[^"]*"|\S+/g)?.map((a) => a.replace(/^"|"$/g, '')) ?? [];
    const [cmd, ...rest] = args;
    const fs = useFs.getState();
    switch (cmd) {
      case undefined:
        return [];
      case 'help':
        return out(HELP);
      case 'clear':
        setLines([]);
        return [];
      case 'pwd':
        return out(pathStr(cwd));
      case 'whoami':
        return out(userName);
      case 'date':
        return out(new Date().toLocaleString('de-DE', { dateStyle: 'full', timeStyle: 'medium' }));
      case 'ls': {
        const target = rest[0] ? resolve(rest[0]) : nodes()[cwd];
        if (!target) return err(`ls: ${rest[0]}: Datei oder Verzeichnis nicht gefunden`);
        if (target.kind === 'file') return out(target.name);
        const kids = childrenOf(nodes(), target.id);
        return out(kids.map((k) => (k.kind === 'folder' ? `📁 ${k.name}/` : `   ${k.name}`)).join('\n') || '(leer)');
      }
      case 'cd': {
        const target = resolve(rest[0] ?? '~');
        if (!target) return err(`cd: ${rest[0]}: Verzeichnis nicht gefunden`);
        if (target.kind !== 'folder') return err(`cd: ${rest[0]}: Kein Verzeichnis`);
        setCwd(target.id);
        return [];
      }
      case 'cat': {
        if (!rest[0]) return err('cat: Dateiname fehlt');
        const f = resolve(rest[0]);
        if (!f) return err(`cat: ${rest[0]}: Datei nicht gefunden`);
        if (f.kind === 'folder') return err(`cat: ${rest[0]}: Ist ein Verzeichnis`);
        return out(isImage(f) ? '[Bilddatei – nutze „open“, um sie anzuzeigen]' : f.content || '');
      }
      case 'touch':
      case 'mkdir': {
        if (!rest[0]) return err(`${cmd}: Name fehlt`);
        const { dir, name } = splitParent(rest[0]);
        if (!dir) return err(`${cmd}: Pfad nicht gefunden`);
        if (resolve(rest[0])) return cmd === 'touch' ? [] : err(`mkdir: ${rest[0]}: existiert bereits`);
        if (cmd === 'touch') fs.createFile(dir, name, '');
        else fs.createFolder(dir, name);
        return [];
      }
      case 'echo': {
        const opIdx = rest.findIndex((r) => r === '>' || r === '>>');
        if (opIdx === -1) return out(rest.join(' '));
        const text = rest.slice(0, opIdx).join(' ');
        const target = rest[opIdx + 1];
        if (!target) return err('echo: Zieldatei fehlt');
        const existing = resolve(target);
        if (existing?.kind === 'folder') return err(`echo: ${target}: Ist ein Verzeichnis`);
        if (existing) fs.writeFile(existing.id, rest[opIdx] === '>>' ? (existing.content ? existing.content + '\n' : '') + text : text);
        else {
          const { dir, name } = splitParent(target);
          if (!dir) return err('echo: Pfad nicht gefunden');
          fs.createFile(dir, name, text);
        }
        return [];
      }
      case 'mv': {
        if (rest.length < 2) return err('mv: Quelle und Ziel angeben');
        const src = resolve(rest[0]);
        if (!src) return err(`mv: ${rest[0]}: nicht gefunden`);
        if (src.system) return err('mv: Systemordner können nicht verschoben werden');
        const dest = resolve(rest[1]);
        if (dest?.kind === 'folder') return fs.move(src.id, dest.id) ? [] : err('mv: Verschieben nicht möglich');
        const { dir, name } = splitParent(rest[1]);
        if (!dir) return err('mv: Zielpfad nicht gefunden');
        if (dir !== src.parentId) fs.move(src.id, dir);
        fs.rename(src.id, name);
        return [];
      }
      case 'rm': {
        if (!rest[0]) return err('rm: Pfad fehlt');
        const t = resolve(rest.filter((r) => !r.startsWith('-'))[0] ?? '');
        if (!t) return err(`rm: ${rest[0]}: nicht gefunden`);
        if (t.system) return err('rm: Systemordner können nicht gelöscht werden');
        fs.trash(t.id);
        return out(`„${t.name}“ wurde in den Papierkorb gelegt.`);
      }
      case 'open': {
        if (!rest[0]) return err('open: App- oder Dateiname fehlt');
        const app = Object.values(APPS).find((a) => a.name.toLowerCase() === rest.join(' ').toLowerCase() || a.id === rest[0].toLowerCase());
        if (app) {
          openApp(app.id as AppId);
          return out(`${app.name} wird geöffnet …`);
        }
        const f = resolve(rest[0]);
        if (!f) return err(`open: ${rest[0]}: nicht gefunden`);
        openApp(f.kind === 'folder' ? 'finder' : 'textedit', f.kind === 'folder' ? { folderId: f.id } : { fileId: f.id });
        return [];
      }
      case 'tree': {
        const walk = (id: string, prefix: string): string[] =>
          childrenOf(nodes(), id).flatMap((c, i, arr) => {
            const last = i === arr.length - 1;
            const line = `${prefix}${last ? '└── ' : '├── '}${c.name}${c.kind === 'folder' ? '/' : ''}`;
            return c.kind === 'folder' ? [line, ...walk(c.id, prefix + (last ? '    ' : '│   '))] : [line];
          });
        return out([short(cwd), ...walk(cwd, '')].join('\n'));
      }
      case 'du':
        return out(childrenOf(nodes(), cwd).map((c) => `${formatBytes(nodeSize(nodes(), c.id)).padStart(9)}  ${c.name}`).join('\n') || '(leer)');
      case 'neofetch': {
        const g = useGame.getState();
        return out(
          `   ◯◯◯◯◯       ${userName}@aurora\n  ◯     ◯      ─────────────\n ◯  ╭─╮  ◯     OS: Aurora OS ${displayVersion()} „${codename()}“\n ◯  ╰─╯  ◯     Gerät: ${currentDevice().name}\n ◯ ╭╯ ╰╮ ◯     Shell: aurora-sh\n  ◯     ◯      Auflösung: ${window.innerWidth}×${window.innerHeight}\n   ◯◯◯◯◯       Kerne: ${navigator.hardwareConcurrency ?? '?'}\n               Desktop Quest Highscore: ${highscore(g.levels)}`,
        );
      }
      /* ------------------------------------------------ more file commands */
      case 'cp': {
        if (rest.length < 2) return err('cp: Quelle und Ziel angeben');
        const src = resolve(rest[0]);
        if (!src) return err(`cp: ${rest[0]}: nicht gefunden`);
        if (src.system) return err('cp: Systemordner können nicht kopiert werden');
        const dest = resolve(rest[1]);
        if (dest?.kind === 'folder') {
          if (dest.id === src.id || pathOf(nodes(), dest.id).some((n) => n.id === src.id)) return err('cp: Ein Ordner kann nicht in sich selbst kopiert werden');
          copyTree(src.id, dest.id);
          return [];
        }
        if (dest) return err(`cp: ${rest[1]}: existiert bereits`);
        const { dir, name } = splitParent(rest[1]);
        if (!dir) return err('cp: Zielpfad nicht gefunden');
        copyTree(src.id, dir, name);
        return [];
      }
      case 'rmdir': {
        const t = rest[0] ? resolve(rest[0]) : null;
        if (!t) return err(`rmdir: ${rest[0] ?? ''}: nicht gefunden`);
        if (t.kind !== 'folder') return err(`rmdir: ${rest[0]}: Kein Verzeichnis`);
        if (t.system) return err('rmdir: Systemordner können nicht gelöscht werden');
        if (childrenOf(nodes(), t.id).length) return err(`rmdir: ${rest[0]}: Verzeichnis nicht leer (nutze rm)`);
        fs.trash(t.id);
        return [];
      }
      case 'head':
      case 'tail': {
        const { n, name } = fileArg(rest);
        const f = name ? resolve(name) : null;
        if (!f || f.kind !== 'file') return err(`${cmd}: ${name ?? ''}: Datei nicht gefunden`);
        const all = (f.content ?? '').split('\n');
        return out((cmd === 'head' ? all.slice(0, n) : all.slice(-n)).join('\n'));
      }
      case 'wc': {
        const f = rest[0] ? resolve(rest[0]) : null;
        if (!f || f.kind !== 'file') return err(`wc: ${rest[0] ?? ''}: Datei nicht gefunden`);
        const t = f.content ?? '';
        return out(`${String(t ? t.split('\n').length : 0).padStart(6)} Zeilen ${String(t.split(/\s+/).filter(Boolean).length).padStart(6)} Wörter ${String(t.length).padStart(7)} Zeichen  ${f.name}`);
      }
      case 'grep': {
        const ci = rest.includes('-i');
        const recursive = rest.includes('-r');
        const [pattern, target] = rest.filter((x) => x !== '-i' && x !== '-r');
        if (!pattern) return err('grep: Suchmuster fehlt');
        const needle = ci ? pattern.toLowerCase() : pattern;
        const match = (line: string) => (ci ? line.toLowerCase() : line).includes(needle);
        const files = recursive ? descendants(cwd).filter((x) => x.kind === 'file') : target ? [resolve(target)].filter(Boolean) as FsNode[] : [];
        if (!files.length) return err(recursive ? 'grep: keine Dateien hier' : `grep: ${target ?? 'Datei'}: nicht gefunden`);
        const hits = files.flatMap((f) =>
          f.kind !== 'file' || isImage(f) ? [] : (f.content ?? '').split('\n').map((line, i) => ({ f, line, i })).filter((x) => match(x.line)),
        );
        return hits.length ? out(hits.map((h) => `${recursive ? h.f.name + ':' : ''}${h.i + 1}: ${h.line}`).join('\n')) : out('(keine Treffer)');
      }
      case 'find': {
        const q = (rest[0] ?? '').toLowerCase();
        const found = descendants(cwd).filter((x) => x.name.toLowerCase().includes(q));
        return out(found.map((x) => pathStr(x.id) + (x.kind === 'folder' ? '/' : '')).join('\n') || '(nichts gefunden)');
      }
      case 'stat': {
        const t = rest[0] ? resolve(rest[0]) : nodes()[cwd];
        if (!t) return err(`stat: ${rest[0]}: nicht gefunden`);
        return out(
          [
            `Name:     ${t.name}`,
            `Art:      ${t.kind === 'folder' ? 'Ordner' : isImage(t) ? 'Bild' : 'Datei'}`,
            `Pfad:     ${pathStr(t.id)}`,
            `Größe:    ${formatBytes(nodeSize(nodes(), t.id))}`,
            t.kind === 'folder' ? `Inhalt:   ${childrenOf(nodes(), t.id).length} Einträge` : '',
            `Geändert: ${new Date(t.modified).toLocaleString('de-DE')}`,
            t.system ? 'Systemordner (geschützt)' : '',
          ].filter(Boolean).join('\n'),
        );
      }
      case 'trash': {
        const items = childrenOf(nodes(), TRASH);
        if (!rest[0] || rest[0] === 'list') return out(items.map((x) => `${x.kind === 'folder' ? '📁 ' : '   '}${x.name}`).join('\n') || 'Der Papierkorb ist leer.');
        if (rest[0] === 'empty') {
          if (!items.length) return out('Der Papierkorb ist schon leer.');
          fs.emptyTrash();
          return out(`${items.length} Objekt(e) endgültig gelöscht.`);
        }
        if (rest[0] === 'restore') {
          const name = rest.slice(1).join(' ').toLowerCase();
          const t = items.find((x) => x.name.toLowerCase() === name);
          if (!t) return err(`trash: „${rest.slice(1).join(' ')}“ ist nicht im Papierkorb`);
          fs.restore(t.id);
          return out(`„${t.name}“ wurde zurückgelegt.`);
        }
        return err('trash: list, restore <name> oder empty');
      }

      /* ------------------------------------------------------------ system */
      case 'ps': {
        const ws = useWindows.getState().windows;
        return out(ws.length ? ['PID   APP              STATUS', ...ws.map((w, i) => `${String(100 + i).padEnd(6)}${APPS[w.appId].name.padEnd(17)}${w.minimized ? 'minimiert' : w.id === useWindows.getState().focusedId ? 'aktiv' : 'offen'}`)].join('\n') : 'Keine Fenster offen.');
      }
      case 'kill':
      case 'killall': {
        const q = rest.join(' ').toLowerCase();
        if (!q) return err(`${cmd}: App-Name fehlt`);
        const app = Object.values(APPS).find((a) => a.name.toLowerCase() === q || a.id === q);
        if (!app) return err(`${cmd}: ${q}: keine solche App`);
        if (!useWindows.getState().windows.some((w) => w.appId === app.id)) return err(`${cmd}: ${app.name} läuft nicht`);
        useWindows.getState().closeApp(app.id as AppId);
        return out(`${app.name} wurde beendet.`);
      }
      case 'apps':
        return out(Object.values(APPS).map((a) => `${a.id.padEnd(14)} ${a.name}`).join('\n'));
      case 'uname':
        return out(rest.includes('-a') ? `AuroraOS aurora ${displayVersion()} „${codename()}“ ${currentDevice().chip} web/${navigator.platform || 'iPad'}` : 'AuroraOS');
      case 'sw_vers':
      case 'version':
        return out(`ProductName:    Aurora OS\nProductVersion: ${displayVersion()}\nCodename:       ${codename()}\nGerät:          ${currentDevice().name} (${currentDevice().chip})`);
      case 'uptime': {
        const min = Math.floor((Date.now() - bootTime) / 60000);
        return out(`läuft seit ${min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std. ${min % 60} Min.`}, ${useWindows.getState().windows.length} Fenster offen`);
      }
      case 'df': {
        const d = diskFigures(useDevice.getState(), nodeSize(nodes(), ROOT) + nodeSize(nodes(), TRASH));
        const pct = Math.round((d.used / d.capacity) * 100);
        return out(`Gerät             Größe    Belegt   Frei     Nutzung\n${currentDevice().name.padEnd(18)}${formatBytes(d.capacity).padEnd(9)}${formatBytes(d.used).padEnd(9)}${formatBytes(d.free).padEnd(9)}${pct} %`);
      }
      case 'battery':
        return out(`Akku: ${Math.round(battery.level * 100)} %${battery.charging ? ' (lädt)' : ''}${battery.simulated ? ' – simuliert' : ''}`);
      case 'wifi':
      case 'bluetooth': {
        const key = cmd === 'wifi' ? 'wifiOn' : 'bluetoothOn';
        const label = cmd === 'wifi' ? 'WLAN' : 'Bluetooth';
        if (rest[0] === 'on' || rest[0] === 'off') useSettings.getState().set({ [key]: rest[0] === 'on' } as never);
        else if (rest[0]) return err(`${cmd}: on oder off`);
        return out(`${label}: ${useSettings.getState()[key] ? 'an' : 'aus'}`);
      }
      case 'theme': {
        const map: Record<string, 'light' | 'dark' | 'auto'> = { hell: 'light', light: 'light', dunkel: 'dark', dark: 'dark', auto: 'auto' };
        if (!rest[0]) return out(`Erscheinungsbild: ${{ light: 'hell', dark: 'dunkel', auto: 'automatisch' }[useSettings.getState().theme]}`);
        if (!map[rest[0]]) return err('theme: hell, dunkel oder auto');
        useSettings.getState().set({ theme: map[rest[0]] });
        return out(`Erscheinungsbild: ${rest[0]}`);
      }
      case 'lock':
        setTimeout(lockScreen, 300);
        return out('Bildschirm wird gesperrt …');
      case 'softwareupdate': {
        if (rest[0] === '-i' || rest[0] === '--install') {
          const u = useUpdates.getState();
          if (u.status !== 'available') return err('softwareupdate: kein Update bereit – erst „softwareupdate -l“');
          void installUpdate();
          return out(`Aurora OS ${u.sim?.version ?? u.remote?.version} wird installiert …`);
        }
        return later(
          checkForUpdates({ silent: true }).then((st) => {
            const u = useUpdates.getState();
            if (st === 'available') return `Verfügbar: Aurora OS ${u.sim?.version ?? u.remote?.version}${u.sim ? ` (${u.sim.title}, ${u.sim.sizeGB} GB)` : ''}\nInstallieren mit: softwareupdate -i`;
            if (st === 'current') return `Aurora OS ${displayVersion()} ist auf dem neuesten Stand.`;
            return 'Update-Prüfung hier nicht möglich.';
          }),
          'Suche nach Updates …',
        );
      }

      /* --------------------------------------------------------- utilities */
      case 'calc':
      case 'expr': {
        if (!rest.length) return err('calc: Ausdruck fehlt, z. B. calc (3+4)*2');
        try {
          return out(String(calc(rest.join(' '))).replace('.', ','));
        } catch (e) {
          return err(`calc: ${(e as Error).message}`);
        }
      }
      case 'cal': {
        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const offset = (first.getDay() + 6) % 7;
        const title = now.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
        const cells = [...Array(offset).fill('  '), ...Array.from({ length: days }, (_, i) => String(i + 1).padStart(2))];
        const rows: string[] = [];
        for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7).join(' '));
        return out([title.padStart(10 + Math.floor(title.length / 2)), 'Mo Di Mi Do Fr Sa So', ...rows, `Heute: ${now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}`].join('\n'));
      }
      case 'timer': {
        const min = parseFloat((rest[0] ?? '').replace(',', '.'));
        if (!min || min <= 0 || min > 600) return err('timer: Minuten angeben, z. B. timer 5 Nudeln');
        useClock.getState().startTimer(Math.round(min * 60000), rest.slice(1).join(' ') || 'Terminal-Timer');
        return out(`Timer über ${fmtDuration(Math.round(min * 60000))} läuft.`);
      }
      case 'timers': {
        const ts = useClock.getState().timers;
        return out(ts.length ? ts.map((t) => `${t.label.padEnd(18)} ${fmtDuration(timerRemaining(t))}${t.endAt === null ? ' (pausiert)' : ''}`).join('\n') : 'Keine Timer aktiv.');
      }
      case 'music': {
        const m = useMusic.getState();
        switch (rest[0]) {
          case 'play': m.play(); break;
          case 'pause': m.pause(); break;
          case 'next': m.next(); break;
          case 'prev': m.prev(); break;
          case 'list':
            return out(TRACKS.map((t, i) => `${i === m.index ? '▶' : ' '} ${i + 1}. ${t.title} – ${t.artist}`).join('\n'));
          case undefined: break;
          default: return err('music: play, pause, next, prev oder list');
        }
        const now = useMusic.getState();
        return out(`${now.playing ? '▶' : '⏸'} ${TRACKS[now.index].title} – ${TRACKS[now.index].artist}`);
      }
      case 'say': {
        const text = rest.join(' ');
        if (!text) return err('say: Text fehlt');
        if (!('speechSynthesis' in window)) return err('say: Sprachausgabe ist hier nicht verfügbar');
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'de-DE';
        speechSynthesis.speak(u);
        return [];
      }
      case 'notify': {
        const text = rest.join(' ');
        if (!text) return err('notify: Text fehlt');
        notify({ title: 'Terminal', body: text, appId: 'terminal' as AppId });
        return [];
      }
      case 'aurora':
      case 'ai': {
        const q = rest.join(' ');
        if (!q) return err('aurora: Frage fehlt, z. B. aurora Was ist ein Terminal?');
        return later(askPlain(`Antworte kurz und auf Deutsch, ohne Markdown: ${q}`), 'Aurora denkt nach …');
      }
      case 'random':
      case 'dice': {
        const n = Math.max(2, Math.min(1_000_000, parseInt(rest[0], 10) || 6));
        return out(String(1 + Math.floor(Math.random() * n)));
      }
      case 'fortune':
        return out(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]);
      case 'cowsay': {
        const text = rest.join(' ') || 'Muh!';
        const line = '─'.repeat(text.length + 2);
        return out(` ╭${line}╮\n │ ${text} │\n ╰${line}╯\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||`);
      }
      case 'history':
        return out(hist.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n') || '(noch leer)');
      case 'man': {
        if (!rest[0]) return err('man: Welcher Befehl? z. B. man grep');
        return MAN[rest[0]] ? out(MAN[rest[0]]) : HELP.includes(rest[0]) ? out(`${rest[0]}: siehe Übersicht mit „help“`) : err(`man: kein Eintrag für ${rest[0]}`);
      }
      case 'sudo':
        if (!rest.length) return out('Du bist hier schon Administrator – sudo ist nicht nötig.');
        return [{ text: '(sudo ist nicht nötig)', kind: 'out' }, ...run(rest.join(' '))];
      case 'exit':
        setTimeout(() => useWindows.getState().close(windowId), 150);
        return out('Sitzung beendet.');
      default:
        return err(`aurora-sh: Befehl nicht gefunden: ${cmd} – „help“ zeigt alle Befehle`);
    }
  };

  const submit = () => {
    const raw = input.trim();
    const prompt: Line = { text: `${userName.toLowerCase().replace(/\s+/g, '')}@aurora ${short(cwd)} % ${input}`, kind: 'in' };
    const result = raw === 'clear' ? (run(raw), []) : run(raw);
    if (raw !== 'clear') setLines((l) => [...l, prompt, ...result]);
    if (raw) setHist((h) => [...h, raw]);
    setHIdx(-1);
    setInput('');
  };

  return (
    <div style={{ fontVariantLigatures: "none", fontFeatureSettings: "\"liga\" 0, \"calt\" 0" }} className="mono scroll h-full bg-[#1b1b1f] p-3 text-[12.5px] leading-[1.5] text-[#e6e6e6]" onClick={() => inputRef.current?.focus()}>
      {lines.map((l, i) => (
        <pre key={i} className={`whitespace-pre-wrap font-[inherit] ${l.kind === 'err' ? 'text-[#ff6b6b]' : l.kind === 'in' ? 'text-[#9ad1ff]' : ''}`}>
          {l.text}
        </pre>
      ))}
      <div className="flex">
        <span className="shrink-0 text-[#7ee787]">
          {userName.toLowerCase().replace(/\s+/g, '')}@aurora <span className="text-[#9ad1ff]">{short(cwd)}</span> %&nbsp;
        </span>
        <input
          ref={inputRef}
          aria-label="Terminal-Eingabe"
          className="flex-1 bg-transparent text-inherit caret-[#7ee787] outline-none"
          value={input}
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
            if (e.key === 'ArrowUp' && hist.length) {
              e.preventDefault();
              const i = hIdx === -1 ? hist.length - 1 : Math.max(0, hIdx - 1);
              setHIdx(i);
              setInput(hist[i]);
            }
            if (e.key === 'ArrowDown' && hIdx !== -1) {
              e.preventDefault();
              const i = hIdx + 1;
              if (i >= hist.length) (setHIdx(-1), setInput(''));
              else (setHIdx(i), setInput(hist[i]));
            }
            if (e.key === 'Tab') {
              e.preventDefault();
              const parts = input.split(' ');
              const last = parts.pop() ?? '';
              const match = childrenOf(nodes(), cwd).find((c) => c.name.toLowerCase().startsWith(last.toLowerCase()));
              if (match) setInput([...parts, match.name.includes(' ') ? `"${match.name}"` : match.name].join(' '));
            }
            if (e.key === 'l' && e.ctrlKey) (e.preventDefault(), setLines([]));
          }}
        />
      </div>
      <div ref={endRef} />
    </div>
  );
}
