// Labirint: sof qoidalar (DOM yo'q). Bir xil "seed" va o'lcham — ikkala o'yinchiga bir xil labirint.
// To'r (grid) o'lchami (2n+1)×(2n+1): 1 — devor, 0 — yo'l. Kirish chap-yuqorida, chiqish o'ng-pastki chetda.
import { rng } from "./bambuk-engine.js";

export const SPEED = 3.4;        // yo'lak/soniya (to'r birligida)
export const SIZES = { 15: "O'rta", 21: "Katta", 29: "Ulkan" };

export function makeMaze(seed, n = 21) {
  const W = 2 * n + 1, g = new Uint8Array(W * W).fill(1), r = rng(seed);
  const at = (x, y) => y * W + x;
  // chuqur qidiruv (recursive backtracker) — uzun, chalkash yo'laklar
  const seen = new Uint8Array(n * n), stack = [[0, 0]];
  seen[0] = 1; g[at(1, 1)] = 0;
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = D.filter(([dx, dy]) => { const x = cx + dx, y = cy + dy; return x >= 0 && y >= 0 && x < n && y < n && !seen[y * n + x]; });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy] = opts[(r() * opts.length) | 0], nx = cx + dx, ny = cy + dy;
    seen[ny * n + nx] = 1;
    g[at(2 * cx + 1 + dx, 2 * cy + 1 + dy)] = 0;
    g[at(2 * nx + 1, 2 * ny + 1)] = 0;
    stack.push([nx, ny]);
  }
  // bir nechta qo'shimcha teshik: bitta emas, bir necha yo'l bo'lsin (adashish ham, topish ham qiziqroq)
  const holes = Math.round(n * n * 0.04);
  for (let k = 0; k < holes; k++) {
    const x = 1 + ((r() * (W - 2)) | 0), y = 1 + ((r() * (W - 2)) | 0);
    if (g[at(x, y)] !== 1) continue;
    const h = g[at(x - 1, y)] === 0 && g[at(x + 1, y)] === 0 && g[at(x, y - 1)] === 1 && g[at(x, y + 1)] === 1;
    const v = g[at(x, y - 1)] === 0 && g[at(x, y + 1)] === 0 && g[at(x - 1, y)] === 1 && g[at(x + 1, y)] === 1;
    if (h || v) g[at(x, y)] = 0;
  }
  const exit = [W - 2, W - 1];
  g[at(exit[0], exit[1])] = 0;
  return { n, W, g, start: [1, 1], exit, wall: (x, y) => x < 0 || y < 0 || x >= W || y >= W || g[at(x, y)] === 1 };
}

// chiqishgacha bo'lgan masofa (qadamlarda) — raqib qancha qolganini ko'rsatish va tekshirish uchun
export function distMap(m) {
  const d = new Int32Array(m.W * m.W).fill(-1), q = [m.exit];
  d[m.exit[1] * m.W + m.exit[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h], v = d[y * m.W + x];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (m.wall(nx, ny) || d[ny * m.W + nx] >= 0) continue;
      d[ny * m.W + nx] = v + 1; q.push([nx, ny]);
    }
  }
  return d;
}

// Serverda tekshirish: o'yinchi bosib o'tgan kataklar [[x, y, ms], ...] ketma-ket qayta yuriladi.
// Devordan o'tib bo'lmaydi, tezlik chegaradan oshmasligi kerak, oxirgi katak — chiqish. Natija: chiqish vaqti (ms).
export function replay(seed, n, steps, seconds) {
  if (!Array.isArray(steps) || steps.length < 2 || steps.length > 8000) return null;
  const m = makeMaze(seed, n), limit = seconds * 1000 + 2000;
  let [px, py] = m.start, pt = 0;
  const hist = [[px, py, 0]];
  for (const s of steps) {
    if (!Array.isArray(s) || s.length !== 3) return null;
    const [x, y, t] = s.map(Number);
    if (![x, y, t].every(Number.isInteger) || t < pt || t > limit || m.wall(x, y)) return null;
    const dx = Math.abs(x - px), dy = Math.abs(y - py);
    if (dx + dy === 0) continue;
    if (dx > 1 || dy > 1) return null;                                   // sakrab bo'lmaydi
    if (dx && dy && m.wall(x, py) && m.wall(px, y)) return null;        // burchakdan devor orqali o'tib bo'lmaydi
    hist.push([x, y, t]);
    // tezlik: oxirgi 8 qadamda bosib o'tilgan masofa vaqtga mos bo'lishi kerak (silkinishlar hisobga olinadi)
    const o = hist[Math.max(0, hist.length - 9)], span = (t - o[2]) / 1000;
    if (Math.abs(x - o[0]) + Math.abs(y - o[1]) > SPEED * 1.45 * span + 1.6) return null;
    px = x; py = y; pt = t;
  }
  if (px !== m.exit[0] || py !== m.exit[1]) return null;
  const best = distMap(m)[m.start[1] * m.W + m.start[0]];
  if (pt < (best / SPEED) * 1000 * 0.92) return null;                   // eng qisqa yo'ldan ham tez — bo'lmaydi
  return { ms: pt, steps: hist.length };
}
