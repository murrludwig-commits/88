import { AnimatePresence, motion } from 'framer-motion';
import { useWindows } from '../stores/windows';
import { useSettings } from '../stores/settings';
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
  return (
    <div className="pointer-events-none absolute inset-0 [&>*]:pointer-events-auto">
      <AnimatePresence>
        {windows.map((w) => (
          <Window key={w.id} win={w} />
        ))}
      </AnimatePresence>
      <SnapPreview />
    </div>
  );
}
