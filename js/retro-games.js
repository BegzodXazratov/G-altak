// Retro o'yinlar dvigatellari (DOM yo'q). Har bir o'yin: W×H maydon (o'yin birligida), rate — soniyasiga necha qadam,
// tick() — bir qadam, key(k) — tugma bosildi (u/d/l/r/ok), held — bosib turilgan tugmalar, aim — barmoq (0..1),
// scene(S) — 3D sahnaga nimani qayerga qo'yish (js/retro3d.js), action — "A" tugmasi nima qilishi (yo'q bo'lsa — yashiriladi).
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const steer = (g, x, w, W, sp) => g.aim != null ? x + cl(g.aim * W - w / 2 - x, -sp, sp) : x + (g.held.has("r") ? sp : 0) - (g.held.has("l") ? sp : 0);

// ---------------- 🐍 ILON ----------------
export function snake(R) {
  const W = 16, H = 20;
  const g = { W, H, rate: 7, score: 0, over: false, held: new Set(), action: null };
  let body, dir, queue, food, bonus, eaten, dying, grow;
  const free = () => { for (;;) { const p = [R.rnd() * W | 0, R.rnd() * H | 0]; if (!body.some(b => b[0] === p[0] && b[1] === p[1]) && !(bonus && bonus.x === p[0] && bonus.y === p[1])) return p; } };
  g.init = () => { body = [[5, 10], [4, 10], [3, 10], [2, 10]]; dir = [1, 0]; queue = []; eaten = 0; bonus = null; dying = 0; grow = 0; g.score = 0; g.rate = 7; g.over = false; food = free(); };
  const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  g.key = k => {
    const d = DIRS[k]; if (!d || dying) return;
    const last = queue.length ? queue[queue.length - 1] : dir;
    if ((last[0] + d[0] === 0 && last[1] + d[1] === 0) || (last[0] === d[0] && last[1] === d[1])) return;
    if (queue.length < 2) queue.push(d);
  };
  g.tick = () => {
    if (dying) { if (--dying === 0) g.over = true; return; }
    if (queue.length) dir = queue.shift();
    const h = [body[0][0] + dir[0], body[0][1] + dir[1]];
    const hitSelf = body.some((b, i) => (i < body.length - 1 || grow) && b[0] === h[0] && b[1] === h[1]);
    if (h[0] < 0 || h[1] < 0 || h[0] >= W || h[1] >= H || hitSelf) { dying = 12; R.beep("die"); R.buzz("error"); return; }
    body.unshift(h); if (grow) grow--; else body.pop();
    if (h[0] === food[0] && h[1] === food[1]) {
      eaten++; grow++; g.score += 1 + Math.floor((g.rate - 7) / 2); g.rate = Math.min(14, 7 + eaten * .18); R.beep("eat"); R.buzz("light");
      food = free();
      if (eaten % 5 === 0 && !bonus) { const p = free(); bonus = { x: p[0], y: p[1], t: 40 }; R.beep("bonus"); }
    }
    if (bonus) {
      if (h[0] === bonus.x && h[1] === bonus.y) { g.score += 5 + bonus.t; grow += 2; bonus = null; R.beep("bonus"); R.buzz("ok"); }
      else if (--bonus.t <= 0) bonus = null;
    }
    g.info = bonus ? `🐞 Bonus: ${bonus.t}` : `🍎 ${eaten}`;
  };
  const ROT = d => Math.atan2(-d[0], -d[1]); // bosh qayerga qarasa
  g.scene = S => {
    if (dying && (dying >> 1) % 2) return;
    body.forEach(([x, y], i) => i === 0 ? S.add("head", x, y, 1, 1, 2, { rot: ROT(dir) }) : S.add("seg", x + .06, y + .06, .88, .88, i % 2 ? 1 : 3));
    S.add("apple", food[0], food[1], 1, 1);
    if (bonus && (bonus.t > 10 || bonus.t % 2)) S.add("bug", bonus.x, bonus.y, 1, 1, 4, { rot: S.t * 2 });
  };
  g.hint = "Yo'nalish tugmalari yoki barmoqni surib boshqaring. Olmani yeng, devorga va o'zingizga urilmang. Har 5 olmadan keyin oltin qo'ng'iz chiqadi — tez tuting!";
  return g;
}

// ---------------- 🔴 KOPTOK ----------------
// Koptok o'zi sakraydi. Barmoq bilan platformalarga yo'naltiring va iloji boricha balandga chiqing.
export function bounce(R) {
  const W = 12, H = 20, GR = .011, JUMP = -.41, BS = .9; // BS — koptok o'lchami
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow", action: null };
  let b, vy, plats, cam, rings, bonus, topY;
  function addPlat(y) {
    const hard = Math.min(.28, -y / 1500), w = 2.6 + R.rnd() * 1.4;
    const p = { x: R.rnd() * (W - w), y, w, spike: R.rnd() < hard, mv: R.rnd() < Math.min(.35, -y / 900) ? (R.rnd() < .5 ? -1 : 1) * .03 : 0 };
    if (!p.spike && R.rnd() < .18) rings.push({ x: p.x + p.w / 2 - .4, y: y - 2.3 });
    plats.push(p); topY = y;
  }
  g.init = () => {
    plats = []; rings = []; cam = 0; vy = 0; bonus = 0; g.score = 0; g.over = false;
    plats.push({ x: 0, y: H - .5, w: W, spike: false, mv: 0 }); topY = H - .5;
    while (topY > -H) addPlat(topY - (3 + R.rnd() * 2));
    b = { x: W / 2 - BS / 2, y: H - .5 - BS };
  };
  g.key = () => {};
  g.tick = () => {
    b.x = steer(g, b.x, BS, W, .2);
    if (b.x < -BS) b.x = W - .01; if (b.x > W) b.x = -BS + .01; // chetdan chiqsa — narigi tomondan kiradi
    plats.forEach(p => { if (p.mv) { p.x += p.mv; if (p.x < 0 || p.x + p.w > W) p.mv *= -1; } });
    vy += GR;
    const ny = b.y + vy;
    // qo'nish: koptokning pastki chizig'i shu qadamda platforma ustidan o'tsa va ko'rinishda ustma-ust bo'lsa
    if (vy > 0) {
      let land = null;
      for (const p of plats) if (b.y + BS <= p.y + .02 && ny + BS >= p.y && b.x + BS > p.x + .05 && b.x < p.x + p.w - .05 && (!land || p.y < land.y)) land = p;
      if (land) {
        if (land.spike) { R.beep("die"); R.buzz("error"); g.over = true; return; }
        b.y = land.y - BS; vy = JUMP; R.beep("tap");
      } else b.y = ny;
    } else b.y = ny;
    for (const r of rings) if (!r.got && Math.abs(r.x - b.x) < .85 && Math.abs(r.y - b.y) < .85) { r.got = 1; bonus += 5; R.beep("bonus"); R.buzz("ok"); }
    if (b.y - cam < H * .42) cam = b.y - H * .42;
    while (topY > cam - 4) addPlat(topY - (3 + R.rnd() * 2.2));
    plats = plats.filter(p => p.y < cam + H + 2); rings = rings.filter(r => !r.got && r.y < cam + H + 2);
    const m = Math.max(0, Math.round(H - .5 - BS - b.y));
    g.score = Math.max(g.score, m + bonus);
    if (b.y - cam > H + 1) { R.beep("die"); R.buzz("error"); g.over = true; }
    g.info = `⬆️ ${m} m`;
  };
  g.scene = S => {
    for (const p of plats) { const y = p.y - cam; if (y < -2 || y > H + 1) continue; S.add(p.spike ? "spikes" : "plat", p.x, y, p.w, .35, p.spike ? 5 : p.mv ? 4 : 1); }
    for (const r of rings) S.add("coin", r.x, r.y - cam, .8, .8, 4);
    const sq = vy < -.3 ? .12 : 0;
    S.add("ball", b.x - BS * sq / 2, b.y - cam, BS * (1 - sq), BS * (1 + sq), 3);
  };
  g.hint = "Koptok o'zi sakraydi. Barmog'ingizni ekranda yurgizib uni platformalarga yo'naltiring. Tikonlarga tegmang, oltin tangalarni yig'ing!";
  return g;
}

// ---------------- 🚀 KOSMIK HUJUM ----------------
export function space(R) {
  const W = 13, H = 20;
  const g = { W, H, rate: 30, score: 0, over: false, held: new Set(), touch: "follow", action: { icon: "🔥", label: "Otish" } };
  let x, shots, foes, bombs, stars, lives, t, inv, cool, boom;
  g.init = () => { x = 5.5; shots = []; foes = []; bombs = []; lives = 3; t = 0; inv = 0; cool = 0; boom = []; g.score = 0; g.over = false;
    stars = Array.from({ length: 50 }, () => ({ x: R.rnd() * W, y: R.rnd() * H, v: .05 + R.rnd() * .15 })); };
  const fire = () => { if (cool > 0) return; shots.push({ x: x + .8, y: H - 3.2, w: .4, h: .8 }); cool = 7; R.beep("tap"); };
  g.key = k => { if (k === "ok" || k === "u") { cool = Math.min(cool, 2); fire(); } };
  g.tick = () => {
    t++; if (inv) inv--; if (cool) cool--;
    x = cl(steer(g, x, 2, W, .5), 0, W - 2);
    if (t % 8 === 0) fire();
    stars.forEach(s => { s.y += s.v; if (s.y > H) { s.y = 0; s.x = R.rnd() * W; } });
    const every = Math.max(10, 32 - (t / 260 | 0));
    if (t % every === 0) {
      const big = R.rnd() < Math.min(.45, .12 + t / 4000);
      foes.push(big ? { x: R.rnd() * (W - 1.6), y: -1.6, w: 1.6, h: 1.6, hp: 2, v: .07 + t / 60000, big: 1, zig: 0 }
        : { x: R.rnd() * (W - 1.1), y: -1.1, w: 1.1, h: 1.1, hp: 1, v: .1 + t / 50000, zig: R.rnd() < .3 ? R.rnd() * 6 : 0 });
    }
    shots.forEach(s => s.y -= .75); shots = shots.filter(s => s.y > -1);
    for (const f of foes) {
      f.y += f.v; if (f.zig) f.x = cl(f.x + Math.sin((t + f.zig * 20) / 9) * .08, 0, W - f.w);
      if (f.big && R.rnd() < .012) bombs.push({ x: f.x + .6, y: f.y + 1.4, w: .4, h: .4 });
      for (const s of shots) if (!s.dead && hit(s, f)) { s.dead = 1; f.hp--; if (f.hp <= 0) { f.dead = 1; g.score += f.big ? 20 : 10; boom.push({ x: f.x + f.w / 2, y: f.y + f.h / 2, t: 14 }); R.beep("eat"); } }
    }
    shots = shots.filter(s => !s.dead);
    bombs.forEach(b => b.y += .28); bombs = bombs.filter(b => b.y < H);
    const me = { x: x + .2, y: H - 2.4, w: 1.6, h: 1.6 };
    for (const o of [...foes, ...bombs]) if (!o.dead && !inv && hit(o, me)) { o.dead = 1; lives--; inv = 50; R.beep("die"); R.buzz("error"); boom.push({ x: x + 1, y: H - 1.5, t: 16 }); if (lives <= 0) g.over = true; }
    foes = foes.filter(f => !f.dead && f.y < H); bombs = bombs.filter(b => !b.dead);
    boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0);
    g.info = "❤️ " + lives;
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

// ---------------- 🏎 POYGA ----------------
export function race(R) {
  const W = 9, H = 22;
  const g = { W, H, rate: 40, score: 0, over: false, held: new Set(), touch: "halves", action: null };
  let lane, px0, cars, off, sp, lives, t, crash, lastLane;
  const LX = l => 1.05 + l * 2.35;
  g.init = () => { lane = 1; px0 = LX(1); cars = []; off = 0; sp = .16; lives = 3; t = 0; crash = 0; lastLane = -1; g.score = 0; g.over = false; };
  g.key = k => { if (crash) return; if (k === "l" && lane > 0) { lane--; R.beep("tap"); } if (k === "r" && lane < 2) { lane++; R.beep("tap"); } };
  g.tick = () => {
    t++;
    if (crash) { if (--crash === 0) { cars = []; if (lives <= 0) g.over = true; } return; }
    sp = Math.min(.55, .16 + t / 5200);
    off = (off + sp) % 2;
    px0 += cl(LX(lane) - px0, -.4, .4);
    const top = cars.length ? Math.min(...cars.map(c => c.y)) : 99;
    if (top > 6) {
      let l = R.rnd() * 3 | 0; if (l === lastLane && R.rnd() < .5) l = (l + 1 + (R.rnd() * 2 | 0)) % 3;
      cars.push({ l, y: -4, c: [3, 4, 6, 7][R.rnd() * 4 | 0] }); lastLane = l;
      if (R.rnd() < Math.min(.35, t / 9000)) cars.push({ l: (l + 1 + (R.rnd() * 2 | 0)) % 3, y: -4, c: 4 });
    }
    for (const c of cars) { c.y += sp * .65; if (!c.passed && c.y > H) { c.passed = 1; g.score++; } }
    cars = cars.filter(c => c.y < H + 1);
    const me = { x: px0 + .15, y: H - 4.6, w: 1.6, h: 3.2 };
    for (const c of cars) if (hit({ x: LX(c.l) + .15, y: c.y + .2, w: 1.6, h: 3.2 }, me)) { lives--; crash = 40; R.beep("die"); R.buzz("error"); R.shake?.(); break; }
    g.info = `❤️ ${lives} · ${Math.round(sp * 400)} km/s`;
  };
  g.scene = S => {
    for (let y = -2; y < H + 2; y += 2) { S.add("rail", -.05, y + off, .5, .9, y % 4 === 0 ? 5 : 8); S.add("rail", W - .45, y + off, .5, .9, y % 4 === 0 ? 5 : 8); }
    for (let y = -2; y < H + 2; y += 2.4) { S.add("stripe", 3.1, y + (off * 1.2) % 2.4, .2, 1.2, 9); S.add("stripe", 5.45, y + (off * 1.2) % 2.4, .2, 1.2, 9); }
    for (let y = -4; y < H + 4; y += 4) { S.add("tree", -2.2, y + off * 2 % 4, 1.4, 1.4); S.add("tree", W + .8, y + 2 + off * 2 % 4, 1.4, 1.4); }
    for (const c of cars) S.add("car", LX(c.l), c.y, 1.9, 3.6, c.c, { rot: Math.PI });
    if (!(crash && (crash >> 2) % 2)) S.add("car", px0, H - 4.8, 1.9, 3.6, 1, { rot: (LX(lane) - px0) * -.25 });
  };
  g.hint = "Ekranning chap yoki o'ng tomonini bosing (yoki ◀ ▶) — mashina boshqa qatorga o'tadi. Qarshi mashinalarga urilmang!";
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
    lines += rows.length; g.score += [0, 10, 30, 50, 80][rows.length] * level; level = 1 + Math.floor(lines / 8); spawn();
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
  g.hint = "◀ ▶ — yonga, ⟳ — aylantirish, ▼ — tezroq tushirish. Barmoq bilan: surib yurgizing, bosib aylantiring.";
  return g;
}

// ---------------- 🏓 G'ISHT SINDIR ----------------
export function breakout(R) {
  const W = 13, H = 20, PW = 2.8;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow", action: { icon: "🚀", label: "Otish" } };
  let bricks, pad, ball, lives, level, stuck;
  function layout() {
    bricks = new Map(); const pat = level % 3;
    for (let y = 2; y < 8; y++) for (let x = 1; x < W - 1; x++) {
      if (pat === 1 && (x + y) % 4 === 0) continue;
      if (pat === 2 && (x === 4 || x === 8) && y > 3) continue;
      bricks.set(y * W + x, 11 + ((y - 2) % 6));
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
    if (!bricks.size) { level++; R.beep("bonus"); R.buzz("ok"); layout(); reset(); }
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
  const W = 9, H = 12, N = 16;
  const g = { W, H, rate: 10, score: 0, over: false, held: new Set(), touch: "tap", action: { icon: "🚩", label: "Bayroq: o'chiq", toggle: true }, nopad: true };
  let mine, open, flag, first, t, cx, cy, lost, won, flagMode, opened;
  const id = (x, y) => y * W + x, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const around = (x, y) => { const r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && inside(x + dx, y + dy)) r.push([x + dx, y + dy]); return r; };
  const count = (x, y) => around(x, y).filter(([a, b]) => mine[id(a, b)]).length;
  g.init = () => { mine = new Uint8Array(W * H); open = new Uint8Array(W * H); flag = new Uint8Array(W * H); first = true; t = 0; cx = 4; cy = 6; lost = 0; won = false; flagMode = false; opened = 0; g.score = 0; g.over = false; g.action.label = "Bayroq: o'chiq"; g.action.on = false; };
  function place(sx, sy) { let k = 0; while (k < N) { const x = R.rnd() * W | 0, y = R.rnd() * H | 0; if (mine[id(x, y)] || (Math.abs(x - sx) <= 1 && Math.abs(y - sy) <= 1)) continue; mine[id(x, y)] = 1; k++; } }
  function reveal(x, y) {
    if (lost || won || !inside(x, y) || flag[id(x, y)] || open[id(x, y)]) return;
    if (first) { place(x, y); first = false; }
    if (mine[id(x, y)]) { lost = 26; open[id(x, y)] = 1; R.beep("die"); R.buzz("error"); return; }
    const q = [[x, y]]; open[id(x, y)] = 1;
    while (q.length) { const [a, b] = q.pop(); opened++; if (count(a, b) === 0) for (const [c, d] of around(a, b)) if (!open[id(c, d)] && !flag[id(c, d)]) { open[id(c, d)] = 1; q.push([c, d]); } }
    R.beep("tap"); R.buzz("light");
    if (opened >= W * H - N) { won = true; g.score = Math.max(10, 1000 - Math.floor(t / 10) * 2); R.beep("bonus"); R.buzz("ok"); lost = 30; }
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
    if (lost && --lost === 0) g.over = true;
    const fl = flag.reduce((a, v) => a + v, 0);
    g.info = won ? "🎉 Hammasi topildi!" : `💣 ${N - fl} · ⏱ ${Math.floor(t / 10)} s`;
  };
  g.scene = S => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = id(x, y);
      if (open[k]) { S.add("tile", x, y, 1, 1, 8); if (mine[k]) S.add("mine", x, y); else { const n = count(x, y); if (n) S.add("num", x, y, 1, 1, n); } }
      else { S.add("box", x, y, 1, 1, (x + y) % 2 ? 1 : 2, { hgt: .55 }); if (flag[k]) S.add("flag", x, y, 1, 1, 0, { lift: .5 }); if (lost && !won && mine[k]) S.add("mine", x, y, 1, 1, 0, { lift: .5 }); }
    }
  };
  g.hint = "Katakni bosib oching. Raqam — atrofida nechta mina borligi. 🚩 tugmasini yoqib, minali kataklarni belgilang. Birinchi bosish doim xavfsiz!";
  return g;
}

// ---------------- 🪖 TANK ----------------
// Dushman tanklarini yo'q qiling, o'qlaridan qoching. G'isht devorlarni o'q bilan buzish mumkin, temir devorlarni — yo'q.
export function tank(R) {
  const W = 13, H = 17, SP = .085;
  const g = { W, H, rate: 40, score: 0, over: false, held: new Set(), action: { icon: "💥", label: "Otish" } };
  let wall, me, foes, shots, boom, lives, t, kills, wave, inv;
  const DV = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  const rotOf = d => Math.atan2(-d[0], -d[1]);
  const solid = (x, y) => { const a = Math.floor(x), b = Math.floor(y); if (a < 0 || b < 0 || a >= W || b >= H) return 2; return wall[b * W + a]; };
  const free = (o, x, y) => { const e = .04; for (const [px, py] of [[x + e, y + e], [x + .95 - e, y + e], [x + e, y + .95 - e], [x + .95 - e, y + .95 - e]]) if (solid(px, py)) return false;
    return ![me, ...foes].some(q => q && q !== o && !q.dead && Math.abs(q.x - x) < .95 && Math.abs(q.y - y) < .95); };
  function build() {
    wall = new Uint8Array(W * H);
    for (let y = 2; y < H - 3; y++) for (let x = 0; x < W; x++) {
      if ((x % 2 === 1) && y % 4 !== 1 && R.rnd() < .8) wall[y * W + x] = 1;
      if (y === 8 && (x === 3 || x === 9)) wall[y * W + x] = 2;
    }
  }
  g.init = () => { build(); me = { x: 6, y: H - 1, d: [0, -1], cool: 0 }; foes = []; shots = []; boom = []; lives = 3; t = 0; kills = 0; wave = 1; inv = 0; g.score = 0; g.over = false; };
  function shoot(o, mine) { if (o.cool > 0) return; o.cool = mine ? 14 : 50; shots.push({ x: o.x + .5 + o.d[0] * .5, y: o.y + .5 + o.d[1] * .5, d: o.d, mine }); if (mine) R.beep("tap"); }
  g.key = k => { if (k === "ok") shoot(me, true); };
  function moveTank(o, d, sp) {
    o.d = d; let nx = o.x + d[0] * sp, ny = o.y + d[1] * sp;
    if (d[0]) ny += (Math.round(o.y) - o.y) * .3; else nx += (Math.round(o.x) - o.x) * .3; // qatorga to'g'rilash
    if (free(o, nx, ny)) { o.x = nx; o.y = ny; return true; } return false;
  }
  g.tick = () => {
    t++; if (inv) inv--; if (me.cool) me.cool--;
    const k = ["u", "d", "l", "r"].find(k => g.held.has(k)); if (k) moveTank(me, DV[k], SP);
    if (foes.length < Math.min(4, 1 + wave) && t % 90 === 0) { const x = [0, 6, 12][R.rnd() * 3 | 0]; if (free(null, x, 0)) foes.push({ x, y: 0, d: [0, 1], cool: 40, turn: 0 }); }
    for (const f of foes) {
      if (f.cool) f.cool--;
      if (--f.turn <= 0 || !moveTank(f, f.d, SP * .7)) { f.turn = 30 + R.rnd() * 60; const ds = Object.values(DV); f.d = R.rnd() < .4 ? (Math.abs(me.x - f.x) > Math.abs(me.y - f.y) ? [Math.sign(me.x - f.x), 0] : [0, Math.sign(me.y - f.y)]) : ds[R.rnd() * 4 | 0]; }
      if (R.rnd() < .02) shoot(f, false);
    }
    for (const s of shots) {
      s.x += s.d[0] * .35; s.y += s.d[1] * .35;
      const w = solid(s.x, s.y);
      if (w) { s.dead = 1; if (w === 1) { wall[Math.floor(s.y) * W + Math.floor(s.x)] = 0; } boom.push({ x: s.x, y: s.y, t: 8 }); continue; }
      if (s.mine) { for (const f of foes) if (!f.dead && s.x > f.x && s.x < f.x + 1 && s.y > f.y && s.y < f.y + 1) { f.dead = 1; s.dead = 1; kills++; g.score += 100; boom.push({ x: f.x + .5, y: f.y + .5, t: 16 }); R.beep("bonus"); R.buzz("ok"); if (kills % 5 === 0) wave++; } }
      else if (!inv && s.x > me.x && s.x < me.x + 1 && s.y > me.y && s.y < me.y + 1) { s.dead = 1; lives--; inv = 70; R.beep("die"); R.buzz("error"); boom.push({ x: me.x + .5, y: me.y + .5, t: 16 }); if (lives <= 0) g.over = true; }
    }
    shots = shots.filter(s => !s.dead); foes = foes.filter(f => !f.dead);
    boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0);
    g.info = `❤️ ${lives} · 🎯 ${kills}`;
  };
  g.scene = S => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = wall[y * W + x]; if (v) S.add("box", x, y, 1, 1, v === 1 ? 11 : 12, { hgt: v === 1 ? .75 : .95 }); }
    for (const f of foes) S.add("tank", f.x, f.y, 1, 1, 3, { rot: rotOf(f.d) });
    if (!(inv && (inv >> 2) % 2)) S.add("tank", me.x, me.y, 1, 1, 1, { rot: rotOf(me.d) });
    for (const s of shots) S.add("bullet", s.x - .15, s.y - .15, .3, .3, s.mine ? 2 : 5, { lift: .3 });
    for (const b of boom) { const r = (16 - b.t) * .05; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; S.add("spark", b.x + Math.cos(a) * r - .1, b.y + Math.sin(a) * r - .1, .2, .2, k % 2 ? 2 : 5); } }
  };
  g.hint = "◀ ▲ ▶ ▼ bilan yuring, 💥 bilan oting. G'isht devorni buzish mumkin, temir devorni — yo'q. Dushman tanklarini yo'q qiling!";
  return g;
}

// ---------------- 🎾 TENNIS ----------------
// Kompyuterga qarshi. Raketka bilan to'pni qaytaring. 7 ochko olgan yutadi.
export function tennis(R) {
  const W = 11, H = 18, PW = 2.6, BS = .7;
  const g = { W, H, rate: 60, score: 0, over: false, held: new Set(), touch: "follow", action: null };
  let me, ai, ball, mine, theirs, serve, wait;
  function newBall(dir) { ball = { x: W / 2 - BS / 2, y: H / 2 - BS / 2, vx: (R.rnd() - .5) * .14, vy: .15 * dir }; wait = 50; }
  g.init = () => { me = W / 2 - PW / 2; ai = me; mine = 0; theirs = 0; g.score = 0; g.over = false; serve = 1; newBall(1); };
  g.key = () => {};
  g.tick = () => {
    me = cl(steer(g, me, PW, W, .3), 0, W - PW);
    const tx = ball.x + BS / 2 - PW / 2, aiSp = .09 + mine * .012;
    ai += cl(tx - ai, -aiSp, aiSp); ai = cl(ai, 0, W - PW);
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
    if (mine >= 7 || theirs >= 7) { if (mine >= 7) g.score += 500; g.over = true; }
    g.info = `Siz ${mine} : ${theirs} Kompyuter`;
  };
  g.scene = S => {
    for (let x = 0; x < W; x += 1) S.add("stripe", x + .4, H / 2 - .6, .2, 1.2, 9, { rot: Math.PI / 2 });
    S.add("paddle", ai, .9, PW, .7, 3);
    S.add("paddle", me, H - 1.6, PW, .7, 1);
    S.add("ball", ball.x, ball.y, BS, BS, 2, { lift: .1 });
  };
  g.hint = "Barmog'ingizni yurgizib pastki raketkani boshqaring. To'pni raketka chetiga tegizsangiz — burchak ostida ketadi. 7 ochkogacha!";
  return g;
}

// Ranglar va sahna sozlamalari
const P = { 7: "#4a5a8a", 8: "#e8ecff", 9: "#9aa3c0" };
export const RETRO = {
  snake: { name: "Ilon", icon: "🐍", make: snake, about: "Olma yeb uzaying, bonus qo'ng'izni tuting", stage: { sky: "#0b2418", floor: "#1d5c38", ground: "#0b2418", gridColor: "#bfffd9", tilt: 30 },
    pal: { ...P, 1: "#3ddc84", 2: "#7dff6b", 3: "#2fb868", 4: "#ffd23f" } },
  bounce: { name: "Koptok", icon: "🔴", make: bounce, about: "Sakrab yuqoriga chiqing, tikonlardan qoching", stage: { sky: "#7cc6ff", floor: "#cfe9ff", ground: "#6fb36a", vertical: true, tilt: 6, grid: false },
    pal: { ...P, 1: "#5ad1ff", 3: "#ff2a3d", 4: "#ffd23f", 5: "#ff7a3d" } },
  space: { name: "Kosmik hujum", icon: "🚀", make: space, about: "Dushman kemalarini uring", stage: { sky: "#03030c", floor: "#0b0b1f", ground: "#03030c", grid: false, tilt: 26 },
    pal: { ...P, 1: "#7fd8ff", 2: "#fff27a", 3: "#ff4d6d", 4: "#b46bff", 5: "#ff9a3d", 9: "#ffffff" } },
  race: { name: "Poyga", icon: "🏎", make: race, about: "Qarshi mashinalarni aylanib o'ting", stage: { sky: "#9fd3ff", floor: "#2b2f36", ground: "#5fa860", grid: false, tilt: 52, camZ: 3 },
    pal: { ...P, 1: "#ff3b30", 3: "#3b82f6", 4: "#ffd23f", 5: "#ff3b30", 6: "#22c55e", 7: "#f5f5f5", 8: "#f5f5f5", 9: "#ffffff" } },
  blocks: { name: "Bloklar", icon: "🧱", make: blocks, about: "Qatorlarni to'ldirib o'chiring", stage: { sky: "#0a1226", floor: "#141f42", ground: "#0a1226", tilt: 22 },
    pal: { ...P, 11: "#38d6ff", 12: "#ffd23f", 13: "#b46bff", 14: "#3ddc84", 15: "#ff4d6d", 16: "#4d7cff", 17: "#ff9a3d" } },
  breakout: { name: "G'isht sindir", icon: "🏓", make: breakout, about: "To'p bilan g'ishtlarni sindiring", stage: { sky: "#170a1f", floor: "#241036", ground: "#12081a", tilt: 26 },
    pal: { ...P, 1: "#e8ecff", 2: "#ffd23f", 7: "#5a4a8a", 11: "#ff4d6d", 12: "#ff9a3d", 13: "#ffd23f", 14: "#3ddc84", 15: "#38d6ff", 16: "#b46bff" } },
  mines: { name: "Mina", icon: "💣", make: mines, about: "Minalarni toping, hamma katakni oching", stage: { sky: "#12161f", floor: "#1b2230", ground: "#0d1118", grid: false, tilt: 20 },
    pal: { ...P, 1: "#4f7cff", 2: "#5b88ff", 8: "#d9dfef" } },
  tank: { name: "Tank", icon: "🪖", make: tank, about: "Dushman tanklarini yo'q qiling", stage: { sky: "#1b1f14", floor: "#3b4a2a", ground: "#20281a", grid: false, tilt: 28 },
    pal: { ...P, 1: "#e2b93b", 2: "#fff27a", 3: "#8fa3b8", 5: "#ff7a3d", 11: "#b5552e", 12: "#9aa3b5" } },
  tennis: { name: "Tennis", icon: "🎾", make: tennis, about: "Kompyuterga qarshi 7 ochkogacha", stage: { sky: "#0f2a1f", floor: "#2f7d4a", ground: "#14301f", grid: false, tilt: 34 },
    pal: { ...P, 1: "#ff6a3d", 2: "#e8ff3b", 3: "#3b82f6", 9: "#ffffff" } },
};
