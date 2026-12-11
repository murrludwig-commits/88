import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, RotateCcw, Home, ChevronLeft, ChevronRight, ArrowUp, Star, Lock, Trophy, Coins, Heart, Timer, Keyboard } from 'lucide-react';
import type { WindowProps } from '../../os/types';
import { QuestEngine, type HudState, type RunState } from './engine';
import { LEVELS } from './levels';
import { useGame, highscore } from '../../stores/game';
import { islandPush } from '../../stores/island';
import { gameBridge, syncActivities } from '../../os/activitySources';
import { openApp } from '../../stores/windows';
import { isTouchDevice } from '../../os/utils';

type Screen = 'menu' | 'levels' | 'help' | 'playing' | 'paused' | 'complete' | 'gameover';

interface CompleteInfo {
  level: number;
  score: number;
  stars: number;
  coins: number;
  totalCoins: number;
  time: number;
  newBest: boolean;
}

export default function Quest({ focused, minimized, params }: WindowProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<QuestEngine | null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [hud, setHud] = useState<HudState | null>(null);
  const [level, setLevel] = useState(1);
  const [complete, setComplete] = useState<CompleteInfo | null>(null);
  const [touch] = useState(isTouchDevice);
  const game = useGame();
  const pendingStats = useRef({ coinsTotal: 0, jumps: 0, deaths: 0, enemies: 0, playTimeMs: 0 });
  const screenRef = useRef(screen);
  screenRef.current = screen;

  /* ---------- stats batching (avoids a storage write per coin) ---------- */
  const flushStats = useCallback(() => {
    const p = pendingStats.current;
    if (Object.values(p).some((v) => v > 0)) {
      useGame.getState().addStats({ ...p });
      pendingStats.current = { coinsTotal: 0, jumps: 0, deaths: 0, enemies: 0, playTimeMs: 0 };
    }
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      if (screenRef.current === 'playing') pendingStats.current.playTimeMs += 2000;
      flushStats();
    }, 2000);
    return () => clearInterval(t);
  }, [flushStats]);

  const saveRun = useCallback(() => {
    const e = engineRef.current;
    if (!e || screenRef.current === 'complete' || screenRef.current === 'gameover') return;
    useGame.getState().saveRun({ level: e.levelIndex + 1, ...e.run, collected: [...e.run.collected], defeated: [...e.run.defeated] });
  }, []);

  /* ---------- Dynamic Island live activity (via the central activity manager) ---------- */
  useEffect(() => {
    if ((screen === 'playing' || screen === 'paused') && hud) {
      gameBridge.info = { level, levelName: LEVELS[level - 1].name, coins: hud.coins, totalCoins: hud.totalCoins, score: hud.score, lives: hud.lives, time: hud.time, paused: screen === 'paused' };
    } else gameBridge.info = null;
    syncActivities();
  }, [screen, hud, level]);

  // Window closed → keep save, end live activity
  useEffect(
    () => () => {
      saveRun();
      flushStats();
      engineRef.current?.destroy();
      gameBridge.info = null;
      gameBridge.pause = undefined;
      gameBridge.resume = undefined;
      syncActivities();
    },
    [saveRun, flushStats],
  );

  /* ---------- start a level ---------- */
  const startLevel = useCallback(
    (n: number, resume?: RunState) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      engineRef.current?.destroy();
      setLevel(n);
      setComplete(null);
      useGame.getState().addStats({ sessions: 1 });
      const engine = new QuestEngine(
        canvas,
        n - 1,
        {
          onHud: setHud,
          onCoin: () => {
            pendingStats.current.coinsTotal++;
          },
          onJump: () => {
            pendingStats.current.jumps++;
          },
          onEnemy: () => {
            pendingStats.current.enemies++;
          },
          onDeath: (over) => {
            pendingStats.current.deaths++;
            if (over) {
              setScreen('gameover');
              engine.setPaused(true);
              islandPush({ kind: 'game', icon: '💥', title: 'Game Over', body: `Level ${n} · Versuch es noch einmal`, appId: 'quest' });
              flushStats();
            }
          },
          onCheckpoint: (run) => {
            useGame.getState().saveRun({ level: n, ...run });
            islandPush({ kind: 'game', icon: '🚩', title: 'Checkpoint erreicht', body: 'Spielstand gespeichert', appId: 'quest' });
          },
          onComplete: (r) => {
            pendingStats.current.playTimeMs += Math.round((r.time % 2) * 1000);
            flushStats();
            const before = highscore(useGame.getState().levels);
            const { stars, newBest } = useGame.getState().completeLevel({ level: n, score: r.score, coins: r.coins, totalCoins: r.totalCoins, deaths: r.deaths, time: r.time, par: LEVELS[n - 1].par });
            const after = highscore(useGame.getState().levels);
            setComplete({ level: n, score: r.score, stars, coins: r.coins, totalCoins: r.totalCoins, time: r.time, newBest });
            setTimeout(() => setScreen('complete'), 600);
            islandPush({ kind: 'game', icon: '🏁', title: `Level ${n} abgeschlossen!`, body: `${r.score} Punkte · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, appId: 'gamecenter' });
            if (after > before && before > 0) islandPush({ kind: 'game', icon: '🏆', title: 'Neuer Highscore!', body: `${after} Punkte`, appId: 'gamecenter' });
          },
        },
        resume,
      );
      engineRef.current = engine;
      engine.resize(wrapRef.current ? (wrapRef.current.clientWidth / wrapRef.current.clientHeight) * engine.viewH : 640);
      engine.start();
      setScreen('playing');
      if (!resume) useGame.getState().saveRun({ level: n, checkpoint: null, score: 0, collected: [], defeated: [], lives: 3, time: 0, deaths: 0 });
    },
    [flushStats],
  );

  // Opened from the Game Center with a specific level
  useEffect(() => {
    const lv = params?.level as number | undefined;
    if (lv && lv <= useGame.getState().unlockedLevel) startLevel(lv);
  }, [params, startLevel]);

  /* ---------- pause handling ---------- */
  const pause = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    engineRef.current?.setPaused(true);
    setScreen('paused');
    saveRun();
  }, [saveRun]);
  const resume = useCallback(() => {
    if (screenRef.current !== 'paused' || !engineRef.current) return;
    engineRef.current.setPaused(false);
    setScreen('playing');
  }, []);

  // The Dynamic Island can pause / resume the game directly
  useEffect(() => {
    gameBridge.pause = pause;
    gameBridge.resume = resume;
  }, [pause, resume]);

  // Auto-pause when minimized, unfocused or the browser tab is hidden
  useEffect(() => {
    if (minimized || !focused) pause();
  }, [minimized, focused, pause]);
  useEffect(() => {
    const onVis = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pause]);

  // Save periodically while playing
  useEffect(() => {
    const t = setInterval(() => screenRef.current === 'playing' && saveRun(), 5000);
    return () => clearInterval(t);
  }, [saveRun]);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    if (!focused) return;
    const map = (e: KeyboardEvent, down: boolean) => {
      const eng = engineRef.current;
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const k = e.code;
      if (down && (k === 'KeyP' || k === 'Escape')) {
        if (screenRef.current === 'playing') pause();
        else if (screenRef.current === 'paused') resume();
        return;
      }
      if (!eng || screenRef.current !== 'playing') return;
      if (k === 'ArrowLeft' || k === 'KeyA') eng.input.left = down;
      else if (k === 'ArrowRight' || k === 'KeyD') eng.input.right = down;
      else if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') eng.input.jump = down;
      else return;
      e.preventDefault();
    };
    const kd = (e: KeyboardEvent) => map(e, true);
    const ku = (e: KeyboardEvent) => map(e, false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [focused, pause]);

  /* ---------- responsive canvas ---------- */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const e = engineRef.current;
      if (e) e.resize((el.clientWidth / el.clientHeight) * e.viewH);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const touchBtn = (key: 'left' | 'right' | 'jump') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      if (engineRef.current) engineRef.current.input[key] = true;
    },
    onPointerUp: () => engineRef.current && (engineRef.current.input[key] = false),
    onPointerCancel: () => engineRef.current && (engineRef.current.input[key] = false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const saved = game.savedRun;
  const overlay = 'absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#05081a]/70 p-4 text-white backdrop-blur-md';
  const glassBtn = 'flex items-center justify-center gap-2 rounded-xl bg-white/10 px-5 py-2.5 text-[14px] font-semibold ring-1 ring-white/15 transition hover:bg-white/20 active:scale-95';
  const primaryBtn = 'flex items-center justify-center gap-2 rounded-xl bg-[#5cf2ff] px-5 py-2.5 text-[14px] font-bold text-[#0b1033] transition hover:brightness-110 active:scale-95';

  return (
    <div className="relative h-full select-none overflow-hidden bg-[#05081a]" style={{ touchAction: 'none' }}>
      <div ref={wrapRef} className="absolute inset-0">
        <canvas ref={canvasRef} className="h-full w-full object-contain" />
      </div>

      {/* HUD */}
      {(screen === 'playing' || screen === 'paused') && hud && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-3 text-[13px] font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.6)]">
          <div className="flex items-center gap-3 rounded-full bg-black/35 px-3 py-1 backdrop-blur">
            <span className="text-[#5cf2ff]">L{level}</span>
            <span className="flex items-center gap-1 text-[#ffd166]"><Coins size={13} /> {hud.coins}/{hud.totalCoins}</span>
            <span className="flex items-center gap-1 text-[#ff5f7a]"><Heart size={13} fill="currentColor" /> {hud.lives}</span>
            <span className="flex items-center gap-1 opacity-80"><Timer size={13} /> {hud.time}s</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-black/35 px-3 py-1 tabular-nums backdrop-blur">{hud.score}</span>
            <button aria-label="Pause" className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-black/35 backdrop-blur hover:bg-black/50" onClick={pause}>
              <Pause size={14} fill="#fff" />
            </button>
          </div>
        </div>
      )}

      {touch && screen === 'playing' && typeof window !== 'undefined' && window.innerHeight > window.innerWidth * 1.2 && (
        <div className="pointer-events-none absolute inset-x-0 top-14 text-center text-[11px] text-white/50">Tipp: Gerät quer halten für ein größeres Spielfeld</div>
      )}
      {/* touch controls */}
      {touch && screen === 'playing' && (
        <>
          <div className="absolute bottom-4 left-4 flex gap-3">
            <button aria-label="Links" className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur active:bg-white/35" {...touchBtn('left')}>
              <ChevronLeft size={32} />
            </button>
            <button aria-label="Rechts" className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur active:bg-white/35" {...touchBtn('right')}>
              <ChevronRight size={32} />
            </button>
          </div>
          <button aria-label="Springen" className="absolute bottom-4 right-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#5cf2ff]/30 text-white ring-1 ring-[#5cf2ff]/60 backdrop-blur active:bg-[#5cf2ff]/60" {...touchBtn('jump')}>
            <ArrowUp size={34} />
          </button>
        </>
      )}

      <AnimatePresence mode="wait">
        {screen === 'menu' && (
          <motion.div key="menu" className={overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: 'radial-gradient(80% 70% at 50% 30%, #1c2b6b 0%, #05081a 75%)' }}>
            <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}>
              <RobotArt />
            </motion.div>
            <h1 className="mt-3 bg-gradient-to-r from-[#5cf2ff] via-white to-[#ff5fa2] bg-clip-text text-[34px] font-black tracking-tight text-transparent">DESKTOP QUEST</h1>
            <div className="mb-5 text-[12px] text-white/60">Highscore {highscore(game.levels)} · {game.stats.coinsTotal} Münzen gesammelt</div>
            <div className="flex w-[240px] flex-col gap-2">
              {saved && (
                <button className={primaryBtn} onClick={() => startLevel(saved.level, saved)}>
                  <Play size={15} fill="currentColor" /> Fortsetzen (Level {saved.level})
                </button>
              )}
              <button className={saved ? glassBtn : primaryBtn} onClick={() => startLevel(Math.min(game.unlockedLevel, LEVELS.length))}>
                <Play size={15} fill="currentColor" /> {Object.keys(game.levels).length ? `Level ${Math.min(game.unlockedLevel, LEVELS.length)} spielen` : 'Neues Spiel'}
              </button>
              <button className={glassBtn} onClick={() => setScreen('levels')}>
                Level wählen
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button className={glassBtn} onClick={() => setScreen('help')}>
                  <Keyboard size={15} /> Steuerung
                </button>
                <button className={glassBtn} onClick={() => openApp('gamecenter')}>
                  <Trophy size={15} /> Erfolge
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {screen === 'levels' && (
          <motion.div key="levels" className={overlay} initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="mb-4 text-[22px] font-bold">Level wählen</div>
            <div className="grid w-full max-w-[640px] grid-cols-2 gap-2 sm:grid-cols-3">
              {LEVELS.map((lv, i) => {
                const n = i + 1;
                const locked = n > game.unlockedLevel;
                const rec = game.levels[n];
                return (
                  <button
                    key={n}
                    disabled={locked}
                    onClick={() => startLevel(n)}
                    className="relative overflow-hidden rounded-xl p-3 text-left ring-1 ring-white/15 transition hover:scale-[1.02] disabled:opacity-45"
                    style={{ background: `linear-gradient(160deg, ${lv.theme.sky[1]}, ${lv.theme.sky[0]})` }}
                  >
                    <div className="text-[11px] font-bold" style={{ color: lv.theme.accent }}>LEVEL {n}</div>
                    <div className="text-[14px] font-bold">{lv.name}</div>
                    <div className="mt-1 flex gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star key={s} size={13} className={rec && rec.stars >= s ? 'text-[#ffd166]' : 'text-white/25'} fill={rec && rec.stars >= s ? 'currentColor' : 'none'} />
                      ))}
                    </div>
                    {rec && <div className="mt-1 text-[11px] text-white/70">Best: {rec.best}</div>}
                    {locked && <Lock size={16} className="absolute right-3 top-3" />}
                  </button>
                );
              })}
            </div>
            <button className={`${glassBtn} mt-4`} onClick={() => setScreen('menu')}>
              <ChevronLeft size={15} /> Zurück
            </button>
          </motion.div>
        )}

        {screen === 'help' && (
          <motion.div key="help" className={overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mb-4 text-[22px] font-bold">Steuerung</div>
            <div className="grid max-w-[420px] grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[13px]">
              <b>← → / A D</b><span className="text-white/75">Laufen</span>
              <b>Leertaste / ↑ / W</b><span className="text-white/75">Springen (länger halten = höher)</span>
              <b>P / Esc</b><span className="text-white/75">Pause</span>
              <b>Touch</b><span className="text-white/75">Virtuelle Tasten unten links/rechts</span>
            </div>
            <div className="mt-4 max-w-[420px] text-center text-[12px] text-white/60">
              Sammle Münzen 🪙, springe auf Bugs 🐞, meide Stacheln und erreiche das Portal. Checkpoints 🚩 speichern deinen Fortschritt. Erfolge schalten Hintergründe und Dock-Themes in Aurora OS frei!
            </div>
            <button className={`${glassBtn} mt-5`} onClick={() => setScreen('menu')}>
              <ChevronLeft size={15} /> Zurück
            </button>
          </motion.div>
        )}

        {screen === 'paused' && (
          <motion.div key="paused" className={overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mb-1 text-[26px] font-bold">Pause</div>
            <div className="mb-5 text-[12px] text-white/60">Spielstand gespeichert · {LEVELS[level - 1].name}</div>
            <div className="flex w-[220px] flex-col gap-2">
              <button className={primaryBtn} onClick={resume}>
                <Play size={15} fill="currentColor" /> Weiter
              </button>
              <button className={glassBtn} onClick={() => startLevel(level)}>
                <RotateCcw size={15} /> Level neu starten
              </button>
              <button
                className={glassBtn}
                onClick={() => {
                  saveRun();
                  engineRef.current?.destroy();
                  engineRef.current = null;
                  setScreen('menu');
                }}
              >
                <Home size={15} /> Hauptmenü
              </button>
            </div>
          </motion.div>
        )}

        {screen === 'gameover' && (
          <motion.div key="over" className={overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="text-[40px]">💥</div>
            <div className="mb-1 text-[26px] font-bold">Game Over</div>
            <div className="mb-5 text-[13px] text-white/65">Keine Leben mehr in „{LEVELS[level - 1].name}“</div>
            <div className="flex w-[240px] flex-col gap-2">
              <button
                className={primaryBtn}
                onClick={() => {
                  engineRef.current?.continueAfterGameOver();
                  engineRef.current?.setPaused(false);
                  setScreen('playing');
                }}
              >
                <Play size={15} fill="currentColor" /> Ab Checkpoint weiter
              </button>
              <button className={glassBtn} onClick={() => startLevel(level)}>
                <RotateCcw size={15} /> Level neu starten
              </button>
              <button className={glassBtn} onClick={() => (useGame.getState().saveRun(null), engineRef.current?.destroy(), (engineRef.current = null), setScreen('menu'))}>
                <Home size={15} /> Hauptmenü
              </button>
            </div>
          </motion.div>
        )}

        {screen === 'complete' && complete && (
          <motion.div key="complete" className={overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="text-[12px] font-bold tracking-widest text-[#5cf2ff]">LEVEL {complete.level} ABGESCHLOSSEN</div>
            <div className="mb-3 text-[26px] font-bold">{LEVELS[complete.level - 1].name}</div>
            <div className="mb-3 flex gap-2">
              {[1, 2, 3].map((s, i) => (
                <motion.div key={s} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.2 + i * 0.2, type: 'spring', stiffness: 400, damping: 12 }}>
                  <Star size={42} className={complete.stars >= s ? 'text-[#ffd166] drop-shadow-[0_0_12px_rgba(255,209,102,.7)]' : 'text-white/20'} fill={complete.stars >= s ? 'currentColor' : 'none'} />
                </motion.div>
              ))}
            </div>
            <div className="mb-1 text-[34px] font-black tabular-nums">{complete.score}</div>
            {complete.newBest && <div className="mb-1 rounded-full bg-[#ffd166] px-3 py-0.5 text-[11px] font-bold text-black">NEUER BESTWERT</div>}
            <div className="mb-5 flex gap-4 text-[12px] text-white/75">
              <span>🪙 {complete.coins}/{complete.totalCoins}</span>
              <span>⏱ {complete.time.toFixed(1)} s</span>
            </div>
            <div className="flex w-[240px] flex-col gap-2">
              {complete.level < LEVELS.length ? (
                <button className={primaryBtn} onClick={() => startLevel(complete.level + 1)}>
                  Nächstes Level <ChevronRight size={15} />
                </button>
              ) : (
                <div className="mb-1 text-center text-[13px] font-semibold text-[#ffd166]">🎉 Alle Level geschafft!</div>
              )}
              <button className={glassBtn} onClick={() => startLevel(complete.level)}>
                <RotateCcw size={15} /> Nochmal
              </button>
              <button className={glassBtn} onClick={() => (engineRef.current?.destroy(), (engineRef.current = null), setScreen('menu'))}>
                <Home size={15} /> Hauptmenü
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RobotArt() {
  return (
    <svg width="110" height="120" viewBox="0 0 100 110">
      <ellipse cx="50" cy="104" rx="26" ry="4" fill="#000" opacity=".35" />
      <line x1="50" y1="10" x2="50" y2="24" stroke="#c9d3e6" strokeWidth="4" />
      <circle cx="50" cy="9" r="7" fill="#ff5fa2" />
      <rect x="22" y="24" width="56" height="40" rx="12" fill="#e6ecf7" />
      <rect x="30" y="34" width="40" height="18" rx="7" fill="#0b1033" />
      <rect x="37" y="38" width="8" height="10" rx="2" fill="#5cf2ff" />
      <rect x="55" y="38" width="8" height="10" rx="2" fill="#5cf2ff" />
      <rect x="28" y="64" width="44" height="24" rx="8" fill="#9fb0d1" />
      <rect x="45" y="70" width="10" height="6" rx="2" fill="#5cf2ff" />
      <rect x="31" y="88" width="13" height="12" rx="3" fill="#6a7ca3" />
      <rect x="56" y="88" width="13" height="12" rx="3" fill="#6a7ca3" />
    </svg>
  );
}
