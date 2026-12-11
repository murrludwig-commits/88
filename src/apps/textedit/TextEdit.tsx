import { useEffect, useRef, useState } from 'react';
import { Check, Save, FolderOpen, ZoomIn, ZoomOut } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindowCtx } from '../../shell/Window';
import { useFs, extOf, DOCUMENTS, pathOf } from '../../stores/fs';
import { openApp } from '../../stores/windows';

export default function TextEdit({ params }: WindowProps) {
  const { setTitle } = useWindowCtx();
  const [fileId, setFileId] = useState<string | null>((params?.fileId as string) ?? null);
  const node = useFs((f) => (fileId ? f.nodes[fileId] : undefined));
  const nodes = useFs((f) => f.nodes);
  const [text, setText] = useState(node?.content ?? '');
  const [saved, setSaved] = useState(true);
  const [zoom, setZoom] = useState(1);
  const timer = useRef<number | undefined>(undefined);
  const isImage = node && extOf(node.name) === 'svg';

  useEffect(() => {
    setTitle(node ? node.name + (saved ? '' : ' — Bearbeitet') : 'Unbenannt');
  }, [node, saved, setTitle]);

  // Autosave 600 ms after typing stops
  const onChange = (v: string) => {
    setText(v);
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(v), 600);
  };

  const save = (v = text) => {
    if (!fileId) {
      const id = useFs.getState().createFile(DOCUMENTS, 'Unbenannt.txt', v);
      setFileId(id);
    } else useFs.getState().writeFile(fileId, v);
    setSaved(true);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  if (fileId && !node)
    return <div className="muted flex h-full items-center justify-center">Die Datei wurde gelöscht oder verschoben.</div>;

  if (isImage)
    return (
      <div className="flex h-full flex-col">
        <div className="toolbar flex h-9 items-center gap-1 px-2">
          <button className="icon-btn" aria-label="Verkleinern" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}><ZoomOut size={15} /></button>
          <button className="icon-btn" aria-label="Vergrößern" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}><ZoomIn size={15} /></button>
          <span className="muted text-[12px] tabular-nums">{Math.round(zoom * 100)} %</span>
        </div>
        <div className="scroll flex flex-1 items-center justify-center bg-[var(--input-bg)] p-4">
          <img alt={node!.name} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} className="rounded shadow-lg" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(node!.content ?? '')}`} />
        </div>
      </div>
    );

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="flex h-full flex-col">
      <div className="toolbar flex h-9 items-center gap-2 px-2 text-[12px]">
        <button className="btn !h-6" onClick={() => save()}>
          {saved ? <Check size={13} /> : <Save size={13} />} {saved ? 'Gesichert' : 'Sichern'}
        </button>
        {node && (
          <button className="btn btn-ghost !h-6" onClick={() => openApp('finder', { folderId: node.parentId, select: node.id })}>
            <FolderOpen size={13} /> {pathOf(nodes, node.parentId!).map((p) => p.name).join(' › ')}
          </button>
        )}
        <div className="flex-1" />
        <button className="icon-btn" aria-label="Kleiner" onClick={() => setZoom((z) => Math.max(0.7, z - 0.1))}><ZoomOut size={14} /></button>
        <button className="icon-btn" aria-label="Größer" onClick={() => setZoom((z) => Math.min(2, z + 0.1))}><ZoomIn size={14} /></button>
      </div>
      <textarea
        className={`editor scroll flex-1 px-6 py-4 ${node && extOf(node.name) === 'md' ? 'mono' : ''}`}
        style={{ fontSize: 14 * zoom, background: 'var(--window-solid)' }}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            save();
          }
        }}
        placeholder="Beginne zu schreiben …"
        spellCheck={false}
        autoFocus
      />
      <div className="muted flex h-6 items-center justify-end gap-4 border-t border-[var(--border)] px-3 text-[11px]">
        <span>{words} Wörter</span>
        <span>{text.length} Zeichen</span>
      </div>
    </div>
  );
}
