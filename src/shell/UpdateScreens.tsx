import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useUpdates, useDisplayVersion } from '../stores/updates';
import { RELEASES } from '../os/releases';
import { SIM_RELEASES, deviceById, useDevice } from '../stores/device';
import { AuroraLogo } from '../os/Logo';

/** Full-screen "installing" screen while the new version is being started. */
export function UpdateInstallScreen() {
  const status = useUpdates((u) => u.status);
  const progress = useUpdates((u) => u.progress);
  const remote = useUpdates((u) => u.remote);
  const sim = useUpdates((u) => u.sim);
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
          <div className="text-[13px] text-white/70">
            Aurora OS {sim?.version ?? remote?.version ?? ''} wird installiert …{sim ? ` ${Math.round(progress * 100)} %` : ''}
          </div>
          {sim?.kind === 'major' && <div className="text-[12px] text-white/45">„{sim.codename}“ · Das Gerät startet danach neu</div>}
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
  const version = useDisplayVersion();
  const busy = useUpdates((u) => u.status === 'installing' || !!u.migrating);
  const release = SIM_RELEASES.find((r) => r.version === version) ?? RELEASES.find((r) => version.startsWith(r.version)) ?? RELEASES[0];

  useEffect(() => {
    if (seen === version || busy) return;
    // first start ever: nothing was "updated" – just remember the version quietly
    const updated = history.some((h) => h.version !== version);
    // small bug-fix updates only get the island message, no sheet
    if (!updated || ('kind' in release && release.kind === 'patch')) return set({ seenWhatsNew: version });
    const t = setTimeout(() => setOpen(true), 1800);
    return () => clearTimeout(t);
  }, [seen, history, set, version, busy]);

  const close = () => (setOpen(false), set({ seenWhatsNew: version }));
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
              <div className="mt-3 text-[13px] font-semibold uppercase tracking-wide text-[var(--accent)]">Neu in Aurora OS {version}</div>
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

/** Full-screen transfer to a newer virtual device. */
export function DeviceMigrationScreen() {
  const target = useUpdates((u) => u.migrating);
  const progress = useUpdates((u) => u.progress);
  const from = deviceById(useDevice((d) => d.deviceId));
  const to = target ? deviceById(target) : null;
  const steps = ['Daten werden verpackt', 'Apps werden übertragen', 'Einstellungen werden übernommen', 'Neues Gerät wird eingerichtet'];
  const step = steps[Math.min(steps.length - 1, Math.floor(progress * steps.length))];
  return (
    <AnimatePresence>
      {to && (
        <motion.div
          className="fixed inset-0 z-[9991] flex flex-col items-center justify-center gap-7 bg-black text-white"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-testid="device-migrating"
        >
          <div className="flex items-center gap-6">
            <DeviceGlyph kind={from.kind} dim />
            <div className="relative h-1 w-28 overflow-hidden rounded-full bg-white/15">
              <motion.div className="absolute inset-y-0 w-8 rounded-full bg-[#0a84ff]" animate={{ x: [-32, 112] }} transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }} />
            </div>
            <DeviceGlyph kind={to.kind} />
          </div>
          <div className="text-center">
            <div className="text-[22px] font-semibold">Umzug auf dein {to.name}</div>
            <div className="mt-1 text-[13px] text-white/60">
              {to.chip} · {to.storageGB >= 1024 ? `${to.storageGB / 1024} TB` : `${to.storageGB} GB`}
            </div>
          </div>
          <div className="h-1.5 w-64 overflow-hidden rounded-full bg-white/20">
            <motion.div className="h-full rounded-full bg-white" animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ duration: 0.2 }} />
          </div>
          <div className="text-[13px] text-white/70">{step} … {Math.round(progress * 100)} %</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function DeviceGlyph({ kind, dim, size = 64 }: { kind: 'pad' | 'book' | 'studio'; dim?: boolean; size?: number }) {
  const c = dim ? 'rgba(255,255,255,.35)' : 'currentColor';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {kind === 'pad' && <rect x="14" y="8" width="36" height="48" rx="6" />}
      {kind === 'pad' && <circle cx="32" cy="12.5" r="0.8" fill={c} />}
      {kind === 'book' && (
        <>
          <rect x="12" y="14" width="40" height="27" rx="3" />
          <path d="M6 46h52l-3 4H9z" />
        </>
      )}
      {kind === 'studio' && (
        <>
          <rect x="8" y="10" width="48" height="32" rx="3" />
          <path d="M26 42v8M38 42v8M20 52h24" />
        </>
      )}
    </svg>
  );
}
