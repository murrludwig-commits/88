import { AnimatePresence, motion } from 'framer-motion';
import { useWindows } from '../stores/windows';
import { useSettings } from '../stores/settings';
import { useUI } from '../stores/ui';
import { Window, snapRect } from './Window';

function SnapPreview() {
  const zone = useWindows((s) => s.snapPreview);
  const dockSize = useSettings((s) => s.dockSize);
  const autohide = useSettings((s) => s.dockAutohide);
  const r = zone ? snapRect(zone, autohide ? 6 : dockSize + 22) : null;
  return (
    <AnimatePresence>
      {r && (
        <motion.div
          style={{ pointerEvents: "none" }}
          className="absolute z-[8000] rounded-xl border border-white/40 bg-white/15 backdrop-blur-md"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1, left: r.x + 6, top: r.y + 6, width: r.w - 12, height: r.h - 12 }}
          exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
        />
      )}
    </AnimatePresence>
  );
}

export function WindowLayer() {
  const windows = useWindows((s) => s.windows);
  const exposeOpen = useUI((u) => u.exposeOpen);
  // Exposé order: visible windows (front first), then minimized ones
  const order = [...windows].sort((a, b) => Number(a.minimized) - Number(b.minimized) || b.z - a.z).map((w) => w.id);
  return (
    <div className="pointer-events-none absolute inset-0 [&>*]:pointer-events-auto">
      <AnimatePresence>
        {exposeOpen && (
          <motion.button
            key="expose-backdrop"
            aria-label="Exposé schließen"
            className="absolute inset-0 z-[8590] cursor-default"
            style={{ background: 'rgba(0,0,0,.38)', WebkitBackdropFilter: 'blur(18px)', backdropFilter: 'blur(18px)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => useUI.getState().set({ exposeOpen: false })}
          >
            {windows.length === 0 && <span className="text-[17px] font-medium text-white/80">Keine geöffneten Fenster</span>}
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {windows.map((w) => (
          <Window key={w.id} win={w} expose={exposeOpen ? { index: order.indexOf(w.id), count: windows.length } : null} />
        ))}
      </AnimatePresence>
      <SnapPreview />
    </div>
  );
}
