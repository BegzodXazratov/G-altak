// Retro o'yinlar dvigatellari (DOM yo'q). Har bir o'yin: W×H piksellik LCD, rate — soniyasiga necha qadam,
// tick() — bir qadam, key(k) — tugma bosildi (u/d/l/r/ok), held — bosib turilgan tugmalar, draw(px) — ekranga chizish.

// ---------------- 3×5 raqamlar va belgilar ----------------
const DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
  "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
export class Pix {
  constructor(W, H) { this.W = W; this.H = H; this.b = new Uint8Array(W * H); }
  clear() { this.b.fill(0); this.f = []; }
  cube(x, y, v, w = 1, h = 1) { (this.f || (this.f = [])).push([x, y, v, w, h]); } // kasr koordinatali (silliq) kubik
  set(x, y, v = 1) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.b[y * this.W + x] = v; }
  rect(x, y, w, h, v = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, v); }
  box(x, y, w, h, v = 1) { for (let i = 0; i < w; i++) { this.set(x + i, y, v); this.set(x + i, y + h - 1, v); } for (let j = 0; j < h; j++) { this.set(x, y + j, v); this.set(x + w - 1, y + j, v); } }
  bits(x, y, rows, v = 1) { rows.forEach((r, j) => [...r].forEach((c, i) => c === "1" && this.set(x + i, y + j, v))); }
  num(n, x, y, right = false, v = 1) { // 3×5 raqamlar, oralig'i 1 piksel
    const s = String(Math.max(0, Math.floor(n))), w = s.length * 4 - 1;
    let cx = right ? x - w + 1 : x;
    for (const ch of s) { const d = DIG[+ch]; for (let k = 0; k < 15; k++) if (d[k] === "1") this.set(cx + (k % 3), y + ((k / 3) | 0), v); cx += 4; }
  }
  heart(x, y, v = 6) { this.bits(x, y, ["01010", "11111", "11111", "01110", "00100"], v); }
}

// ---------------- 🐍 ILON ----------------
// Klassik ilon: olma yeb uzayadi, devor yoki o'ziga urilsa — tugaydi. Har 5 ta olmadan keyin vaqtinchalik "bonus" qo'ng'iz chiqadi.
export function snake(R) {
  const COLS = 20, ROWS = 24, W = COLS + 2, H = ROWS + 2, X0 = 1, Y0 = 1;
  const g = { W, H, rate: 7, score: 0, over: false, held: new Set() };
  let body, dir, queue, food, bonus, eaten, dying, grow;
  const free = () => { for (;;) { const p = [R.rnd() * COLS | 0, R.rnd() * ROWS | 0]; if (!body.some(b => b[0] === p[0] && b[1] === p[1]) && !(bonus && (bonus.x === p[0] || bonus.x + 1 === p[0]) && bonus.y === p[1])) return p; } };
  g.init = () => { body = [[6, 12], [5, 12], [4, 12], [3, 12]]; dir = [1, 0]; queue = []; eaten = 0; bonus = null; dying = 0; grow = 0; g.score = 0; g.rate = 7; g.over = false; food = free(); };
  const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  g.key = k => {
    const d = DIRS[k]; if (!d || dying) return;
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (last[0] + d[0] === 0 && last[1] + d[1] === 0) return; // orqaga burilib bo'lmaydi
    if (last[0] === d[0] && last[1] === d[1]) return;
    if (queue.length < 2) queue.push(d);
  };
  g.tick = () => {
    if (dying) { if (--dying === 0) g.over = true; return; }
    if (queue.length) dir = queue.shift();
    const h = [body[0][0] + dir[0], body[0][1] + dir[1]];
    const hitWall = h[0] < 0 || h[1] < 0 || h[0] >= COLS || h[1] >= ROWS;
    const tailMoves = !grow;
    const hitSelf = body.some((b, i) => (i < body.length - 1 || !tailMoves) && b[0] === h[0] && b[1] === h[1]);
    if (hitWall || hitSelf) { dying = 14; R.beep("die"); R.buzz("error"); return; }
    body.unshift(h);
    if (grow) grow--; else body.pop();
    if (h[0] === food[0] && h[1] === food[1]) {
      eaten++; grow += 1; g.score += 1 + Math.floor((g.rate - 7) / 2); g.rate = Math.min(15, 7 + eaten * 0.18);
      R.beep("eat"); R.buzz("light");
      food = free();
      if (eaten % 5 === 0 && !bonus) { const p = free(); bonus = { x: Math.min(p[0], COLS - 2), y: p[1], t: 40 }; R.beep("bonus"); }
    }
    if (bonus) {
      if (h[1] === bonus.y && (h[0] === bonus.x || h[0] === bonus.x + 1)) { g.score += 5 + bonus.t; grow += 2; bonus = null; R.beep("bonus"); R.buzz("ok"); }
      else if (--bonus.t <= 0) bonus = null;
    }
  };
  g.draw = px => {
    px.clear();
    px.box(0, 0, W, H, 7);
    const blink = dying && (dying >> 1) % 2;
    if (!blink) body.forEach(([x, y], i) => px.set(X0 + x, Y0 + y, i === 0 ? 2 : 1));
    px.set(X0 + food[0], Y0 + food[1], 3);
    if (bonus && (bonus.t > 10 || bonus.t % 2)) { px.set(X0 + bonus.x, Y0 + bonus.y, 4); px.set(X0 + bonus.x + 1, Y0 + bonus.y, 4); }
    g.info = bonus ? `🐞 Bonus: ${bonus.t}` : `🍎 ${eaten}`;
  };
  g.hint = "2 4 6 8 yoki barmoqni surib yurgizing. Olmani yeng, devorga va o'zingizga urilmang. Har 5 olmadan keyin bonus qo'ng'iz chiqadi!";
  return g;
}

// ---------------- 🧱 BLOKLAR ----------------
// Tushayotgan bloklardan to'liq qator yig'ing. Qator to'lsa — o'chadi va ball beradi.
const SHAPES = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
export function blocks(R) {
  const COLS = 10, ROWS = 20, W = COLS + 7, H = ROWS + 2, X0 = 1, Y0 = 1;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), repeat: ["l", "r", "d"] };
  const COL = { I: 11, O: 12, T: 13, S: 14, Z: 15, J: 16, L: 17 };
  let grid, cur, next, bag, fall, lines, level, flash, dropT;
  const take = () => { if (!bag.length) { bag = Object.keys(SHAPES); for (let i = bag.length - 1; i > 0; i--) { const j = R.rnd() * (i + 1) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } } return bag.pop(); };
  const cells = p => p.c.map(([x, y]) => [p.x + x, p.y + y]);
  const fits = p => cells(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || !grid[y * COLS + x]));
  function spawn() {
    cur = { k: next, c: SHAPES[next].map(a => [...a]), x: 3, y: -1 }; next = take();
    if (!fits(cur)) { g.over = true; R.beep("die"); R.buzz("error"); }
  }
  g.init = () => { grid = new Uint8Array(COLS * ROWS); bag = []; next = take(); lines = 0; level = 1; flash = null; fall = 0; dropT = 0; g.score = 0; g.over = false; spawn(); };
  function rotate() {
    if (cur.k === "O") return;
    const n = cur.k === "I" ? 4 : 3, rc = cur.c.map(([x, y]) => [n - 1 - y, x]);
    for (const dx of [0, -1, 1, -2, 2]) { const t = { ...cur, c: rc, x: cur.x + dx }; if (fits(t)) { cur = t; R.beep("tap"); return; } }
  }
  function lock() {
    for (const [x, y] of cells(cur)) { if (y < 0) { g.over = true; R.beep("die"); return; } grid[y * COLS + x] = COL[cur.k]; }
    const full = []; for (let y = 0; y < ROWS; y++) { let f = true; for (let x = 0; x < COLS; x++) if (!grid[y * COLS + x]) { f = false; break; } if (f) full.push(y); }
    if (full.length) { flash = { rows: full, t: 18 }; R.beep(full.length >= 4 ? "bonus" : "eat"); R.buzz("ok"); }
    else { R.beep("tap"); spawn(); }
  }
  function clearRows() {
    const rows = flash.rows; flash = null;
    for (const y of rows) { grid.copyWithin(COLS, 0, y * COLS); grid.fill(0, 0, COLS); }
    lines += rows.length; g.score += [0, 10, 30, 50, 80][rows.length] * level; level = 1 + Math.floor(lines / 8);
    spawn();
  }
  g.key = k => {
    if (g.over || flash) return;
    if (k === "l" || k === "r") { const t = { ...cur, x: cur.x + (k === "l" ? -1 : 1) }; if (fits(t)) cur = t; }
    else if (k === "u" || k === "ok") rotate();
    else if (k === "d") { const t = { ...cur, y: cur.y + 1 }; if (fits(t)) { cur = t; g.score += 1; fall = 0; } else lock(); }
  };
  g.tick = () => {
    if (g.over) return;
    if (flash) { if (--flash.t <= 0) clearRows(); return; }
    if (++fall >= Math.max(5, 42 - level * 4)) {
      fall = 0;
      const t = { ...cur, y: cur.y + 1 };
      if (fits(t)) cur = t; else lock();
    }
  };
  g.draw = px => {
    px.clear();
    px.box(0, 0, COLS + 2, H, 7);
    const blink = flash && (flash.t >> 2) % 2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!grid[y * COLS + x] || (blink && flash.rows.includes(y))) continue;
      px.set(X0 + x, Y0 + y, grid[y * COLS + x]);
    }
    if (!flash) {
      // tushadigan joy soyasi (nuqtalar)
      let gh = { ...cur }; while (fits({ ...gh, y: gh.y + 1 })) gh = { ...gh, y: gh.y + 1 };
      for (const [x, y] of cells(gh)) if (y >= 0) px.set(X0 + x, Y0 + y, 9);
      for (const [x, y] of cells(cur)) if (y >= 0) px.set(X0 + x, Y0 + y, COL[cur.k]);
    }
    // keyingi shakl
    SHAPES[next].forEach(([x, y]) => px.set(COLS + 3 + x, 2 + y, COL[next]));
    g.info = `Qator ${lines} · Daraja ${level}`;
  };
  g.hint = "4 / 6 — yonga, 2 yoki 5 — aylantirish, 8 — tezroq tushirish. Barmoq bilan: surib yurgizing, bosib aylantiring.";
  return g;
}

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
// barmoq bilan boshqariladigan o'yinlarda: g.aim (0..1) — barmoq ekranning qayerida
const steer = (g, x, w, W, sp) => {
  if (g.aim != null) return x + cl(g.aim * W - w / 2 - x, -sp, sp);
  return x + (g.held.has("r") ? sp : 0) - (g.held.has("l") ? sp : 0);
};

// ---------------- 🚀 KOSMIK HUJUM ----------------
// Kema pastda, o'q o'zi otiladi. Dushman kemalarini uring, ularning o'qlaridan qoching. 3 ta jon.
export function space(R) {
  const W = 15, H = 24;
  const g = { W, H, rate: 30, score: 0, over: false, held: new Set(), touch: "follow" };
  let x, shots, foes, bombs, stars, lives, t, inv, cool, boom;
  g.init = () => { x = 6; shots = []; foes = []; bombs = []; lives = 3; t = 0; inv = 0; cool = 0; boom = []; g.score = 0; g.over = false;
    stars = Array.from({ length: 22 }, () => ({ x: R.rnd() * W, y: R.rnd() * H, v: .05 + R.rnd() * .12 })); };
  const fire = () => { if (cool > 0) return; shots.push({ x: x + 1, y: H - 4, w: 1, h: 1 }); cool = 7; R.beep("tap"); };
  g.key = k => { if (k === "ok" || k === "u") { cool = Math.min(cool, 2); fire(); } };
  g.tick = () => {
    t++; if (inv) inv--; if (cool) cool--;
    x = cl(steer(g, x, 3, W, .5), 0, W - 3);
    if (t % 8 === 0) fire();
    stars.forEach(s => { s.y += s.v; if (s.y > H) { s.y = 0; s.x = R.rnd() * W; } });
    const every = Math.max(10, 34 - (t / 260 | 0));
    if (t % every === 0) {
      const big = R.rnd() < Math.min(.45, .12 + t / 4000);
      foes.push(big ? { x: R.rnd() * (W - 2) | 0, y: -1, w: 2, h: 1, hp: 2, v: .07 + t / 60000, big: 1, zig: 0 }
        : { x: R.rnd() * (W - 1) | 0, y: -1, w: 1, h: 1, hp: 1, v: .1 + t / 50000, zig: R.rnd() < .3 ? R.rnd() * 6 : 0 });
    }
    shots.forEach(s => s.y -= .75); shots = shots.filter(s => s.y > -1);
    for (const f of foes) {
      f.y += f.v; if (f.zig) f.x = cl(f.x + Math.sin((t + f.zig * 20) / 9) * .08, 0, W - f.w);
      if (f.big && R.rnd() < .012) bombs.push({ x: f.x + .5, y: f.y + 1, w: 1, h: 1 });
      for (const s of shots) if (!s.dead && hit(s, f)) { s.dead = 1; f.hp--; if (f.hp <= 0) { f.dead = 1; g.score += f.big ? 20 : 10; boom.push({ x: f.x, y: f.y, t: 8 }); R.beep("eat"); } }
    }
    shots = shots.filter(s => !s.dead);
    bombs.forEach(b => b.y += .28); bombs = bombs.filter(b => b.y < H);
    const me = { x, y: H - 3, w: 3, h: 2 };
    for (const o of [...foes, ...bombs]) if (!o.dead && hit(o, me) && !inv) { o.dead = 1; lives--; inv = 50; R.beep("die"); R.buzz("error"); boom.push({ x, y: H - 3, t: 10 }); if (lives <= 0) g.over = true; }
    foes = foes.filter(f => !f.dead && f.y < H); bombs = bombs.filter(b => !b.dead);
    boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0);
    g.info = "❤️ " + lives;
  };
  g.draw = px => {
    px.clear();
    stars.forEach(s => px.cube(s.x, s.y, 9, .35, .35));
    shots.forEach(s => px.cube(s.x + .3, s.y, 2, .4, .8));
    bombs.forEach(b => px.cube(b.x + .25, b.y, 5, .5, .5));
    foes.forEach(f => f.big ? (px.cube(f.x, f.y, 4, 1, 1), px.cube(f.x + 1, f.y, 4, 1, 1), px.cube(f.x + .5, f.y + .8, 4, 1, .6)) : px.cube(f.x, f.y, 3));
    boom.forEach(b => { const r = (10 - b.t) * .15; [[-r, 0], [r, 0], [0, -r], [0, r]].forEach(([dx, dy]) => px.cube(b.x + .3 + dx, b.y + .3 + dy, 4, .45, .45)); });
    if (!(inv && (inv >> 2) % 2)) { px.cube(x + 1, H - 3, 1); px.cube(x, H - 2, 1); px.cube(x + 1, H - 2, 1); px.cube(x + 2, H - 2, 1); }
  };
  g.hint = "Barmog'ingizni ekranda yurgizing — kema ortidan boradi, o'q o'zi otiladi. Dushman o'qlaridan qoching!";
  return g;
}

// ---------------- 🏎 POYGA ----------------
// Uch qatorli yo'l. Qarshidan kelayotgan mashinalarni aylanib o'ting. Vaqt o'tgan sari tezlashadi.
export function race(R) {
  const W = 11, H = 22, CAR = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [0, 3], [2, 3]];
  const g = { W, H, rate: 40, score: 0, over: false, held: new Set(), touch: "halves" };
  let lane, px0, cars, off, sp, lives, t, crash, lastLane;
  g.init = () => { lane = 1; px0 = 4; cars = []; off = 0; sp = .16; lives = 3; t = 0; crash = 0; lastLane = -1; g.score = 0; g.over = false; };
  g.key = k => { if (crash) return; if (k === "l" && lane > 0) { lane--; R.beep("tap"); } if (k === "r" && lane < 2) { lane++; R.beep("tap"); } };
  g.tick = () => {
    t++;
    if (crash) { if (--crash === 0) { cars = []; if (lives <= 0) g.over = true; } return; }
    sp = Math.min(.55, .16 + t / 5200);
    off = (off + sp) % 4;
    px0 += cl(1 + lane * 3 - px0, -.45, .45);
    const top = cars.length ? Math.min(...cars.map(c => c.y)) : 99;
    if (top > 5.5) { // bir qator har doim bo'sh qoladi
      let l = R.rnd() * 3 | 0; if (l === lastLane && R.rnd() < .5) l = (l + 1 + (R.rnd() * 2 | 0)) % 3;
      cars.push({ l, y: -4, v: R.rnd() < .5 ? 3 : 4 }); lastLane = l;
      if (R.rnd() < Math.min(.35, t / 9000)) { const l2 = (l + 1 + (R.rnd() * 2 | 0)) % 3; cars.push({ l: l2, y: -4, v: 4 }); }
    }
    for (const c of cars) { c.y += sp; if (!c.passed && c.y > H - 5 + 4) { c.passed = 1; g.score++; } }
    cars = cars.filter(c => c.y < H + 1);
    const me = { x: px0, y: H - 5, w: 3, h: 4 };
    for (const c of cars) if (hit({ x: 1 + c.l * 3, y: c.y, w: 3, h: 4 }, me)) { lives--; crash = 40; R.beep("die"); R.buzz("error"); break; }
    g.info = `❤️ ${lives} · ${Math.round(sp * 400)} km/s`;
  };
  g.draw = px => {
    px.clear();
    for (let y = -1; y < H + 1; y++) { const yy = y + off; if (((y % 4) + 4) % 4 !== 3) { px.cube(0, yy, 7); px.cube(W - 1, yy, 7); } }
    for (let y = -1; y < H + 1; y += 3) { px.cube(3.8, y + off * .75 % 3, 9, .4, 1.4); px.cube(6.8, y + off * .75 % 3, 9, .4, 1.4); }
    for (const c of cars) CAR.forEach(([dx, dy]) => px.cube(1 + c.l * 3 + dx, c.y + 3 - dy, c.v));
    if (!(crash && (crash >> 2) % 2)) CAR.forEach(([dx, dy]) => px.cube(px0 + dx, H - 5 + dy, 1));
  };
  g.hint = "Ekranning chap yoki o'ng tomonini bosing (yoki ◀ ▶) — mashina boshqa qatorga o'tadi. Urilmang!";
  return g;
}

// ---------------- 🧱 G'ISHT SINDIR ----------------
// Raketka bilan to'pni qaytarib, g'ishtlarni sindiring. Hammasi sinsa — keyingi bosqich.
export function breakout(R) {
  const W = 14, H = 22, PW = 3.2;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow" };
  let bricks, pad, ball, lives, level, stuck;
  function layout() {
    bricks = new Map();
    const pat = level % 3;
    for (let y = 2; y < 8; y++) for (let x = 1; x < W - 1; x++) {
      if (pat === 1 && (x + y) % 4 === 0) continue;
      if (pat === 2 && (x === 4 || x === 9) && y > 3) continue;
      bricks.set(y * W + x, 11 + ((y - 2) % 6));
    }
  }
  const sp = () => .16 + level * .018;
  function reset() { stuck = true; ball = { x: pad + PW / 2 - .5, y: H - 3, vx: 0, vy: 0 }; }
  g.init = () => { lives = 3; level = 1; pad = W / 2 - PW / 2; g.score = 0; g.over = false; layout(); reset(); };
  const launch = () => { if (!stuck) return; stuck = false; const a = -Math.PI / 2 + (R.rnd() - .5) * .8; ball.vx = Math.cos(a) * sp(); ball.vy = Math.sin(a) * sp(); R.beep("tap"); };
  g.key = k => { if (k === "ok" || k === "u") launch(); };
  const cell = (x, y) => { const cx = Math.floor(x), cy = Math.floor(y); if (cx <= 0 || cx >= W - 1 || cy <= 0) return "w"; return bricks.has(cy * W + cx) ? cy * W + cx : null; };
  function smash(k) { if (k === "w" || k == null) return; bricks.delete(k); g.score += 10 * level; R.beep("eat"); R.buzz("light"); }
  g.tick = () => {
    pad = cl(steer(g, pad, PW, W, .38), 1, W - 1 - PW);
    if (stuck) { ball.x = pad + PW / 2 - .5; ball.y = H - 3; return; }
    const steps = 2;
    for (let i = 0; i < steps; i++) {
      const nx = ball.x + ball.vx / steps, cx = cell(nx + (ball.vx > 0 ? .9 : .1), ball.y + .5);
      if (cx != null) { smash(cx); ball.vx *= -1; } else ball.x = nx;
      const ny = ball.y + ball.vy / steps, cy = cell(ball.x + .5, ny + (ball.vy > 0 ? .9 : .1));
      if (cy != null) { smash(cy); ball.vy *= -1; } else ball.y = ny;
    }
    if (ball.vy > 0 && ball.y + 1 >= H - 2 && ball.y + 1 <= H - 1.4 && ball.x + 1 > pad && ball.x < pad + PW) {
      const rel = cl((ball.x + .5 - pad) / PW, 0, 1), v = sp();
      let dev = (rel - .5) * 2.2 + (R.rnd() - .5) * .12;            // tik ketib qolmasin: kamida ~16° og'ish
      if (Math.abs(dev) < .28) dev = (dev < 0 || (dev === 0 && R.rnd() < .5) ? -1 : 1) * .28;
      const a = -Math.PI / 2 + dev;
      ball.vx = Math.cos(a) * v; ball.vy = -Math.abs(Math.sin(a) * v); ball.y = H - 3; R.beep("tap");
    }
    if (ball.y > H) { lives--; R.beep("die"); R.buzz("error"); if (lives <= 0) { g.over = true; return; } reset(); }
    if (!bricks.size) { level++; R.beep("bonus"); R.buzz("ok"); layout(); reset(); }
    g.info = `❤️ ${lives} · Bosqich ${level}`;
  };
  g.draw = px => {
    px.clear();
    for (let x = 0; x < W; x++) px.set(x, 0, 7);
    for (let y = 0; y < H; y++) { px.set(0, y, 7); px.set(W - 1, y, 7); }
    bricks.forEach((v, k) => px.set(k % W, (k / W) | 0, v));
    px.cube(pad, H - 2, 1, PW, .7);
    px.cube(ball.x + .1, ball.y + .1, 2, .8, .8);
  };
  g.hint = "Barmog'ingizni yurgizib raketkani boshqaring, bosib to'pni otib yuboring. Barcha g'ishtlarni sindiring!";
  return g;
}

// ---------------- 🔴 KOPTOK ----------------
// Qizil koptok o'zi sakraydi. Uni platformalarga yo'naltirib, iloji boricha balandga chiqing. Tikonli platformalardan qoching!
export function bounce(R) {
  const W = 14, H = 24, GR = .011, JUMP = -.4;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow" };
  let b, vy, plats, cam, rings, best, topY;
  function addPlat(y) {
    const hard = Math.min(.3, -y / 1500), w = 3 + (R.rnd() * 2 | 0);
    const p = { x: R.rnd() * (W - w), y, w, spike: R.rnd() < hard, mv: R.rnd() < Math.min(.35, -y / 900) ? (R.rnd() < .5 ? -1 : 1) * .03 : 0 };
    if (!p.spike && R.rnd() < .18) rings.push({ x: p.x + p.w / 2 - .5, y: y - 2.2 });
    plats.push(p); topY = y;
  }
  g.init = () => {
    plats = []; rings = []; cam = 0; vy = 0; best = 0; g.score = 0; g.over = false;
    plats.push({ x: 0, y: H - 1, w: W, spike: false, mv: 0 }); topY = H - 1;
    while (topY > -H) addPlat(topY - (3 + R.rnd() * 2));
    b = { x: W / 2 - .5, y: H - 3 };
  };
  g.key = () => {};
  g.tick = () => {
    b.x = steer(g, b.x, 1, W, .2);
    if (b.x < -1) b.x = W - .01; if (b.x > W) b.x = -.99; // chetdan chiqsa — narigi tomondan kiradi
    vy += GR; const ny = b.y + vy;
    if (vy > 0) for (const p of plats) {
      if (b.y + 1 <= p.y + .01 && ny + 1 >= p.y && b.x + .8 > p.x && b.x + .2 < p.x + p.w) {
        if (p.spike) { R.beep("die"); R.buzz("error"); g.over = true; return; }
        vy = JUMP; R.beep("tap"); break;
      }
    }
    b.y += vy;
    plats.forEach(p => { if (p.mv) { p.x += p.mv; if (p.x < 0 || p.x + p.w > W) p.mv *= -1; } });
    for (const r of rings) if (!r.got && Math.abs(r.x - b.x) < .9 && Math.abs(r.y - b.y) < .9) { r.got = 1; best += 5; R.beep("bonus"); R.buzz("ok"); }
    if (b.y - cam < H * .4) cam = b.y - H * .4;           // kamera yuqoriga ergashadi
    while (topY > cam - 4) addPlat(topY - (3 + R.rnd() * 2.2));
    plats = plats.filter(p => p.y < cam + H + 2); rings = rings.filter(r => !r.got && r.y < cam + H + 2);
    g.score = Math.max(g.score, Math.round(H - 3 - b.y) + best);
    if (b.y - cam > H + 1) { R.beep("die"); R.buzz("error"); g.over = true; }
    g.info = `⬆️ ${Math.max(0, Math.round(H - 3 - b.y))} m`;
  };
  g.draw = px => {
    px.clear();
    for (const p of plats) {
      const y = p.y - cam;
      if (p.spike) for (let i = 0; i < p.w; i++) { px.cube(p.x + i, y, 5, 1, .55); px.cube(p.x + i + .3, y - .45, 5, .4, .45); }
      else px.cube(p.x, y, p.mv ? 4 : 1, p.w, .6);
    }
    for (const r of rings) px.cube(r.x + .15, r.y - cam + .15, 4, .7, .7);
    const squash = vy < -.3 ? .15 : 0;
    px.cube(b.x + squash / 2, b.y - cam, 3, 1 - squash, 1 + squash);
  };
  g.hint = "Koptok o'zi sakraydi. Barmog'ingizni yurgizib uni platformalarga yo'naltiring. Tikonlarga tegmang, oltin tangalarni yig'ing!";
  return g;
}

// Ranglar: piksel qiymati → rang. 7 — ramka/devor, 9 — xira (yulduz, chiziq, soya)
const BASE = { 7: "#3a4a78", 8: "#e8ecff", 9: "#2a3358" };
export const RETRO = {
  snake: { name: "Ilon", icon: "🐍", make: snake, about: "Olma yeb uzaying, bonus qo'ng'izni tuting", bg: ["#0b1d14", "#0f2e1f"],
    pal: { ...BASE, 1: "#3ddc84", 2: "#b6ff5c", 3: "#ff4d6d", 4: "#ffd23f", 7: "#1f5a3e" } },
  bounce: { name: "Koptok", icon: "🔴", make: bounce, about: "Sakrab yuqoriga chiqing, tikonlardan qoching", bg: ["#071a2e", "#0d2f4f"],
    pal: { ...BASE, 1: "#5ad1ff", 3: "#ff3b4e", 4: "#ffd23f", 5: "#ff7a3d" } },
  space: { name: "Kosmik hujum", icon: "🚀", make: space, about: "Dushman kemalarini uring", bg: ["#05040f", "#140b2e"],
    pal: { ...BASE, 1: "#38d6ff", 2: "#fff27a", 3: "#ff4d6d", 4: "#b46bff", 5: "#ff9a3d", 9: "#5b5f8f" } },
  race: { name: "Poyga", icon: "🏎", make: race, about: "Qarshi mashinalarni aylanib o'ting", bg: ["#101216", "#1d2128"],
    pal: { ...BASE, 1: "#3ddc84", 3: "#ff4d6d", 4: "#ffd23f", 7: "#e8ecff", 9: "#6b7280" } },
  blocks: { name: "Bloklar", icon: "🧱", make: blocks, about: "Qatorlarni to'ldirib o'chiring", bg: ["#0a1226", "#13204a"],
    pal: { ...BASE, 11: "#38d6ff", 12: "#ffd23f", 13: "#b46bff", 14: "#3ddc84", 15: "#ff4d6d", 16: "#4d7cff", 17: "#ff9a3d" } },
  breakout: { name: "G'isht sindir", icon: "🏓", make: breakout, about: "To'p bilan g'ishtlarni sindiring", bg: ["#170a1f", "#2a0f3a"],
    pal: { ...BASE, 1: "#e8ecff", 2: "#ffd23f", 7: "#4a3a78", 11: "#ff4d6d", 12: "#ff9a3d", 13: "#ffd23f", 14: "#3ddc84", 15: "#38d6ff", 16: "#b46bff" } },
};
