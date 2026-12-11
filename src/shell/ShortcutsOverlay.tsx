import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard } from 'lucide-react';
import { useUI } from '../stores/ui';
import { SHORTCUTS, EXTRA_SHORTCUTS } from '../os/shortcuts';

/** iPadOS-style shortcut sheet, shown while ⌘ is held on an external keyboard. */
export function ShortcutsOverlay() {
  const open = useUI((u) => u.shortcutsOpen);
  const rows: [string, string][] = [...SHORTCUTS.map((s) => [s.keys, s.label] as [string, string]), ...EXTRA_SHORTCUTS];
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="absolute inset-0 z-[9600] flex items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onPointerDown={() => useUI.getState().set({ shortcutsOpen: false })}
        >
          <motion.div className="glass w-[min(720px,100%)] rounded-3xl p-6 shadow-[0_30px_80px_rgba(0,0,0,.4)]" initial={{ scale: 0.96 }} animate={{ scale: 1 }}>
            <div className="mb-4 flex items-center gap-2 text-[17px] font-semibold">
              <Keyboard size={20} /> Tastaturkurzbefehle
            </div>
            <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
              {rows.map(([k, l]) => (
                <div key={k + l} className="flex items-center justify-between gap-4 border-b border-[var(--border)] py-1.5 text-[14px]">
                  <span>{l}</span>
                  <kbd className="shrink-0 rounded-md bg-[var(--input-bg)] px-2 py-0.5 font-sans text-[13px] font-semibold">{k}</kbd>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
