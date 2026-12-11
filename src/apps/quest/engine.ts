import { LEVELS, ROWS, TILE, type LevelDef, type LevelTheme } from './levels';

export interface Input {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface HudState {
  score: number;
  coins: number;
  totalCoins: number;
  lives: number;
  time: number;
  deaths: number;
}

export interface RunState {
  checkpoint: { x: number; y: number } | null;
  score: number;
  collected: string[];
  defeated: string[];
  lives: number;
  time: number;
  deaths: number;
}

export interface GameCallbacks {
  onHud: (h: HudState) => void;
  onCoin: () => void;
  onJump: () => void;
  onEnemy: () => void;
  onDeath: (gameOver: boolean) => void;
  onCheckpoint: (run: RunState) => void;
  onComplete: (r: { score: number; coins: number; totalCoins: number; deaths: number; time: number; lives: number }) => void;
}

const GRAVITY = 2000;
const MAX_FALL = 900;
const RUN_SPEED = 230;
const ACCEL = 2400;
const FRICTION = 2600;
const JUMP_V = 660;
const BOUNCE_V = 1080;
const STOMP_V = 480;
const COYOTE = 0.09;
const JUMP_BUFFER = 0.12;
const STEP = 1 / 120;

interface Enemy {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  alive: boolean;
  squash: number;
}
interface Coin {
  id: string;
  x: number;
  y: number;
  taken: boolean;
}
interface MovingPlatform {
  x: number;
  y: number;
  w: number;
  x0: number;
  x1: number;
  speed: number;
  dir: number;
  dx: number;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

/** Seeded PRNG for deterministic backgrounds. */
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

export class QuestEngine {
  private ctx: CanvasRenderingContext2D;
  private level: LevelDef;
  private theme: LevelTheme;
  private grid: string[][];
  private widthPx: number;
  private heightPx = ROWS * TILE;
  viewW = 640;
  readonly viewH = ROWS * TILE;

  private player = { x: 0, y: 0, w: 22, h: 28, vx: 0, vy: 0, onGround: false, coyote: 0, buffer: 0, facing: 1, invuln: 0, dead: 0, platform: null as MovingPlatform | null, jumpHeld: false, anim: 0 };
  private spawn = { x: 0, y: 0 };
  private checkpoints: { x: number; y: number; active: boolean }[] = [];
  private goal = { x: 0, y: 0 };
  private enemies: Enemy[] = [];
  private coins: Coin[] = [];
  private movers: MovingPlatform[] = [];
  private particles: Particle[] = [];
  private skyline: { x: number; w: number; h: number; windows: number[] }[] = [];
  private stars: { x: number; y: number; r: number }[] = [];

  private camX = 0;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private t = 0;
  private paused = true;
  private finished = false;
  private lastHud = '';

  input: Input = { left: false, right: false, jump: false };
  run: RunState;

  constructor(
    private canvas: HTMLCanvasElement,
    public levelIndex: number,
    private cb: GameCallbacks,
    resume?: RunState,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.level = LEVELS[levelIndex];
    this.theme = this.level.theme;
    this.grid = this.level.map.map((r) => r.split(''));
    this.widthPx = this.grid[0].length * TILE;
    this.run = resume ?? { checkpoint: null, score: 0, collected: [], defeated: [], lives: 3, time: 0, deaths: 0 };
    this.parse();
    this.generateBackground();
    this.respawn(false);
  }

  /* ---------------- setup ---------------- */
  private parse() {
    this.grid.forEach((row, y) =>
      row.forEach((c, x) => {
        const px = x * TILE;
        const py = y * TILE;
        if (c === 'P') this.spawn = { x: px + 5, y: py + TILE - 28 };
        else if (c === 'C') this.coins.push({ id: `c${x}_${y}`, x: px + TILE / 2, y: py + TILE / 2, taken: this.run.collected.includes(`c${x}_${y}`) });
        else if (c === 'E') {
          const id = `e${x}_${y}`;
          this.enemies.push({ id, x: px + 4, y: py + TILE - 20, w: 24, h: 20, vx: -55, alive: !this.run.defeated.includes(id), squash: 0 });
        } else if (c === 'K') this.checkpoints.push({ x: px, y: py, active: false });
        else if (c === 'G') this.goal = { x: px, y: py };
        if ('PCEKG'.includes(c)) row[x] = '.';
      }),
    );
    this.movers = this.level.movers.map((m) => ({
      x: m.x * TILE,
      y: m.y * TILE,
      w: m.w * TILE,
      x0: m.x * TILE,
      x1: (m.x + m.range) * TILE,
      speed: m.speed,
      dir: 1,
      dx: 0,
    }));
    if (this.run.checkpoint) this.checkpoints.forEach((c) => (c.active = c.x <= this.run.checkpoint!.x));
  }

  private generateBackground() {
    const r = rng(this.levelIndex * 997 + 13);
    let x = 0;
    while (x < this.widthPx * 0.5 + 1200) {
      const w = 40 + r() * 70;
      const h = 60 + r() * 170;
      this.skyline.push({ x, w, h, windows: Array.from({ length: 24 }, () => (r() > 0.6 ? 1 : 0)) });
      x += w + 6 + r() * 20;
    }
    this.stars = Array.from({ length: 80 }, () => ({ x: r() * 2000, y: r() * 200, r: r() * 1.4 + 0.3 }));
  }

  /* ---------------- lifecycle ---------------- */
  start() {
    this.paused = false;
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (!this.paused) {
        this.acc += dt;
        while (this.acc >= STEP) {
          this.update(STEP);
          this.acc -= STEP;
        }
      }
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  setPaused(p: boolean) {
    this.paused = p;
    this.last = performance.now();
    if (p) this.input = { left: false, right: false, jump: false };
  }
  isPaused() {
    return this.paused;
  }
  destroy() {
    cancelAnimationFrame(this.raf);
  }
  resize(viewW: number) {
    this.viewW = Math.round(Math.max(420, Math.min(1000, viewW)));
    this.canvas.width = this.viewW * (window.devicePixelRatio > 1 ? 2 : 1);
    this.canvas.height = this.viewH * (window.devicePixelRatio > 1 ? 2 : 1);
    this.render();
  }

  /* ---------------- helpers ---------------- */
  private tileAt(px: number, py: number) {
    const x = Math.floor(px / TILE);
    const y = Math.floor(py / TILE);
    if (x < 0 || x >= this.grid[0].length) return '#';
    if (y < 0 || y >= ROWS) return '.';
    return this.grid[y][x];
  }
  private solid(c: string) {
    return c === '#' || c === 'B';
  }

  private respawn(countDeath: boolean) {
    const cp = this.run.checkpoint;
    const p = this.player;
    p.x = cp ? cp.x + 5 : this.spawn.x;
    p.y = cp ? cp.y + TILE - p.h : this.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.dead = 0;
    p.invuln = countDeath ? 1.4 : 0;
    p.platform = null;
    this.camX = Math.max(0, Math.min(this.widthPx - this.viewW, p.x - this.viewW * 0.35));
  }

  private burst(x: number, y: number, color: string, n = 12, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: 0, max: 0.5 + Math.random() * 0.4, color, size: 2 + Math.random() * 3 });
    }
  }

  private die() {
    const p = this.player;
    if (p.dead || p.invuln > 0 || this.finished) return;
    p.dead = 0.001;
    this.run.lives -= 1;
    this.run.deaths += 1;
    this.burst(p.x + p.w / 2, p.y + p.h / 2, this.theme.accent, 26, 320);
    const over = this.run.lives <= 0;
    this.cb.onDeath(over);
  }

  /** Restores lives after a game over and restarts from the last checkpoint. */
  continueAfterGameOver() {
    this.run.lives = 3;
    this.respawn(true);
  }

  /* ---------------- update ---------------- */
  private update(dt: number) {
    this.t += dt;
    const p = this.player;

    // moving platforms
    for (const m of this.movers) {
      const prev = m.x;
      m.x += m.dir * m.speed * dt;
      if (m.x > m.x1) (m.x = m.x1), (m.dir = -1);
      if (m.x < m.x0) (m.x = m.x0), (m.dir = 1);
      m.dx = m.x - prev;
    }

    // particles
    this.particles = this.particles.filter((pt) => {
      pt.life += dt;
      pt.vy += 900 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      return pt.life < pt.max;
    });

    if (this.finished) return;

    if (p.dead) {
      p.dead += dt;
      if (p.dead > 0.9 && this.run.lives > 0) this.respawn(true);
      return;
    }

    this.run.time += dt;
    if (p.invuln > 0) p.invuln -= dt;

    // horizontal input
    const dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (dir) {
      p.vx += dir * ACCEL * dt;
      p.vx = Math.max(-RUN_SPEED, Math.min(RUN_SPEED, p.vx));
      p.facing = dir;
    } else {
      const f = FRICTION * dt;
      p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
    }

    // jump: buffer + coyote time + variable height
    if (this.input.jump && !p.jumpHeld) p.buffer = JUMP_BUFFER;
    p.jumpHeld = this.input.jump;
    p.buffer -= dt;
    p.coyote = p.onGround ? COYOTE : p.coyote - dt;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -JUMP_V;
      p.buffer = 0;
      p.coyote = 0;
      p.onGround = false;
      p.platform = null;
      this.cb.onJump();
      this.burst(p.x + p.w / 2, p.y + p.h, 'rgba(255,255,255,.7)', 6, 90);
    }
    if (!this.input.jump && p.vy < -260) p.vy += GRAVITY * 1.6 * dt; // short hop when released early

    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);

    // ride moving platform
    if (p.platform) p.x += p.platform.dx;

    // move X with tile collision
    p.x += p.vx * dt;
    if (p.vx > 0 || (p.platform && p.platform.dx > 0)) {
      const right = p.x + p.w;
      if (this.solid(this.tileAt(right, p.y + 2)) || this.solid(this.tileAt(right, p.y + p.h - 2))) {
        p.x = Math.floor(right / TILE) * TILE - p.w - 0.01;
        p.vx = 0;
      }
    }
    if (p.vx < 0 || (p.platform && p.platform.dx < 0)) {
      if (this.solid(this.tileAt(p.x, p.y + 2)) || this.solid(this.tileAt(p.x, p.y + p.h - 2))) {
        p.x = Math.floor(p.x / TILE + 1) * TILE + 0.01;
        p.vx = 0;
      }
    }
    p.x = Math.max(0, Math.min(this.widthPx - p.w, p.x));

    // move Y
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    const wasGround = p.onGround;
    p.onGround = false;
    p.platform = null;
    if (p.vy >= 0) {
      const bottom = p.y + p.h;
      for (const sx of [p.x + 3, p.x + p.w - 3]) {
        const c = this.tileAt(sx, bottom);
        const tileTop = Math.floor(bottom / TILE) * TILE;
        const oneWay = c === '=' && prevBottom <= tileTop + 1;
        if (this.solid(c) || oneWay) {
          p.y = tileTop - p.h;
          if (c === 'B') {
            p.vy = -BOUNCE_V;
            this.burst(p.x + p.w / 2, p.y + p.h, '#ffd166', 10, 200);
            this.cb.onJump();
          } else {
            if (!wasGround && p.vy > 500) this.burst(p.x + p.w / 2, p.y + p.h, 'rgba(255,255,255,.5)', 5, 70);
            p.vy = 0;
            p.onGround = true;
          }
          break;
        }
      }
      // moving platforms (one-way from above)
      if (!p.onGround)
        for (const m of this.movers) {
          if (p.x + p.w > m.x + 2 && p.x < m.x + m.w - 2 && prevBottom <= m.y + 2 && p.y + p.h >= m.y) {
            p.y = m.y - p.h;
            p.vy = 0;
            p.onGround = true;
            p.platform = m;
            break;
          }
        }
    } else {
      for (const sx of [p.x + 3, p.x + p.w - 3]) {
        if (this.solid(this.tileAt(sx, p.y))) {
          p.y = Math.floor(p.y / TILE + 1) * TILE;
          p.vy = 0;
          break;
        }
      }
    }
    p.anim += Math.abs(p.vx) * dt * 0.05;

    // hazards
    const hx0 = p.x + 4;
    const hx1 = p.x + p.w - 4;
    for (const sx of [hx0, hx1]) {
      const c = this.tileAt(sx, p.y + p.h - 4);
      if (c === '^') {
        const ty = Math.floor((p.y + p.h - 4) / TILE) * TILE;
        if (p.y + p.h > ty + TILE * 0.45) this.die();
      }
    }
    if (p.y > this.heightPx + 40) {
      p.invuln = 0;
      this.die();
      return;
    }

    // enemies
    for (const e of this.enemies) {
      if (!e.alive) {
        e.squash += dt;
        continue;
      }
      e.x += e.vx * dt;
      const ahead = e.vx > 0 ? e.x + e.w + 1 : e.x - 1;
      const wall = this.solid(this.tileAt(ahead, e.y + e.h / 2)) || this.tileAt(ahead, e.y + e.h / 2) === '^';
      const noFloor = !this.solid(this.tileAt(ahead, e.y + e.h + 4)) && this.tileAt(ahead, e.y + e.h + 4) !== '=';
      if (wall || noFloor) e.vx *= -1;
      // player collision
      if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) {
        if (p.vy > 0 && prevBottom <= e.y + 10) {
          e.alive = false;
          this.run.defeated.push(e.id);
          this.run.score += 50;
          p.vy = -STOMP_V;
          this.burst(e.x + e.w / 2, e.y + e.h / 2, '#ff5f7a', 14, 220);
          this.cb.onEnemy();
        } else this.die();
      }
    }

    // coins
    for (const c of this.coins) {
      if (c.taken) continue;
      if (Math.abs(p.x + p.w / 2 - c.x) < 20 && Math.abs(p.y + p.h / 2 - c.y) < 24) {
        c.taken = true;
        this.run.collected.push(c.id);
        this.run.score += 10;
        this.burst(c.x, c.y, '#ffd166', 8, 140);
        this.cb.onCoin();
      }
    }

    // checkpoints
    for (const k of this.checkpoints) {
      if (!k.active && p.x + p.w > k.x + 8 && Math.abs(p.y - k.y) < TILE * 3) {
        k.active = true;
        this.run.checkpoint = { x: k.x, y: k.y };
        this.burst(k.x + 16, k.y, this.theme.accent, 16, 180);
        this.cb.onCheckpoint({ ...this.run, collected: [...this.run.collected], defeated: [...this.run.defeated] });
      }
    }

    // goal
    if (p.x + p.w > this.goal.x + 6 && p.x < this.goal.x + TILE - 6 && p.y + p.h > this.goal.y - TILE) {
      this.finished = true;
      const timeBonus = Math.max(0, Math.round((this.level.par * 1.6 - this.run.time) * 5));
      const score = this.run.score + timeBonus + this.run.lives * 100;
      this.burst(this.goal.x + 16, this.goal.y, this.theme.accent, 40, 360);
      this.cb.onComplete({
        score,
        coins: this.coins.filter((c) => c.taken).length,
        totalCoins: this.coins.length,
        deaths: this.run.deaths,
        time: this.run.time,
        lives: this.run.lives,
      });
    }

    // camera
    const target = Math.max(0, Math.min(this.widthPx - this.viewW, p.x + p.w / 2 - this.viewW * 0.4 + p.facing * 30));
    this.camX += (target - this.camX) * Math.min(1, dt * 6);

    const hud: HudState = {
      score: this.run.score,
      coins: this.coins.filter((c) => c.taken).length,
      totalCoins: this.coins.length,
      lives: this.run.lives,
      time: Math.floor(this.run.time),
      deaths: this.run.deaths,
    };
    const key = JSON.stringify(hud);
    if (key !== this.lastHud) {
      this.lastHud = key;
      this.cb.onHud(hud);
    }
  }

  /* ---------------- render ---------------- */
  private render() {
    const ctx = this.ctx;
    const scale = this.canvas.width / this.viewW;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const W = this.viewW;
    const H = this.viewH;
    const th = this.theme;

    // sky
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(0.6, th.sky[1]);
    g.addColorStop(1, th.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // stars (very slow parallax)
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (const s of this.stars) {
      const x = (((s.x - this.camX * 0.05) % 2000) + 2000) % 2000;
      if (x < W) {
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(this.t * 2 + s.x);
        ctx.fillRect(x, s.y, s.r, s.r);
      }
    }
    ctx.globalAlpha = 1;

    // grid horizon
    ctx.strokeStyle = th.accent + '22';
    ctx.lineWidth = 1;
    const gx = -(this.camX * 0.2) % 40;
    for (let x = gx; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, H * 0.55);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // skyline parallax
    for (const b of this.skyline) {
      const x = b.x - this.camX * 0.4;
      if (x + b.w < 0 || x > W) continue;
      const y = H - TILE - b.h;
      ctx.fillStyle = th.far;
      ctx.fillRect(x, y, b.w, b.h + TILE);
      ctx.fillStyle = th.accent + '55';
      for (let i = 0; i < b.windows.length; i++) {
        if (!b.windows[i]) continue;
        const wx = x + 6 + (i % 4) * ((b.w - 12) / 4);
        const wy = y + 8 + Math.floor(i / 4) * 16;
        if (wy < H - TILE) ctx.fillRect(wx, wy, 5, 7);
      }
    }

    ctx.save();
    ctx.translate(-Math.round(this.camX), 0);

    // tiles
    const x0 = Math.max(0, Math.floor(this.camX / TILE) - 1);
    const x1 = Math.min(this.grid[0].length - 1, Math.ceil((this.camX + W) / TILE) + 1);
    for (let y = 0; y < ROWS; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = this.grid[y][x];
        const px = x * TILE;
        const py = y * TILE;
        if (c === '#') {
          ctx.fillStyle = th.tile;
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = th.tileDark;
          ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
          // circuit detail
          ctx.strokeStyle = th.accent + '30';
          ctx.beginPath();
          ctx.moveTo(px + 8, py + 16);
          ctx.lineTo(px + 16, py + 16);
          ctx.lineTo(px + 16, py + 24);
          ctx.stroke();
          if (y > 0 && this.grid[y - 1][x] !== '#') {
            ctx.fillStyle = th.accent;
            ctx.fillRect(px, py, TILE, 3);
            ctx.fillStyle = th.accent + '44';
            ctx.fillRect(px, py + 3, TILE, 2);
          }
        } else if (c === '=') {
          ctx.fillStyle = th.accent;
          ctx.fillRect(px, py, TILE, 4);
          ctx.fillStyle = th.tile;
          ctx.fillRect(px + 2, py + 4, TILE - 4, 6);
        } else if (c === '^') {
          ctx.fillStyle = '#ff4d6d';
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(px + i * 11 + 1, py + TILE);
            ctx.lineTo(px + i * 11 + 5.5, py + TILE - 16);
            ctx.lineTo(px + i * 11 + 10, py + TILE);
            ctx.fill();
          }
          ctx.fillStyle = '#ffffff55';
          for (let i = 0; i < 3; i++) ctx.fillRect(px + i * 11 + 5, py + TILE - 13, 1, 8);
        } else if (c === 'B') {
          const squash = Math.sin(this.t * 6) * 1.5;
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(px + 3, py + 18 + squash, TILE - 6, 6);
          ctx.strokeStyle = '#ffb000';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px + 8, py + 24 + squash);
          ctx.lineTo(px + 24, py + 28);
          ctx.lineTo(px + 8, py + 32);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.fillStyle = th.tile;
          ctx.fillRect(px, py + 30, TILE, 2);
        }
      }
    }

    // moving platforms
    for (const m of this.movers) {
      ctx.fillStyle = th.accent;
      ctx.fillRect(m.x, m.y, m.w, 5);
      ctx.fillStyle = th.tile;
      ctx.fillRect(m.x + 3, m.y + 5, m.w - 6, 10);
      ctx.fillStyle = th.accent + '88';
      for (let i = 0; i < m.w / TILE; i++) ctx.fillRect(m.x + i * TILE + 14, m.y + 8, 4, 4);
    }

    // checkpoints
    for (const k of this.checkpoints) {
      ctx.fillStyle = '#c9d3e6';
      ctx.fillRect(k.x + 14, k.y - 22, 3, TILE + 22);
      ctx.fillStyle = k.active ? th.accent : '#6b7280';
      const wave = Math.sin(this.t * 6) * 2;
      ctx.beginPath();
      ctx.moveTo(k.x + 17, k.y - 22);
      ctx.lineTo(k.x + 35, k.y - 16 + wave);
      ctx.lineTo(k.x + 17, k.y - 9);
      ctx.fill();
    }

    // goal portal
    {
      const gx2 = this.goal.x + TILE / 2;
      const gy = this.goal.y + TILE / 2 - 10;
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = th.accent;
        ctx.globalAlpha = 0.9 - i * 0.25;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(gx2, gy, 16 + i * 5 + Math.sin(this.t * 4 + i) * 2, 26 + i * 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = th.accent;
      ctx.beginPath();
      ctx.ellipse(gx2, gy, 14, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
    }

    // coins
    for (const c of this.coins) {
      if (c.taken) continue;
      const w = Math.abs(Math.cos(this.t * 3 + c.x * 0.05)) * 9 + 1.5;
      const bob = Math.sin(this.t * 3 + c.x) * 2;
      ctx.fillStyle = '#ffb000';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + bob, w, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + bob, Math.max(0.5, w - 2.5), 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8';
      ctx.fillRect(c.x - w * 0.4, c.y + bob - 5, Math.max(1, w * 0.25), 6);
    }

    // enemies (bugs)
    for (const e of this.enemies) {
      if (!e.alive) {
        if (e.squash < 0.4) {
          ctx.globalAlpha = 1 - e.squash / 0.4;
          ctx.fillStyle = '#ff5f7a';
          ctx.fillRect(e.x, e.y + e.h - 6, e.w, 6);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      const leg = Math.sin(this.t * 18 + e.x) * 2;
      ctx.strokeStyle = '#2b0a14';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(e.x + 6 + i * 6, e.y + 12);
        ctx.lineTo(e.x + 4 + i * 6 + (i % 2 ? leg : -leg), e.y + e.h);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.fillStyle = '#ff5f7a';
      ctx.beginPath();
      ctx.ellipse(e.x + e.w / 2, e.y + 9, e.w / 2, 9, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(e.x, e.y + 8, e.w, 6);
      ctx.fillStyle = '#c2184b';
      ctx.fillRect(e.x + e.w / 2 - 1, e.y + 1, 2, 12);
      const ex = e.vx > 0 ? e.x + e.w - 7 : e.x + 3;
      ctx.fillStyle = '#fff';
      ctx.fillRect(ex, e.y + 5, 4, 4);
      ctx.fillStyle = '#000';
      ctx.fillRect(ex + (e.vx > 0 ? 2 : 0), e.y + 6, 2, 2);
    }

    // player robot
    const p = this.player;
    if (!p.dead && !(p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0)) this.drawRobot(p.x, p.y, p.facing, p.onGround, p.vx, p.anim);

    // particles
    for (const pt of this.particles) {
      ctx.globalAlpha = 1 - pt.life / pt.max;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawRobot(x: number, y: number, facing: number, ground: boolean, vx: number, anim: number) {
    const ctx = this.ctx;
    const th = this.theme;
    const bob = ground && Math.abs(vx) > 10 ? Math.abs(Math.sin(anim * 3)) * 2 : 0;
    const by = y - bob;
    // antenna
    ctx.fillStyle = '#c9d3e6';
    ctx.fillRect(x + 10, by - 6, 2, 7);
    ctx.fillStyle = '#ff5fa2';
    ctx.beginPath();
    ctx.arc(x + 11, by - 7, 3 + Math.sin(this.t * 6) * 0.6, 0, Math.PI * 2);
    ctx.fill();
    // head
    ctx.fillStyle = '#e6ecf7';
    roundRect(ctx, x, by, 22, 16, 5);
    ctx.fill();
    // visor
    ctx.fillStyle = '#0b1033';
    roundRect(ctx, x + 3, by + 4, 16, 8, 3);
    ctx.fill();
    const blink = Math.sin(this.t * 1.3) > 0.97;
    ctx.fillStyle = th.accent;
    const eo = facing > 0 ? 2 : -2;
    if (!blink) {
      ctx.fillRect(x + 6 + eo, by + 6, 3, 4);
      ctx.fillRect(x + 13 + eo, by + 6, 3, 4);
    } else {
      ctx.fillRect(x + 6 + eo, by + 8, 3, 1);
      ctx.fillRect(x + 13 + eo, by + 8, 3, 1);
    }
    // body
    ctx.fillStyle = '#9fb0d1';
    roundRect(ctx, x + 2, by + 16, 18, 8, 3);
    ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.fillRect(x + 9, by + 18, 4, 3);
    // legs
    ctx.fillStyle = '#6a7ca3';
    const step = ground ? Math.sin(anim * 3) * 3 : 2;
    ctx.fillRect(x + 4 + step, y + 24, 5, 4);
    ctx.fillRect(x + 13 - step, y + 24, 5, 4);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
