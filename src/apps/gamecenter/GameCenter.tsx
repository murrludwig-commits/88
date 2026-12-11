import { useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Trophy, Star, Lock, BarChart3, Gift, Layers, Check } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { useGame, highscore, isUnlocked, describeUnlock } from '../../stores/game';
import { useSettings } from '../../stores/settings';
import { openApp } from '../../stores/windows';
import { ACHIEVEMENTS, LEVEL_COUNT } from '../quest/data';
import { LEVELS } from '../quest/levels';
import { WALLPAPERS, DOCK_THEMES, wallpaperCss } from '../../os/themes';
import { AppIcon } from '../../os/AppIcon';
import { APPS } from '../../os/registry';
import { useSplitView } from '../../os/hooks';

type Tab = 'overview' | 'levels' | 'achievements' | 'stats' | 'unlocks';

export default function GameCenter(_: WindowProps) {
  const g = useGame();
  const s = useSettings();
  const mobile = useSplitView();
  const [tab, setTab] = useState<Tab>('overview');
  const done = Object.values(g.levels).filter((l) => l.completed).length;
  const stars = Object.values(g.levels).reduce((a, l) => a + l.stars, 0);
  const achCount = Object.keys(g.achievements).length;

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'overview', label: 'Übersicht', icon: Trophy },
    { id: 'levels', label: 'Level', icon: Layers },
    { id: 'achievements', label: 'Erfolge', icon: Star },
    { id: 'stats', label: 'Statistiken', icon: BarChart3 },
    { id: 'unlocks', label: 'Freigeschaltet', icon: Gift },
  ];

  const playTime = Math.round(g.stats.playTimeMs / 60000);

  return (
    <div className="flex h-full flex-col">
      <div className="relative shrink-0 overflow-hidden px-6 py-5 text-white" style={{ background: 'linear-gradient(135deg,#ff5fa2 0%,#a259ff 45%,#3fb6ff 100%)' }}>
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15" />
        <div className="absolute right-20 top-12 h-24 w-24 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full text-[28px] ring-2 ring-white/60" style={{ background: s.user.avatarColor }}>
            {s.user.avatar}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[20px] font-bold">{s.user.name}</div>
            <div className="text-[12px] opacity-85">
              {achCount}/{ACHIEVEMENTS.length} Erfolge · {stars}/{LEVEL_COUNT * 3} Sterne
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider opacity-80">Highscore</div>
            <div className="text-[30px] font-bold tabular-nums leading-none">{highscore(g.levels)}</div>
          </div>
        </div>
      </div>

      <div className="toolbar flex shrink-0 justify-center gap-1 overflow-x-auto px-2 py-1.5">
        {tabs.map((t) => (
          <button key={t.id} className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium ${tab === t.id ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--hover)]'}`} onClick={() => setTab(t.id)}>
            <t.icon size={13} /> {!mobile && t.label}
          </button>
        ))}
      </div>

      <div className="scroll flex-1 p-5">
        {tab === 'overview' && (
          <div className="mx-auto max-w-[640px]">
            <div className="card flex items-center gap-4 p-4">
              <AppIcon spec={APPS.quest.icon} size={64} />
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-bold">Desktop Quest</div>
                <div className="muted text-[12px]">
                  {done}/{LEVEL_COUNT} Level abgeschlossen{g.savedRun ? ` · Spielstand in Level ${g.savedRun.level}` : ''}
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(done / LEVEL_COUNT) * 100}%` }} />
                </div>
              </div>
              <button className="btn btn-primary" onClick={() => openApp('quest')}>
                <Play size={13} fill="currentColor" /> {g.savedRun ? 'Fortsetzen' : 'Spielen'}
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Münzen', g.stats.coinsTotal, '🪙'],
                ['Bugs besiegt', g.stats.enemies, '🐞'],
                ['Sprünge', g.stats.jumps, '🦘'],
                ['Spielzeit', `${playTime} Min.`, '⏱️'],
              ].map(([l, v, i]) => (
                <div key={l as string} className="card p-3 text-center">
                  <div className="text-[20px]">{i}</div>
                  <div className="text-[18px] font-bold tabular-nums">{v}</div>
                  <div className="muted text-[11px]">{l}</div>
                </div>
              ))}
            </div>
            <div className="mb-2 mt-5 text-[14px] font-bold">Neueste Erfolge</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(g.achievements)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([id, t]) => {
                  const a = ACHIEVEMENTS.find((x) => x.id === id)!;
                  return (
                    <div key={id} className="card flex items-center gap-3 p-3">
                      <span className="text-2xl">{a.icon}</span>
                      <div>
                        <div className="text-[13px] font-semibold">{a.name}</div>
                        <div className="muted text-[11px]">{new Date(t).toLocaleDateString('de-DE')}</div>
                      </div>
                    </div>
                  );
                })}
              {achCount === 0 && <div className="muted text-[12px]">Noch keine Erfolge – starte Desktop Quest!</div>}
            </div>
          </div>
        )}

        {tab === 'levels' && (
          <div className="mx-auto grid max-w-[720px] gap-3 sm:grid-cols-2">
            {LEVELS.map((lv, i) => {
              const n = i + 1;
              const rec = g.levels[n];
              const locked = n > g.unlockedLevel;
              return (
                <div key={n} className={`card relative overflow-hidden p-4 ${locked ? 'opacity-60' : ''}`}>
                  <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: lv.theme.accent }} />
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="muted text-[11px] font-semibold">LEVEL {n}</div>
                      <div className="text-[15px] font-bold">{lv.name}</div>
                    </div>
                    <div className="flex gap-0.5">
                      {[1, 2, 3].map((st) => (
                        <Star key={st} size={16} className={rec && rec.stars >= st ? 'text-[#ffd166]' : 'text-[var(--border-strong)]'} fill={rec && rec.stars >= st ? 'currentColor' : 'none'} />
                      ))}
                    </div>
                  </div>
                  <div className="muted mt-1 text-[12px]">{lv.description}</div>
                  <div className="mt-3 flex items-center justify-between text-[12px]">
                    {locked ? (
                      <span className="flex items-center gap-1"><Lock size={12} /> Schließe Level {n - 1} ab</span>
                    ) : rec ? (
                      <span>
                        Bestwert <b>{rec.best}</b> · Zeit <b>{rec.bestTime.toFixed(1)} s</b>
                      </span>
                    ) : (
                      <span className="muted">Noch nicht gespielt</span>
                    )}
                    {!locked && (
                      <button className="btn !h-8" onClick={() => openApp('quest', { level: n, t: Date.now() })}>
                        Spielen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'achievements' && (
          <div className="mx-auto grid max-w-[720px] gap-2 sm:grid-cols-2">
            {ACHIEVEMENTS.map((a, i) => {
              const t = g.achievements[a.id];
              return (
                <motion.div key={a.id} className={`card flex items-center gap-3 p-3 ${t ? '' : 'opacity-55'}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: t ? 1 : 0.55, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] ${t ? 'bg-gradient-to-br from-[#ffd166] to-[#ff9f0a]' : 'bg-[var(--input-bg)] grayscale'}`}>{a.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold">{a.name}</div>
                    <div className="muted text-[11px]">{a.description}</div>
                    {a.reward && <div className="text-[11px] text-[var(--accent)]">🎁 {a.reward}</div>}
                  </div>
                  {t ? <Check size={16} className="text-[#30d158]" /> : <Lock size={14} className="muted" />}
                </motion.div>
              );
            })}
          </div>
        )}

        {tab === 'stats' && (
          <div className="mx-auto max-w-[520px]">
            <div className="card">
              {[
                ['Highscore (Summe Bestwerte)', highscore(g.levels)],
                ['Level abgeschlossen', `${done} / ${LEVEL_COUNT}`],
                ['Level-Abschlüsse gesamt', g.stats.levelsCompleted],
                ['Sterne', `${stars} / ${LEVEL_COUNT * 3}`],
                ['Münzen gesammelt', g.stats.coinsTotal],
                ['Bugs besiegt', g.stats.enemies],
                ['Sprünge', g.stats.jumps],
                ['Leben verloren', g.stats.deaths],
                ['Spielsitzungen', g.stats.sessions],
                ['Spielzeit', `${playTime} Min.`],
              ].map(([l, v]) => (
                <div key={l as string} className="flex justify-between border-b border-[var(--border)] px-4 py-2.5 text-[13px] last:border-0">
                  <span>{l}</span>
                  <span className="font-semibold tabular-nums">{v}</span>
                </div>
              ))}
            </div>
            <div className="mb-2 mt-5 text-[14px] font-bold">Punkte pro Level</div>
            <div className="card flex h-[150px] items-end gap-3 p-4">
              {LEVELS.map((lv, i) => {
                const best = g.levels[i + 1]?.best ?? 0;
                const max = Math.max(1, ...Object.values(g.levels).map((l) => l.best));
                return (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-semibold tabular-nums">{best || ''}</span>
                    <motion.div className="w-full rounded-t-md" style={{ background: lv.theme.accent }} initial={{ height: 0 }} animate={{ height: `${(best / max) * 90}px` }} />
                    <span className="muted text-[10px]">L{i + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'unlocks' && (
          <div className="mx-auto max-w-[720px]">
            <div className="mb-2 text-[14px] font-bold">Hintergrundbilder</div>
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {WALLPAPERS.filter((w) => w.unlock.type !== 'free').map((w) => {
                const ok = isUnlocked(w.unlock, g);
                return (
                  <div key={w.id} className="card overflow-hidden">
                    <div className="relative aspect-[16/10]" style={{ background: wallpaperCss(w) }}>
                      {!ok && <div className="absolute inset-0 flex items-center justify-center bg-black/55 p-2 text-center text-[10px] text-white"><Lock size={14} className="mr-1" />{describeUnlock(w.unlock)}</div>}
                    </div>
                    <div className="flex items-center justify-between p-2">
                      <span className="text-[12px] font-medium">{w.name}</span>
                      <button className="btn !h-8 !px-2 text-[11px]" disabled={!ok || s.wallpaper === w.id} onClick={() => s.set({ wallpaper: w.id })}>
                        {s.wallpaper === w.id ? 'Aktiv' : 'Anwenden'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mb-2 text-[14px] font-bold">Dock-Themes</div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {DOCK_THEMES.filter((d) => d.unlock.type !== 'free').map((d) => {
                const ok = isUnlocked(d.unlock, g);
                return (
                  <div key={d.id} className="card p-2">
                    <div className="flex h-10 items-center justify-center rounded-md" style={{ background: 'linear-gradient(135deg,#3a6fd1,#a259ff)' }}>
                      <div className="h-5 w-16 rounded-md" style={{ background: d.style.background, border: `1px solid ${d.style.border}`, boxShadow: d.style.shadow }} />
                    </div>
                    <div className="mt-1 text-[12px] font-medium">{d.name}</div>
                    <div className="muted text-[10px]">{ok ? 'Freigeschaltet' : describeUnlock(d.unlock)}</div>
                    <button className="btn mt-1 !h-8 w-full text-[11px]" disabled={!ok || s.dockTheme === d.id} onClick={() => s.set({ dockTheme: d.id })}>
                      {s.dockTheme === d.id ? 'Aktiv' : 'Anwenden'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
