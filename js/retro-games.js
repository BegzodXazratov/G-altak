import { snakeN, drawSnake, rally, drawRally, diamond, drawDiamond, bounce2, drawBounce, drawTank } from "./retro-adv.js";
// Retro o'yinlar dvigatellari (DOM yo'q). Har bir o'yin: W×H maydon (o'yin birligida), rate — soniyasiga necha qadam,
// tick() — bir qadam, key(k) — tugma bosildi (u/d/l/r/ok), held — bosib turilgan tugmalar, aim — barmoq (0..1),
// scene(S) — 3D sahnaga nimani qayerga qo'yish (js/retro3d.js), action — "A" tugmasi nima qilishi (yo'q bo'lsa — yashiriladi).
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const steer = (g, x, w, W, sp) => g.aim != null ? x + cl(g.aim * W - w / 2 - x, -sp, sp) : x + (g.held.has("r") ? sp : 0) - (g.held.has("l") ? sp : 0);

// ---------------- 🚀 KOSMIK HUJUM ----------------
export function space(R) {
  const W = 13, H = 20;
  const g = { W, H, rate: 30, score: 0, over: false, held: new Set(), touch: "follow", action: { icon: "🔥", label: "Otish" } };
  let x, shots, foes, bombs, stars, lives, t, inv, cool, boom;
  let kills = 0;
  g.init = () => { x = 5.5; shots = []; foes = []; bombs = []; lives = 3; t = 0; inv = 0; cool = 0; boom = []; kills = 0; g.level = 1; g.score = 0; g.over = false;
    stars = Array.from({ length: 50 }, () => ({ x: R.rnd() * W, y: R.rnd() * H, v: .05 + R.rnd() * .15 })); };
  const fire = () => { if (cool > 0) return; shots.push({ x: x + .8, y: H - 3.2, w: .4, h: .8 }); cool = 7; R.beep("tap"); };
  g.key = k => { if (k === "ok" || k === "u") { cool = Math.min(cool, 2); fire(); } };
  g.tick = () => {
    t++; if (inv) inv--; if (cool) cool--;
    x = cl(steer(g, x, 2, W, .5), 0, W - 2);
    if (t % 8 === 0) fire();
    stars.forEach(s => { s.y += s.v; if (s.y > H) { s.y = 0; s.x = R.rnd() * W; } });
    const L = g.level, every = Math.max(9, 34 - L * 3);
    if (t % every === 0) {
      const big = R.rnd() < Math.min(.5, .1 + L * .06);
      foes.push(big ? { x: R.rnd() * (W - 1.6), y: -1.6, w: 1.6, h: 1.6, hp: 1 + Math.min(3, Math.ceil(L / 2)), v: .06 + L * .008, big: 1, zig: 0 }
        : { x: R.rnd() * (W - 1.1), y: -1.1, w: 1.1, h: 1.1, hp: 1, v: .09 + L * .012, zig: R.rnd() < .2 + L * .05 ? R.rnd() * 6 : 0 });
    }
    shots.forEach(s => s.y -= .75); shots = shots.filter(s => s.y > -1);
    for (const f of foes) {
      f.y += f.v; if (f.zig) f.x = cl(f.x + Math.sin((t + f.zig * 20) / 9) * .08, 0, W - f.w);
      if (f.big && R.rnd() < .008 + g.level * .003) bombs.push({ x: f.x + .6, y: f.y + 1.4, w: .4, h: .4 });
      for (const s of shots) if (!s.dead && hit(s, f)) { s.dead = 1; f.hp--; if (f.hp <= 0) { f.dead = 1; g.score += (f.big ? 20 : 10) * g.level; kills++; if (kills % 15 === 0) { g.level++; g.banner = `${g.level}-to'lqin: dushmanlar kuchaydi!`; R.beep("bonus"); } boom.push({ x: f.x + f.w / 2, y: f.y + f.h / 2, t: 14 }); R.beep("eat"); } }
    }
    shots = shots.filter(s => !s.dead);
    bombs.forEach(b => b.y += .28); bombs = bombs.filter(b => b.y < H);
    const me = { x: x + .2, y: H - 2.4, w: 1.6, h: 1.6 };
    for (const o of [...foes, ...bombs]) if (!o.dead && !inv && hit(o, me)) { o.dead = 1; lives--; inv = 50; R.beep("die"); R.buzz("error"); boom.push({ x: x + 1, y: H - 1.5, t: 16 }); if (lives <= 0) g.over = true; }
    foes = foes.filter(f => !f.dead && f.y < H); bombs = bombs.filter(b => !b.dead);
    boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0);
    g.info = `❤️ ${lives} · ${g.level}-to'lqin`;
  };
  g.scene = S => {
    stars.forEach(s => S.add("star", s.x, s.y, .1, .1, 9, { lift: .4 }));
    shots.forEach(s => S.add("bullet", s.x, s.y, s.w, s.h, 2, { lift: .2 }));
    bombs.forEach(b => S.add("bullet", b.x, b.y, b.w, b.h, 5, { lift: .2 }));
    foes.forEach(f => S.add("ufo", f.x, f.y, f.w, f.h, f.big ? 4 : 3, { rot: S.t * (f.big ? 1 : 2) }));
    boom.forEach(b => { const r = (16 - b.t) * .09; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; S.add("spark", b.x + Math.cos(a) * r - .1, b.y + Math.sin(a) * r - .1, .2, .2, k % 2 ? 2 : 5); } });
    if (!(inv && (inv >> 2) % 2)) S.add("ship", x, H - 2.6, 2, 2, 1, { rot: (g.aim != null ? cl(g.aim * W - 1 - x, -1, 1) : 0) * -.3 });
  };
  g.hint = "Barmog'ingizni ekranda yurgizing — kema ortidan boradi, o'q o'zi otiladi. Dushman o'qlaridan qoching!";
  return g;
}

// ---------------- 🧱 BLOKLAR ----------------
const SHAPES = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
export function blocks(R) {
  const COLS = 10, ROWS = 20, W = COLS + 6, H = ROWS;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), repeat: ["l", "r", "d"], action: { icon: "⟳", label: "Aylantir" } };
  const COL = { I: 11, O: 12, T: 13, S: 14, Z: 15, J: 16, L: 17 };
  let grid, cur, next, bag, fall, lines, level, flash;
  const take = () => { if (!bag.length) { bag = Object.keys(SHAPES); for (let i = bag.length - 1; i > 0; i--) { const j = R.rnd() * (i + 1) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } } return bag.pop(); };
  const cells = p => p.c.map(([x, y]) => [p.x + x, p.y + y]);
  const fits = p => cells(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || !grid[y * COLS + x]));
  function spawn() { cur = { k: next, c: SHAPES[next].map(a => [...a]), x: 3, y: -1 }; next = take(); if (!fits(cur)) { g.over = true; R.beep("die"); R.buzz("error"); } }
  g.init = () => { grid = new Uint8Array(COLS * ROWS); bag = []; next = take(); lines = 0; level = 1; flash = null; fall = 0; g.score = 0; g.over = false; spawn(); };
  function rotate() {
    if (cur.k === "O") return;
    const n = cur.k === "I" ? 4 : 3, rc = cur.c.map(([x, y]) => [n - 1 - y, x]);
    for (const dx of [0, -1, 1, -2, 2]) { const t = { ...cur, c: rc, x: cur.x + dx }; if (fits(t)) { cur = t; R.beep("tap"); return; } }
  }
  function lock() {
    for (const [x, y] of cells(cur)) { if (y < 0) { g.over = true; R.beep("die"); return; } grid[y * COLS + x] = COL[cur.k]; }
    const full = []; for (let y = 0; y < ROWS; y++) { let f = true; for (let x = 0; x < COLS; x++) if (!grid[y * COLS + x]) { f = false; break; } if (f) full.push(y); }
    if (full.length) { flash = { rows: full, t: 18 }; R.beep(full.length >= 4 ? "bonus" : "eat"); R.buzz("ok"); } else { R.beep("tap"); spawn(); }
  }
  function clearRows() {
    const rows = flash.rows; flash = null;
    for (const y of rows) { grid.copyWithin(COLS, 0, y * COLS); grid.fill(0, 0, COLS); }
    lines += rows.length; g.score += [0, 10, 30, 50, 80][rows.length] * level;
    const nl = 1 + Math.floor(lines / 8); if (nl > level) { level = nl; g.banner = `${level}-daraja: tezroq tushadi!`; } spawn();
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
    if (++fall >= Math.max(5, 42 - level * 4)) { fall = 0; const t = { ...cur, y: cur.y + 1 }; if (fits(t)) cur = t; else lock(); }
    g.info = `Qator ${lines} · Daraja ${level}`;
  };
  g.scene = S => {
    const blink = flash && (flash.t >> 2) % 2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const v = grid[y * COLS + x]; if (v && !(blink && flash.rows.includes(y))) S.add("box", x, y, 1, 1, v); }
    if (!flash) {
      let gh = { ...cur }; while (fits({ ...gh, y: gh.y + 1 })) gh = { ...gh, y: gh.y + 1 };
      for (const [x, y] of cells(gh)) if (y >= 0) S.add("glass", x, y, 1, 1, COL[cur.k], { hgt: .85 });
      for (const [x, y] of cells(cur)) if (y >= 0) S.add("box", x, y, 1, 1, COL[cur.k], { hgt: 1.15 });
    }
    for (let y = 0; y < ROWS; y++) S.add("tile", COLS + .2, y, .6, 1, 7);
    SHAPES[next].forEach(([x, y]) => S.add("box", COLS + 1.3 + x * .9, 1.5 + y * .9, .85, .85, COL[next]));
  };
  g.hint = "Barmog'ingizni ekranga qo'yib chapga-o'ngga suring — blok yuradi, pastga torting — tezroq tushadi. Ekranga bir tegish yoki ⟳ — aylantirish.";
  return g;
}

// ---------------- 🏓 G'ISHT SINDIR ----------------
export function breakout(R) {
  const W = 13, H = 20, PW = 2.8;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow", action: { icon: "🚀", label: "Otish" } };
  let bricks, pad, ball, lives, level, stuck;
  function layout() {
    bricks = new Map();
    const pat = level === 1 ? 0 : 1 + (R.rnd() * 4 | 0), rows = Math.min(9, 5 + level), half = Math.ceil((W - 2) / 2);
    for (let y = 2; y < 2 + rows; y++) for (let i = 0; i < half; i++) {
      const keep = pat === 0 ? true : pat === 1 ? (i + y) % 3 !== 0 : pat === 2 ? i % 2 === 0 || y % 2 === 0 : pat === 3 ? R.rnd() < .7 : Math.abs(i - half / 2) + Math.abs(y - 2 - rows / 2) < rows / 1.4;
      if (!keep) continue;
      for (const x of [1 + i, W - 2 - i]) bricks.set(y * W + x, 11 + ((y - 2) % 6)); // chap-o'ng nosimmetrik emas, ko'zgu
    }
  }
  const sp = () => .16 + level * .018;
  function reset() { stuck = true; ball = { x: pad + PW / 2 - .4, y: H - 2.8, vx: 0, vy: 0 }; }
  g.init = () => { lives = 3; level = 1; pad = W / 2 - PW / 2; g.score = 0; g.over = false; layout(); reset(); };
  const launch = () => { if (!stuck) return; stuck = false; const a = -Math.PI / 2 + (R.rnd() < .5 ? -1 : 1) * (.3 + R.rnd() * .35); ball.vx = Math.cos(a) * sp(); ball.vy = Math.sin(a) * sp(); R.beep("tap"); };
  g.key = k => { if (k === "ok" || k === "u") launch(); };
  g.tap = () => launch();
  const cell = (x, y) => { const cx = Math.floor(x), cy = Math.floor(y); if (cx <= 0 || cx >= W - 1 || cy <= 0) return "w"; return bricks.has(cy * W + cx) ? cy * W + cx : null; };
  const BS = .8;
  function smash(k) { if (k === "w" || k == null) return; bricks.delete(k); g.score += 10 * level; R.beep("eat"); R.buzz("light"); }
  g.tick = () => {
    pad = cl(steer(g, pad, PW, W, .38), 1, W - 1 - PW);
    if (stuck) { ball.x = pad + PW / 2 - BS / 2; ball.y = H - 2.8; return; }
    for (let i = 0; i < 2; i++) {
      const nx = ball.x + ball.vx / 2, cx = cell(nx + (ball.vx > 0 ? BS : 0), ball.y + BS / 2);
      if (cx != null) { smash(cx); ball.vx *= -1; } else ball.x = nx;
      const ny = ball.y + ball.vy / 2, cy = cell(ball.x + BS / 2, ny + (ball.vy > 0 ? BS : 0));
      if (cy != null) { smash(cy); ball.vy *= -1; } else ball.y = ny;
    }
    if (ball.vy > 0 && ball.y + BS >= H - 2 && ball.y + BS <= H - 1.3 && ball.x + BS > pad && ball.x < pad + PW) {
      const rel = cl((ball.x + BS / 2 - pad) / PW, 0, 1), v = sp();
      let dev = (rel - .5) * 2.2 + (R.rnd() - .5) * .12;
      if (Math.abs(dev) < .28) dev = (dev < 0 ? -1 : 1) * .28;
      const a = -Math.PI / 2 + dev; ball.vx = Math.cos(a) * v; ball.vy = -Math.abs(Math.sin(a) * v); ball.y = H - 2 - BS; R.beep("tap");
    }
    if (ball.y > H) { lives--; R.beep("die"); R.buzz("error"); if (lives <= 0) { g.over = true; return; } reset(); }
    if (!bricks.size) { level++; g.banner = `${level}-bosqich: yangi devor, tezroq to'p!`; R.beep("bonus"); R.buzz("ok"); layout(); reset(); }
    g.info = `❤️ ${lives} · Bosqich ${level}`;
  };
  g.scene = S => {
    for (let x = 0; x < W; x++) S.add("box", x, 0, 1, 1, 7, { hgt: .6 });
    for (let y = 1; y < H; y++) { S.add("box", 0, y, 1, 1, 7, { hgt: .6 }); S.add("box", W - 1, y, 1, 1, 7, { hgt: .6 }); }
    bricks.forEach((v, k) => S.add("box", k % W, (k / W) | 0, 1, 1, v, { hgt: .55 }));
    S.add("paddle", pad, H - 2, PW, .7, 1);
    S.add("ball", ball.x, ball.y, BS, BS, 2);
  };
  g.hint = "Barmog'ingizni yurgizib raketkani boshqaring, ekranni bosib to'pni otib yuboring. Barcha g'ishtlarni sindiring!";
  return g;
}

// ---------------- 💣 MINA ----------------
// Kataklarni oching: raqam — atrofda nechta mina borligi. Minani 🚩 bayroq bilan belgilang. Hamma bo'sh katakni oching!
export function mines(R) {
  const W = 9, H = 12; let N = 12;
  const g = { W, H, rate: 10, score: 0, over: false, held: new Set(), touch: "tap", action: { icon: "🚩", label: "Bayroq: o'chiq", toggle: true }, nopad: true };
  let mine, open, flag, first, t, cx, cy, lost, won, flagMode, opened;
  const id = (x, y) => y * W + x, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const around = (x, y) => { const r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && inside(x + dx, y + dy)) r.push([x + dx, y + dy]); return r; };
  const count = (x, y) => around(x, y).filter(([a, b]) => mine[id(a, b)]).length;
  g.init = () => { N = 12; g.level = 1; total = 0; board(); };
  let total = 0;
  function board() { mine = new Uint8Array(W * H); open = new Uint8Array(W * H); flag = new Uint8Array(W * H); first = true; t = 0; cx = 4; cy = 6; lost = 0; won = false; flagMode = false; opened = 0; g.score = total; g.over = false; g.action.label = "Bayroq: o'chiq"; g.action.on = false; }
  function place(sx, sy) { let k = 0; while (k < N) { const x = R.rnd() * W | 0, y = R.rnd() * H | 0; if (mine[id(x, y)] || (Math.abs(x - sx) <= 1 && Math.abs(y - sy) <= 1)) continue; mine[id(x, y)] = 1; k++; } }
  function reveal(x, y) {
    if (lost || won || !inside(x, y) || flag[id(x, y)] || open[id(x, y)]) return;
    if (first) { place(x, y); first = false; }
    if (mine[id(x, y)]) { lost = 26; open[id(x, y)] = 1; R.beep("die"); R.buzz("error"); return; }
    const q = [[x, y]]; open[id(x, y)] = 1;
    while (q.length) { const [a, b] = q.pop(); opened++; if (count(a, b) === 0) for (const [c, d] of around(a, b)) if (!open[id(c, d)] && !flag[id(c, d)]) { open[id(c, d)] = 1; q.push([c, d]); } }
    R.beep("tap"); R.buzz("light");
    if (opened >= W * H - N) { won = true; total += Math.max(10, 300 - Math.floor(t / 10) * 2) * g.level; g.score = total; R.beep("bonus"); R.buzz("ok"); lost = 30; }
  }
  function toggleFlag(x, y) { if (!inside(x, y) || open[id(x, y)] || lost) return; flag[id(x, y)] ^= 1; R.beep("tap"); }
  g.tap = (x, y) => { const a = Math.floor(x), b = Math.floor(y); if (!inside(a, b)) return; cx = a; cy = b; flagMode ? toggleFlag(a, b) : reveal(a, b); };
  g.key = k => {
    if (k === "l") cx = Math.max(0, cx - 1); if (k === "r") cx = Math.min(W - 1, cx + 1); if (k === "u") cy = Math.max(0, cy - 1); if (k === "d") cy = Math.min(H - 1, cy + 1);
    if (k === "ok") { flagMode = !flagMode; g.action.on = flagMode; g.action.label = flagMode ? "Bayroq: yoniq" : "Bayroq: o'chiq"; }
    if (k === "x") reveal(cx, cy);
  };
  g.tick = () => {
    if (!first && !lost && !won) t++;
    if (lost && --lost === 0) { if (won) { g.level++; N = Math.min(30, N + 3); g.banner = `${g.level}-bosqich: ${N} ta mina!`; board(); } else g.over = true; }
    const fl = flag.reduce((a, v) => a + v, 0);
    g.info = won ? "🎉 Hammasi topildi!" : `💣 ${N - fl} · ⏱ ${Math.floor(t / 10)} s · ${g.level}-bosqich`;
  };
  g.scene = S => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = id(x, y);
      if (open[k]) { S.add("tile", x, y, 1, 1, 8); if (mine[k]) S.add("mine", x, y, 1, 1, 0, { boom: 1 }); else { const n = count(x, y); if (n) S.add("num", x, y, 1, 1, n); } }
      else { S.add("box", x, y, 1, 1, (x + y) % 2 ? 1 : 2, { hgt: .55 }); if (flag[k]) S.add("flag", x, y, 1, 1, 0, { lift: .5 }); if (lost && !won && mine[k]) S.add("mine", x, y, 1, 1, 0, { lift: .5 }); }
    }
  };
  g.hint = "Katakni bosib oching. Raqam — atrofida nechta mina borligi. 🚩 tugmasini yoqib, minali kataklarni belgilang. Birinchi bosish doim xavfsiz!";
  return g;
}

// ---------------- 🪖 TANK ----------------
// Yolg'iz: dushman tanklarini yo'q qiling — har bosqichda yangi tasodifiy xarita, dushmanlar ko'payadi va tezlashadi.
// 2 kishi (bitta telefonda): sariq tank pastdan, ko'k tank tepadan — 5 marta birinchi urgan yutadi, har raundda yangi xarita.
export function tank(R) {
  const W = 13, H = 17, SP = .085;
  const g = { W, H, rate: 40, score: 0, over: false, held: new Set(), action: { icon: "💥", label: "Otish" },
    modes: [{ id: "solo", label: "🪖 Yolg'iz — bosqichlar" }, { id: "duo", label: "👥 2 kishi — bitta telefonda" }] };
  let wall, me, p2, foes, shots, boom, lives, t, kills, need, inv, duo, sc1, sc2, pause;
  const DV = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  const rotOf = d => Math.atan2(-d[0], -d[1]);
  const solid = (x, y) => { const a = Math.floor(x), b = Math.floor(y); if (a < 0 || b < 0 || a >= W || b >= H) return 2; return wall[b * W + a]; };
  const tanks = () => [me, p2, ...foes].filter(q => q && !q.dead);
  const free = (o, x, y) => { const e = .04; for (const [px, py] of [[x + e, y + e], [x + .95 - e, y + e], [x + e, y + .95 - e], [x + .95 - e, y + .95 - e]]) { const v = solid(px, py); if (v && v !== 3) return false; } // 3 — buta (ichidan o'tiladi)
    return !tanks().some(q => q !== o && Math.abs(q.x - x) < .95 && Math.abs(q.y - y) < .95); };
  // tasodifiy xarita: chap yarmi yaratiladi va o'ngga ko'zgudek aks ettiriladi (adolatli va chiroyli)
  function build() {
    wall = new Uint8Array(W * H);
    const type = R.rnd() * 4 | 0, half = Math.ceil(W / 2), set = (x, y, v) => { if (y < 2 || y > H - 3) return; wall[y * W + x] = v; wall[y * W + (W - 1 - x)] = v; };
    if (type === 0) for (let y = 2; y < H - 2; y++) for (let x = 0; x < half; x++) { if (x % 2 === 1 && y % 4 !== 1 && R.rnd() < .85) set(x, y, 1); }          // ustunlar
    if (type === 1) for (let k = 0; k < 14; k++) { const x = R.rnd() * (half - 1) | 0, y = 2 + (R.rnd() * (H - 5) | 0); set(x, y, 1); set(x + 1, y, 1); set(x, y + 1, 1); set(x + 1, y + 1, 1); } // to'dalar
    if (type === 2) for (let y = 3; y < H - 3; y += 3) for (let x = 0; x < half; x++) { if (R.rnd() < .7) set(x, y, 1); }                                    // qatorlar
    if (type === 3) { for (let y = 4; y < H - 4; y++) { set(3, y, 1); set(half - 1, y, y === 8 ? 0 : 1); } for (let x = 3; x < half; x++) { set(x, 4, 1); set(x, H - 5, 1); } } // qal'a
    const steel = 2 + (R.rnd() * 3 | 0);
    for (let k = 0; k < steel; k++) { const x = R.rnd() * half | 0, y = 4 + (R.rnd() * (H - 8) | 0); set(x, y, 2); }
    for (let x = 0; x < W; x++) { wall[8 * W + x] = wall[8 * W + x] === 2 && (x === 6) ? 0 : wall[8 * W + x]; }
    // butalar (tank ichidan o'tadi, o'q ham) va kichik ko'lmaklar (tank o'tolmaydi, o'q uchib o'tadi)
    for (let k = 0; k < 3 + (R.rnd() * 3 | 0); k++) { const x = R.rnd() * half | 0, y = 3 + (R.rnd() * (H - 6) | 0); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + dx < half && R.rnd() < .8 && !wall[(y + dy) * W + x + dx]) set(x + dx, y + dy, 3); }
    if (R.rnd() < .7) { const x = 1 + (R.rnd() * (half - 3) | 0), y = 5 + (R.rnd() * (H - 10) | 0); if (y !== 8) { set(x, y, 4); set(x + 1, y, 4); } }
  }
  function round() {
    build(); shots = []; boom = []; foes = []; inv = 60; pause = 0;
    me = { x: duo ? 3 : 6, y: H - 1, d: [0, -1], cool: 0 };
    p2 = duo ? { x: W - 4, y: 0, d: [0, 1], cool: 0 } : null;
  }
  g.init = (mode = "solo") => { duo = mode === "duo"; g.duo = duo; lives = 3; t = 0; kills = 0; need = 4; sc1 = 0; sc2 = 0; g.level = 1; g.score = 0; g.over = false; g.controls2 = duo; round(); };
  function shoot(o, who) { if (o.cool > 0) return; o.cool = who ? 14 : Math.max(22, 50 - g.level * 4); shots.push({ x: o.x + .5 + o.d[0] * .5, y: o.y + .5 + o.d[1] * .5, d: o.d, who }); if (who) R.beep("tap"); }
  g.key = k => { if (k === "ok") shoot(me, 1); if (k === "ok2" && p2) shoot(p2, 2); };
  function moveTank(o, d, sp) {
    o.d = d; let nx = o.x + d[0] * sp, ny = o.y + d[1] * sp;
    if (d[0]) ny += (Math.round(o.y) - o.y) * .3; else nx += (Math.round(o.x) - o.x) * .3; // qatorga to'g'rilash
    if (free(o, nx, ny)) { o.x = nx; o.y = ny; return true; } return false;
  }
  function blast(x, y, n = 16) { boom.push({ x, y, t: n }); }
  g.tick = () => {
    t++; if (inv) inv--; if (me.cool) me.cool--; if (p2?.cool) p2.cool--;
    if (pause) { if (--pause === 0) round(); boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0); return; }
    const k1 = ["u", "d", "l", "r"].find(k => g.held.has(k)); if (k1) moveTank(me, DV[k1], SP);
    if (p2) { const k2 = ["u", "d", "l", "r"].find(k => g.held.has(k + "2")); if (k2) moveTank(p2, DV[k2], SP); }
    if (!duo) {
      const alive = foes.length, left = need - kills;
      if (alive < Math.min(left, 2 + Math.floor(g.level / 2)) && t % Math.max(35, 90 - g.level * 8) === 0) { const x = [0, 6, 12][R.rnd() * 3 | 0]; if (free(null, x, 0)) foes.push({ x, y: 0, d: [0, 1], cool: 40, turn: 0 }); }
      for (const f of foes) {
        if (f.cool) f.cool--;
        if (--f.turn <= 0 || !moveTank(f, f.d, SP * (.6 + g.level * .06))) { f.turn = 30 + R.rnd() * 60; const ds = Object.values(DV); f.d = R.rnd() < .3 + g.level * .05 ? (Math.abs(me.x - f.x) > Math.abs(me.y - f.y) ? [Math.sign(me.x - f.x), 0] : [0, Math.sign(me.y - f.y)]) : ds[R.rnd() * 4 | 0]; }
        if (R.rnd() < .015 + g.level * .004) shoot(f, 0);
      }
    }
    const inTank = (s, o) => o && !o.dead && s.x > o.x && s.x < o.x + 1 && s.y > o.y && s.y < o.y + 1;
    for (const s of shots) {
      s.x += s.d[0] * .35; s.y += s.d[1] * .35;
      const w = solid(s.x, s.y);
      if (w === 1 || w === 2) { s.dead = 1; if (w === 1) wall[Math.floor(s.y) * W + Math.floor(s.x)] = 0; blast(s.x, s.y, 8); continue; }
      if (duo) {
        const target = s.who === 1 ? p2 : me;
        if (!inv && inTank(s, target)) { s.dead = 1; blast(target.x + .5, target.y + .5); R.beep("bonus"); R.buzz("ok"); if (s.who === 1) sc1++; else sc2++; g.banner = `Sariq ${sc1} : ${sc2} Ko'k`; if (sc1 >= 5 || sc2 >= 5) { g.winner = sc1 >= 5 ? "Sariq tank" : "Ko'k tank"; g.over = true; } else pause = 50; }
        continue;
      }
      if (s.who) { for (const f of foes) if (inTank(s, f)) { f.dead = 1; s.dead = 1; kills++; g.score += 100 * g.level; blast(f.x + .5, f.y + .5); R.beep("bonus"); R.buzz("ok"); } }
      else if (!inv && inTank(s, me)) { s.dead = 1; lives--; inv = 70; R.beep("die"); R.buzz("error"); blast(me.x + .5, me.y + .5); if (lives <= 0) g.over = true; }
    }
    shots = shots.filter(s => !s.dead); foes = foes.filter(f => !f.dead);
    boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0);
    if (!duo && kills >= need) { g.level++; kills = 0; need = 3 + g.level; g.score += 250; g.banner = `${g.level}-bosqich: yangi xarita, ${need} ta dushman!`; R.beep("bonus"); round(); }
    g.info = duo ? `🟡 ${sc1} : ${sc2} 🔵 · 5 gacha` : `❤️ ${lives} · 🎯 ${need - kills} qoldi · ${g.level}-bosqich`;
  };
  g.view = () => ({ wall, me, p2, foes, shots, boom, inv, W, H, t, pause });
  g.scene = S => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = wall[y * W + x]; if (v) S.add("box", x, y, 1, 1, v === 1 ? 11 : 12, { hgt: v === 1 ? .75 : .95 }); }
    for (const f of foes) S.add("tank", f.x, f.y, 1, 1, 3, { rot: rotOf(f.d) });
    const blink = inv && (inv >> 2) % 2;
    if (!blink) S.add("tank", me.x, me.y, 1, 1, 1, { rot: rotOf(me.d) });
    if (p2 && !blink) S.add("tank", p2.x, p2.y, 1, 1, 4, { rot: rotOf(p2.d) });
    for (const s of shots) S.add("bullet", s.x - .15, s.y - .15, .3, .3, s.who === 2 ? 6 : s.who ? 2 : 5, { lift: .3 });
    for (const b of boom) { const r = (16 - b.t) * .05; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; S.add("spark", b.x + Math.cos(a) * r - .1, b.y + Math.sin(a) * r - .1, .2, .2, k % 2 ? 2 : 5); } }
  };
  g.hint = "Barmog'ingizni ekranda suring — tank yuradi, ekranga tegib qo'yish yoki 💥 — otish. 🧱 G'isht buziladi, ⬜ po'lat buzilmaydi, 🌳 butadan o'tish mumkin, 🌊 suvdan tank o'tmaydi. 2 kishi: telefonni stolga qo'ying — biri pastdan, biri tepadan.";
  return g;
}

// ---------------- 🎾 TENNIS ----------------
// Kompyuterga qarshi. Raketka bilan to'pni qaytaring. 7 ochko olgan yutadi.
export function tennis(R) {
  const W = 11, H = 18, PW = 2.6, BS = .7;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow2", action: null,
    modes: [{ id: "solo", label: "🤖 Kompyuterga qarshi" }, { id: "duo", label: "👥 2 kishi — bitta telefonda" }] };
  let me, ai, ball, mine, theirs, serve, wait, duo;
  function newBall(dir) { ball = { x: W / 2 - BS / 2, y: H / 2 - BS / 2, vx: (R.rnd() - .5) * .14, vy: .15 * dir }; wait = 50; }
  g.init = (mode = "solo") => { duo = mode === "duo"; g.duo = duo; me = W / 2 - PW / 2; ai = me; mine = 0; theirs = 0; g.score = 0; g.level = 1; g.over = false; serve = 1; newBall(1); };
  g.key = () => {};
  g.tick = () => {
    me = cl(steer(g, me, PW, W, .3), 0, W - PW);
    if (duo) { if (g.aim2 != null) ai += cl(g.aim2 * W - PW / 2 - ai, -.3, .3); }
    else { const tx = ball.x + BS / 2 - PW / 2, aiSp = .075 + g.level * .02; ai += cl(tx - ai, -aiSp, aiSp); }
    ai = cl(ai, 0, W - PW);
    if (wait) { wait--; return; }
    ball.x += ball.vx; ball.y += ball.vy;
    if (ball.x < 0) { ball.x = 0; ball.vx *= -1; R.beep("tap0"); } if (ball.x + BS > W) { ball.x = W - BS; ball.vx *= -1; R.beep("tap0"); }
    const bounce = (px, toward) => {
      const rel = cl((ball.x + BS / 2 - px) / PW, 0, 1), sp = Math.min(.42, Math.hypot(ball.vx, ball.vy) * 1.05);
      const a = (rel - .5) * 1.9; ball.vx = Math.sin(a) * sp; ball.vy = Math.cos(a) * sp * toward; R.beep("tap");
    };
    if (ball.vy > 0 && ball.y + BS >= H - 1.6 && ball.y + BS <= H - .9 && ball.x + BS > me && ball.x < me + PW) { ball.y = H - 1.6 - BS; bounce(me, -1); R.buzz("light"); }
    if (ball.vy < 0 && ball.y <= 1.6 && ball.y >= .9 && ball.x + BS > ai && ball.x < ai + PW) { ball.y = 1.6; bounce(ai, 1); }
    if (ball.y < -1) { mine++; g.score += 100; R.beep("eat"); R.buzz("ok"); newBall(-1); }
    if (ball.y > H + 1) { theirs++; R.beep("die"); R.buzz("error"); newBall(1); }
    if (duo) { if (mine >= 7 || theirs >= 7) { g.winner = mine >= 7 ? "Pastdagi o'yinchi" : "Tepadagi o'yinchi"; g.over = true; } g.info = `Pastdagi ${mine} : ${theirs} Tepadagi · 7 gacha`; return; }
    if (mine >= 5) { g.score += 300 * g.level; g.level++; mine = 0; theirs = 0; g.banner = `${g.level}-bosqich: kompyuter kuchliroq!`; R.beep("bonus"); newBall(1); }
    if (theirs >= 5) g.over = true;
    g.info = `Siz ${mine} : ${theirs} Kompyuter · ${g.level}-bosqich`;
  };
  g.scene = S => {
    for (let x = 0; x < W; x += 1) S.add("stripe", x + .4, H / 2 - .6, .2, 1.2, 9, { rot: Math.PI / 2 });
    S.add("paddle", ai, .9, PW, .7, 3);
    S.add("paddle", me, H - 1.6, PW, .7, 1);
    S.add("ball", ball.x, ball.y, BS, BS, 2, { lift: .1 });
  };
  g.hint = "Barmog'ingizni yurgizib pastki raketkani boshqaring. To'pni raketka chetiga tegizsangiz — burchak ostida ketadi. 5 ochko olsangiz — keyingi bosqich!";
  return g;
}

// Ranglar va sahna sozlamalari
const P = { 7: "#4a5a8a", 8: "#e8ecff", 9: "#9aa3c0" };
export const RETRO = {
  snake: { name: "Ilon", icon: "🐍", make: snakeN, about: "Nokia'dagidek: bosqichma-bosqich labirintlar", flat: true, stage: { draw: drawSnake } },
  bounce2: { name: "Koptok", icon: "🔴", make: bounce2, about: "Sarguzasht: halqalardan o'tib, darvozaga yeting", flat: true, stage: { draw: drawBounce, fill: true } },
  diamond: { name: "Diamond Rush", icon: "💎", make: diamond, about: "Ma'baddagi olmoslar, toshlar va tuzoqlar", flat: true, stage: { draw: drawDiamond, fill: true } },
  rally: { name: "Poyga", icon: "🏎", make: rally, about: "Trassada 3 ta raqib bilan poyga", flat: true, stage: { draw: drawRally, fill: true } },
  tank: { name: "Tank", icon: "🪖", make: tank, about: "Bosqichlar yoki do'st bilan 1 telefonda", flat: true, stage: { draw: drawTank } },
  space: { name: "Kosmik hujum", icon: "🚀", make: space, about: "Dushman kemalarini uring", stage: { sky: "#03030c", floor: "#0b0b1f", ground: "#03030c", grid: false, tilt: 26 },
    pal: { ...P, 1: "#7fd8ff", 2: "#fff27a", 3: "#ff4d6d", 4: "#b46bff", 5: "#ff9a3d", 9: "#ffffff" } },
  blocks: { name: "Bloklar", icon: "🧱", make: blocks, about: "Qatorlarni to'ldirib o'chiring", flat: true, stage: { style: "tetris", bg: "#060914" },
    pal: { ...P, 11: "#38d6ff", 12: "#ffd23f", 13: "#b46bff", 14: "#3ddc84", 15: "#ff4d6d", 16: "#4d7cff", 17: "#ff9a3d" } },
  breakout: { name: "G'isht sindir", icon: "🏓", make: breakout, about: "To'p bilan g'ishtlarni sindiring", stage: { sky: "#170a1f", floor: "#241036", ground: "#12081a", tilt: 26 },
    pal: { ...P, 1: "#e8ecff", 2: "#ffd23f", 7: "#5a4a8a", 11: "#ff4d6d", 12: "#ff9a3d", 13: "#ffd23f", 14: "#3ddc84", 15: "#38d6ff", 16: "#b46bff" } },
  mines: { name: "Mina", icon: "💣", make: mines, about: "Minalarni toping, hamma katakni oching", flat: true, stage: { style: "mines", bg: "#9aa3b5" },
    pal: { ...P, 1: "#4f7cff", 2: "#5b88ff", 8: "#d9dfef" } },
  tennis: { name: "Tennis", icon: "🎾", make: tennis, about: "Kompyuterga qarshi yoki 2 kishi", stage: { sky: "#0f2a1f", floor: "#2f7d4a", ground: "#14301f", grid: false, tilt: 34 },
    pal: { ...P, 1: "#ff6a3d", 2: "#e8ff3b", 3: "#3b82f6", 9: "#ffffff" } },
};
