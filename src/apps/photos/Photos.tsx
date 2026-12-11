import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Play, Pause, Trash2, Upload, Image as ImageIcon, Brush, X, Wallpaper as WallpaperIcon, Info } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useFs, isImage, imageSrc, isDescendant, pathOf, nodeSize, TRASH, PICTURES, extOf } from '../../stores/fs';
import { useSettings } from '../../stores/settings';
import { openApp } from '../../stores/windows';
import { islandPush } from '../../stores/island';
import { dialogs } from '../../stores/ui';
import { formatBytes } from '../../os/utils';

const MAX_IMPORT = 6 * 1024 * 1024;

export default function Photos({ params }: WindowProps) {
  const nodes = useFs((f) => f.nodes);
  const setSettings = useSettings((s) => s.set);
  const [open, setOpen] = useState<number | null>(null);
  const [slideshow, setSlideshow] = useState(false);
  const [info, setInfo] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pictures' | 'drawings'>('all');
  const fileRef = useRef<HTMLInputElement>(null);

  const photos = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => isImage(n) && !isDescendant(nodes, n.id, TRASH) && imageSrc(n))
        .filter((n) => (filter === 'pictures' ? n.parentId === PICTURES : filter === 'drawings' ? n.name.startsWith('Zeichnung') : true))
        .sort((a, b) => b.modified - a.modified),
    [nodes, filter],
  );
  const current = open !== null ? photos[open] : undefined;

  // opened with a file (drag & drop, Finder): show that photo
  useEffect(() => {
    if (typeof params?.fileId !== 'string') return;
    const i = photos.findIndex((p) => p.id === params.fileId);
    if (i >= 0) setOpen(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (!slideshow || open === null || photos.length < 2) return;
    const t = setInterval(() => setOpen((i) => ((i ?? 0) + 1) % photos.length), 3000);
    return () => clearInterval(t);
  }, [slideshow, open, photos.length]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setOpen((i) => Math.min(photos.length - 1, (i ?? 0) + 1));
      if (e.key === 'ArrowLeft') setOpen((i) => Math.max(0, (i ?? 0) - 1));
      if (e.key === 'Escape') (setOpen(null), setSlideshow(false));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, photos.length]);

  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    let count = 0;
    for (const f of Array.from(files)) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) {
        await dialogs.alert('Format nicht unterstützt', `„${f.name}“: Bitte PNG, JPG, WebP oder GIF verwenden.`);
        continue;
      }
      if (f.size > MAX_IMPORT) {
        await dialogs.alert('Bild zu groß', `„${f.name}“ ist größer als ${formatBytes(MAX_IMPORT)}.`);
        continue;
      }
      const data = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(f);
      });
      useFs.getState().createFile(PICTURES, f.name, data);
      count++;
    }
    if (count) islandPush({ kind: 'system', icon: '🖼️', title: `${count} Foto${count === 1 ? '' : 's'} importiert`, body: 'Gespeichert in „Bilder“' });
  };

  const setWallpaper = (id: string) => {
    setSettings({ wallpaper: 'custom', customWallpaperFileId: id });
    islandPush({ kind: 'system', icon: '🖼️', title: 'Hintergrundbild gesetzt', body: nodes[id]?.name });
  };

  return (
    <div className="relative flex h-full flex-col" style={{ background: 'var(--window-solid)' }}>
      <div className="toolbar flex h-11 shrink-0 items-center gap-2 px-3">
        <div className="segmented">
          {(['all', 'pictures', 'drawings'] as const).map((f) => (
            <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
              {{ all: 'Alle Fotos', pictures: 'Bilder-Ordner', drawings: 'Zeichnungen' }[f]}
            </button>
          ))}
        </div>
        <span className="muted ml-auto text-[12px] max-sm:hidden">{photos.length} Objekte</span>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          <Upload size={13} /> Importieren
        </button>
        <button className="btn" disabled={!photos.length} onClick={() => (setOpen(0), setSlideshow(true))}>
          <Play size={12} fill="currentColor" /> Diashow
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => (importFiles(e.target.files), (e.target.value = ''))} />
      </div>

      <div
        className="scroll flex-1 p-3"
        onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void importFiles(e.dataTransfer.files);
        }}
      >
        {photos.length === 0 && (
          <div className="muted flex h-full flex-col items-center justify-center gap-2 text-center text-[13px]">
            <ImageIcon size={36} />
            Keine Fotos. Importiere Bilder oder male etwas in „Zeichnen“.
          </div>
        )}
        <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
          {photos.map((p, i) => (
            <motion.button
              key={p.id}
              layoutId={`photo-${p.id}`}
              className="group relative aspect-square overflow-hidden rounded-md bg-[var(--input-bg)]"
              onClick={() => setOpen(i)}
              whileHover={{ scale: 1.02 }}
            >
              <img src={imageSrc(p)!} alt={p.name} className="h-full w-full object-cover" draggable={false} loading="lazy" />
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-2 pb-1 pt-4 text-left text-[11px] text-white opacity-0 transition group-hover:opacity-100">
                {p.name}
              </span>
            </motion.button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {current && (
          <motion.div className="absolute inset-0 z-20 flex flex-col bg-black/95 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flex h-11 shrink-0 items-center gap-1 px-2">
              <button className="icon-btn !text-white" aria-label="Schließen" onClick={() => (setOpen(null), setSlideshow(false))}>
                <X size={17} />
              </button>
              <span className="min-w-0 flex-1 truncate text-center text-[13px] font-medium">
                {current.name} <span className="opacity-50">· {open! + 1} von {photos.length}</span>
              </span>
              <button className="icon-btn !text-white" aria-label={slideshow ? 'Diashow anhalten' : 'Diashow'} onClick={() => setSlideshow(!slideshow)}>
                {slideshow ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button className="icon-btn !text-white" aria-label="Informationen" onClick={() => setInfo(!info)}>
                <Info size={15} />
              </button>
              <button className="icon-btn !text-white" aria-label="Als Hintergrundbild" title="Als Hintergrundbild verwenden" onClick={() => setWallpaper(current.id)}>
                <WallpaperIcon size={15} />
              </button>
              <button className="icon-btn !text-white" aria-label="In Zeichnen bearbeiten" title="In Zeichnen bearbeiten" disabled={extOf(current.name) === 'gif'} onClick={() => openApp('draw', { fileId: current.id })}>
                <Brush size={15} />
              </button>
              <button
                className="icon-btn !text-white"
                aria-label="In den Papierkorb"
                onClick={() => {
                  useFs.getState().trash(current.id);
                  if (photos.length <= 1) setOpen(null);
                  else setOpen(Math.min(open!, photos.length - 2));
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
              <AnimatePresence mode="wait">
                <motion.img
                  key={current.id}
                  layoutId={`photo-${current.id}`}
                  src={imageSrc(current)!}
                  alt={current.name}
                  className="max-h-full max-w-full rounded object-contain shadow-2xl"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  draggable={false}
                />
              </AnimatePresence>
              <button aria-label="Vorheriges Foto" disabled={open === 0} className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 disabled:opacity-20" onClick={() => setOpen(open! - 1)}>
                <ChevronLeft size={22} />
              </button>
              <button aria-label="Nächstes Foto" disabled={open === photos.length - 1} className="absolute right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 disabled:opacity-20" onClick={() => setOpen(open! + 1)}>
                <ChevronRight size={22} />
              </button>
              {info && (
                <div className="absolute bottom-4 right-4 rounded-xl bg-white/15 p-3 text-[12px] backdrop-blur-xl">
                  <div className="font-semibold">{current.name}</div>
                  <div className="opacity-75">{pathOf(nodes, current.parentId!).map((n) => n.name).join(' › ')}</div>
                  <div className="opacity-75">{formatBytes(nodeSize(nodes, current.id))} · {new Date(current.modified).toLocaleString('de-DE')}</div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
