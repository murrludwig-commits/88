import { userLocalStorage } from '../../os/accounts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Brush, Eraser, Highlighter, Undo2, Redo2, Trash2, Save, FilePlus, PenLine } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useWindowCtx } from '../../shell/Window';
import { useFs, imageSrc, PICTURES } from '../../stores/fs';
import { dialogs } from '../../stores/ui';
import { notify } from '../../stores/notifications';

const W = 1280;
const H = 800;
const COLORS = ['#1d1d1f', '#ffffff', '#ff3b30', '#ff9f0a', '#ffd60a', '#30d158', '#40c8e0', '#0a84ff', '#a259ff', '#ff375f', '#8e5a2b', '#8e8e93'];
type Tool = 'brush' | 'marker' | 'eraser';

export default function Draw({ params }: WindowProps) {
  const { setTitle } = useWindowCtx();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>('brush');
  const [color, setColor] = useState('#0a84ff');
  const [size, setSize] = useState(8);
  const [fileId, setFileId] = useState<string | null>((params?.fileId as string) ?? null);
  const [dirty, setDirty] = useState(false);
  const undo = useRef<ImageData[]>([]);
  const redo = useRef<ImageData[]>([]);
  const [, force] = useState(0);
  const fileName = useFs((f) => (fileId ? f.nodes[fileId]?.name : undefined));

  useEffect(() => {
    setTitle(`${fileName ?? 'Unbenannte Zeichnung'}${dirty ? ' — Bearbeitet' : ''}`);
  }, [fileName, dirty, setTitle]);

  const ctx = () => canvasRef.current!.getContext('2d', { willReadFrequently: true })!;

  const reset = useCallback((src?: string | null) => {
    const c = ctx();
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, W, H);
    undo.current = [];
    redo.current = [];
    if (src) {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(W / img.width, H / img.height);
        c.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
        force((v) => v + 1);
      };
      img.src = src;
    }
    force((v) => v + 1);
  }, []);

  useEffect(() => {
    reset(fileId ? imageSrc(useFs.getState().nodes[fileId]) : null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const snapshot = () => {
    undo.current.push(ctx().getImageData(0, 0, W, H));
    if (undo.current.length > 30) undo.current.shift();
    redo.current = [];
  };

  const point = (e: React.PointerEvent | PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    // canvas uses object-contain: compute the drawn area
    const scale = Math.min(r.width / W, r.height / H);
    const ox = (r.width - W * scale) / 2;
    const oy = (r.height - H * scale) / 2;
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale, pressure: (e as PointerEvent).pressure || 0.5 };
  };

  /*
   * Apple Pencil: pressure (and tilt for the marker) shape the line; coalesced events give the full
   * 240 Hz Pencil sampling; strokes are smoothed with quadratic curves.
   * Palm rejection: while the Pencil draws, other touches are ignored, and once a Pencil has been
   * used "Nur Stift" turns on so a resting hand never draws (fingers still work for the toolbar).
   */
  const penDown = useRef(false);
  const [penOnly, setPenOnly] = useState(() => userLocalStorage.getItem('aurora.draw.penOnly') === '1');
  const setPen = (v: boolean) => {
    setPenOnly(v);
    userLocalStorage.setItem('aurora.draw.penOnly', v ? '1' : '0');
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const isPen = e.pointerType === 'pen';
    if (!isPen && (penDown.current || (penOnly && e.pointerType === 'touch'))) return; // palm / finger while drawing with the Pencil
    if (isPen) {
      penDown.current = true;
      if (!penOnly) setPen(true);
    }
    const el = e.currentTarget as HTMLCanvasElement;
    el.setPointerCapture(e.pointerId);
    snapshot();
    const c = ctx();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = tool === 'marker' ? 0.35 : 1;
    c.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
    const base = tool === 'marker' ? size * 2.5 : tool === 'eraser' ? size * 3 : size;
    const widthFor = (ev: PointerEvent | React.PointerEvent, pressure: number) => {
      if (!isPen) return base;
      // gentle pressure curve: light touch thin, firm press up to ~1.8×
      const pw = base * (0.25 + 1.55 * Math.pow(Math.min(1, Math.max(0.05, pressure)), 0.8));
      // marker: a tilted Pencil draws broader, like a highlighter's edge
      const alt = (ev as PointerEvent & { altitudeAngle?: number }).altitudeAngle;
      return tool === 'marker' && alt !== undefined ? pw * (1 + (1 - alt / (Math.PI / 2)) * 1.2) : pw;
    };
    let last = point(e);
    let mid = last;
    let lastW = widthFor(e, last.pressure);
    // dot for a single tap
    c.beginPath();
    c.lineWidth = lastW;
    c.moveTo(last.x, last.y);
    c.lineTo(last.x + 0.01, last.y);
    c.stroke();
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const samples = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
      for (const sm of samples.length ? samples : [ev]) {
        const p = point(sm);
        const w = widthFor(sm, p.pressure);
        const nextMid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2, pressure: p.pressure };
        c.beginPath();
        c.lineWidth = lastW * 0.6 + w * 0.4; // smooth width changes
        c.moveTo(mid.x, mid.y);
        c.quadraticCurveTo(last.x, last.y, nextMid.x, nextMid.y);
        c.stroke();
        lastW = c.lineWidth;
        mid = nextMid;
        last = p;
      }
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      c.beginPath();
      c.moveTo(mid.x, mid.y);
      c.lineTo(last.x, last.y);
      c.stroke();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (isPen) penDown.current = false;
      c.globalAlpha = 1;
      setDirty(true);
      force((v) => v + 1);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  const doUndo = () => {
    const prev = undo.current.pop();
    if (!prev) return;
    redo.current.push(ctx().getImageData(0, 0, W, H));
    ctx().putImageData(prev, 0, 0);
    setDirty(true);
    force((v) => v + 1);
  };
  const doRedo = () => {
    const next = redo.current.pop();
    if (!next) return;
    undo.current.push(ctx().getImageData(0, 0, W, H));
    ctx().putImageData(next, 0, 0);
    setDirty(true);
    force((v) => v + 1);
  };

  const save = async (asNew = false) => {
    const data = canvasRef.current!.toDataURL('image/png');
    const fs = useFs.getState();
    const existing = fileId ? fs.nodes[fileId] : undefined;
    if (existing && !asNew && existing.name.toLowerCase().endsWith('.png')) {
      fs.writeFile(existing.id, data);
    } else {
      const name = await dialogs.prompt('Zeichnung sichern', { defaultValue: `Zeichnung ${new Date().toLocaleDateString('de-DE')}.png`, confirmLabel: 'Sichern' });
      if (!name?.trim()) return;
      const id = fs.createFile(PICTURES, name.trim().toLowerCase().endsWith('.png') ? name.trim() : `${name.trim()}.png`, data);
      setFileId(id);
    }
    setDirty(false);
    notify({ title: 'Zeichnung gesichert', body: 'In „Bilder“ – auch in der Fotos-App sichtbar', appId: 'photos', priority: 'low' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === 'z') (e.preventDefault(), e.shiftKey ? doRedo() : doUndo());
      if (e.key.toLowerCase() === 's') (e.preventDefault(), void save());
    };
    const el = canvasRef.current?.parentElement;
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  });

  const toolBtn = (t: Tool, Icon: React.ComponentType<{ size?: number }>, label: string) => (
    <button aria-label={label} title={label} className={`icon-btn ${tool === t ? 'active !text-[var(--accent)]' : ''}`} onClick={() => setTool(t)}>
      <Icon size={17} />
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="toolbar flex shrink-0 flex-wrap items-center gap-1 px-2 py-1.5">
        {toolBtn('brush', Brush, 'Pinsel')}
        {toolBtn('marker', Highlighter, 'Textmarker')}
        {toolBtn('eraser', Eraser, 'Radierer')}
        <div className="mx-1 h-5 w-px bg-[var(--border)]" />
        <div className="flex flex-wrap items-center gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              aria-label={`Farbe ${c}`}
              className="h-7 w-7 rounded-full border border-black/15"
              style={{ background: c, outline: color === c && tool !== 'eraser' ? `2px solid ${c === '#ffffff' ? '#8e8e93' : c}` : 'none', outlineOffset: 2 }}
              onClick={() => {
                setColor(c);
                if (tool === 'eraser') setTool('brush');
              }}
            />
          ))}
          <input aria-label="Eigene Farbe" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0" />
        </div>
        <div className="mx-1 h-5 w-px bg-[var(--border)]" />
        <input aria-label="Pinselgröße" type="range" min={2} max={40} value={size} onChange={(e) => setSize(Number(e.target.value))} className="range w-[90px]" />
        <span className="muted w-6 text-[11px] tabular-nums">{size}</span>
        <button
          className={`btn !h-8 !px-2.5 text-[12px] ${penOnly ? '!bg-[var(--accent)] !text-white' : ''}`}
          aria-pressed={penOnly}
          title="Nur der Apple Pencil zeichnet – Finger und Handballen werden ignoriert"
          onClick={() => setPen(!penOnly)}
        >
          <PenLine size={14} /> Nur Stift
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button aria-label="Rückgängig" className="icon-btn" disabled={!undo.current.length} onClick={doUndo}>
            <Undo2 size={16} />
          </button>
          <button aria-label="Wiederholen" className="icon-btn" disabled={!redo.current.length} onClick={doRedo}>
            <Redo2 size={16} />
          </button>
          <button
            aria-label="Leeren"
            className="icon-btn"
            onClick={async () => {
              if (await dialogs.confirm('Zeichenfläche leeren?', { confirmLabel: 'Leeren', danger: true })) {
                snapshot();
                const c = ctx();
                c.fillStyle = '#fff';
                c.fillRect(0, 0, W, H);
                setDirty(true);
                force((v) => v + 1);
              }
            }}
          >
            <Trash2 size={16} />
          </button>
          <button aria-label="Neue Zeichnung" className="icon-btn" onClick={() => (reset(null), setFileId(null), setDirty(false))}>
            <FilePlus size={16} />
          </button>
          <button className="btn btn-primary !h-9" onClick={() => save()}>
            <Save size={13} /> Sichern
          </button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1 bg-[var(--input-bg)] p-3 outline-none" tabIndex={0}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="h-full w-full object-contain"
          style={{ touchAction: 'none', cursor: 'crosshair', filter: 'drop-shadow(0 4px 14px rgba(0,0,0,.18))' }}
          onPointerDown={onDown}
        />
      </div>
    </div>
  );
}
