import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { useUI } from '../stores/ui';
import { useGlobalSearch } from '../os/search';

export function Spotlight() {
  const open = useUI((s) => s.spotlightOpen);
  const set = useUI((s) => s.set);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const close = useCallback(() => set({ spotlightOpen: false }), [set]);
  const results = useGlobalSearch(q, close);

  useEffect(() => {
    setSel(0);
  }, [q]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="absolute inset-0 z-[8800] flex justify-center pt-[18vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onPointerDown={(e) => e.target === e.currentTarget && set({ spotlightOpen: false })}
        >
          <motion.div
            className="glass h-fit w-[min(640px,92vw)] overflow-hidden rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,.4)]"
            initial={{ scale: 0.96, y: -10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          >
            <div className="flex items-center gap-3 px-4">
              <Search size={20} className="muted" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') set({ spotlightOpen: false });
                  if (e.key === 'ArrowDown') (e.preventDefault(), setSel((v) => Math.min(results.length - 1, v + 1)));
                  if (e.key === 'ArrowUp') (e.preventDefault(), setSel((v) => Math.max(0, v - 1)));
                  if (e.key === 'Enter') results[sel]?.run();
                }}
                placeholder="Aurora-Suche"
                className="h-14 flex-1 bg-transparent text-[22px] font-light outline-none placeholder:text-[var(--text-3)]"
              />
            </div>
            {results.length > 0 && (
              <div className="scroll max-h-[50vh] border-t border-[var(--border)] py-1">
                {results.map((r, i) => (
                  <div key={r.key}>
                    {(i === 0 || results[i - 1].section !== r.section) && <div className="px-4 pb-1 pt-2 text-[11px] font-semibold text-[var(--text-3)]">{r.section}</div>}
                    <button
                      className={`mx-2 flex w-[calc(100%-16px)] items-center gap-3 rounded-lg px-2 py-1.5 text-left ${i === sel ? 'bg-[var(--accent)] text-white' : ''}`}
                      onMouseEnter={() => setSel(i)}
                      onClick={r.run}
                    >
                      <span className="flex w-7 justify-center">{r.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px]">{r.title}</span>
                        {r.subtitle && <span className={`block truncate text-[11px] ${i === sel ? 'text-white/75' : 'muted'}`}>{r.subtitle}</span>}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
