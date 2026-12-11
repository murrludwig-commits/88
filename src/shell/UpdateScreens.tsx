import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useUpdates } from '../stores/updates';
import { APP_VERSION, RELEASES } from '../os/releases';
import { AuroraLogo } from '../os/Logo';

/** Full-screen "installing" screen while the new version is being started. */
export function UpdateInstallScreen() {
  const status = useUpdates((u) => u.status);
  const progress = useUpdates((u) => u.progress);
  const remote = useUpdates((u) => u.remote);
  return (
    <AnimatePresence>
      {status === 'installing' && (
        <motion.div
          className="fixed inset-0 z-[9990] flex flex-col items-center justify-center gap-6 bg-black text-white"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          data-testid="update-installing"
        >
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15 }}>
            <AuroraLogo size={88} />
          </motion.div>
          <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/20">
            <motion.div className="h-full rounded-full bg-white" initial={{ width: '0%' }} animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ duration: 0.4 }} />
          </div>
          <div className="text-[13px] text-white/70">Aurora OS {remote?.version ?? ''} wird installiert …</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** After an update: a sheet with the new release's highlights (once per version). */
export function WhatsNewSheet() {
  const seen = useUpdates((u) => u.seenWhatsNew);
  const history = useUpdates((u) => u.history);
  const set = useUpdates((u) => u.set);
  const [open, setOpen] = useState(false);
  const release = RELEASES.find((r) => APP_VERSION.startsWith(r.version)) ?? RELEASES[0];

  useEffect(() => {
    if (seen === APP_VERSION) return;
    // first start ever: nothing was "updated" – just remember the version quietly
    const updated = history.some((h) => h.version !== APP_VERSION);
    if (!updated) return set({ seenWhatsNew: APP_VERSION });
    const t = setTimeout(() => setOpen(true), 1800);
    return () => clearTimeout(t);
  }, [seen, history, set]);

  const close = () => (setOpen(false), set({ seenWhatsNew: APP_VERSION }));
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="absolute inset-0 z-[9400] flex items-center justify-center bg-black/30 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <motion.div
            className="glass w-[min(440px,100%)] rounded-[28px] p-6 shadow-[0_30px_80px_rgba(0,0,0,.4)]"
            initial={{ y: 40, scale: 0.95, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Was ist neu"
          >
            <div className="flex flex-col items-center text-center">
              <AuroraLogo size={56} />
              <div className="mt-3 text-[13px] font-semibold uppercase tracking-wide text-[var(--accent)]">Neu in Aurora OS {APP_VERSION}</div>
              <div className="text-[24px] font-bold leading-tight">{release.title}</div>
            </div>
            <div className="mt-5 flex flex-col gap-3">
              {release.highlights.map((h, i) => (
                <motion.div key={i} className="flex items-start gap-3" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[20px]">{h.icon}</span>
                  <span className="pt-1 text-[14px] leading-snug">{h.text}</span>
                </motion.div>
              ))}
            </div>
            <button className="btn btn-primary mt-6 !h-12 w-full text-[16px]" onClick={close}>
              Weiter
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
