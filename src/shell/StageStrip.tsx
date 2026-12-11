import { AnimatePresence, motion } from 'framer-motion';
import { useStages, stripStages, STRIP_W } from '../stores/stages';
import { useWindows, useAppFullscreen } from '../stores/windows';
import { useUI } from '../stores/ui';
import { APPS } from '../os/registry';
import { AppIcon } from '../os/AppIcon';
import { useSplitView } from '../os/hooks';

/** Left-hand strip of waiting window groups (Stage-Manager style). */
export function StageStrip() {
  const enabled = useStages((s) => s.enabled);
  const stages = useStages((s) => s.stages);
  const activeId = useStages((s) => s.activeId);
  const windows = useWindows((w) => w.windows);
  const fullscreen = useAppFullscreen();
  const split = useSplitView();
  const openMenu = useUI((u) => u.openContextMenu);
  if (!enabled || fullscreen || split) return null;
  const list = stripStages({ stages, activeId });

  return (
    <div className="pointer-events-none absolute bottom-24 left-0 top-12 z-[5] flex flex-col justify-center gap-3 pl-2" style={{ width: STRIP_W }} data-testid="stage-strip">
      <AnimatePresence initial={false}>
        {list.map((g) => {
          const wins = g.windowIds.map((id) => windows.find((w) => w.id === id)).filter(Boolean);
          const names = [...new Set(wins.map((w) => APPS[w!.appId].name))];
          return (
            <motion.button
              key={g.id}
              layout
              initial={{ opacity: 0, x: -30, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -30, scale: 0.8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className="pointer-events-auto relative flex h-[88px] w-[84px] flex-col items-center justify-end rounded-2xl pb-1 active:scale-95"
              aria-label={`Gruppe: ${names.join(', ')}`}
              onClick={() => useStages.getState().switchTo(g.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                openMenu(e.clientX, e.clientY, [
                  { label: 'Zur aktuellen Gruppe hinzufügen', onClick: () => useStages.getState().mergeIntoActive(g.id) },
                  { separator: true },
                  { label: 'Fenster dieser Gruppe schließen', danger: true, onClick: () => g.windowIds.forEach((id) => useWindows.getState().close(id)) },
                ]);
              }}
            >
              {/* little tilted window cards, like a stack */}
              {wins.slice(0, 3).map((w, i) => (
                <span
                  key={w!.id}
                  className="glass absolute left-1/2 top-1 flex h-[52px] w-[70px] items-center justify-center rounded-lg shadow-md"
                  style={{ transform: `translateX(-50%) translateX(${i * 6}px) translateY(${i * 4}px) perspective(300px) rotateY(18deg)`, zIndex: 3 - i }}
                >
                  {i === 0 && <AppIcon spec={APPS[w!.appId].icon} size={26} />}
                </span>
              ))}
              <span className="relative z-10 max-w-full truncate rounded-full bg-black/35 px-1.5 text-[10px] font-medium text-white backdrop-blur">{names.join(' · ')}</span>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
