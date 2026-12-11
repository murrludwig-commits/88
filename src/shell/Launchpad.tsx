import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { useUI } from '../stores/ui';
import { APP_LIST } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { openApp } from '../stores/windows';
import { useViewport } from '../os/hooks';
import { useSettings, isInstalled } from '../stores/settings';
import type { AppCategory } from '../os/types';

type Sort = 'default' | 'name' | 'category';
const CATEGORIES: ('Alle' | AppCategory)[] = ['Alle', 'Produktivität', 'Dienstprogramme', 'Internet', 'Unterhaltung', 'Spiele', 'System'];

export function Launchpad() {
  const open = useUI((s) => s.launchpadOpen);
  const set = useUI((s) => s.set);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('Alle');
  const [sort, setSort] = useState<Sort>('default');
  const [page, setPage] = useState(0);
  const vp = useViewport();
  const inputRef = useRef<HTMLInputElement>(null);
  const animations = useSettings((s) => s.animations);
  const installed = useSettings((s) => s.installedApps);

  useEffect(() => {
    if (open) {
      setQuery('');
      setPage(0);
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set({ launchpadOpen: false });
      if (e.key === 'ArrowRight') setPage((p) => p + 1);
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(0, p - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, set]);

  const apps = useMemo(() => {
    let list = APP_LIST.filter((a) => !a.hidden && isInstalled(a.id, installed));
    if (cat !== 'Alle') list = list.filter((a) => a.category === cat);
    if (query) list = list.filter((a) => (a.name + ' ' + a.description + ' ' + a.category).toLowerCase().includes(query.toLowerCase()));
    if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (sort === 'category') list = [...list].sort((a, b) => a.category.localeCompare(b.category, 'de') || a.name.localeCompare(b.name, 'de'));
    return list;
  }, [cat, query, sort, installed]);

  const iconSize = vp.w < 768 ? 60 : 84;
  const cols = Math.max(3, Math.min(7, Math.floor((vp.w - 80) / (iconSize + 70))));
  const rows = Math.max(2, Math.min(5, Math.floor((vp.h - 260) / (iconSize + 50))));
  const perPage = cols * rows;
  const pages = Math.max(1, Math.ceil(apps.length / perPage));
  const current = Math.min(page, pages - 1);

  const launch = (id: (typeof apps)[number]['id']) => {
    set({ launchpadOpen: false });
    openApp(id);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="absolute inset-0 z-[8500] flex flex-col items-center"
          style={{ WebkitBackdropFilter: 'blur(40px) saturate(150%)', backdropFilter: 'blur(40px) saturate(150%)', background: 'rgba(0,0,0,.35)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: animations ? 0.25 : 0 }}
          onClick={(e) => e.target === e.currentTarget && set({ launchpadOpen: false })}
        >
          <motion.div
            className="mt-12 flex w-[min(92vw,560px)] flex-col items-center gap-3"
            initial={{ y: -10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.05 }}
          >
            <div className="relative w-[260px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/70" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                onKeyDown={(e) => e.key === 'Enter' && apps[0] && launch(apps[0].id)}
                placeholder="Suchen"
                className="h-8 w-full rounded-lg border border-white/20 bg-white/15 pl-8 pr-3 text-[13px] text-white placeholder-white/60 outline-none focus:bg-white/25"
              />
            </div>
            <div className="flex max-w-full flex-wrap justify-center gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  onClick={() => (setCat(c), setPage(0))}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition ${cat === c ? 'bg-white text-black' : 'bg-white/15 text-white hover:bg-white/25'}`}
                >
                  {c}
                </button>
              ))}
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-medium text-white outline-none [&>option]:text-black"
                aria-label="Sortierung"
              >
                <option value="default">Standard</option>
                <option value="name">Name A–Z</option>
                <option value="category">Kategorie</option>
              </select>
            </div>
          </motion.div>

          <div className="relative w-full flex-1 overflow-hidden" onClick={(e) => e.target === e.currentTarget && set({ launchpadOpen: false })}>
            <motion.div
              className="flex h-full"
              animate={{ x: `${-current * 100}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 32 }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragEnd={(_, info) => {
                if (info.offset.x < -60) setPage(Math.min(pages - 1, current + 1));
                if (info.offset.x > 60) setPage(Math.max(0, current - 1));
              }}
            >
              {Array.from({ length: pages }).map((_, p) => (
                <div
                  key={p}
                  className="grid h-full w-full shrink-0 content-center justify-center gap-x-6 gap-y-8 px-8"
                  style={{ gridTemplateColumns: `repeat(${cols}, ${iconSize + 40}px)` }}
                  onClick={(e) => e.target === e.currentTarget && set({ launchpadOpen: false })}
                >
                  {apps.slice(p * perPage, (p + 1) * perPage).map((a, i) => (
                    <motion.button
                      key={a.id}
                      className="flex flex-col items-center gap-2"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: animations ? 0.02 * i : 0, type: 'spring', stiffness: 300, damping: 22 }}
                      whileTap={{ scale: 0.9 }}
                      whileHover={{ scale: 1.05 }}
                      onClick={() => launch(a.id)}
                    >
                      <AppIcon spec={a.icon} size={iconSize} />
                      <span className="max-w-full truncate text-[13px] font-medium text-white [text-shadow:0_1px_3px_rgba(0,0,0,.5)]">{a.name}</span>
                    </motion.button>
                  ))}
                </div>
              ))}
            </motion.div>
            {apps.length === 0 && <div className="absolute inset-0 flex items-center justify-center text-white/70">Keine Apps gefunden</div>}
          </div>

          <div className="mb-28 flex gap-2">
            {Array.from({ length: pages }).map((_, p) => (
              <button
                key={p}
                aria-label={`Seite ${p + 1}`}
                onClick={() => setPage(p)}
                className={`h-2 w-2 rounded-full transition ${p === current ? 'bg-white' : 'bg-white/35'}`}
              />
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
