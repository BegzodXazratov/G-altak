// Retro bo'limidagi "katta" o'yinlar: har biri o'z qoidalari (make) va o'z 2D chizuvchisi (draw) bilan.
// Ilon (Nokia uslubi, bosqichli labirintlar), Poyga (trassada raqiblar bilan), Diamond Rush, Koptok sarguzashti, Tank chizuvi.
// Chizuvchi interfeysi: draw(ctx, g, w, h, t) — ctx o'lchami piksel (dpr hisobga olingan).

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

// =====================================================================
// 🐍 ILON — Nokia 3310'dagidek: har bosqichda yangi labirint, tezlik oshadi
// =====================================================================
const SW = 15, SH = 21;
// Labirintlar: set(x, y) devor qo'yadi. Chekkada devor bo'lmasa, ilon narigi tomondan chiqadi (Nokia'dagidek).
const hline = (set, x0, x1, y) => { for (let x = x0; x <= x1; x++) set(x, y); }, vline = (set, x, y0, y1) => { for (let y = y0; y <= y1; y++) set(x, y); };
const border = set => { hline(set, 0, SW - 1, 0); hline(set, 0, SW - 1, SH - 1); vline(set, 0, 0, SH - 1); vline(set, SW - 1, 0, SH - 1); };
const MAZES = [
  { name: "Ochiq dala", walls() {} },
  { name: "Quti", walls: border },
  { name: "Tunnel", walls(set) {
    for (let x = 0; x < SW; x++) if (x < 5 || x > 9) { set(x, 0); set(x, SH - 1); }
    for (let y = 0; y < SH; y++) if (y < 8 || y > 12) { set(0, y); set(SW - 1, y); }
    hline(set, 3, 11, 5); hline(set, 3, 11, 14);
  } },
  { name: "Tegirmon", walls(set) {
    vline(set, 7, 4, 13); hline(set, 3, 11, 9);
    for (const [cx, cy, sx, sy] of [[2, 2, 1, 1], [12, 2, -1, 1], [2, 19, 1, -1], [12, 19, -1, -1]]) for (let k = 0; k < 3; k++) { set(cx + sx * k, cy); set(cx, cy + sy * k); }
  } },
  { name: "Relslar", walls(set) {
    hline(set, 0, SW - 1, 0); hline(set, 0, SW - 1, SH - 1);
    for (const x of [3, 11]) { vline(set, x, 3, 8); vline(set, x, 11, 15); }
    hline(set, 6, 8, 10);
  } },
  { name: "Xonalar", walls(set) {
    border(set);
    for (let x = 0; x < SW; x++) if (x !== 3 && x !== 11) set(x, 10);
    for (let y = 0; y < SH; y++) if (y !== 5 && y !== 15) set(7, y);
  } },
  { name: "Spiral", walls(set) {
    border(set);
    hline(set, 3, 11, 3); vline(set, 11, 3, 14); hline(set, 5, 11, 14); vline(set, 3, 5, 14); hline(set, 3, 9, 5); vline(set, 9, 5, 11);
  } },
  { name: "Qafaslar", walls(set) {
    for (const cx of [3, 7, 11]) for (const cy of [4, 9, 14]) { set(cx - 1, cy - 1); set(cx + 1, cy - 1); set(cx - 1, cy + 1); set(cx + 1, cy + 1); }
    for (let x = 0; x < SW; x++) if (x % 4 !== 1) { set(x, 0); set(x, SH - 1); }
  } },
];
const SNAKE_START = { x: 5, y: 17 }; // har labirintda shu qator bo'sh qoldiriladi

export function snakeN(R) {
  const W = SW, H = SH;
  const g = { W, H, rate: 7, score: 0, over: false, held: new Set(), action: null };
  let walls, body, dir, queue, food, bonus, eaten, goal, dying, grow, fat, maze, nextT, reach;
  const wallAt = (x, y) => walls[y * W + x] === 1;
  function buildMaze(i) {
    walls = new Uint8Array(W * H);
    MAZES[i % MAZES.length].walls((x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) walls[y * W + x] = 1; });
    for (let x = 1; x <= 10; x++) walls[SNAKE_START.y * W + x] = 0; // boshlanish yo'lagi doim ochiq
    // boshdan yetib boriladigan kataklar (ovqat faqat shu yerlarga chiqadi)
    reach = new Uint8Array(W * H); const st = [SNAKE_START.y * W + SNAKE_START.x]; reach[st[0]] = 1;
    while (st.length) { const k = st.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = (x + dx + W) % W, ny = (y + dy + H) % H, nk = ny * W + nx; if (!reach[nk] && !walls[nk]) { reach[nk] = 1; st.push(nk); } } }
  }
  const occupied = (x, y) => body.some(b => b[0] === x && b[1] === y);
  const free = () => { for (let k = 0; k < 2000; k++) { const x = R.rnd() * W | 0, y = R.rnd() * H | 0; if (reach[y * W + x] && !occupied(x, y) && !(food && food[0] === x && food[1] === y) && !(bonus && bonus.x === x && bonus.y === y)) return [x, y]; } return [SNAKE_START.x + 3, SNAKE_START.y]; };
  function startLevel() {
    buildMaze(maze); const { x, y } = SNAKE_START;
    body = [[x, y], [x - 1, y], [x - 2, y], [x - 3, y]]; dir = [1, 0]; queue = []; grow = 0; fat = []; bonus = null; food = null; food = free();
    eaten = 0; goal = 8 + Math.min(6, g.level); g.rate = Math.min(15, 6 + g.level * .8); nextT = 0;
  }
  g.init = (m, lv = 1) => { g.level = lv; maze = lv - 1; g.score = 0; g.over = false; dying = 0; startLevel(); }; // lv — tanlangan bosqichdan boshlash
  const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  g.key = k => {
    const d = DIRS[k]; if (!d || dying || nextT) return;
    const last = queue.length ? queue[queue.length - 1] : dir;
    if ((last[0] + d[0] === 0 && last[1] + d[1] === 0) || (last[0] === d[0] && last[1] === d[1])) return;
    if (queue.length < 2) queue.push(d);
  };
  g.tick = () => {
    if (dying) { if (--dying === 0) g.over = true; return; }
    if (nextT) { if (--nextT === 0) { g.level++; maze++; startLevel(); } return; }
    if (queue.length) dir = queue.shift();
    const h = [(body[0][0] + dir[0] + W) % W, (body[0][1] + dir[1] + H) % H];
    const hitSelf = body.some((b, i) => (i < body.length - 1 || grow) && b[0] === h[0] && b[1] === h[1]);
    if (wallAt(h[0], h[1]) || hitSelf) { dying = 14; R.beep("die"); R.buzz("error"); return; }
    body.unshift(h); if (grow) grow--; else body.pop();
    fat = fat.filter(f => occupied(f[0], f[1]));
    if (h[0] === food[0] && h[1] === food[1]) {
      eaten++; grow++; fat.push([h[0], h[1]]); g.score += 7 + g.level * 3; R.beep("eat"); R.buzz("light");
      if (eaten >= goal) { nextT = 22; g.score += 50 * g.level; g.banner = `${g.level + 1}-bosqich: ${MAZES[(maze + 1) % MAZES.length].name}`; R.beep("bonus"); return; }
      food = free();
      if (eaten % 5 === 0 && !bonus) { const p = free(); bonus = { x: p[0], y: p[1], t: 36, kind: (eaten / 5) % 4 | 0 }; R.beep("bonus"); }
    }
    if (bonus) {
      if (h[0] === bonus.x && h[1] === bonus.y) { g.score += 10 + bonus.t * 2; grow += 2; fat.push([h[0], h[1]]); bonus = null; R.beep("bonus"); R.buzz("ok"); }
      else if (--bonus.t <= 0) bonus = null;
    }
  };
  Object.defineProperty(g, "info", { get: () => `${g.level}-bosqich · ${MAZES[maze % MAZES.length].name} · 🍎 ${eaten}/${goal}${bonus ? ` · 🕷 ${bonus.t}` : ""}` });
  g.view = () => ({ walls, body, dir, food, bonus, fat, dying, W, H, nextT, aheadFood: food && (body[0][0] + dir[0] + W) % W === food[0] && (body[0][1] + dir[1] + H) % H === food[1] });
  g.hint = "Barmog'ingizni ekranda istalgan tomonga suring — ilon o'sha tomonga buriladi. Har bosqichda ma'lum miqdorda olma yeng: keyingi labirint ochiladi va tezlik oshadi. Chekkada devor bo'lmasa, narigi tomondan chiqasiz!";
  return g;
}

// Nokia LCD ko'rinishi: yashil ekran, to'q piksellar
const BONUS_SPR = [ // 7x5 piksel maxluqlar (o'rgimchak, sichqon, qo'ng'iz, baliq)
  ["1.1.1.1", ".11111.", "1111111", ".11111.", "1.1.1.1"],
  ["..11...", ".1111.1", "1111111", ".11111.", "1...1.."],
  [".1...1.", "..111..", ".11111.", "1111111", ".1.1.1."],
  ["1..111.", "1111.11", "1111111", "1..111.", "......."],
];
export function drawSnake(ctx, g, w, h, t) {
  const v = g.view(), W = v.W, H = v.H;
  const s = Math.min(w / W, h / H), ox = (w - W * s) / 2, oy = (h - H * s) / 2, u = s / 5;
  const bg = ctx.createLinearGradient(0, 0, w, h); bg.addColorStop(0, "#b9d66c"); bg.addColorStop(1, "#8fb544");
  ctx.fillStyle = "#1c2412"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = bg; ctx.fillRect(ox, oy, W * s, H * s);
  // LCD piksel to'ri
  ctx.fillStyle = "rgba(40,60,20,.07)";
  for (let x = 0; x <= W * 5; x++) ctx.fillRect(ox + x * u - .5, oy, 1, H * s);
  for (let y = 0; y <= H * 5; y++) ctx.fillRect(ox, oy + y * u - .5, W * s, 1);
  const ink = "#24301a", inkL = "rgba(36,48,26,.28)";
  const px = (x, y, n = 1, m = 1) => ctx.fillRect(ox + x * u + .3, oy + y * u + .3, n * u - .6, m * u - .6);
  // devorlar: g'isht naqshli bloklar
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (v.walls[y * W + x]) {
    ctx.fillStyle = ink; px(x * 5, y * 5, 5, 5);
    ctx.fillStyle = "#9fc254"; px(x * 5 + 1, y * 5 + 1); px(x * 5 + 3, y * 5 + 3);
  }
  // soya (LCD "arvoh"i)
  ctx.fillStyle = inkL;
  if (!(v.dying && (v.dying >> 1) % 2)) {
    const body = v.body, n = body.length, isFat = (x, y) => v.fat.some(f => f[0] === x && f[1] === y);
    const link = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return [Math.abs(dx) > 1 ? -Math.sign(dx) : dx, Math.abs(dy) > 1 ? -Math.sign(dy) : dy]; };
    const m = s * .1;
    for (let i = n - 1; i >= 0; i--) {
      const [x, y] = body[i], X = ox + x * s, Y = oy + y * s, fatC = isFat(x, y) && i > 0;
      const nb = []; if (i > 0) nb.push(link(body[i], body[i - 1])); if (i < n - 1) nb.push(link(body[i], body[i + 1]));
      const inset = fatC ? -s * .04 : i === n - 1 ? s * .2 : m;
      let x0 = X + inset, y0 = Y + inset, x1 = X + s - inset, y1 = Y + s - inset;
      for (const [ex, ey] of nb) { if (ex < 0) x0 = X; if (ex > 0) x1 = X + s; if (ey < 0) y0 = Y; if (ey > 0) y1 = Y + s; }
      ctx.fillStyle = ink; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (i > 0 && i < n - 1) { ctx.fillStyle = "#a9cb5c"; const q = s * .16; ctx.fillRect(X + s / 2 - q / 2 + (i % 2 ? -q : q), Y + s / 2 - q / 2, q, q); } // naqsh
      if (i === 0) { // bosh: ko'zlar va og'iz
        const [dx, dy] = v.dir, cx = X + s / 2, cy = Y + s / 2, q = s * .17;
        ctx.fillStyle = "#c8e27a";
        for (const k of [-1, 1]) ctx.fillRect(cx + dx * s * .12 - dy * k * s * .2 - q / 2, cy + dy * s * .12 + dx * k * s * .2 - q / 2, q, q);
        if (v.aheadFood) { ctx.fillStyle = "#a9cb5c"; ctx.fillRect(cx + dx * s * .32 - s * .1, cy + dy * s * .32 - s * .1, s * .2 + Math.abs(dy) * s * .2, s * .2 + Math.abs(dx) * s * .2); }
      }
    }
  }
  // olma: piksel olma
  if (v.food && !v.nextT) { const X = v.food[0] * 5, Y = v.food[1] * 5; ctx.fillStyle = ink; px(X + 1, Y + 1, 3, 3); px(X + 2, Y + 4); px(X, Y + 2, 5, 1); px(X + 2, Y, 1, 1); px(X + 3, Y - .4, 1, .6); }
  // bonus maxluq
  if (v.bonus && (v.bonus.t > 8 || (t * 6 | 0) % 2)) {
    const spr = BONUS_SPR[v.bonus.kind], X = v.bonus.x * 5 - 1, Y = v.bonus.y * 5;
    ctx.fillStyle = ink; spr.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === "1") px(X + rx * (5 / 7) + .2, Y + ry, 5 / 7 + .1, 1); }));
  }
  if (v.nextT) { ctx.fillStyle = "rgba(36,48,26,.75)"; ctx.font = `800 ${Math.round(s * 1.1)}px monospace`; ctx.textAlign = "center"; ctx.fillText("ZO'R!", w / 2, h / 2); ctx.textAlign = "start"; }
  // ekran yaltirog'i
  const gl = ctx.createLinearGradient(0, oy, 0, oy + H * s); gl.addColorStop(0, "rgba(255,255,255,.12)"); gl.addColorStop(.4, "rgba(255,255,255,0)");
  ctx.fillStyle = gl; ctx.fillRect(ox, oy, W * s, H * s);
}

// =====================================================================
// 🏎 POYGA — yopiq trassada 3 ta raqib bilan, 3 aylana. Kamera mashina ortida (yo'l doim oldinga ketadi).
// =====================================================================
const TRACKS = [ // 0..100 koordinatalardagi tayanch nuqtalar (soat yo'nalishida)
  { name: "Oval", pts: [[20, 20], [50, 14], [80, 20], [90, 50], [80, 80], [50, 86], [20, 80], [10, 50]] },
  { name: "Ilonli yo'l", pts: [[15, 15], [45, 12], [60, 25], [80, 12], [92, 30], [80, 50], [92, 72], [75, 90], [50, 78], [30, 92], [10, 75], [22, 50], [8, 32]] },
  { name: "Tog' dovoni", pts: [[12, 12], [40, 8], [55, 30], [70, 10], [92, 18], [88, 45], [65, 55], [90, 75], [78, 94], [50, 85], [35, 60], [20, 88], [6, 60]] },
  { name: "Shahar", pts: [[10, 10], [50, 10], [55, 25], [70, 25], [75, 10], [92, 12], [90, 50], [70, 55], [90, 70], [88, 92], [50, 90], [45, 70], [25, 70], [10, 90], [8, 50]] },
  { name: "Katta halqa", pts: [[50, 5], [80, 12], [95, 40], [88, 70], [65, 92], [35, 92], [12, 70], [5, 40], [20, 12]] },
];
const SCALE = 4.6, HW = 7, LAPS = 3, VMAX = 34;
function buildTrack(def) {
  const P = def.pts.map(([x, y]) => [x * SCALE, y * SCALE]), n = P.length, raw = [];
  for (let i = 0; i < n; i++) { // Catmull-Rom
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      raw.push([.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                .5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  // har trassa ~1250 m bo'lsin (poyga 2 daqiqa atrofida)
  let len = 0; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const k = 1250 / len; for (const p of raw) { p[0] *= k; p[1] *= k; }
  // 2 metrlik teng qadamlar bilan qayta o'lchash
  const pts = [[...raw[0]]]; let acc = 0;
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]), ax = a[0], ay = a[1];
    while (acc + d >= 2) { const f = (2 - acc) / d; ax += (b[0] - ax) * f; ay += (b[1] - ay) * f; d = Math.hypot(b[0] - ax, b[1] - ay); pts.push([ax, ay]); acc = 0; }
    acc += d;
  }
  if (Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) < 1) pts.pop();
  const N = pts.length, ang = pts.map((p, i) => { const q = pts[(i + 1) % N]; return Math.atan2(q[1] - p[1], q[0] - p[0]); });
  // har nuqtadagi egrilik (keyingi 30 m ichidagi eng keskin burilish)
  const turn = ang.map((a, i) => { let d = ang[(i + 1) % N] - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d) / 2; });
  const curv = turn.map((_, i) => { let m = 0; for (let k = 0; k < 15; k++) m = Math.max(m, (turn[(i + k) % N] + turn[(i + k + 1) % N] + turn[(i + k + 2) % N]) / 3); return m; });
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return { name: def.name, pts, ang, curv, N, L: N * 2, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
export function rally(R, opt = {}) {
  const g = { W: 10, H: 16, rate: 60, score: 0, over: false, held: new Set(), touch: "joy", action: { icon: "🔥", label: "Nitro" } };
  let tr, cars, me, phase, timer, lives, nitro, deco, result, finishT, raceT = 0, round = 0, firstFin = 0;
  const net = opt.net, live = !!net; // jonli rejim: hamma o'yinchilar bitta trassada, raqiblar — tarmoqdan
  const COLORS = ["#ff3b30", "#3b82f6", "#22c55e", "#ffd23f", "#b46bff"];
  function nearest(c, wide) {
    const N = tr.N; let best = c.idx, bd = 1e9;
    const from = wide ? 0 : -12, to = wide ? N : 40;
    for (let k = from; k < to; k++) { const i = ((c.idx + k) % N + N) % N, p = tr.pts[i], d = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2; if (d < bd) { bd = d; best = i; } }
    const prev = c.idx; c.idx = best; c.off = Math.sqrt(bd);
    if (prev > N * .8 && best < N * .2) c.lap++; else if (prev < N * .2 && best > N * .8) c.lap--;
    c.prog = c.lap * N + c.idx;
  }
  function startLive() {
    round = net.room.round; const RR = net.rng(round);
    tr = buildTrack(TRACKS[(round - 1 + (net.room.seed >>> 0) % TRACKS.length) % TRACKS.length]);
    const N = tr.N, pl = [...net.room.players].sort((a, b) => a.slot - b.slot); cars = [];
    pl.forEach((p, k) => {
      const i = (N - 6 - k * 5) % N, q = tr.pts[i], a = tr.ang[i], side = k % 2 ? 2.6 : -2.6;
      const c = { x: q[0] - Math.sin(a) * side, y: q[1] + Math.cos(a) * side, a, v: 0, idx: i, lap: 0, off: 0, prog: 0, color: ["#ffd23f", "#3b82f6", "#22c55e", "#ff3b30"][p.slot], ai: false, remote: p.slot !== net.mySlot, slot: p.slot, name: p.name, lane: 0, skill: .9, done: 0, steer: 0, boost: 0 };
      cars.push(c); if (!c.remote) me = c;
    });
    for (const c of cars) { nearest(c, true); c.lap = c.idx > N / 2 ? -1 : 0; c.prog = c.lap * N + c.idx; }
    phase = "count"; timer = 190; nitro = 3; result = null; raceT = 0; firstFin = 0;
    deco = []; let tries = 0;
    while (deco.length < 260 && tries++ < 4000) {
      const x = tr.x0 - 40 + RR() * (tr.x1 - tr.x0 + 80), y = tr.y0 - 40 + RR() * (tr.y1 - tr.y0 + 80);
      let md = 1e9; for (let i = 0; i < N; i += 3) { const q = tr.pts[i]; md = Math.min(md, Math.hypot(q[0] - x, q[1] - y)); if (md < HW + 8) break; }
      if (md > HW + 8) deco.push({ x, y, r: 2.2 + RR() * 2.6, k: RR() < .78 ? 0 : RR() < .5 ? 1 : 2 });
    }
    g.action.label = `Nitro ${nitro}`;
  }
  function liveTick() {
    const room = net.room;
    if (room.status === "done") { g.over = true; g.finalHtml = opt.finalHtml?.(room, net.mySlot) || ""; return true; }
    if (room.round !== round) { startLive(); g.banner = `${round}-poyga: ${tr.name}`; return true; }
    // raqiblar: tarmoqdan kelgan pozitsiya (silliq)
    for (const c of cars) if (c.remote) {
      const p = net.pos(c.slot), st = net.peers[c.slot]?.st;
      if (p) { c.x = p.x; c.y = p.y; c.a = p.a; }
      if (st && st.r === round) { c.v = st.v || 0; c.prog = st.p ?? c.prog; c.lap = Math.floor(c.prog / tr.N); c.done = st.f || 0; c.boost = st.b ? 1 : 0; }
    }
    net.step({ r: round, x: +me.x.toFixed(2), y: +me.y.toFixed(2), a: +me.a.toFixed(3), v: +me.v.toFixed(1), p: me.prog, f: me.done, b: me.boost ? 1 : 0 });
    const mine = room.players.find(p => p.slot === net.mySlot); g.score = mine?.pts || 0;
    return false;
  }
  function startRace() {
    if (live) return startLive();
    tr = buildTrack(TRACKS[(g.level - 1) % TRACKS.length]);
    const N = tr.N; cars = [];
    for (let k = 0; k < 4; k++) {
      const i = (N - 6 - k * 5) % N, p = tr.pts[i], a = tr.ang[i], side = k % 2 ? 2.6 : -2.6;
      cars.push({ x: p[0] - Math.sin(a) * side, y: p[1] + Math.cos(a) * side, a, v: 0, idx: i, lap: 0, off: 0, prog: 0, color: COLORS[k], ai: k > 0,
        lane: [-3, 1.2, -1.2, 3][k] + (R.rnd() - .5), skill: Math.min(.99, .82 + g.level * .03 + R.rnd() * .05), done: 0, steer: 0, boost: 0 });
    }
    me = cars[3]; me.ai = false; cars[0].ai = true; me.color = COLORS[0]; cars[0].color = COLORS[4]; // biz eng orqadan boshlaymiz
    for (const c of cars) { nearest(c, true); c.lap = c.idx > N / 2 ? -1 : 0; c.prog = c.lap * N + c.idx; }
    phase = "count"; timer = 190; nitro = 3; result = null; finishT = 0;
    // daraxtlar va bezaklar (trassadan uzoqroqda)
    deco = []; let tries = 0;
    while (deco.length < 260 && tries++ < 4000) {
      const x = tr.x0 - 40 + R.rnd() * (tr.x1 - tr.x0 + 80), y = tr.y0 - 40 + R.rnd() * (tr.y1 - tr.y0 + 80);
      let md = 1e9; for (let i = 0; i < N; i += 3) { const p = tr.pts[i]; md = Math.min(md, Math.hypot(p[0] - x, p[1] - y)); if (md < HW + 8) break; }
      if (md > HW + 8) deco.push({ x, y, r: 2.2 + R.rnd() * 2.6, k: R.rnd() < .78 ? 0 : R.rnd() < .5 ? 1 : 2 });
    }
    g.action.label = `Nitro ${nitro}`;
  }
  g.init = (m, lv = 1) => { g.level = live ? 1 : lv; g.score = 0; g.over = false; lives = 3; startRace(); };
  g.key = k => { if (k === "ok" && phase === "race" && nitro > 0 && !me.boost) { nitro--; me.boost = 120; g.action.label = `Nitro ${nitro}`; R.beep("bonus"); R.buzz("ok"); } };
  function drive(c, steer, gas, brake) {
    const onRoad = c.off < HW + .6, vmax = (onRoad ? VMAX : 15) * (c.ai ? c.skill : 1) * (c.boost ? 1.38 : 1);
    const dt = 1 / 60;
    if (brake) c.v -= 30 * dt; else if (gas) c.v += (c.v < vmax ? 16 * (1 - c.v / (vmax + 6)) + 4 : -(c.v - vmax) * 2) * dt;
    c.v -= c.v * (onRoad ? .05 : .9) * dt; c.v = clamp(c.v, 0, 60);
    c.steer += (steer - c.steer) * .25;
    const w = 2.6 * (1 - .4 * Math.min(1, c.v / VMAX)) * Math.min(1, c.v / 6);
    c.a += c.steer * w * dt;
    c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt;
    if (c.boost) c.boost--;
    nearest(c);
    if (c.off > HW + 6) { // shina to'sig'i: orqaga itaradi
      const p = tr.pts[c.idx], f = (c.off - HW - 6) / c.off; c.x += (p[0] - c.x) * f; c.y += (p[1] - c.y) * f; c.v *= .9;
      if (c === me && c.v > 10) R.buzz("light");
    }
  }
  function aiSteer(c) {
    const N = tr.N, look = 5 + Math.round(c.v * .28), i = (c.idx + look) % N, p = tr.pts[i], a = tr.ang[i];
    const tx = p[0] - Math.sin(a) * c.lane, ty = p[1] + Math.cos(a) * c.lane;
    let d = Math.atan2(ty - c.y, tx - c.x) - c.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const k = tr.curv[(c.idx + 4) % N], vt = Math.min(VMAX * c.skill, 1.9 / (k + .028));
    return { steer: clamp(d * 3, -1, 1), gas: c.v < vt, brake: c.v > vt + 4 };
  }
  g.tick = () => {
    if (live && liveTick()) return;
    if (phase === "count") { if (timer % 60 === 10 && timer > 20) R.beep("tap"); if (--timer <= 0) { phase = "race"; R.beep("bonus"); } return; }
    if (phase === "end" && live) { /* yangi raundni kutamiz */ }
    else if (phase === "end") { if (--timer <= 0) { if (result.next) { g.level++; startRace(); g.banner = `${g.level}-poyga: ${tr.name}`; } else if (lives <= 0) g.over = true; else { startRace(); g.banner = `Qayta urinish: ${tr.name}`; } } }
    for (const c of cars) {
      if (c.remote) continue;
      if (c.done && c !== me) { const s = aiSteer(c); drive(c, s.steer, true, c.v > 18); continue; }
      if (c.ai || (phase === "end" && c === me)) { const s = aiSteer(c); drive(c, s.steer, s.gas, s.brake); }
      else {
        let st = 0; if (g.joy) st = Math.abs(g.joy.x) > .12 ? clamp(g.joy.x * 1.25, -1, 1) : 0;
        if (g.held.has("l")) st = -1; if (g.held.has("r")) st = 1;
        const brake = g.held.has("d") || (g.joy && g.joy.y > .6);
        drive(c, st, !brake, brake);
      }
    }
    // mashinalar to'qnashuvi (jonli rejimda faqat o'zimiz itariladi)
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (live) { if (d < 3.2 && d > .01 && (a === me || b === me)) { const o = a === me ? b : a, s2 = a === me ? -1 : 1, p = (3.2 - d); me.x += s2 * dx / d * p; me.y += s2 * dy / d * p; me.v *= .985; if (phase === "race") R.buzz("light"); void o; } continue; }
      if (d < 3.4 && d > .01) { const p = (3.4 - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
        const rel = (Math.cos(a.a) * a.v - Math.cos(b.a) * b.v) * nx + (Math.sin(a.a) * a.v - Math.sin(b.a) * b.v) * ny; if (rel > 0) { const back = a.prog < b.prog ? a : b; back.v -= Math.min(back.v, rel * .6); } if ((a === me || b === me) && phase === "race") R.buzz("light"); }
    }
    if (phase === "race" && live) {
      raceT++;
      if (!me.done && me.lap >= LAPS) { me.done = raceT; R.beep("bonus"); R.buzz("ok"); }
      const act = cars.filter(c => !c.remote || net.fresh(c.slot)), fin = act.filter(c => c.done);
      if (fin.length && !firstFin) firstFin = raceT;
      if (fin.length && (fin.length === act.length || raceT - firstFin > 60 * 20)) {
        phase = "end"; const order = fin.sort((a, b) => a.done - b.done), pts = {};
        order.forEach((c, i) => pts[c.slot] = [3, 2, 1, 0][i] || 0);
        result = { pos: order.indexOf(me) + 1 || act.length, next: true, live: true };
        if (net.leader()) net.submit(round, { pts, winner: order[0]?.slot ?? null });
      }
    } else if (phase === "race") {
      for (const c of cars) if (!c.done && c.lap >= LAPS) c.done = ++finishT;
      if (me.done) {
        const pos = 1 + cars.filter(c => c !== me && c.done && c.done < me.done).length;
        const pts = [600, 350, 180, 0][pos - 1] * g.level;
        g.score += pts; phase = "end"; timer = 150;
        result = { pos, next: pos <= 3 };
        if (pos > 3) { lives--; R.beep("die"); R.buzz("error"); } else { R.beep("bonus"); R.buzz("ok"); }
      }
    }
  };
  const posOf = c => 1 + cars.filter(o => o !== c && (o.done && (!c.done || o.done < c.done) || (!o.done && !c.done && o.prog > c.prog))).length;
  Object.defineProperty(g, "info", { get: () => live ? `${round}/${net.room.rounds}-poyga · ${tr.name}` : `${g.level}-poyga · ${tr.name} · ❤️ ${lives}` });
  g.view = () => ({ tr, cars, me, phase, timer, result, deco, pos: posOf(me), lap: clamp(me.lap + 1, 1, LAPS), nitro, lives, live,
    board: live ? [...cars].sort((a, b) => posOf(a) - posOf(b)).map(c => ({ name: c.name, color: c.color, me: c === me, done: c.done })) : null, n: cars.length });
  g.hint = "Barmog'ingizni ekranga qo'yib chapga-o'ngga suring — mashina buriladi. Pastga torting — tormoz. 🔥 tugmasi — nitro (har poygada 3 ta). 3 aylanada birinchi uchlikka kiring — keyingi trassa ochiladi!";
  return g;
}

function drawCar(ctx, c, t) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a + Math.PI / 2);
  ctx.fillStyle = "rgba(0,0,0,.35)"; rr(ctx, -1.05 + .35, -2.2 + .45, 2.1, 4.5, .8); ctx.fill(); // soya
  ctx.fillStyle = "#15161a"; for (const [x, y] of [[-1.12, -1.45], [.82, -1.45], [-1.12, .95], [.82, .95]]) ctx.fillRect(x, y, .3, .85); // g'ildiraklar
  const body = ctx.createLinearGradient(-1, 0, 1, 0); body.addColorStop(0, c.color); body.addColorStop(.5, "#ffffff"); body.addColorStop(.56, c.color); body.addColorStop(1, c.color);
  ctx.fillStyle = c.color; rr(ctx, -1, -2.2, 2, 4.4, .7); ctx.fill();
  ctx.globalAlpha = .35; ctx.fillStyle = body; rr(ctx, -1, -2.2, 2, 4.4, .7); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = "#1d2433"; ctx.beginPath(); ctx.moveTo(-.8, -.9); ctx.lineTo(.8, -.9); ctx.lineTo(.65, -.15); ctx.lineTo(-.65, -.15); ctx.fill(); // old oyna
  ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(-.55, -.85, .35, .55);
  ctx.fillStyle = "rgba(0,0,0,.18)"; rr(ctx, -.68, -.12, 1.36, 1.3, .25); ctx.fill(); // tom
  ctx.fillStyle = "#1d2433"; ctx.fillRect(-.7, 1.2, 1.4, .4); // orqa oyna
  ctx.fillStyle = "#fff7c2"; ctx.fillRect(-.85, -2.18, .45, .2); ctx.fillRect(.4, -2.18, .45, .2); // faralar
  ctx.fillStyle = "#ff2a2a"; ctx.fillRect(-.85, 2.0, .4, .16); ctx.fillRect(.45, 2.0, .4, .16);
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(-.12, -2.15, .24, 4.3); // poyga chizig'i
  if (c.boost) { ctx.fillStyle = (t * 20 | 0) % 2 ? "#ffd23f" : "#ff6a3d"; ctx.beginPath(); ctx.moveTo(-.5, 2.2); ctx.lineTo(0, 3.6 + Math.random()); ctx.lineTo(.5, 2.2); ctx.fill(); }
  ctx.restore();
}
export function drawRally(ctx, g, w, h, t) {
  const v = g.view(), tr = v.tr, me = v.me;
  const scale = w / (30 + Math.min(14, me.v * .35)); // tezlikda biroz uzoqlashadi
  ctx.fillStyle = "#4f9a3e"; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h * .7); ctx.scale(scale, scale); ctx.rotate(-Math.PI / 2 - me.a); ctx.translate(-me.x, -me.y);
  const viewR = Math.hypot(w, h) / scale * .8;
  // o't naqshi (chiziqlar)
  ctx.fillStyle = "#58a646";
  const gx = Math.floor((me.x - viewR) / 16), gy = Math.floor((me.y - viewR) / 16);
  for (let i = gx; i < gx + viewR / 8 + 2; i++) for (let j = gy; j < gy + viewR / 8 + 2; j++) if ((i + j) % 2 === 0) ctx.fillRect(i * 16, j * 16, 16, 16);
  // trassa: ko'rinadigan bo'laklar
  const near = tr.pts.map(p => Math.abs(p[0] - me.x) < viewR + 20 && Math.abs(p[1] - me.y) < viewR + 20);
  const runs = []; let cur = null;
  for (let k = 0; k <= tr.N; k++) { const i = k % tr.N; if (near[i]) { if (!cur) { cur = [tr.pts[(i - 1 + tr.N) % tr.N]]; runs.push(cur); } cur.push(tr.pts[i]); } else if (cur) { cur.push(tr.pts[i]); cur = null; } }
  const path = () => { ctx.beginPath(); for (const r of runs) { ctx.moveTo(r[0][0], r[0][1]); for (const p of r) ctx.lineTo(p[0], p[1]); } };
  ctx.lineJoin = "round"; ctx.lineCap = "butt";
  path(); ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = HW * 2 + 9; ctx.stroke();
  path(); ctx.strokeStyle = "#c9b98a"; ctx.lineWidth = HW * 2 + 7; ctx.stroke(); // qum yo'lak
  path(); ctx.strokeStyle = "#f4f4f4"; ctx.lineWidth = HW * 2 + 2.4; ctx.stroke();
  ctx.setLineDash([3, 3]); path(); ctx.strokeStyle = "#e0302a"; ctx.stroke(); ctx.setLineDash([]); // bordyurlar
  path(); ctx.strokeStyle = "#3a3d45"; ctx.lineWidth = HW * 2; ctx.stroke();
  path(); ctx.strokeStyle = "#eee"; ctx.lineWidth = HW * 2 - .5; ctx.stroke();
  path(); ctx.strokeStyle = "#3d4049"; ctx.lineWidth = HW * 2 - 1.1; ctx.stroke();
  ctx.setLineDash([4, 5]); path(); ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = .35; ctx.stroke(); ctx.setLineDash([]);
  // start/finish chizig'i
  { const p = tr.pts[0], a = tr.ang[0]; ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
    for (let i = -7; i < 7; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? "#fff" : "#111"; ctx.fillRect(j * 1, i, 1, 1); }
    ctx.restore(); }
  // daraxtlar
  for (const d of v.deco) {
    if (Math.abs(d.x - me.x) > viewR || Math.abs(d.y - me.y) > viewR) continue;
    if (d.k === 0) {
      ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.arc(d.x + 1, d.y + 1.2, d.r, 0, 7); ctx.fill();
      ctx.fillStyle = "#2f7a34"; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
      ctx.fillStyle = "#3f9a43"; ctx.beginPath(); ctx.arc(d.x - d.r * .25, d.y - d.r * .25, d.r * .62, 0, 7); ctx.fill();
    } else if (d.k === 1) { ctx.fillStyle = "#8d8f96"; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * .45, 0, 7); ctx.fill(); ctx.fillStyle = "#a9abb2"; ctx.beginPath(); ctx.arc(d.x - .3, d.y - .3, d.r * .25, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = "#e9e0c8"; ctx.fillRect(d.x - 2.2, d.y - 1.6, 4.4, 3.2); ctx.fillStyle = "#c0473a"; ctx.fillRect(d.x - 2.4, d.y - 1.8, 4.8, 1.2); }
  }
  for (const c of v.cars) if (c !== me) drawCar(ctx, c, t);
  drawCar(ctx, me, t);
  if (v.live) for (const c of v.cars) { if (c === me) continue; // raqib ismi (ekranga to'g'ri turadi)
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.PI / 2 + me.a); ctx.scale(1 / scale, 1 / scale);
    ctx.font = `800 ${Math.round(13 * Math.min(w, h) / 360)}px Inter, Arial`; ctx.textAlign = "center"; const tw = ctx.measureText(c.name).width + 12;
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(-tw / 2, -46 * Math.min(w, h) / 360, tw, 20 * Math.min(w, h) / 360); ctx.fillStyle = c.color; ctx.fillText(c.name, 0, -31 * Math.min(w, h) / 360); ctx.restore(); }
  ctx.restore();
  // ---- HUD ----
  const S = Math.min(w, h) / 360;
  ctx.font = `800 ${Math.round(15 * S)}px Onest, Arial, sans-serif`;
  const pill = (x, y, txt, bg = "rgba(0,0,0,.55)") => { const tw = ctx.measureText(txt).width + 18 * S; ctx.fillStyle = bg; rr(ctx, x, y, tw, 26 * S, 13 * S); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(txt, x + 9 * S, y + 18 * S); return tw; };
  const y0 = 40 * S;
  if (v.live) { // jonli rejim: o'rinlar jadvali
    pill(10 * S, y0, `🏁 ${v.lap}/${LAPS} · ${Math.round(me.v * 3.6)} km/soat`);
    v.board.forEach((b, i) => { const y = y0 + (34 + i * 28) * S; ctx.fillStyle = b.me ? "rgba(255,210,63,.85)" : "rgba(0,0,0,.55)"; rr(ctx, 10 * S, y, 150 * S, 24 * S, 12 * S); ctx.fill();
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(24 * S, y + 12 * S, 6 * S, 0, 7); ctx.fill(); ctx.fillStyle = b.me ? "#1b1600" : "#fff"; ctx.font = `800 ${Math.round(13 * S)}px Onest, Arial, sans-serif`;
      ctx.fillText(`${i + 1}. ${b.me ? "Siz" : b.name}${b.done ? " 🏁" : ""}`, 36 * S, y + 17 * S); });
    ctx.font = `800 ${Math.round(15 * S)}px Onest, Arial, sans-serif`;
  } else { pill(10 * S, y0, `📍 ${v.pos}/4`); pill(10 * S, y0 + 32 * S, `🏁 ${v.lap}/${LAPS}`); pill(10 * S, y0 + 64 * S, `${Math.round(me.v * 3.6)} km/soat`); }
  // kichik xarita
  const mw = 92 * S, mx = w - mw - 10 * S, my = y0;
  ctx.fillStyle = "rgba(0,0,0,.45)"; rr(ctx, mx, my, mw, mw, 12 * S); ctx.fill();
  const ms = (mw - 14 * S) / Math.max(tr.x1 - tr.x0, tr.y1 - tr.y0), mp = (x, y) => [mx + 7 * S + (x - tr.x0) * ms, my + 7 * S + (y - tr.y0) * ms];
  ctx.beginPath(); tr.pts.forEach((p, i) => { const [a, b] = mp(p[0], p[1]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath();
  ctx.strokeStyle = "#cfd3dc"; ctx.lineWidth = 3 * S; ctx.stroke();
  for (const c of v.cars) { const [a, b] = mp(c.x, c.y); ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(a, b, (c === me ? 4.5 : 3.2) * S, 0, 7); ctx.fill(); if (c === me) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5 * S; ctx.stroke(); } }
  // nitro olovi chiziqlari
  if (me.boost) { ctx.fillStyle = "rgba(255,180,60,.12)"; ctx.fillRect(0, 0, w, h); }
  ctx.textAlign = "center";
  if (v.phase === "count") {
    const n = Math.ceil(v.timer / 60); ctx.font = `900 ${Math.round(90 * S)}px Onest, Arial, sans-serif`;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillText(n > 0 ? n : "", w / 2 + 3 * S, h * .42 + 3 * S); ctx.fillStyle = n === 1 ? "#3ddc84" : "#ffd23f"; ctx.fillText(n > 0 ? n : "", w / 2, h * .42);
  } else if (v.phase === "race" && v.timer > -1 && me.v < 3 && me.prog < 30) { ctx.font = `900 ${Math.round(60 * S)}px Onest, Arial, sans-serif`; ctx.fillStyle = "#3ddc84"; ctx.fillText("GO!", w / 2, h * .42); }
  if (v.phase === "end" && v.result) {
    ctx.fillStyle = "rgba(0,0,0,.55)"; rr(ctx, w * .12, h * .3, w * .76, 120 * S, 18 * S); ctx.fill();
    ctx.font = `900 ${Math.round(34 * S)}px Onest, Arial, sans-serif`; ctx.fillStyle = v.result.next ? "#ffd23f" : "#ff6b6b";
    ctx.fillText(v.result.pos === 1 ? "🏆 1-o'rin!" : `${v.result.pos}-o'rin`, w / 2, h * .3 + 50 * S);
    ctx.font = `700 ${Math.round(15 * S)}px Onest, Arial, sans-serif`; ctx.fillStyle = "#fff";
    ctx.fillText(v.result.live ? "Keyingi poyga boshlanmoqda…" : v.result.next ? "Keyingi trassa ochildi!" : v.lives > 0 ? "Uchlikka kirolmadingiz — yana urinib ko'ring" : "O'yin tugadi", w / 2, h * .3 + 85 * S);
  }
  ctx.textAlign = "start";
}

// =====================================================================
// 🪖 TANK — Battle City uslubida tepadan 2D: qaysi blok buziladi, qaysi biridan o'tiladi — aniq ko'rinadi
// =====================================================================
function tankSprite(ctx, x, y, s, d, body, dark, t, moving) {
  const cx = x + s / 2, cy = y + s / 2;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(d[1], d[0]) + Math.PI / 2);
  const k = s / 16;
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(-7 * k + k, -7 * k + k * 1.5, 14 * k, 15 * k);
  // shinalar (zanjir)
  for (const sx of [-7, 4]) {
    ctx.fillStyle = dark; ctx.fillRect(sx * k, -7 * k, 3 * k, 15 * k);
    ctx.fillStyle = "rgba(0,0,0,.35)"; const off = moving ? (t * 30 | 0) % 3 : 0;
    for (let i = -7 + off; i < 8; i += 3) ctx.fillRect(sx * k, i * k, 3 * k, 1 * k);
  }
  ctx.fillStyle = body; ctx.fillRect(-4 * k, -5 * k, 8 * k, 11 * k); // korpus
  ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(-4 * k, -5 * k, 8 * k, 1.2 * k);
  ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, 1 * k, 3.2 * k, 0, 7); ctx.fill(); // minora
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(-.4 * k, .6 * k, 2.4 * k, 0, 7); ctx.fill();
  ctx.fillStyle = dark; ctx.fillRect(-1 * k, -9 * k, 2 * k, 8 * k); // stvol
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(-1 * k, -9 * k, .7 * k, 7 * k);
  ctx.restore();
}
export function drawTank(ctx, g, w, h, t) {
  const v = g.view(), W = v.W, H = v.H, s = Math.min(w / W, h / H), ox = (w - W * s) / 2, oy = (h - H * s) / 2;
  v.geo = { s, ox, oy };
  ctx.fillStyle = "#0d0f0b"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#262b22"; ctx.fillRect(ox, oy, W * s, H * s);
  ctx.fillStyle = "rgba(255,255,255,.025)"; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x + y) % 2) ctx.fillRect(ox + x * s, oy + y * s, s, s);
  const cell = (x, y) => [ox + x * s, oy + y * s];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = v.wall[y * W + x]; if (!c || c === 3) continue; const [X, Y] = cell(x, y);
    if (c === 1) { // g'isht
      ctx.fillStyle = "#9c4a1f"; ctx.fillRect(X, Y, s, s);
      ctx.fillStyle = "#c8662f"; const bh = s / 4;
      for (let r = 0; r < 4; r++) { const sh = r % 2 ? s / 4 : 0; for (let b = -1; b < 2; b++) { const bx = X + sh + b * s / 2; const x0 = Math.max(X, bx + 1), x1 = Math.min(X + s, bx + s / 2 - 1); if (x1 > x0) ctx.fillRect(x0, Y + r * bh + 1, x1 - x0, bh - 2); } }
      ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(X, Y, s, 1.5);
    } else if (c === 2) { // po'lat
      ctx.fillStyle = "#7d8694"; ctx.fillRect(X, Y, s, s);
      ctx.fillStyle = "#c9d0da"; ctx.fillRect(X + s * .12, Y + s * .12, s * .76, s * .76);
      ctx.fillStyle = "#a5aebb"; ctx.fillRect(X + s * .3, Y + s * .3, s * .4, s * .4);
      ctx.fillStyle = "#59606b"; for (const [a, b] of [[.18, .18], [.82, .18], [.18, .82], [.82, .82]]) { ctx.beginPath(); ctx.arc(X + a * s, Y + b * s, s * .05, 0, 7); ctx.fill(); }
    } else if (c === 4) { // suv
      ctx.fillStyle = "#1f5fbf"; ctx.fillRect(X, Y, s, s);
      ctx.strokeStyle = "#8fc3ff"; ctx.lineWidth = Math.max(1, s * .06);
      for (let r = 0; r < 3; r++) { ctx.beginPath(); const yy = Y + s * (.25 + r * .25), ph = t * 3 + r + x; for (let i = 0; i <= 8; i++) { const xx = X + i * s / 8, yv = yy + Math.sin(ph + i * .9) * s * .04; i ? ctx.lineTo(xx, yv) : ctx.moveTo(xx, yv); } ctx.stroke(); }
    }
  }
  const blink = v.inv && (v.inv >> 2) % 2, mv = !v.pause;
  if (v.tanks) for (const k of v.tanks) { if (k.dead) continue; tankSprite(ctx, ox + k.x * s, oy + k.y * s, s, k.d, k.c, k.dk, t, true); } // online jang: 2-4 tank
  else {
    for (const f of v.foes) tankSprite(ctx, ox + f.x * s, oy + f.y * s, s, f.d, "#c5ccd8", "#5b6373", t, mv);
    if (!blink) tankSprite(ctx, ox + v.me.x * s, oy + v.me.y * s, s, v.me.d, "#e9bf3a", "#8a6a12", t, g.held.size > 0);
    if (v.p2 && !blink) tankSprite(ctx, ox + v.p2.x * s, oy + v.p2.y * s, s, v.p2.d, "#4f8ff7", "#1d3f8a", t, true);
  }
  for (const b of v.shots) { ctx.fillStyle = b.who === 2 ? "#9cd4ff" : b.who ? "#fff27a" : "#ff8a5c"; ctx.beginPath(); ctx.arc(ox + b.x * s, oy + b.y * s, s * .12, 0, 7); ctx.fill(); }
  for (const b of v.boom) { const r = (16 - b.t) * s * .045 + s * .1; const gr = ctx.createRadialGradient(ox + b.x * s, oy + b.y * s, 0, ox + b.x * s, oy + b.y * s, r); gr.addColorStop(0, "#fff7c2"); gr.addColorStop(.5, "#ff9a3d"); gr.addColorStop(1, "rgba(255,60,20,0)"); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ox + b.x * s, oy + b.y * s, r, 0, 7); ctx.fill(); }
  // butalar tanklar ustidan chiziladi — ichida yashirinish mumkin
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (v.wall[y * W + x] === 3) {
    const [X, Y] = cell(x, y);
    for (const [a, b, r, c] of [[.3, .3, .3, "#2f8a3a"], [.7, .32, .28, "#3aa046"], [.32, .72, .3, "#3aa046"], [.7, .7, .3, "#2f8a3a"], [.5, .5, .22, "#55c25e"]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X + a * s, Y + b * s, r * s, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = "#4a5240"; ctx.lineWidth = 2; ctx.strokeRect(ox + 1, oy + 1, W * s - 2, H * s - 2);
}

// =====================================================================
// 💎 DIAMOND RUSH — qadimiy ma'bad: olmoslarni yig'ing, toshlarni itaring, kalit bilan eshik oching, tikanlar va ilonlardan qoching
// =====================================================================
// # devor · bo'sh joy — pol · * olmos · O tosh (itariladi, chuqurni to'ldiradi) · H chuqur · ^ tikan (vaqti-vaqti bilan chiqadi)
// K kalit · D qulfli eshik · X chiqish (hamma olmos yig'ilganda ochiladi) · S boshlanish · m/n ilon (gorizontal/vertikal) · + qo'shimcha jon
export const DR_LEVELS = [
  { name: "Ma'bad eshigi", map: [
    "###########",
    "#S  *  #  #",
    "# ### ## *#",
    "#   #     #",
    "### # ### #",
    "#*  #   # #",
    "# ##### # #",
    "#     * # #",
    "# ### ### #",
    "#*  #    *#",
    "### # ### #",
    "#   #  #  #",
    "# * ## # *#",
    "#    X    #",
    "###########"] },
  { name: "Toshlar yo'lagi", map: [
    "###########",
    "#S   *    #",
    "#  O   O  #",
    "#         #",
    "####H###H##",
    "#*   #   *#",
    "#  O # O  #",
    "#    #    #",
    "###H###H###",
    "#*   X   *#",
    "###########"] },
  { name: "Kalitlar", map: [
    "###########",
    "#S  # K  *#",
    "#   #     #",
    "## ##D#####",
    "#*  #   #*#",
    "# K #   D #",
    "#   ### # #",
    "### #*  # #",
    "#   D   # #",
    "# ##### # #",
    "#  K  # # #",
    "#     D   #",
    "#*  #####+#",
    "#   # X  *#",
    "###########"] },
  { name: "Tikanlar zali", map: [
    "###########",
    "#S  ^^^  *#",
    "# # ### # #",
    "# #  ^  # #",
    "# ##^^^## #",
    "#*  ^*^  *#",
    "### ^^^ ###",
    "#   ^ ^   #",
    "# ### ### #",
    "#*^^^ ^^^*#",
    "# ####### #",
    "#    X    #",
    "###########"] },
  { name: "Ilonlar uyasi", map: [
    "#############",
    "#S         *#",
    "# ##### ### #",
    "#   m      *#",
    "### ### #####",
    "#*    n     #",
    "# ##### ### #",
    "#   *   m  *#",
    "##### ### # #",
    "#*        # #",
    "# ####### # #",
    "#    X      #",
    "#############"] },
  { name: "Qopqon", map: [
    "#############",
    "#S  O  #   *#",
    "# #   m#  O #",
    "# ## ###  H #",
    "#    ^ ^  #*#",
    "##O##   ### #",
    "#*  H  K  # #",
    "# ##### ### #",
    "#  n   #*  D#",
    "#  ## ##  ###",
    "#*  ^^^   +*#",
    "#####X#######"] },
];
// Jonli rejim uchun maydon: katta ochiq ma'bad, kalit/eshik/chuqur yo'q (resurs tugab qolmaydi), olmoslar doim qayta chiqadi
function drArena(rnd) {
  const W = 15, H = 19, t = new Uint8Array(W * H), at = (x, y) => t[y * W + x];
  for (let x = 0; x < W; x++) { t[x] = 1; t[(H - 1) * W + x] = 1; } for (let y = 0; y < H; y++) { t[y * W] = 1; t[y * W + W - 1] = 1; }
  for (let k = 0; k < 20; k++) { const hor = rnd() < .5, len = 2 + (rnd() * 3 | 0), x0 = 2 + (rnd() * (W - 4) | 0), y0 = 2 + (rnd() * (H - 4) | 0);
    for (let i = 0; i < len; i++) { const x = hor ? x0 + i : x0, y = hor ? y0 : y0 + i; if (x > 0 && y > 0 && x < W - 1 && y < H - 1) t[y * W + x] = 1; } }
  const SP = [[1, 1], [W - 2, H - 2], [W - 2, 1], [1, H - 2]];
  for (const [x, y] of SP) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a > 0 && b > 0 && a < W - 1 && b < H - 1) t[b * W + a] = 0; }
  // yopiq cho'ntaklar devorga aylanadi (hamma joyga yetib borish mumkin bo'lsin)
  const seen = new Uint8Array(W * H), st = [W + 1]; seen[W + 1] = 1;
  while (st.length) { const k = st.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + dy) * W + x + dx; if (!seen[n] && !t[n]) { seen[n] = 1; st.push(n); } } }
  for (let i = 0; i < W * H; i++) if (!t[i] && !seen[i]) t[i] = 1;
  for (let k = 0; k < 4; k++) { const x = 2 + (rnd() * (W - 4) | 0), y = 3 + (rnd() * (H - 6) | 0); for (let i = 0; i < 2; i++) if (!at(x + i, y)) t[y * W + x + i] = 3; } // tikanlar
  const mons = [];
  for (let k = 0; k < 3; k++) for (let tries = 0; tries < 40; tries++) { const x = 2 + (rnd() * (W - 4) | 0), y = 3 + (rnd() * (H - 6) | 0), hor = rnd() < .5;
    if (!at(x, y) && !at(x + (hor ? 1 : 0), y + (hor ? 0 : 1)) && !at(x - (hor ? 1 : 0), y - (hor ? 0 : 1))) { mons.push({ x, y, dx: hor ? 1 : 0, dy: hor ? 0 : 1 }); break; } }
  return { W, H, t, SP, mons };
}
export function diamond(R, opt = {}) {
  const g = { W: 9, H: 13, rate: 60, score: 0, over: false, held: new Set(), action: { icon: "↻", label: "Qayta" }, tap() {}, noFire2: true };
  // jonli rejim: hamma bitta ma'badda; olmos/kalit/eshik/tosh o'zgarishlari voqea sifatida boshqalarga uzatiladi
  const net = opt.net, live = !!net; let round = 0, ev = [], seenEv = {}, taken = new Set(), myDia = 0, ended = false, exitBy = null, peersV = [], arena = null, gemCell = {}, spawned = 0, arT = 0;
  const ROUND_T = 60 * 90;
  let L, MW, MH, tile, obj, mons, p, dia, need, keys, lives, dead, clock, won, lastDir, msgT, cycle, base = 0, lifeTaken = new Set(), tver = 0, fx = [], lvId = 0, rolls = [];
  const T = { " ": 0, "#": 1, H: 2, "^": 3, D: 4, X: 5 };
  const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? 1 : tile[y * MW + x];
  const ob = (x, y) => obj[y * MW + x];
  function loadArena() {
    round = net.room.round; ev = []; seenEv = {}; taken = new Set(); myDia = 0; ended = false; exitBy = null; gemCell = {}; spawned = 0; arT = 0;
    arena = drArena(net.rng(round)); MW = arena.W; MH = arena.H; tile = arena.t.slice(); obj = new Uint8Array(MW * MH);
    mons = arena.mons.map(m => ({ ...m, fx: m.x, fy: m.y, t: 0 })); tver++; lvId++; fx = []; dia = 0; need = 0; keys = 0; dead = 0; won = 0; clock = 0; lastDir = null;
    respawn(); for (let i = 0; i < 10; i++) spawnGem();
  }
  // olmos #i har doim bir xil joyga chiqadi (urug'dan) — hammada bir xil
  function spawnGem() {
    const i = spawned++, r = net.rng(round * 1000 + i + 7);
    for (let k = 0; k < 60; k++) { const x = 1 + (r() * (MW - 2) | 0), y = 1 + (r() * (MH - 2) | 0), c = y * MW + x;
      if (tile[c] === 0 && !arena.SP.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 2)) { gemCell[i] = c; if (!taken.has(i) && !obj[c]) obj[c] = 1; return; } }
  }
  function load() {
    if (live) return loadArena();
    const lv = DR_LEVELS[L % DR_LEVELS.length], m = lv.map; MH = m.length; MW = m[0].length;
    if (g.score < base) base = g.score; g.score = base; lastDir = null; // qayta boshlanganda shu bosqichdagi ballar qaytariladi (olmoslarni qayta yig'ib bo'lmaydi)
    tver++; lvId++; fx = []; rolls = [];
    tile = new Uint8Array(MW * MH); obj = new Uint8Array(MW * MH); mons = []; dia = 0; need = 0; keys = 0; dead = 0; won = 0; clock = 0;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const c = m[y][x] || "#", k = y * MW + x; tile[k] = T[c] ?? 0;
      if (c === "*") { obj[k] = 1; need++; } else if (c === "+" && live) {} else if (c === "K") obj[k] = 2; else if (c === "O") obj[k] = 3; else if (c === "+" && !lifeTaken.has(k)) obj[k] = 4;
      else if (c === "S") p = { x, y, fx: x, fy: y, t: 0, d: [0, 1] };
      else if (c === "m" || c === "n") mons.push({ x, y, fx: x, fy: y, t: 0, dx: c === "m" ? 1 : 0, dy: c === "n" ? 1 : 0 });
    }
  }
  g.init = (m, lv = 1) => { if (live) lv = 1; L = lv - 1; cycle = Math.floor(L / DR_LEVELS.length); lives = 3; g.score = 0; base = 0; lifeTaken = new Set(); g.over = false; g.level = lv; load(); };
  const spikeUp = (x, y, c = clock) => (c + (y % 2) * 75) % 150 < 55; // juft/toq qatorlar navbatma-navbat
  const blocked = (x, y, forMon) => { const t = at(x, y); if (t === 1 || t === 2 || t === 4) return true; if (t === 5 && (forMon || dia < need)) return true; const o = ob(x, y); if (o === 3) return true; if (forMon && o) return true; return false; };
  g.key = k => { if ({ u: 1, d: 1, l: 1, r: 1 }[k]) lastDir = k; if (k === "ok" && !dead && !won) { if (live) { respawn(); g.banner = "↻ Boshlanish joyiga qaytdingiz"; } else { load(); g.banner = "↻ Bosqich qaytadan"; } } }; // tiqilib qolsangiz — bosqichni qayta boshlash
  function respawn() { if (live && arena) { const [x, y] = arena.SP[net.mySlot % 4]; p = { x, y, fx: x, fy: y, t: 0, d: [0, 1] }; return; } const m = DR_LEVELS[L % DR_LEVELS.length].map; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (m[y][x] === "S") p = { x, y, fx: x, fy: y, t: 0, d: [0, 1] }; }
  // voqealarni qo'llash (o'zimizniki ham, boshqalarniki ham) — takroran qo'llansa ham xavfsiz
  function applyEv(e, mine) {
    const [k, a, b] = e;
    if (k === "g") { if (!taken.has(a)) { taken.add(a); const c = gemCell[a]; if (c != null && obj[c] === 1) obj[c] = 0; dia = taken.size; if (mine) myDia++; else if (c != null) fx.push({ k: "gem", x: c % MW, y: (c / MW) | 0, t: clock }); } }
    else if (k === "k") { if (obj[a] === 2) obj[a] = 0; }
    else if (k === "d") { if (tile[a] === 4) { tile[a] = 0; tver++; } }
    else if (k === "b") { if (obj[a] === 3) { rolls.push({ x0: a % MW, y0: (a / MW) | 0, x1: b % MW, y1: (b / MW) | 0, c: clock, pit: tile[b] === 2 }); obj[a] = 0; if (tile[b] === 2) { tile[b] = 0; tver++; } else obj[b] = 3; } }
  }
  const emit = e => { ev.push(e); applyEv(e, true); };
  const DV = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
  function tryMove(d) {
    p.d = d; const nx = p.x + d[0], ny = p.y + d[1], t = at(nx, ny), o = obj[ny * MW + nx];
    if (t === 1 || t === 2) return;
    if (t === 4) { if (keys > 0) { keys--; if (live) emit(["d", ny * MW + nx]); tile[ny * MW + nx] = 0; tver++; fx.push({ k: "door", x: nx, y: ny, t: clock }); R.beep("bonus"); R.buzz("ok"); } else if (!msgT) { g.banner = "🔒 Kalit kerak!"; msgT = 90; } return; }
    if (t === 5 && dia < need) { if (!msgT) { g.banner = `💎 Yana ${need - dia} ta olmos yig'ing`; msgT = 90; } return; }
    if (o === 3) { // toshni itarish
      const bx = nx + d[0], by = ny + d[1], bt = at(bx, by);
      if (bt === 1 || bt === 4 || bt === 5 || bt === 3 || obj[by * MW + bx] || mons.some(m => m.x === bx && m.y === by)) return;
      if (live) { emit(["b", ny * MW + nx, by * MW + bx]); if (bt === 2) { fx.push({ k: "dust", x: bx, y: by, t: clock }); R.beep("eat"); } p.fx = p.x; p.fy = p.y; p.x = nx; p.y = ny; p.t = 9; return; }
      rolls.push({ x0: nx, y0: ny, x1: bx, y1: by, c: clock, pit: bt === 2 }); // tosh dumalab siljiydi (ko'rinish uchun)
      obj[ny * MW + nx] = 0;
      if (bt === 2) { tile[by * MW + bx] = 0; tver++; fx.push({ k: "dust", x: bx, y: by, t: clock }); R.beep("eat"); R.buzz("light"); } else obj[by * MW + bx] = 3;
    }
    p.fx = p.x; p.fy = p.y; p.x = nx; p.y = ny; p.t = 9;
  }
  function arrive() {
    const k = p.y * MW + p.x, o = obj[k];
    if (live && o === 1) { const gi = Object.keys(gemCell).find(i => gemCell[i] === k); emit(["g", +gi]); fx.push({ k: "gem", x: p.x, y: p.y, t: clock }); R.beep("eat"); R.buzz("light"); }
    else if (live && o === 2) { emit(["k", k]); keys++; fx.push({ k: "key", x: p.x, y: p.y, t: clock }); R.beep("bonus"); }
    else if (o === 1) { obj[k] = 0; dia++; g.score += 50; fx.push({ k: "gem", x: p.x, y: p.y, t: clock }); R.beep("eat"); R.buzz("light"); if (dia === need) { g.banner = "✨ Chiqish ochildi!"; R.beep("bonus"); } }
    else if (o === 2) { obj[k] = 0; keys++; fx.push({ k: "key", x: p.x, y: p.y, t: clock }); g.score += 20; R.beep("bonus"); }
    else if (o === 4) { obj[k] = 0; lifeTaken.add(k); lives++; g.score += 20; R.beep("bonus"); g.banner = "❤️ +1 jon"; }
    if (live && at(p.x, p.y) === 5) { if (!exitBy && dia >= need) { exitBy = net.mySlot; ev.push(["x"]); R.beep("bonus"); R.buzz("ok"); g.banner = "🏆 Siz birinchi chiqdingiz! +2"; } return; }
    if (at(p.x, p.y) === 5) { won = 70; g.score += 300 * g.level + lives * 20; R.beep("bonus"); R.buzz("ok"); }
  }
  function liveTick() {
    const room = net.room;
    if (room.status === "done") { g.over = true; g.finalHtml = opt.finalHtml?.(room, net.mySlot) || ""; return true; }
    if (room.round !== round) { load(); g.banner = `${round}-raund: 90 soniyada ko'proq olmos yig'ing!`; return true; }
    arT++;
    if (arT % 150 === 0 && Object.keys(gemCell).length - taken.size < 12) spawnGem(); // har 2.5 soniyada yangi olmos
    // boshqalarning voqealari va joylashuvi
    peersV = [];
    for (const pl of net.others()) {
      const st = net.peers[pl.slot]?.st; if (!st || st.r !== round) continue;
      const e = st.e || [], from = seenEv[pl.slot] || 0;
      for (let i = from; i < e.length; i++) { if (e[i][0] === "x") { if (exitBy == null) { exitBy = pl.slot; g.banner = `🏁 ${pl.name} birinchi chiqdi!`; } } else applyEv(e[i], false); }
      seenEv[pl.slot] = e.length;
      const q = net.pos(pl.slot); if (q && net.fresh(pl.slot)) peersV.push({ slot: pl.slot, name: pl.name, x: q.x, y: q.y, d: st.d || [0, 1], moving: !!st.m, dead: !!st.dd });
    }
    const pp = pos(p, 9);
    net.step({ r: round, x: +pp.x.toFixed(2), y: +pp.y.toFixed(2), d: p.d, m: p.t > 0 ? 1 : 0, dd: dead ? 1 : 0, n: myDia, e: ev });
    if (arT >= ROUND_T && !ended) { // vaqt tugadi: kim ko'p yig'gan bo'lsa — +2
      ended = true; const pts = { [net.mySlot]: myDia };
      for (const pl of net.others()) pts[pl.slot] = net.peers[pl.slot]?.st?.n || 0;
      const best = Math.max(...Object.values(pts)), win = +Object.keys(pts).find(k => pts[k] === best);
      if (best > 0) pts[win] += 2;
      g.banner = win === net.mySlot ? "🏆 Raundni yutdingiz!" : `🏁 ${net.name(win)} raundni yutdi`;
      if (net.leader()) net.submit(round, { pts, winner: best > 0 ? win : null });
    }
    const mine = room.players.find(q => q.slot === net.mySlot); g.score = mine?.pts || 0;
    return false;
  }
  g.tick = () => {
    if (live && liveTick()) return;
    if (live && ended) { clock++; return; }
    if (live && dead) { if (--dead <= 30) { dead = 0; respawn(); } return; }
    if (msgT) msgT--;
    if (dead) { if (--dead === 0) { lives--; if (lives <= 0) { g.over = true; return; } load(); } return; }
    if (won) { if (--won === 0) { base = g.score; lifeTaken = new Set(); L++; g.level++; if (L % DR_LEVELS.length === 0) cycle++; load(); g.banner = `${g.level}-bosqich: ${DR_LEVELS[L % DR_LEVELS.length].name}`; } return; }
    clock++;
    if (p.t > 0) { if (--p.t === 0) arrive(); }
    if (p.t === 0 && !won) {
      const order = [lastDir, "u", "d", "l", "r"].filter(k => k && g.held.has(k));
      if (order.length) tryMove(DV[order[0]]);
    }
    // ilonlar
    const sp = Math.max(9, 18 - cycle * 3);
    for (const m of mons) {
      if (m.t > 0) { m.t--; continue; }
      if (clock % 2) continue;
      let nx = m.x + m.dx, ny = m.y + m.dy;
      if (blocked(nx, ny, true) || mons.some(o => o !== m && o.x === nx && o.y === ny)) { m.dx = -m.dx; m.dy = -m.dy; nx = m.x + m.dx; ny = m.y + m.dy; if (blocked(nx, ny, true)) continue; }
      m.fx = m.x; m.fy = m.y; m.x = nx; m.y = ny; m.t = sp;
    }
    // xavf: tikan va ilon
    const pp = pos(p, 9);
    const cx = Math.round(pp.x), cy = Math.round(pp.y);
    if (at(cx, cy) === 3 && spikeUp(cx, cy)) return die();
    for (const m of mons) { const mp = pos(m, sp); if (Math.abs(mp.x - pp.x) < .62 && Math.abs(mp.y - pp.y) < .62) return die(); }
  };
  function die() { dead = 60; fx.push({ k: "hurt", x: p.x, y: p.y, t: clock }); R.beep("die"); R.buzz("error"); }
  const pos = (o, dur) => { const f = o.t / dur; return { x: o.x + (o.fx - o.x) * f, y: o.y + (o.fy - o.y) * f }; };
  Object.defineProperty(g, "info", { get: () => live ? `${round}/${net.room.rounds} · ⏱ ${Math.max(0, Math.ceil((ROUND_T - arT) / 60))} s · 💎 siz: ${myDia}${net.others().map(pl => ` · ${pl.name}: ${net.peers[pl.slot]?.st?.n || 0}`).join("")}` : `${g.level}-bosqich · 💎 ${dia}/${need} · 🗝 ${keys} · ❤️ ${lives}` });
  g.view = () => ({ MW, MH, tile, obj, mons, p, pp: pos(p, 9), mp: mons.map(m => pos(m, Math.max(9, 18 - cycle * 3))), dia, need, clock, spikeUp, dead, won, name: DR_LEVELS[L % DR_LEVELS.length].name, tver, lvId, fx: (fx = fx.filter(f => clock - f.t < 60)), keys, peers: live ? peersV : null, rolls: (rolls = rolls.filter(r => clock - r.c < 20)) });
  g.hint = "Barmog'ingizni ekranda suring — sayohatchi o'sha tomonga yuradi. Hamma 💎 olmoslarni yig'ing, so'ng chiqishga boring. Toshlarni itarib chuqurlarni to'ldiring, 🗝 kalit bilan eshik oching. Tikanlar chiqib-kirib turadi, ilonlarga tegmang! Tiqilib qolsangiz — ↻ tugmasi.";
  return g;
}
// Diamond Rush chizuvi: qorong'i ma'bad, mash'alalar yorug'i, toshdan o'yilgan devorlar, yaltiroq olmoslar, zarrachalar
const hash = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
let DRC = null; // statik qatlam keshi: pol va devorlar
function drStatic(v, s) {
  const key = `${v.lvId}:${v.tver}:${s}`;
  if (DRC && DRC.key === key) return DRC;
  const W = v.MW, H = v.MH, c = DRC?.c || document.createElement("canvas");
  c.width = Math.ceil(W * s); c.height = Math.ceil((H + 1) * s);
  const x = c.getContext("2d"), wall = (a, b) => a < 0 || b < 0 || a >= W || b >= H || v.tile[b * W + a] === 1;
  x.clearRect(0, 0, c.width, c.height);
  const torches = [];
  // pol: turli tusdagi tosh plitalar, darzlar, mox
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (wall(i, j)) continue; const X = i * s, Y = j * s + s * .35, r = hash(i, j);
    const base = ["#b8925c", "#ad8853", "#c29d66", "#a98450"][r * 4 | 0];
    x.fillStyle = base; x.fillRect(X, Y, s + .5, s + .5);
    x.fillStyle = "rgba(255,240,200,.18)"; x.fillRect(X + 1, Y + 1, s - 2, s * .06); x.fillRect(X + 1, Y + 1, s * .06, s - 2);
    x.fillStyle = "rgba(60,35,10,.35)"; x.fillRect(X, Y + s - s * .06, s, s * .06); x.fillRect(X + s - s * .06, Y, s * .06, s);
    if (r > .72) { x.strokeStyle = "rgba(70,45,20,.45)"; x.lineWidth = Math.max(1, s * .025); x.beginPath(); x.moveTo(X + s * (.2 + hash(i, j, 1) * .3), Y + s * .15); x.lineTo(X + s * .5, Y + s * .5); x.lineTo(X + s * (.55 + hash(i, j, 2) * .3), Y + s * .85); x.stroke(); }
    if (r < .2) { x.fillStyle = "rgba(120,80,40,.25)"; x.beginPath(); x.arc(X + s * (.3 + hash(i, j, 3) * .4), Y + s * (.3 + hash(i, j, 4) * .4), s * .08, 0, 7); x.fill(); }
    // devor yonida mox va soya
    if (wall(i, j - 1)) { const gr = x.createLinearGradient(0, Y, 0, Y + s * .5); gr.addColorStop(0, "rgba(20,12,4,.55)"); gr.addColorStop(1, "rgba(20,12,4,0)"); x.fillStyle = gr; x.fillRect(X, Y, s, s * .5); }
    if (wall(i - 1, j)) { const gr = x.createLinearGradient(X, 0, X + s * .3, 0); gr.addColorStop(0, "rgba(20,12,4,.35)"); gr.addColorStop(1, "rgba(20,12,4,0)"); x.fillStyle = gr; x.fillRect(X, Y, s * .3, s); }
    if ((wall(i - 1, j) || wall(i + 1, j)) && hash(i, j, 5) < .35) { x.fillStyle = "rgba(90,140,50,.5)"; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(X + (wall(i - 1, j) ? s * .1 : s * .9) + (hash(i, j, k) - .5) * s * .15, Y + s * (.2 + k * .2), s * .07, 0, 7); x.fill(); } }
  }
  // devorlar: o'yilgan tosh bloklar (ustki yuza + old yuza)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!wall(i, j)) continue; const X = i * s, Y = j * s + s * .35, front = j + 1 < H && !wall(i, j + 1);
    // ustki yuza
    const top = Y - s * .35;
    x.fillStyle = "#4f6b3c"; x.fillRect(X, top, s + .5, s + .5);
    x.fillStyle = "#5f7f47"; x.fillRect(X + s * .06, top + s * .06, s * .88, s * .88);
    x.fillStyle = "rgba(0,0,0,.18)"; x.fillRect(X + s * .48, top + s * .06, s * .04, s * .88); x.fillRect(X + s * .06, top + s * .48, s * .88, s * .04);
    if (hash(i, j, 7) < .45) { x.fillStyle = "#7fae55"; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(X + s * hash(i, j, 10 + k), top + s * hash(i, j, 20 + k), s * (.05 + hash(i, j, 30 + k) * .06), 0, 7); x.fill(); } }
    if (!wall(i, j - 1)) { x.fillStyle = "rgba(255,255,220,.18)"; x.fillRect(X, top, s, s * .05); }
    if (front) { // old yuza: g'isht naqshi, o'simliklar
      const fy = Y + s * .65;
      x.fillStyle = "#3d3326"; x.fillRect(X, fy - s * .0, s + .5, s * .35 + s * .35);
      const bh = s * .23;
      for (let r2 = 0; r2 < 3; r2++) { const off = r2 % 2 ? s * .25 : 0; for (let k = -1; k < 3; k++) { const bx = X + off + k * s * .5; const a = Math.max(X, bx + 1), e = Math.min(X + s, bx + s * .5 - 1); if (e > a) { x.fillStyle = ["#5a4a36", "#544431", "#614f39"][(r2 + k + i) % 3]; x.fillRect(a, fy + r2 * bh + 1, e - a, bh - 2); } } }
      x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(X, fy + s * .66, s, s * .06);
      if (hash(i, j, 8) < .4) { x.strokeStyle = "#5c9a3a"; x.lineWidth = s * .06; x.beginPath(); const vx = X + s * (.2 + hash(i, j, 9) * .6); x.moveTo(vx, fy); x.quadraticCurveTo(vx + s * .1, fy + s * .3, vx - s * .05, fy + s * .55); x.stroke(); x.fillStyle = "#6fb546"; x.beginPath(); x.arc(vx + s * .05, fy + s * .25, s * .06, 0, 7); x.arc(vx - s * .03, fy + s * .45, s * .05, 0, 7); x.fill(); }
      if (hash(i, j, 11) < .16 && i > 0 && i < W - 1) torches.push([i, j]);
    }
  }
  DRC = { key, c, torches };
  return DRC;
}
function gem(ctx, c, m, s, t, phase) {
  const b = Math.sin(t * 3 + phase) * s * .05, pulse = .55 + .25 * Math.sin(t * 4 + phase);
  const gl = ctx.createRadialGradient(c, m + b, 0, c, m + b, s * .7); gl.addColorStop(0, `rgba(90,210,255,${pulse * .55})`); gl.addColorStop(1, "rgba(90,210,255,0)");
  ctx.fillStyle = gl; ctx.fillRect(c - s * .7, m - s * .7 + b, s * 1.4, s * 1.4);
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(c, m + s * .36, s * .22, s * .07, 0, 0, 7); ctx.fill();
  const y = m + b, P = (a, bb) => [c + a * s, y + bb * s];
  const faces = [[[-.3, -.08], [-.16, -.28], [0, -.08]], [[0, -.08], [-.16, -.28], [.16, -.28]], [[0, -.08], [.16, -.28], [.3, -.08]], [[-.3, -.08], [0, -.08], [0, .32]], [[0, -.08], [.3, -.08], [0, .32]]];
  const cols = ["#7fe3ff", "#c9f5ff", "#4fc6f5", "#2aa8e6", "#137fc4"];
  faces.forEach((f, i) => { ctx.fillStyle = cols[i]; ctx.beginPath(); f.forEach(([a, bb], k) => { const [px, py] = P(a, bb); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.fill(); });
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...P(-.3, -.08)); ctx.lineTo(...P(.3, -.08)); ctx.stroke();
  const sp = (t * 1.3 + phase) % 2.2; if (sp < .5) { const a = sp / .5, [sx, sy] = P(-.12, -.18); ctx.fillStyle = `rgba(255,255,255,${1 - Math.abs(a - .5) * 2})`; ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 3); const r = s * .12 * (1 - Math.abs(a - .5)); ctx.beginPath(); for (let k = 0; k < 8; k++) { const rr2 = k % 2 ? r * .25 : r; ctx.lineTo(Math.cos(k * Math.PI / 4) * rr2, Math.sin(k * Math.PI / 4) * rr2); } ctx.fill(); ctx.restore(); }
}
export function drawDiamond(ctx, g, w, h, t) {
  const v = g.view(), s = Math.round(Math.min(w / Math.min(8.5, v.MW), w / 7));
  const vw = w / s, vh = h / s;
  let cx = v.pp.x + .5 - vw / 2, cy = v.pp.y + .5 - vh / 2;
  cx = v.MW <= vw ? (v.MW - vw) / 2 : clamp(cx, 0, v.MW - vw); cy = v.MH + .4 <= vh ? (v.MH - vh) / 2 : clamp(cy, -.4, v.MH - vh + .4);
  const hurt = v.dead ? Math.max(0, v.dead - 40) / 20 : 0, shake = hurt * s * .12;
  const X = x => (x - cx) * s + (shake ? (Math.random() - .5) * shake : 0), Y = y => (y - cy) * s + s * .35;
  ctx.fillStyle = "#0c0905"; ctx.fillRect(0, 0, w, h);
  const st = drStatic(v, s);
  ctx.drawImage(st.c, Math.round(X(0)), Math.round(Y(0) - s * .35));
  const x0 = Math.max(0, Math.floor(cx) - 1), x1 = Math.min(v.MW, Math.ceil(cx + vw) + 1), y0 = Math.max(0, Math.floor(cy) - 1), y1 = Math.min(v.MH, Math.ceil(cy + vh) + 1);
  // dinamik kataklar: chuqur, tikan, eshik, chiqish
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const tt = v.tile[y * v.MW + x], px = X(x), py = Y(y);
    if (tt === 2) { // chuqur: chetida toshlar, ichi tubsiz
      ctx.fillStyle = "#6e5434"; rr(ctx, px + s * .04, py + s * .04, s * .92, s * .92, s * .18); ctx.fill();
      const gr = ctx.createRadialGradient(px + s / 2, py + s * .55, s * .05, px + s / 2, py + s / 2, s * .48); gr.addColorStop(0, "#000"); gr.addColorStop(.75, "#120b05"); gr.addColorStop(1, "#3a2a17");
      ctx.fillStyle = gr; rr(ctx, px + s * .1, py + s * .1, s * .8, s * .8, s * .16); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(px + s * .12, py + s * .12, s * .76, s * .14);
    } else if (tt === 3) {
      const up = v.spikeUp(x, y), soon = !up && v.spikeUp(x, y, v.clock + 22);
      ctx.fillStyle = "#6d5636"; rr(ctx, px + s * .08, py + s * .08, s * .84, s * .84, s * .1); ctx.fill();
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = "#2b2014"; ctx.beginPath(); ctx.arc(px + s * (.24 + i * .26), py + s * (.24 + j * .26), s * .06, 0, 7); ctx.fill(); }
      if (soon) { ctx.fillStyle = `rgba(255,80,40,${.25 + .2 * Math.sin(t * 20)})`; ctx.fillRect(px + s * .08, py + s * .08, s * .84, s * .84); }
      if (up || soon) { const hg = up ? 1 : .35; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const bx = px + s * (.24 + i * .26), by = py + s * (.24 + j * .26) + s * .06;
        ctx.fillStyle = "#e9edf3"; ctx.beginPath(); ctx.moveTo(bx - s * .08, by); ctx.lineTo(bx, by - s * .34 * hg); ctx.lineTo(bx + s * .08, by); ctx.fill(); ctx.fillStyle = "#8b929e"; ctx.beginPath(); ctx.moveTo(bx, by - s * .34 * hg); ctx.lineTo(bx + s * .08, by); ctx.lineTo(bx, by); ctx.fill(); if (up) { ctx.fillStyle = "#b0302a"; ctx.fillRect(bx - s * .015, by - s * .34, s * .03, s * .06); } } }
    } else if (tt === 4) {
      ctx.fillStyle = "#3b2410"; ctx.fillRect(px + s * .02, py - s * .3, s * .96, s * 1.28);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = ["#8a5528", "#7d4c22", "#93602f"][i]; ctx.fillRect(px + s * (.07 + i * .29), py - s * .25, s * .27, s * 1.18); }
      ctx.fillStyle = "#6b6f78"; ctx.fillRect(px + s * .02, py - s * .05, s * .96, s * .09); ctx.fillRect(px + s * .02, py + s * .62, s * .96, s * .09);
      ctx.fillStyle = "#f2c33a"; rr(ctx, px + s * .36, py + s * .2, s * .28, s * .26, s * .05); ctx.fill(); ctx.strokeStyle = "#f2c33a"; ctx.lineWidth = s * .05; ctx.beginPath(); ctx.arc(px + s / 2, py + s * .2, s * .09, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = "#3b2410"; ctx.beginPath(); ctx.arc(px + s / 2, py + s * .3, s * .035, 0, 7); ctx.fill(); ctx.fillRect(px + s * .485, py + s * .3, s * .03, s * .09);
    } else if (tt === 5) {
      const open = v.dia >= v.need, c = px + s / 2, m = py + s / 2;
      ctx.fillStyle = "#2a1e12"; rr(ctx, px + s * .02, py + s * .02, s * .96, s * .96, s * .12); ctx.fill();
      if (open) {
        ctx.save(); ctx.translate(c, m); ctx.rotate(t * .8);
        for (let k = 0; k < 8; k++) { ctx.rotate(Math.PI / 4); ctx.fillStyle = "rgba(255,220,120,.35)"; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s * .12, -s * .9); ctx.lineTo(s * .12, -s * .9); ctx.fill(); }
        ctx.restore();
        const gl = ctx.createRadialGradient(c, m, 0, c, m, s * .5); gl.addColorStop(0, "#fff6c8"); gl.addColorStop(.5, "#ffc94a"); gl.addColorStop(1, "rgba(255,160,40,0)"); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(c, m, s * .5, 0, 7); ctx.fill();
        for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(60,30,5,${.25 + k * .12})`; ctx.fillRect(px + s * (.22 + k * .05), py + s * (.28 + k * .12), s * (.56 - k * .1), s * .08); }
      } else {
        ctx.fillStyle = "#7d7262"; rr(ctx, px + s * .1, py + s * .1, s * .8, s * .8, s * .08); ctx.fill();
        ctx.strokeStyle = "#4e4639"; ctx.lineWidth = s * .04; ctx.strokeRect(px + s * .18, py + s * .18, s * .64, s * .64);
        gem(ctx, c, m - s * .02, s * .6, 0, 0);
        ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(s * .22)}px Inter, Arial`; ctx.textAlign = "center"; ctx.fillText(`${v.dia}/${v.need}`, c, py + s * .9); ctx.textAlign = "start";
      }
    }
  }
  // buyumlar
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const o = v.obj[y * v.MW + x]; if (!o) continue; const px = X(x), py = Y(y), c = px + s / 2, m = py + s / 2;
    if (o === 1) gem(ctx, c, m, s, t, x * 1.7 + y);
    else if (o === 2) {
      const b = Math.sin(t * 3 + x) * s * .04; const gl = ctx.createRadialGradient(c, m, 0, c, m, s * .5); gl.addColorStop(0, "rgba(255,210,80,.4)"); gl.addColorStop(1, "rgba(255,210,80,0)"); ctx.fillStyle = gl; ctx.fillRect(px, py, s, s);
      ctx.strokeStyle = "#e0a91f"; ctx.lineWidth = s * .09; ctx.beginPath(); ctx.arc(c - s * .14, m + b, s * .13, 0, 7); ctx.stroke();
      ctx.strokeStyle = "#ffe17a"; ctx.lineWidth = s * .04; ctx.beginPath(); ctx.arc(c - s * .14, m + b, s * .13, 3.6, 5); ctx.stroke();
      ctx.fillStyle = "#f2c33a"; ctx.fillRect(c, m - s * .04 + b, s * .3, s * .08); ctx.fillRect(c + s * .18, m + b, s * .06, s * .13); ctx.fillRect(c + s * .27, m + b, s * .05, s * .1);
    } else if (o === 3) {
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(c + s * .06, py + s * .86, s * .38, s * .1, 0, 0, 7); ctx.fill();
      const gr = ctx.createRadialGradient(c - s * .14, m - s * .16, s * .04, c, m, s * .44); gr.addColorStop(0, "#d8d2c6"); gr.addColorStop(.55, "#8f877b"); gr.addColorStop(1, "#4d473f");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(c, m, s * .42, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(50,45,38,.55)"; ctx.lineWidth = Math.max(1, s * .03); ctx.beginPath(); ctx.moveTo(c - s * .2, m - s * .05); ctx.lineTo(c - s * .02, m + s * .08); ctx.lineTo(c + s * .2, m + s * .02); ctx.moveTo(c - s * .02, m + s * .08); ctx.lineTo(c, m + s * .3); ctx.stroke();
      ctx.fillStyle = "rgba(110,150,70,.55)"; ctx.beginPath(); ctx.arc(c + s * .15, m - s * .22, s * .08, 0, 7); ctx.arc(c + s * .25, m - s * .12, s * .06, 0, 7); ctx.fill();
    } else if (o === 4) {
      const b = Math.sin(t * 4) * s * .05; ctx.fillStyle = "#ff3b5c"; ctx.beginPath(); ctx.moveTo(c, m + s * .25 + b); ctx.bezierCurveTo(c - s * .45, m - s * .05 + b, c - s * .2, m - s * .4 + b, c, m - s * .15 + b); ctx.bezierCurveTo(c + s * .2, m - s * .4 + b, c + s * .45, m - s * .05 + b, c, m + s * .25 + b); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(c - s * .12, m - s * .12 + b, s * .05, 0, 7); ctx.fill();
    }
  }
  // ilonlar: kobra
  v.mons.forEach((mo, i) => {
    const mp = v.mp[i], c = X(mp.x) + s / 2, m = Y(mp.y) + s / 2, hor = mo.dx !== 0, dir = hor ? Math.sign(mo.dx) : Math.sign(mo.dy);
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(c, m + s * .3, s * .38, s * .08, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(c, m); if (!hor) ctx.rotate(Math.PI / 2); ctx.scale(dir || 1, 1);
    ctx.lineCap = "round";
    for (const [col, wdt] of [["#1f6b2a", s * .24], ["#3aa846", s * .17]]) { ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.beginPath(); for (let k = 0; k <= 12; k++) { const xx = -s * .4 + k * s * .055, yy = Math.sin(k * .8 - t * 9) * s * .09; k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke(); }
    ctx.fillStyle = "#e8d35a"; for (let k = 1; k < 12; k += 2) { const xx = -s * .4 + k * s * .055, yy = Math.sin(k * .8 - t * 9) * s * .09; ctx.fillRect(xx - s * .015, yy - s * .015, s * .03, s * .03); }
    const hy = Math.sin(12 * .8 - t * 9) * s * .09;
    ctx.fillStyle = "#2f9a3c"; ctx.beginPath(); ctx.ellipse(s * .3, hy, s * .17, s * .14, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffe14a"; ctx.beginPath(); ctx.arc(s * .35, hy - s * .06, s * .04, 0, 7); ctx.arc(s * .35, hy + s * .06, s * .04, 0, 7); ctx.fill();
    ctx.fillStyle = "#111"; ctx.fillRect(s * .36, hy - s * .07, s * .015, s * .03); ctx.fillRect(s * .36, hy + s * .05, s * .015, s * .03);
    if ((t * 3 | 0) % 2) { ctx.strokeStyle = "#e03a3a"; ctx.lineWidth = s * .025; ctx.beginPath(); ctx.moveTo(s * .46, hy); ctx.lineTo(s * .56, hy - s * .03); ctx.moveTo(s * .52, hy - s * .015); ctx.lineTo(s * .58, hy + s * .02); ctx.stroke(); }
    ctx.restore();
  });
  // sayohatchi
  if (!(v.dead && (v.dead >> 2) % 2)) {
    const c = X(v.pp.x) + s / 2, m = Y(v.pp.y) + s / 2, d = v.p.d, moving = v.p.t > 0, step = moving ? Math.sin(v.p.t / 9 * Math.PI * 2) : 0, face = d[0] || (d[1] < 0 ? 0 : 0), back = d[1] < 0;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(c, m + s * .36, s * .26, s * .08, 0, 0, 7); ctx.fill();
    const bob = Math.abs(step) * s * .03;
    // oyoqlar
    ctx.fillStyle = "#4a3320"; ctx.fillRect(c - s * .13, m + s * .14 - bob + step * s * .05, s * .1, s * .2); ctx.fillRect(c + s * .03, m + s * .14 - bob - step * s * .05, s * .1, s * .2);
    // ryukzak (orqadan ko'rinsa)
    if (back) { ctx.fillStyle = "#7a4a22"; rr(ctx, c - s * .17, m - s * .1 - bob, s * .34, s * .3, s * .06); ctx.fill(); }
    // tana
    ctx.fillStyle = "#c9862f"; rr(ctx, c - s * .2, m - s * .1 - bob, s * .4, s * .3, s * .1); ctx.fill();
    ctx.fillStyle = "#e2a24a"; ctx.fillRect(c - s * .2, m - s * .1 - bob, s * .4, s * .06);
    ctx.fillStyle = "#5a3416"; ctx.fillRect(c - s * .2, m + s * .1 - bob, s * .4, s * .05);
    // qo'llar
    ctx.fillStyle = "#f1c49a"; ctx.beginPath(); ctx.arc(c - s * .24, m + s * .04 - bob - step * s * .04, s * .06, 0, 7); ctx.arc(c + s * .24, m + s * .04 - bob + step * s * .04, s * .06, 0, 7); ctx.fill();
    // bosh
    ctx.fillStyle = "#f1c49a"; ctx.beginPath(); ctx.arc(c + face * s * .03, m - s * .22 - bob, s * .16, 0, 7); ctx.fill();
    if (!back) { ctx.fillStyle = "#222"; ctx.fillRect(c - s * .07 + face * s * .06, m - s * .24 - bob, s * .035, s * .05); ctx.fillRect(c + s * .035 + face * s * .06, m - s * .24 - bob, s * .035, s * .05); ctx.fillStyle = "#c86a4a"; ctx.fillRect(c - s * .03 + face * s * .06, m - s * .14 - bob, s * .06, s * .02); }
    // shlyapa
    ctx.fillStyle = "#6e4420"; ctx.beginPath(); ctx.ellipse(c + face * s * .03, m - s * .32 - bob, s * .29, s * .08, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#8c5a2b"; rr(ctx, c - s * .15 + face * s * .03, m - s * .47 - bob, s * .3, s * .16, s * .06); ctx.fill();
    ctx.fillStyle = "#3a220d"; ctx.fillRect(c - s * .15 + face * s * .03, m - s * .36 - bob, s * .3, s * .035);
  }
  // effektlar: olmos uchqunlari, chang, eshik
  for (const f of v.fx) {
    const a = (v.clock - f.t) / 60, c = X(f.x) + s / 2, m = Y(f.y) + s / 2;
    if (f.k === "gem" || f.k === "key") {
      for (let k = 0; k < 10; k++) { const ang = k / 10 * Math.PI * 2 + f.x, r = a * s * 1.1; ctx.fillStyle = f.k === "gem" ? `rgba(140,230,255,${1 - a})` : `rgba(255,210,80,${1 - a})`; ctx.beginPath(); ctx.arc(c + Math.cos(ang) * r, m + Math.sin(ang) * r - a * s * .4, s * .05 * (1 - a) + 1, 0, 7); ctx.fill(); }
      ctx.fillStyle = `rgba(255,255,255,${1 - a})`; ctx.font = `900 ${Math.round(s * .34)}px Inter, Arial`; ctx.textAlign = "center"; ctx.fillText(f.k === "gem" ? "+50" : "🗝", c, m - s * .4 - a * s * .8); ctx.textAlign = "start";
    } else if (f.k === "dust" || f.k === "door") {
      for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2, r = a * s * .8; ctx.fillStyle = `rgba(180,150,110,${.7 * (1 - a)})`; ctx.beginPath(); ctx.arc(c + Math.cos(ang) * r, m + Math.sin(ang) * r * .6, s * .12 * (1 - a * .5), 0, 7); ctx.fill(); }
    }
  }
  // yorug'lik: atrof qorong'i, sayohatchi va mash'alalar atrofi yorug'
  const L = drLight(w, h);
  const lx = L.getContext("2d"); lx.globalCompositeOperation = "source-over"; lx.clearRect(0, 0, w, h); lx.fillStyle = "rgba(8,5,2,.62)"; lx.fillRect(0, 0, w, h);
  lx.globalCompositeOperation = "destination-out";
  const hole = (x, y, r, k) => { const gr = lx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${k})`); gr.addColorStop(.6, `rgba(0,0,0,${k * .7})`); gr.addColorStop(1, "rgba(0,0,0,0)"); lx.fillStyle = gr; lx.fillRect(x - r, y - r, r * 2, r * 2); };
  hole(X(v.pp.x) + s / 2, Y(v.pp.y) + s / 2, s * 4.2, 1);
  for (const [i, j] of st.torches) hole(X(i) + s / 2, Y(j) + s * .7, s * (2.4 + .15 * Math.sin(t * 7 + i)), .9);
  if (v.dia >= v.need) for (let y = 0; y < v.MH; y++) for (let x = 0; x < v.MW; x++) if (v.tile[y * v.MW + x] === 5) hole(X(x) + s / 2, Y(y) + s / 2, s * 2.2, .9);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (v.obj[y * v.MW + x] === 1) hole(X(x) + s / 2, Y(y) + s / 2, s * .9, .6);
  ctx.drawImage(L, 0, 0);
  // mash'alalar (yorug'likdan keyin, yorqin)
  for (const [i, j] of st.torches) {
    const tx = X(i) + s / 2, ty = Y(j) + s * .72;
    ctx.fillStyle = "#3a2a1a"; ctx.fillRect(tx - s * .04, ty, s * .08, s * .22);
    ctx.fillStyle = "#6b6f78"; ctx.fillRect(tx - s * .09, ty - s * .02, s * .18, s * .06);
    const fl = 1 + .15 * Math.sin(t * 13 + i * 3);
    const gl = ctx.createRadialGradient(tx, ty - s * .12, 0, tx, ty - s * .12, s * .7); gl.addColorStop(0, "rgba(255,180,60,.45)"); gl.addColorStop(1, "rgba(255,140,40,0)"); ctx.fillStyle = gl; ctx.fillRect(tx - s * .7, ty - s * .8, s * 1.4, s * 1.4);
    ctx.fillStyle = "#ff8a1f"; ctx.beginPath(); ctx.moveTo(tx - s * .09, ty - s * .02); ctx.quadraticCurveTo(tx - s * .1, ty - s * .2 * fl, tx, ty - s * .32 * fl); ctx.quadraticCurveTo(tx + s * .1, ty - s * .2 * fl, tx + s * .09, ty - s * .02); ctx.fill();
    ctx.fillStyle = "#ffe08a"; ctx.beginPath(); ctx.moveTo(tx - s * .04, ty - s * .03); ctx.quadraticCurveTo(tx, ty - s * .22 * fl, tx + s * .04, ty - s * .03); ctx.fill();
  }
  // yuqori panel: olmoslar
  const S = s / 44, bx = w - 12 * S - 150 * S, by = 44 * S;
  ctx.fillStyle = "rgba(0,0,0,.55)"; rr(ctx, bx, by, 150 * S, 40 * S, 20 * S); ctx.fill();
  gem(ctx, bx + 22 * S, by + 20 * S, 30 * S, t, 0);
  ctx.fillStyle = v.dia >= v.need ? "#ffd23f" : "#fff"; ctx.font = `900 ${Math.round(20 * S)}px Inter, Arial`; ctx.fillText(`${v.dia} / ${v.need}`, bx + 44 * S, by + 27 * S);
  if (v.keys) { ctx.font = `${Math.round(18 * S)}px Arial`; ctx.fillText("🗝" + (v.keys > 1 ? "×" + v.keys : ""), bx + 104 * S, by + 27 * S); }
  if (v.won) { const a = Math.min(1, (70 - v.won) / 50); ctx.fillStyle = `rgba(255,220,130,${a * .45})`; ctx.fillRect(0, 0, w, h); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.font = `900 ${Math.round(s * .8)}px Inter, Arial`; ctx.textAlign = "center"; ctx.fillText("BOSQICH O'TILDI!", w / 2, h * .45); ctx.textAlign = "start"; }
  if (hurt) { ctx.fillStyle = `rgba(200,20,20,${hurt * .45})`; ctx.fillRect(0, 0, w, h); }
}
let DRL = null;
function drLight(w, h) { if (!DRL) DRL = document.createElement("canvas"); if (DRL.width !== w || DRL.height !== h) { DRL.width = w; DRL.height = h; } return DRL; }

// =====================================================================
// 🔴 KOPTOK SARGUZASHTI — Bounce Tales kabi: uzun bosqich bo'ylab yumalab, sakrab, halqalardan o'tib chiqishga yetish
// =====================================================================
// Bo'laklar (chunk): 11 qator (0..10) + yer qatori. # g'isht · ^ tikan · v osilgan tikan · o halqa · * kristall · x tikanli dushman
// C nazorat nuqtasi · L jon · S boshlanish · E darvoza. Yer: # qattiq · . chuqur · B prujina
const CH = [
  { d: 0, k: "start", rows: ["#.......", "#.......", "#.......", "#.......", "#.......", "#.......", "#.......", "#.......", "#.......", "#.......", "#.S....."], g: "########" },
  { d: 1, rows: ["..........", "..........", "..........", "..........", "..........", "..........", "..........", "....o.....", "..........", "..........", "....^^...."], g: "##########" },
  { d: 1, rows: ["..........", "..........", "..........", "..........", "..........", "..........", "..........", "....o.....", "..........", "..........", ".........."], g: "###...####" },
  { d: 1, rows: ["............", "............", "............", "............", "............", "............", "..........*.", "........####", "........####", "....########", "....########"], g: "############" },
  { d: 1, rows: ["............", "............", "............", "............", "............", "............", "............", "...*....*...", "..###..###..", "............", "............"], g: "############" },
  { d: 2, rows: ["..............", "..............", ".........o....", "..............", ".......######.", ".......######.", ".......######.", ".......######.", ".......######.", ".......######.", ".......######."], g: "###B##########" },
  { d: 2, rows: ["..##########..", "..##########..", "..##########..", "..##########..", "..##########..", "..##########..", "..##########..", "..##########..", "....v..v..v...", "..............", ".....*..*....."], g: "##############" },
  { d: 2, rows: ["..............", "..............", "..............", "..............", "..............", "..............", "..............", "..............", "..............", "..............", ".#....x.....#."], g: "##############" },
  { d: 2, rows: ["..............", "..............", "..............", "..............", "..............", "..............", "..............", "......o.......", "..............", "..............", ".....###......"], g: "###.......####" },
  { d: 3, rows: ["................", "................", ".............o..", "................", "...........###..", "................", "........##......", "................", "....###.........", "................", "..^^^^^^^^^^^^.."], g: "################" },
  { d: 3, rows: ["..............", "..............", "..............", "..............", "..............", "..............", "..............", "....o....o....", "..............", "..............", "...^^.......^^"], g: "######...#####" },
  { d: 3, rows: ["................", "................", "................", "................", "................", "................", "................", "................", "........*.......", "................", ".#..x.....x...#."], g: "################" },
  { d: 3, rows: ["..............", "..............", "..............", "........L.....", ".......###....", "..............", "..............", "..............", "..............", "..............", ".............."], g: "##B#####B#####" },
  { d: 1, rows: ["............", "............", "............", "............", "............", "....c..c....", "...c....c...", "..c......c..", "............", "............", "............"], g: "############" },
  { d: 2, rows: ["..............", "..............", "..............", "..............", "..............", "......o.......", "..............", "..............", "..............", "....P.........", ".............."], g: "###........###" },
  { d: 2, rows: ["..............", "..............", "..............", "..............", "..............", "..............", "..............", "..............", "....w....w....", "..............", "..c.c.c.c.c.c."], g: "##############" },
  { d: 3, rows: ["................", "................", "................", "...........o....", "................", "..........P.....", "................", "....P...........", "................", "................", ".^^^^^^^^^^^^^^."], g: "################" },
  { d: 0, k: "check", rows: ["......", "......", "......", "......", "......", "......", "......", "......", "......", "......", "...C.."], g: "######" },
  { d: 0, k: "exit", rows: [".........#", ".........#", ".........#", ".........#", ".........#", ".........#", ".........#", ".........#", ".........#", "......E..#", "......E..#"], g: "##########" },
];
export function bounce2(R, opt = {}) {
  const g = { W: 10, H: 14, rate: 60, score: 0, over: false, held: new Set(), action: { icon: "⤒", label: "Sakrash" } };
  const net = opt.net, live = !!net; // jonli rejim: hammaga bir xil bosqich, kim birinchi darvozaga yetadi
  let round = 0, raceT = 0, myFin = 0, firstFin = 0, ended = false, ghosts = [];
  const GR = .016, JUMP = .335, SPRING = .5, RAD = .42, VMAX = .11;
  let map, LW, ball, ents, rings, got, lives, dead, done, check, roll, coyote, buffer, plats = [], parts = [], exitCol = -1, combo = 0, comboT = 0, airJumps = 1, squash = 0, wasGround = false;
  const LH = 14;
  function gen() {
    const rnd = live ? net.rng(net.room.round) : R.rnd, lvl = live ? Math.min(3, 1 + net.room.round) : g.level;
    const pool = CH.filter(c => !c.k && c.d <= Math.min(3, lvl)), n = live ? 6 + net.room.round : Math.min(14, 3 + g.level * 2), seq = [CH[0]];
    for (let i = 0; i < n; i++) { seq.push(pool[rnd() * pool.length | 0]); if (i % 3 === 2 && i < n - 1) seq.push(CH.find(c => c.k === "check")); }
    seq.push(CH.find(c => c.k === "exit"));
    const rows = Array.from({ length: LH }, () => []);
    for (const c of seq) { for (let y = 0; y < 11; y++) rows[y].push(...c.rows[y]); for (let y = 11; y < LH; y++) rows[y].push(...[...c.g].map(ch => y === 11 ? ch : ch === "B" ? "#" : ch)); }
    LW = rows[0].length; map = rows; ents = []; rings = 0; got = 0; plats = []; parts = [];
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const c = map[y][x];
      if (c === "S") { check = { x: x + .5, y: y + 1 - RAD }; map[y][x] = "."; }
      if (c === "x") { ents.push({ x: x + .5, y: y + .6, vx: .035 + g.level * .004, r: .38 }); map[y][x] = "."; }
      if (c === "w") { ents.push({ x: x + .5, y: y + .5, y0: y + .5, vx: 0, r: .36, fly: true, ph: x }); map[y][x] = "."; } // ko'rshapalak: tepada-pastda uchadi
      if (c === "P") { plats.push({ x: x, y: y, w: 2.2, x0: x, range: 3, ph: x * .7, dx: 0 }); map[y][x] = "."; }
      if (c === "o") rings++;
      if (c === "E") exitCol = x;
    }
  }
  function spawn() { ball = { x: check.x, y: check.y, vx: 0, vy: 0, ground: false }; dead = 0; coyote = 0; buffer = 0; airJumps = 1; }
  const puff = (x, y, n, col, sp = .08) => { for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n + Math.random() * .4; parts.push({ x, y, vx: Math.cos(a) * sp * (.5 + Math.random()), vy: Math.sin(a) * sp * (.5 + Math.random()) - .03, t: 30 + Math.random() * 15, col }); } };
  g.init = (m, lv = 1) => { g.level = live ? 1 : lv; g.score = 0; g.over = false; lives = 3; done = 0; roll = 0; if (live) { round = net.room.round; raceT = 0; myFin = 0; firstFin = 0; ended = false; } gen(); spawn(); };
  function liveTick() {
    const room = net.room;
    if (room.status === "done") { g.over = true; g.finalHtml = opt.finalHtml?.(room, net.mySlot) || ""; return true; }
    if (room.round !== round) { round = room.round; raceT = 0; myFin = 0; firstFin = 0; ended = false; done = 0; dead = 0; gen(); spawn(); g.banner = `${round}-bosqich: kim birinchi?`; return true; }
    raceT++;
    net.step({ r: round, x: +ball.x.toFixed(2), y: +ball.y.toFixed(2), a: +roll.toFixed(2), f: myFin, g: got });
    ghosts = net.others().map(p => { const q = net.pos(p.slot), st = net.peers[p.slot]?.st; return q && st?.r === round ? { x: q.x, y: q.y, roll: q.a, name: p.name, slot: p.slot, fin: st.f } : null; }).filter(Boolean);
    const fins = [myFin ? { slot: net.mySlot, f: myFin } : null, ...net.others().filter(p => net.fresh(p.slot)).map(p => { const st = net.peers[p.slot]?.st; return st?.r === round && st.f ? { slot: p.slot, f: st.f } : null; })].filter(Boolean);
    const act = 1 + net.others().filter(p => net.fresh(p.slot)).length;
    if (fins.length && !firstFin) firstFin = raceT;
    if (!ended && fins.length && (fins.length >= act || raceT - firstFin > 60 * 30)) {
      ended = true; const order = fins.sort((a, b) => a.f - b.f), pts = {}; order.forEach((o, i) => pts[o.slot] = [3, 2, 1, 0][i] || 0);
      g.banner = order[0].slot === net.mySlot ? "🏆 Siz birinchi!" : `🏁 ${net.name(order[0].slot)} birinchi keldi`;
      if (net.leader()) net.submit(round, { pts, winner: order[0].slot });
    }
    const mine = room.players.find(p => p.slot === net.mySlot); g.score = mine?.pts || 0;
    return false;
  }
  const tileAt = (x, y) => (y < 0 ? "." : y >= LH || x < 0 || x >= LW ? (x < 0 || x >= LW ? "#" : ".") : map[y][x]);
  const solid = (x, y) => { const c = tileAt(x, y); return c === "#" || c === "B" || (x === exitCol && got < rings && y < LH - 3); }; // yopiq darvoza — butun balandlik bo'yicha to'siq
  g.key = k => { if (k === "ok" || k === "u") buffer = 8; };
  function hit(x0, y0, x1, y1) { // to'p qutisi bilan to'qnashgan qattiq kataklar
    for (let y = Math.floor(y0); y <= Math.floor(y1 - 1e-6); y++) for (let x = Math.floor(x0); x <= Math.floor(x1 - 1e-6); x++) if (solid(x, y)) return { x, y };
    return null;
  }
  let clk = 0; const raceClock = () => clk;
  function die() { if (dead) return; dead = 50; R.beep("die"); R.buzz("error"); puff(ball.x, ball.y, 16, "#ff4040", .1); }
  g.tick = () => {
    clk++;
    if (live && liveTick()) return;
    if (live && (myFin || ended)) return; // marraga yetdik — boshqalarni kutamiz
    if (done) { if (--done === 0) { g.level++; gen(); spawn(); g.banner = `${g.level}-bosqich`; } return; }
    if (dead) { if (--dead === 0) { if (!live) lives--; if (lives <= 0) { g.over = true; return; } spawn(); } return; }
    const b = ball;
    let ax = 0; if (g.joy && Math.abs(g.joy.x) > .15) ax = clamp(g.joy.x * 1.3, -1, 1); if (g.held.has("l")) ax = -1; if (g.held.has("r")) ax = 1;
    if (ax) b.vx += ax * (b.ground ? .009 : .006); else b.vx *= b.ground ? .9 : .985;
    b.vx = clamp(b.vx, -VMAX, VMAX);
    // gorizontal harakat
    b.x += b.vx; let c = hit(b.x - RAD, b.y - RAD, b.x + RAD, b.y + RAD);
    if (c) { if (b.vx > 0) b.x = c.x - RAD - 1e-4; else b.x = c.x + 1 + RAD + 1e-4; b.vx = 0; if (tileAt(c.x, c.y) === "E" && got < rings && !g.banner) g.banner = `⭕ Avval hamma halqalarni yig'ing: ${got}/${rings}`; }
    // sakrash
    if (b.ground) coyote = 7; else if (coyote) coyote--;
    if (buffer) buffer--;
    if ((buffer || (g.joy && g.joy.y < -.55 && b.ground) || g.held.has("u")) && coyote) { b.vy = -JUMP; coyote = 0; buffer = 0; b.ground = false; R.beep("tap"); }
    else if (buffer && !coyote && airJumps > 0 && b.vy > -.2) { b.vy = -JUMP * .82; airJumps--; buffer = 0; R.beep("tap"); puff(b.x, b.y + RAD, 8, "#ffffff"); } // havoda ikkinchi sakrash
    b.vy = Math.min(.5, b.vy + GR); b.y += b.vy; b.ground = false;
    c = hit(b.x - RAD, b.y - RAD, b.x + RAD, b.y + RAD);
    if (c) {
      if (b.vy > 0) { b.y = c.y - RAD - 1e-4; if (tileAt(c.x, c.y) === "B") { b.vy = -SPRING; R.beep("bonus"); R.buzz("light"); puff(b.x, b.y + RAD, 10, "#ffd23f"); } else { if (b.vy > .22) { puff(b.x, b.y + RAD, 7, "#d9c7a8", .06); squash = 8; } b.vy = 0; b.ground = true; } }
      else { b.y = c.y + 1 + RAD + 1e-4; b.vy = 0; }
    }
    // harakatlanuvchi platformalar (ustiga tushsa ko'taradi va o'zi bilan olib yuradi)
    for (const pl of plats) {
      const nx = pl.x0 + Math.sin(raceClock() * .02 + pl.ph) * pl.range; pl.dx = nx - pl.x; pl.x = nx;
      if (b.vy >= 0 && b.x > pl.x - .3 && b.x < pl.x + pl.w + .3 && b.y + RAD >= pl.y - .05 && b.y + RAD - b.vy <= pl.y + .25) { b.y = pl.y - RAD; if (b.vy > .22) squash = 6; b.vy = 0; b.ground = true; b.x += pl.dx; }
    }
    if (b.ground) airJumps = 1;
    roll += b.vx / RAD;
    if (exitCol >= 0 && got >= rings && b.x > exitCol + .2 && !done && !(live && myFin)) { // darvozadan o'tdi (ustidan sakrasa ham)
      if (live) { myFin = raceT; R.beep("bonus"); R.buzz("ok"); g.banner = "🏁 Marraga yetdingiz!"; return; }
      done = 80; g.score += 500 * g.level + lives * 100; R.beep("bonus"); R.buzz("ok"); return; }
    if (b.y > LH + 1) return die();
    // tikanlar va buyumlar
    for (let y = Math.floor(b.y - RAD); y <= Math.floor(b.y + RAD); y++) for (let x = Math.floor(b.x - RAD); x <= Math.floor(b.x + RAD); x++) {
      const t = tileAt(x, y), o = (ax0, ay0, ax1, ay1) => b.x + RAD - .08 > ax0 && b.x - RAD + .08 < ax1 && b.y + RAD - .08 > ay0 && b.y - RAD + .08 < ay1;
      if (t === "^" && o(x + .12, y + .45, x + .88, y + 1)) return die();
      if (t === "v" && o(x + .12, y, x + .88, y + .55)) return die();
      if (t === "o" && b.x > x + .1 && b.x < x + .9 && b.y > y - .1 && b.y < y + 1.1) { map[y][x] = "Q"; got++; g.score += 50; R.beep("bonus"); R.buzz("ok"); if (got === rings) g.banner = "✨ Darvoza ochildi!"; }
      if (t === "*" && o(x + .2, y + .2, x + .8, y + .8)) { map[y][x] = "."; g.score += 20; R.beep("eat"); puff(x + .5, y + .5, 8, "#4fd6ff"); }
      if (t === "c" && o(x + .25, y + .25, x + .75, y + .75)) { map[y][x] = "."; combo = comboT > 0 ? combo + 1 : 1; comboT = 50; g.score += 10 * combo; R.beep("eat"); puff(x + .5, y + .5, 6, "#ffd23f", .05); if (combo >= 3) g.banner = `🔥 Kombo ×${combo}!`; }
      if (t === "L" && o(x + .2, y + .2, x + .8, y + .8)) { map[y][x] = "."; lives++; g.score += 20; R.beep("bonus"); g.banner = "❤️ +1 jon"; }
      if (t === "C" && check.cx !== x) { check = { x: x + .5, y: y + 1 - RAD, cx: x }; R.beep("bonus"); g.banner = "🚩 Nazorat nuqtasi"; }
      if (t === "E" && got >= rings) { if (live) { myFin = raceT; R.beep("bonus"); R.buzz("ok"); g.banner = "🏁 Marraga yetdingiz!"; return; } done = 80; g.score += 500 * g.level + lives * 100; R.beep("bonus"); R.buzz("ok"); return; }
    }
    // dushmanlar
    for (const e of ents) {
      if (e.dead) continue;
      if (e.fly) e.y = e.y0 + Math.sin(raceClock() * .05 + e.ph) * 1.6;
      else { const nx = e.x + e.vx, fx = Math.floor(nx + Math.sign(e.vx) * e.r), fy = Math.floor(e.y);
        if (solid(fx, fy) || !solid(fx, fy + 1) || tileAt(fx, fy) === "^") e.vx = -e.vx; else e.x = nx; }
      if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + RAD - .06) {
        if (b.vy > .04 && b.y < e.y - .15) { e.dead = true; b.vy = -JUMP * .75; airJumps = 1; g.score += 50; R.beep("bonus"); R.buzz("ok"); puff(e.x, e.y, 14, "#b9a3ff", .1); g.banner = "💥 Ustidan bosdingiz! +50"; } // ustidan sakrab yo'q qilish
        else return die();
      }
    }
    ents = ents.filter(e => !e.dead);
    if (comboT) comboT--; if (squash) squash--;
    for (const q of parts) { q.x += q.vx; q.y += q.vy; q.vy += .006; q.t--; } parts = parts.filter(q => q.t > 0);
  };
  Object.defineProperty(g, "info", { get: () => live ? `${round}/${net.room.rounds}-bosqich · ⭕ ${got}/${rings}${myFin ? " · 🏁 marrada" : ""}` : `${g.level}-bosqich · ⭕ ${got}/${rings} · ❤️ ${lives}` });
  g.view = () => ({ map, LW, LH, ball, ents, rings, got, roll, dead, done, check, RAD, ghosts: live ? ghosts : null, plats, parts, squash });
  g.hint = "Barmog'ingizni ekranga qo'yib chapga-o'ngga suring — koptok yumalaydi. Ekranga tegsangiz yoki ⤒ — sakraydi, havoda yana bir marta — ikkinchi sakrash! Dushmanlarning ustiga sakrab tushib yo'q qiling, tangalarni ketma-ket yig'ib kombo qiling. Hamma ⭕ halqalardan o'ting, shunda oxiridagi darvoza ochiladi. Tikanlar va tikanli dushmanlardan ehtiyot bo'ling!";
  return g;
}
export function drawBounce(ctx, g, w, h, t) {
  const v = g.view(), b = v.ball, s = Math.min(w / 10, h / 14.5), cols = w / s;
  const camX = clamp(b.x - cols * .42, 0, Math.max(0, v.LW - cols)), oy = h - v.LH * s;
  const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#5ec8ff"); sky.addColorStop(.7, "#bfe9ff"); sky.addColorStop(1, "#e6f7ff");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // uzoqdagi bulut va tepaliklar (parallaks)
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (let i = 0; i < 8; i++) { const cx = ((i * 260 - camX * s * .2) % (w + 300) + w + 300) % (w + 300) - 150, cy = 40 + (i * 53) % 120; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, 7); ctx.arc(cx + 24, cy - 8, 26, 0, 7); ctx.arc(cx + 50, cy, 20, 0, 7); ctx.fill(); }
  for (const [k, col, amp, base] of [[.35, "#8fd18a", 50, .62], [.6, "#5fb65a", 36, .72]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) { const wx = x + camX * s * k; ctx.lineTo(x, oy + v.LH * s * base - Math.sin(wx / 140) * amp - Math.sin(wx / 53) * amp * .3); }
    ctx.lineTo(w, h); ctx.fill();
  }
  const X = x => (x - camX) * s, Y = y => oy + y * s;
  const x0 = Math.max(0, Math.floor(camX) - 1), x1 = Math.min(v.LW, Math.ceil(camX + cols) + 1);
  const ringBack = [], ringFront = [];
  for (let y = 0; y < v.LH; y++) for (let x = x0; x < x1; x++) {
    const c = v.map[y][x], px = X(x), py = Y(y);
    if (c === "#") {
      ctx.fillStyle = "#b8442c"; ctx.fillRect(px, py, s + .5, s + .5);
      ctx.fillStyle = "#d65a3a"; const bh = s / 3;
      for (let r = 0; r < 3; r++) { const sh = r % 2 ? s / 2 : 0; for (let k = -1; k < 2; k++) { const bx = px + sh + k * s, a = Math.max(px + 1, bx + 1), e = Math.min(px + s - 1, bx + s - 1); if (e > a) ctx.fillRect(a, py + r * bh + 1, e - a, bh - 2); } }
      const up = y > 0 && v.map[y - 1][x] !== "#" && v.map[y - 1][x] !== "B";
      if (up) { ctx.fillStyle = "#3fbf4a"; ctx.fillRect(px, py, s + .5, s * .22); ctx.fillStyle = "#6fe07a"; ctx.fillRect(px, py, s + .5, s * .08); for (let k = 0; k < 4; k++) { ctx.fillStyle = "#3fbf4a"; ctx.beginPath(); ctx.arc(px + (k + .5) * s / 4, py + s * .22, s * .07, 0, Math.PI); ctx.fill(); } }
    } else if (c === "B") { // prujina
      ctx.fillStyle = "#7a7f8a"; ctx.fillRect(px, py + s * .7, s, s * .3);
      ctx.strokeStyle = "#cfd3da"; ctx.lineWidth = s * .08; ctx.beginPath(); for (let k = 0; k <= 6; k++) { const xx = px + s * (k % 2 ? .25 : .75), yy = py + s * (.7 - k * .08); k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke();
      ctx.fillStyle = "#ff3b30"; rr(ctx, px + s * .05, py + s * .12, s * .9, s * .16, s * .06); ctx.fill();
    } else if (c === "^" || c === "v") {
      const down = c === "v"; ctx.fillStyle = "#c9ced8"; ctx.strokeStyle = "#5d6370"; ctx.lineWidth = 1.2;
      for (let k = 0; k < 3; k++) { const bx = px + s * (.17 + k * .33); ctx.beginPath(); if (down) { ctx.moveTo(bx - s * .15, py); ctx.lineTo(bx, py + s * .55); ctx.lineTo(bx + s * .15, py); } else { ctx.moveTo(bx - s * .15, py + s); ctx.lineTo(bx, py + s * .42); ctx.lineTo(bx + s * .15, py + s); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
    } else if (c === "o" || c === "Q") { (c === "o" ? ringBack : ringBack).push([px, py, c === "Q"]); ringFront.push([px, py, c === "Q"]); }
    else if (c === "*") {
      const cx = px + s / 2, cy = py + s / 2 + Math.sin(t * 3 + x) * s * .06;
      ctx.fillStyle = "#4fd6ff"; ctx.beginPath(); ctx.moveTo(cx, cy - s * .3); ctx.lineTo(cx + s * .22, cy); ctx.lineTo(cx, cy + s * .3); ctx.lineTo(cx - s * .22, cy); ctx.fill();
      ctx.fillStyle = "#c8f4ff"; ctx.beginPath(); ctx.moveTo(cx, cy - s * .3); ctx.lineTo(cx + s * .08, cy); ctx.lineTo(cx, cy + s * .3); ctx.lineTo(cx - s * .22, cy); ctx.fill();
    } else if (c === "c") { // tanga: aylanadi
      const cx = px + s / 2, cy = py + s / 2, k = Math.abs(Math.cos(t * 4 + x * .7));
      ctx.fillStyle = "#c98a0a"; ctx.beginPath(); ctx.ellipse(cx, cy, s * .24 * k + 1, s * .24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.ellipse(cx, cy, s * .19 * k + .5, s * .19, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(cx - s * .04 * k, cy - s * .12, s * .05 * k + 1, s * .1);
    } else if (c === "L") { ctx.font = `${s * .7}px Arial`; ctx.textAlign = "center"; ctx.fillText("❤️", px + s / 2, py + s * .78 + Math.sin(t * 4) * s * .05); ctx.textAlign = "start"; }
    else if (c === "C") {
      const on = v.check.cx === x; ctx.fillStyle = "#6b4a2a"; ctx.fillRect(px + s * .45, py - s * .6, s * .1, s * 1.6);
      ctx.fillStyle = on ? "#ffd23f" : "#9aa3b5"; ctx.beginPath(); ctx.arc(px + s * .5, py - s * .65, s * .2, 0, 7); ctx.fill();
      if (on) { const gl = ctx.createRadialGradient(px + s / 2, py - s * .65, 0, px + s / 2, py - s * .65, s * .7); gl.addColorStop(0, "rgba(255,220,80,.6)"); gl.addColorStop(1, "rgba(255,220,80,0)"); ctx.fillStyle = gl; ctx.fillRect(px - s * .3, py - s * 1.4, s * 1.6, s * 1.6); }
    } else if (c === "E" && v.map[y - 1]?.[x] !== "E") { // darvoza (2 katak)
      const open = v.got >= v.rings;
      ctx.fillStyle = "#5a3a1a"; ctx.fillRect(px - s * .1, py - s * .15, s * 1.2, s * .2); ctx.fillRect(px - s * .1, py, s * .15, s * 2); ctx.fillRect(px + s * .95, py, s * .15, s * 2);
      if (open) { const gl = ctx.createLinearGradient(px, py, px + s, py); gl.addColorStop(0, "rgba(255,230,120,.2)"); gl.addColorStop(.5, `rgba(255,240,170,${.6 + .2 * Math.sin(t * 6)})`); gl.addColorStop(1, "rgba(255,230,120,.2)"); ctx.fillStyle = gl; ctx.fillRect(px + s * .05, py, s * .9, s * 2); }
      else { ctx.fillStyle = "#8b8f99"; for (let k = 0; k < 4; k++) ctx.fillRect(px + s * (.12 + k * .22), py, s * .08, s * 2); ctx.fillStyle = "#6d717b"; ctx.fillRect(px, py + s * .9, s, s * .12);
        ctx.fillStyle = "rgba(160,170,190,.25)"; for (let k = 0; k < 4; k++) ctx.fillRect(px + s * (.12 + k * .22), Y(0), s * .05, py - Y(0)); } // yuqorigacha ko'rinmas devor
    }
  }
  const ring = ([px, py, taken], half) => { // vertikal halqa: orqa yarmi to'pdan oldin, oldingi yarmi keyin chiziladi
    ctx.strokeStyle = taken ? "#a7adb8" : "#ffcc1a"; ctx.lineWidth = s * .13;
    ctx.beginPath(); ctx.ellipse(px + s / 2, py + s / 2, s * .16, s * .55, 0, half ? -Math.PI / 2 : Math.PI / 2, half ? Math.PI / 2 : Math.PI * 1.5); ctx.stroke();
    if (!half && !taken) { ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = s * .04; ctx.beginPath(); ctx.ellipse(px + s / 2 - s * .03, py + s / 2, s * .13, s * .5, 0, Math.PI * .7, Math.PI * 1.2); ctx.stroke(); }
  };
  ringBack.forEach(r => ring(r, false));
  for (const pl of v.plats || []) { // harakatlanuvchi platforma
    const px = X(pl.x), py = Y(pl.y);
    ctx.fillStyle = "rgba(0,0,0,.2)"; rr(ctx, px + s * .06, py + s * .1, pl.w * s, s * .42, s * .12); ctx.fill();
    const gr = ctx.createLinearGradient(0, py, 0, py + s * .4); gr.addColorStop(0, "#9be15d"); gr.addColorStop(.25, "#55b34a"); gr.addColorStop(.3, "#8a5a2b"); gr.addColorStop(1, "#5e3a18");
    ctx.fillStyle = gr; rr(ctx, px, py, pl.w * s, s * .4, s * .12); ctx.fill();
  }
  for (const e of v.ents) { if (e.fly) { // ko'rshapalak
      const cx = X(e.x), cy = Y(e.y), r = e.r * s, fl = Math.sin(t * 18 + e.ph) * .6;
      ctx.fillStyle = "#3b2b55"; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + sd * r * 1.6, cy - r * (1 + fl), cx + sd * r * 2.1, cy + r * .2); ctx.quadraticCurveTo(cx + sd * r * 1.2, cy + r * .1, cx, cy + r * .2); ctx.fill(); }
      ctx.fillStyle = "#5b4a7a"; ctx.beginPath(); ctx.arc(cx, cy, r * .7, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffe14a"; ctx.beginPath(); ctx.arc(cx - r * .25, cy - r * .1, r * .15, 0, 7); ctx.arc(cx + r * .25, cy - r * .1, r * .15, 0, 7); ctx.fill();
      continue; }
    // tikanli dushman
    const cx = X(e.x), cy = Y(e.y), r = e.r * s;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 3 * Math.sign(e.vx));
    ctx.fillStyle = "#3b2f4f"; for (let k = 0; k < 8; k++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(-r * .3, -r * .8); ctx.lineTo(0, -r * 1.35); ctx.lineTo(r * .3, -r * .8); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = "#5b4a7a"; ctx.beginPath(); ctx.arc(cx, cy, r * .85, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx - r * .3, cy - r * .15, r * .22, 0, 7); ctx.arc(cx + r * .3, cy - r * .15, r * .22, 0, 7); ctx.fill();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(cx - r * .27 + Math.sign(e.vx) * r * .08, cy - r * .12, r * .1, 0, 7); ctx.arc(cx + r * .33 + Math.sign(e.vx) * r * .08, cy - r * .12, r * .1, 0, 7); ctx.fill();
  }
  // raqiblar (shaffof koptoklar, ismi bilan)
  for (const gh of v.ghosts || []) {
    const cx = X(gh.x), cy = Y(gh.y), r = v.RAD * s, col = ["#ffd23f", "#3b82f6", "#22c55e", "#ff3b30"][gh.slot];
    ctx.globalAlpha = .55; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.ellipse(cx - r * .35, cy - r * .4, r * .22, r * .14, -.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.font = `800 ${Math.round(s * .3)}px Inter, Arial`; ctx.textAlign = "center"; const tw = ctx.measureText(gh.name).width + 10;
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(cx - tw / 2, cy - r - s * .45, tw, s * .36); ctx.fillStyle = col; ctx.fillText(gh.name + (gh.fin ? " 🏁" : ""), cx, cy - r - s * .18); ctx.textAlign = "start";
  }
  // koptok
  if (!(v.dead && (v.dead >> 2) % 2)) {
    const sq = (v.squash || 0) / 8, cx = X(b.x), cy = Y(b.y) + sq * v.RAD * s * .18, r = v.RAD * s * (v.dead ? 1 + (50 - v.dead) * .01 : 1);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1 + sq * .22, 1 - sq * .2); ctx.translate(-cx, -cy); // tushganda yassilanadi
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(cx, cy + r * .95, r * .8, r * .2, 0, 0, 7); ctx.fill();
    const gr = ctx.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r); gr.addColorStop(0, "#ff8f8f"); gr.addColorStop(.45, "#ef2b2b"); gr.addColorStop(1, "#8f0f12");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip(); ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = r * .18; // aylanayotgan chiziq
    ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(Math.cos(v.roll)) * r, r, 0, 0, 7); ctx.stroke(); ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.ellipse(cx - r * .38, cy - r * .42, r * .22, r * .14, -.6, 0, 7); ctx.fill();
    ctx.restore();
  }
  for (const q of v.parts || []) { ctx.globalAlpha = Math.min(1, q.t / 20); ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), s * .07, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
  ringFront.forEach(r => ring(r, true));
  if (v.ghosts) { // jonli rejim: kim qayerda — yo'l chizig'i
    const bx = w * .2, bw = w * .6, by = 44 * s / 40;
    ctx.fillStyle = "rgba(0,0,0,.45)"; rr(ctx, bx - 8, by - 8, bw + 16, 16, 8); ctx.fill();
    ctx.fillStyle = "#ffd23f"; ctx.fillRect(bx + bw - 3, by - 6, 3, 12);
    for (const gh of v.ghosts) { ctx.fillStyle = ["#ffd23f", "#3b82f6", "#22c55e", "#ff3b30"][gh.slot]; ctx.beginPath(); ctx.arc(bx + bw * clamp(gh.x / v.LW, 0, 1), by, 6, 0, 7); ctx.fill(); }
    ctx.fillStyle = "#ff3b30"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx + bw * clamp(b.x / v.LW, 0, 1), by, 7, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (v.done) { ctx.fillStyle = `rgba(255,240,180,${Math.min(.45, (80 - v.done) / 100)})`; ctx.fillRect(0, 0, w, h); }
}
