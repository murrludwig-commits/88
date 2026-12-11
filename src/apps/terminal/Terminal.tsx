import { useEffect, useRef, useState } from 'react';
import type { WindowProps } from '../../os/types';
import { useFs, childrenOf, pathOf, nodeSize, ROOT, TRASH, DESKTOP, type FsNode } from '../../stores/fs';
import { useSettings } from '../../stores/settings';
import { openApp } from '../../stores/windows';
import { APPS } from '../../os/registry';
import type { AppId } from '../../os/types';
import { formatBytes } from '../../os/utils';
import { useGame, highscore } from '../../stores/game';

interface Line {
  text: string;
  kind: 'in' | 'out' | 'err';
}

const HELP = `Verfügbare Befehle:
  ls [pfad]          Inhalt auflisten
  cd <pfad>          Ordner wechseln (.., ~, /)
  pwd                Aktuellen Pfad zeigen
  cat <datei>        Datei ausgeben
  touch <datei>      Leere Datei erstellen
  mkdir <ordner>     Ordner erstellen
  echo <text> > <d>  Text in Datei schreiben (>> anhängen)
  mv <quelle> <ziel> Verschieben / umbenennen
  rm <pfad>          In den Papierkorb legen
  open <app|datei>   App oder Datei öffnen
  tree               Ordnerbaum anzeigen
  du                 Speicherbelegung
  whoami, date, clear, neofetch, help`;

export default function Terminal(_: WindowProps) {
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
        return out(f.name.endsWith('.svg') ? '[Bilddatei – nutze „open“, um sie anzuzeigen]' : f.content || '');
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
          `   ◯◯◯◯◯       ${userName}@aurora\n  ◯     ◯      ─────────────\n ◯  ╭─╮  ◯     OS: Aurora OS 1.0 (Web)\n ◯ ╭╯ ╰╮ ◯     Shell: aurora-sh\n  ◯     ◯      Auflösung: ${window.innerWidth}×${window.innerHeight}\n   ◯◯◯◯◯       Kerne: ${navigator.hardwareConcurrency ?? '?'}\n               Desktop Quest Highscore: ${highscore(g.levels)}`,
        );
      }
      default:
        return err(`aurora-sh: Befehl nicht gefunden: ${cmd}`);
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
    <div className="mono scroll h-full bg-[#1b1b1f] p-3 text-[12.5px] leading-[1.5] text-[#e6e6e6]" onClick={() => inputRef.current?.focus()}>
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
