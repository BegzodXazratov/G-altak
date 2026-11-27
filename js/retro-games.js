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
  g.init = (m, lv = 1) => { x = 5.5; shots = []; foes = []; bombs = []; lives = 3; t = 0; inv = 0; cool = 0; boom = []; kills = (lv - 1) * 15; g.level = lv; g.score = 0; g.over = false;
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
  g.init = (mode = "solo", lv = 1) => { duo = mode === "duo"; g.duo = duo; if (duo) lv = 1; lives = 3; t = 0; kills = 0; need = 3 + lv; sc1 = 0; sc2 = 0; g.level = lv; g.score = 0; g.over = false; g.controls2 = duo; round(); };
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

// Ranglar va sahna sozlamalari
const P = { 7: "#4a5a8a", 8: "#e8ecff", 9: "#9aa3c0" };
export const RETRO = {
  snake: { name: "Ilon", icon: "🐍", make: snakeN, about: "Nokia'dagidek: bosqichma-bosqich labirintlar", flat: true, stage: { draw: drawSnake } },
  bounce2: { name: "Koptok", icon: "🔴", make: bounce2, about: "Sarguzasht: halqalardan o'tib, darvozaga yeting", flat: true, stage: { draw: drawBounce, fill: true } },
  diamond: { name: "Diamond Rush", icon: "💎", make: diamond, about: "Ma'baddagi olmoslar, toshlar va tuzoqlar", stage: { mod: "./diamond3d.js", fill: true } },
  rally: { name: "Poyga", icon: "🏎", make: rally, about: "Trassada 3 ta raqib bilan poyga", flat: true, stage: { draw: drawRally, fill: true } },
  tank: { name: "Tank", icon: "🪖", make: tank, about: "Bosqichlar, 1 telefonda 2 kishi yoki onlayn jang", stage: { mod: "./tank3d.js", fill: true } },
  space: { name: "Kosmik hujum", icon: "🚀", make: space, about: "Dushman kemalarini uring", stage: { sky: "#03030c", floor: "#0b0b1f", ground: "#03030c", grid: false, tilt: 26 },
    pal: { ...P, 1: "#7fd8ff", 2: "#fff27a", 3: "#ff4d6d", 4: "#b46bff", 5: "#ff9a3d", 9: "#ffffff" } },
};
