// Retro o'yinlar dvigatellari (DOM yo'q). Har bir o'yin: W×H piksellik LCD, rate — soniyasiga necha qadam,
// tick() — bir qadam, key(k) — tugma bosildi (u/d/l/r/ok), held — bosib turilgan tugmalar, draw(px) — ekranga chizish.

// ---------------- 3×5 raqamlar va belgilar ----------------
const DIG = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001",
  "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
export class Pix {
  constructor(W, H) { this.W = W; this.H = H; this.b = new Uint8Array(W * H); }
  clear() { this.b.fill(0); }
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

// ---------------- ⬇️ PASTGA TUSH ----------------
// Koptok platformalarda turadi, platformalar yuqoriga ko'tariladi. Tepadagi tikonlarga tegmang, pastga tushib ketmang,
// tikonli platformaga qo'nmang. Yurakchalar qo'shimcha jon beradi.
export function rapid(R) {
  const W = 36, H = 52, TOP = 6, B = 2;
  const g = { W, H, rate: 40, score: 0, over: false, held: new Set(), touch: "halves" };
  let plats, bx, by, on, lives, speed, ticks, inv, hearts, gap;
  g.init = () => {
    plats = []; lives = 3; speed = 0.17; ticks = 0; inv = 0; hearts = []; g.score = 0; g.over = false; gap = 9;
    for (let y = 28; y < H + 12; y += gap) plats.push(mk(y, plats.length === 0));
    on = plats[0]; bx = on.x + 3; by = on.y - B;
  };
  function mk(y, safe) {
    const w = 8 + (R.rnd() * 4 | 0), x = R.rnd() * (W - w + 1) | 0;
    const p = { x, y, w, spike: !safe && R.rnd() < Math.min(0.28, 0.1 + ticks / 9000) };
    if (!p.spike && !safe && R.rnd() < 0.05) hearts.push({ p, dx: (w / 2 | 0) - 1 });
    return p;
  }
  function lose() {
    if (inv) return;
    lives--; R.beep("die"); R.buzz("error");
    if (lives <= 0) { g.over = true; return; }
    const safe = plats.filter(p => !p.spike && p.y > 22 && p.y < H - 9)[0] || plats.find(p => !p.spike);
    if (safe) { safe.spike = false; on = safe; bx = safe.x + 2; by = safe.y - B; }
    inv = 60;
  }
  g.key = () => {};
  g.tick = () => {
    ticks++; if (inv) inv--;
    if (ticks % 6 === 0) g.score++;
    speed = Math.min(0.45, 0.17 + ticks / 11000);
    for (const p of plats) p.y -= speed;
    while (plats.length && plats[0].y < TOP - 2) plats.shift();
    hearts = hearts.filter(h => plats.includes(h.p));
    const low = plats[plats.length - 1];
    if (!low || low.y < H - gap) plats.push(mk(H + 1, false));
    // boshqaruv
    if (g.held.has("l")) bx -= 0.62; if (g.held.has("r")) bx += 0.62;
    bx = Math.max(0, Math.min(W - B, bx));
    if (on && (bx + B <= on.x || bx >= on.x + on.w || !plats.includes(on))) on = null;
    if (on) by = on.y - B;
    else {
      const ny = by + 0.8;
      const land = plats.find(p => by + B <= p.y + 0.01 && ny + B >= p.y && bx + B > p.x && bx < p.x + p.w);
      if (land) { by = land.y - B; on = land; if (land.spike) { on = null; lose(); } else R.beep("tap"); }
      else by = ny;
    }
    // yurakcha
    for (const h of hearts) { const hx = h.p.x + h.dx, hy = h.p.y - 3; if (bx + B > hx && bx < hx + 3 && by + B > hy && by < hy + 3) { h.got = true; if (lives < 5) lives++; else g.score += 20; R.beep("bonus"); R.buzz("ok"); } }
    hearts = hearts.filter(h => !h.got);
    if (by < TOP || by > H) lose();
  };
  g.draw = px => {
    px.clear();
    for (let i = 0; i < Math.min(lives, 5); i++) px.bits(W - 4 - i * 4, 0, ["101", "111", "010"], 6);
    g.info = "❤️ " + lives;
    for (let x = 0; x < W; x++) { px.set(x, 4, 5); if (x % 3 === 1) px.set(x, 5, 5); } // tepadagi tikonlar
    for (const p of plats) {
      const y = Math.round(p.y);
      if (p.spike) for (let i = 0; i < p.w; i++) { px.set(p.x + i, y, 5); if (i % 2 === 0) px.set(p.x + i, y - 1, 5); }
      else px.rect(p.x, y, p.w, 1, 1);
    }
    for (const h of hearts) px.bits(h.p.x + h.dx, Math.round(h.p.y) - 3, ["101", "111", "010"], 6);
    if (!(inv && (inv >> 2) % 2)) px.rect(Math.round(bx), Math.round(by), 2, 2, 2);
  };
  g.hint = "Ekranning chap yoki o'ng yarmini bosib turing (yoki 4 / 6). Tepadagi tikonlarga tegmang, tikonli platformaga qo'nmang!";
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

// Ranglar: piksel qiymati → rang. 7 — ramka, 8 — hisob raqamlari, 9 — xira soya
const BASE = { 7: "#3a4a78", 8: "#e8ecff", 9: "#2a3358" };
export const RETRO = {
  snake: { name: "Ilon", icon: "🐍", make: snake, about: "Olma yeb uzaying, bonus qo'ng'izni tuting", bg: ["#0b1d14", "#0f2e1f"],
    pal: { ...BASE, 1: "#3ddc84", 2: "#b6ff5c", 3: "#ff4d6d", 4: "#ffd23f", 7: "#1f5a3e" } },
  rapid: { name: "Pastga tush", icon: "⬇️", make: rapid, about: "Koptok platformalarda — tikonlardan qoching", bg: ["#140b26", "#241046"],
    pal: { ...BASE, 1: "#8f7bff", 2: "#ff6a3d", 5: "#ff3b5c", 6: "#ff5fa2" } },
  blocks: { name: "Bloklar", icon: "🧱", make: blocks, about: "Qatorlarni to'ldirib o'chiring", bg: ["#0a1226", "#13204a"],
    pal: { ...BASE, 11: "#38d6ff", 12: "#ffd23f", 13: "#b46bff", 14: "#3ddc84", 15: "#ff4d6d", 16: "#4d7cff", 17: "#ff9a3d" } },
};
