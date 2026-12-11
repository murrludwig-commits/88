/**
 * Level definitions for Desktop Quest, built with a tiny builder API so layouts stay precise.
 * Grid: 12 rows (0 = top, 11 = floor row). Player can jump ~3 tiles high and ~4 tiles wide.
 *
 * Tile legend:
 *   #  solid block        =  one-way platform     B  bounce pad
 *   ^  spikes             C  coin                 K  checkpoint
 *   G  goal portal        E  enemy (bug)          P  player start
 */
export const ROWS = 12;
export const TILE = 32;

export interface Mover {
  x: number; // tile
  y: number; // tile
  w: number; // tiles
  range: number; // tiles to travel horizontally
  speed: number; // px/s
}

export interface LevelTheme {
  sky: [string, string, string];
  tile: string;
  tileDark: string;
  accent: string;
  far: string;
}

export interface LevelDef {
  name: string;
  description: string;
  par: number; // seconds for the "Turbo-Takt" achievement
  map: string[];
  movers: Mover[];
  theme: LevelTheme;
}

class Builder {
  g: string[][];
  movers: Mover[] = [];
  w: number;
  constructor(w: number) {
    this.w = w;
    this.g = Array.from({ length: ROWS }, () => Array.from({ length: w }, () => '.'));
  }
  set(x: number, y: number, c: string) {
    if (x >= 0 && x < this.w && y >= 0 && y < ROWS) this.g[y][x] = c;
    return this;
  }
  ground(x0: number, x1: number, top = 11) {
    for (let x = x0; x <= x1; x++) for (let y = top; y < ROWS; y++) this.set(x, y, '#');
    return this;
  }
  gap(x0: number, x1: number) {
    for (let x = x0; x <= x1; x++) for (let y = 0; y < ROWS; y++) if (this.g[y][x] === '#') this.set(x, y, '.');
    return this;
  }
  block(x: number, y: number, w: number, h: number) {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this.set(x + i, y + j, '#');
    return this;
  }
  ceiling(x0: number, x1: number, h: number) {
    for (let x = x0; x <= x1; x++) for (let y = 0; y < h; y++) this.set(x, y, '#');
    return this;
  }
  plat(x: number, y: number, len: number) {
    for (let i = 0; i < len; i++) this.set(x + i, y, '=');
    return this;
  }
  coins(x: number, y: number, n: number, step = 1) {
    for (let i = 0; i < n; i++) this.set(x + i * step, y, 'C');
    return this;
  }
  arc(x: number, y: number, n: number) {
    // a little arc of coins (follows a jump)
    for (let i = 0; i < n; i++) this.set(x + i, y - Math.round(Math.sin((i / (n - 1)) * Math.PI)), 'C');
    return this;
  }
  spikes(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) this.set(x + i, y, '^');
    return this;
  }
  enemy(x: number, y = 10) {
    return this.set(x, y, 'E');
  }
  bounce(x: number, y = 10) {
    return this.set(x, y, 'B');
  }
  checkpoint(x: number, y = 10) {
    return this.set(x, y, 'K');
  }
  goal(x: number, y = 10) {
    return this.set(x, y, 'G');
  }
  player(x: number, y = 10) {
    return this.set(x, y, 'P');
  }
  mover(x: number, y: number, range: number, w = 3, speed = 70) {
    this.movers.push({ x, y, w, range, speed });
    return this;
  }
  done() {
    return { map: this.g.map((r) => r.join('')), movers: this.movers };
  }
}

/* ---------- Level 1: Boot-Sektor (tutorial) ---------- */
const l1 = new Builder(92)
  .ground(0, 91)
  .player(2)
  .coins(6, 10, 3, 2)
  .plat(13, 8, 5)
  .coins(13, 7, 5)
  .enemy(21)
  .block(25, 10, 2, 1)
  .coins(25, 9, 2)
  .gap(30, 32)
  .arc(29, 8, 5)
  .spikes(37, 10, 2)
  .plat(41, 8, 4)
  .coins(41, 7, 4)
  .checkpoint(47)
  .enemy(53)
  .block(58, 9, 3, 2)
  .coins(58, 8, 3)
  .gap(62, 64)
  .plat(63, 7, 4)
  .coins(63, 6, 4)
  .spikes(72, 10, 3)
  .coins(72, 8, 3)
  .enemy(79)
  .coins(82, 10, 3)
  .goal(88)
  .done();

/* ---------- Level 2: Datenstrom (moving platforms) ---------- */
const l2 = new Builder(118)
  .ground(0, 117)
  .player(2)
  .coins(5, 10, 4)
  .gap(12, 17)
  .mover(12, 9, 3)
  .coins(13, 7, 4)
  .enemy(22)
  .plat(25, 8, 3)
  .plat(30, 6, 3)
  .coins(30, 5, 3)
  .block(35, 9, 2, 2)
  .enemy(40)
  .checkpoint(44)
  .gap(48, 55)
  .mover(48, 8, 5, 3, 90)
  .coins(49, 6, 6)
  .spikes(59, 10, 2)
  .plat(58, 7, 4)
  .coins(58, 6, 4)
  .enemy(65)
  .enemy(70)
  .block(74, 8, 2, 3)
  .coins(74, 7, 2)
  .checkpoint(80)
  .gap(83, 90)
  .mover(83, 9, 2, 3, 60)
  .mover(88, 7, 2, 2, 80)
  .coins(84, 7, 3)
  .coins(89, 5, 2)
  .plat(95, 8, 3)
  .coins(95, 7, 3)
  .enemy(100)
  .spikes(105, 10, 3)
  .arc(104, 8, 5)
  .goal(113)
  .done();

/* ---------- Level 3: Firewall (spikes & bounce pads) ---------- */
const l3 = new Builder(124)
  .ground(0, 123)
  .player(2)
  .coins(5, 10, 3)
  .spikes(10, 10, 3)
  .arc(9, 8, 5)
  .bounce(17)
  .plat(19, 4, 4)
  .coins(19, 3, 4)
  .block(24, 8, 3, 3)
  .spikes(27, 10, 4)
  .plat(28, 7, 2)
  .enemy(34)
  .spikes(38, 10, 2)
  .enemy(42)
  .checkpoint(46)
  .block(50, 9, 2, 2)
  .block(52, 7, 2, 4)
  .coins(52, 6, 2)
  .spikes(54, 10, 6)
  .plat(56, 7, 3)
  .coins(56, 6, 3)
  .bounce(62)
  .block(64, 5, 3, 6)
  .coins(64, 4, 3)
  .gap(67, 69)
  .enemy(74)
  .checkpoint(78)
  .spikes(82, 10, 3)
  .spikes(87, 10, 3)
  .block(85, 9, 2, 2)
  .coins(85, 8, 2)
  .arc(81, 8, 5)
  .bounce(93)
  .plat(95, 3, 5)
  .coins(95, 2, 5)
  .spikes(96, 10, 6)
  .enemy(106)
  .enemy(111)
  .coins(108, 10, 3)
  .goal(119)
  .done();

/* ---------- Level 4: Cache-Höhlen (low ceilings, many bugs) ---------- */
const l4 = new Builder(128)
  .ground(0, 127)
  .ceiling(0, 127, 2)
  .player(2)
  .coins(5, 10, 5)
  .block(12, 2, 3, 4)
  .enemy(16)
  .enemy(20)
  .plat(23, 8, 4)
  .coins(23, 7, 4)
  .gap(29, 31)
  .block(34, 2, 2, 5)
  .spikes(37, 10, 2)
  .enemy(42)
  .checkpoint(46)
  .gap(50, 56)
  .mover(50, 8, 4, 3, 80)
  .coins(51, 6, 5)
  .block(60, 8, 4, 3)
  .coins(60, 7, 4)
  .enemy(66)
  .enemy(70)
  .block(74, 2, 2, 5)
  .plat(77, 8, 3)
  .coins(77, 7, 3)
  .checkpoint(84)
  .spikes(88, 10, 3)
  .arc(87, 8, 5)
  .enemy(95)
  .gap(99, 101)
  .bounce(104)
  .plat(106, 4, 4)
  .coins(106, 3, 4)
  .enemy(112)
  .enemy(117)
  .coins(114, 10, 3)
  .goal(124)
  .done();

/* ---------- Level 5: Kernel (finale) ---------- */
const l5 = new Builder(150)
  .ground(0, 149)
  .player(2)
  .coins(5, 10, 3)
  .enemy(10)
  .gap(14, 16)
  .arc(13, 8, 5)
  .bounce(21)
  .plat(23, 4, 3)
  .coins(23, 3, 3)
  .block(27, 7, 3, 4)
  .spikes(30, 10, 4)
  .plat(31, 7, 2)
  .enemy(37)
  .enemy(41)
  .checkpoint(45)
  .gap(48, 55)
  .mover(48, 9, 4, 3, 85)
  .coins(49, 7, 5)
  .spikes(58, 10, 2)
  .block(61, 9, 2, 2)
  .block(63, 7, 2, 4)
  .block(65, 5, 2, 6)
  .coins(65, 4, 2)
  .gap(67, 70)
  .enemy(74)
  .enemy(78)
  .checkpoint(82)
  .spikes(85, 10, 5)
  .plat(86, 8, 3)
  .coins(86, 7, 3)
  .gap(93, 100)
  .mover(93, 8, 2, 2, 70)
  .mover(97, 6, 2, 2, 90)
  .coins(94, 6, 2)
  .coins(98, 4, 2)
  .enemy(104)
  .bounce(109)
  .plat(111, 3, 4)
  .coins(111, 2, 4)
  .spikes(110, 10, 6)
  .checkpoint(120)
  .enemy(124)
  .enemy(128)
  .enemy(132)
  .block(136, 9, 2, 2)
  .coins(136, 8, 2)
  .spikes(138, 10, 3)
  .arc(137, 8, 5)
  .goal(146)
  .done();

export const LEVELS: LevelDef[] = [
  {
    name: 'Boot-Sektor',
    description: 'Lerne Laufen, Springen und Bugs zu besiegen.',
    par: 35,
    ...l1,
    theme: { sky: ['#0b1033', '#1c2b6b', '#3b4fb0'], tile: '#2a3f9a', tileDark: '#1a2766', accent: '#5cf2ff', far: '#16205a' },
  },
  {
    name: 'Datenstrom',
    description: 'Fahrende Plattformen über tiefen Datenlücken.',
    par: 50,
    ...l2,
    theme: { sky: ['#021a17', '#043b36', '#0b6b5c'], tile: '#0f6b5a', tileDark: '#08463b', accent: '#50ffc8', far: '#06322c' },
  },
  {
    name: 'Firewall',
    description: 'Stacheln überall – nutze die Sprungfedern.',
    par: 55,
    ...l3,
    theme: { sky: ['#1f0610', '#4a0f22', '#8a2338'], tile: '#7a1f33', tileDark: '#4c1220', accent: '#ff6b8b', far: '#3a0b18' },
  },
  {
    name: 'Cache-Höhlen',
    description: 'Enge Gänge und ganze Bug-Kolonien.',
    par: 60,
    ...l4,
    theme: { sky: ['#140904', '#3a1d12', '#6b3416'], tile: '#7a4421', tileDark: '#4a2812', accent: '#ffb547', far: '#2a140a' },
  },
  {
    name: 'Kernel',
    description: 'Das Finale im Herzen des Systems.',
    par: 80,
    ...l5,
    theme: { sky: ['#12061f', '#2b0f4a', '#5a1f8a'], tile: '#4b2a8a', tileDark: '#2e1856', accent: '#ff4dd2', far: '#1c0b36' },
  },
];
