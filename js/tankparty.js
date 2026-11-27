// 🪖 Tank — 2-4 kishilik online jang: xona (lobbi), raundlar, turnir jadvali.
// Har kim o'z tankini o'zi boshqaradi va holatini ~7 marta/soniyada serverga yozadi (g_tk_sync), boshqalarnikini o'qiydi.
// O'q kimga tegganini otgan o'yinchi hal qiladi; nishon o'z ekranida buni ko'rib "halok bo'ladi".
// Raund oxirida yetakchi (eng kichik raqamli faol o'yinchi) natijani yuboradi (g_tk_round).
import { app, header, bindBack, show, home, api, read, toast, haptic, esc, shareInvite, back, me } from "./core.js";
import { rng } from "./bambuk-engine.js";
import { drawTank } from "./retro-adv.js";

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const W = 13, H = 17, SP = .085, ROUND_T = 40 * 150, COUNT = 120;
export const TK_COL = [["#e9bf3a", "#8a6a12", "Sariq"], ["#4f8ff7", "#1d3f8a", "Ko'k"], ["#3ccf6b", "#1b6b35", "Yashil"], ["#f2555a", "#8a1f22", "Qizil"]];
const SPAWN = [[0, H - 1, [0, -1]], [W - 1, 0, [0, 1]], [0, 0, [0, 1]], [W - 1, H - 1, [0, -1]]];

// ---------- xarita: chorak yaratiladi va 4 tomonga ko'zgudek aks ettiriladi (hamma uchun adolatli) ----------
export function tkMap(seed) {
  const R = rng(seed >>> 0);
  for (let tries = 0; tries < 12; tries++) {
    const wall = new Uint8Array(W * H), hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    const set = (x, y, v) => { for (const [a, b] of [[x, y], [W - 1 - x, y], [x, H - 1 - y], [W - 1 - x, H - 1 - y]]) wall[b * W + a] = v; };
    const type = R() * 4 | 0;
    if (type === 0) for (let y = 2; y < hh; y++) for (let x = 0; x < hw; x++) { if (x % 2 === 1 && y % 4 !== 1 && R() < .8) set(x, y, 1); }
    if (type === 1) for (let k = 0; k < 7; k++) { const x = R() * (hw - 1) | 0, y = 2 + (R() * (hh - 3) | 0); set(x, y, 1); set(x + 1, y, 1); set(x, y + 1, 1); set(x + 1, y + 1, 1); }
    if (type === 2) for (let y = 3; y < hh; y += 3) for (let x = 1; x < hw; x++) { if (R() < .7) set(x, y, 1); }
    if (type === 3) { for (let y = 4; y < hh; y++) set(3, y, 1); for (let x = 3; x < hw; x++) set(x, 4, 1); }
    for (let k = 0; k < 2 + (R() * 2 | 0); k++) set(1 + (R() * (hw - 1) | 0), 2 + (R() * (hh - 2) | 0), 2);
    for (let k = 0; k < 2 + (R() * 3 | 0); k++) { const x = R() * hw | 0, y = 2 + (R() * (hh - 3) | 0); if (!wall[y * W + x]) set(x, y, 3); }
    if (R() < .6) { const x = 2 + (R() * (hw - 3) | 0), y = 6 + (R() * 2 | 0); if (!wall[y * W + x]) set(x, y, 4); }
    for (const [x, y] of SPAWN) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H) wall[b * W + a] = 0; }
    // hamma joyga yetib borsa bo'ladimi (g'ishtni otib o'tish mumkin, po'lat va suv — yo'q)
    const seen = new Uint8Array(W * H), st = [SPAWN[0][1] * W + SPAWN[0][0]]; seen[st[0]] = 1;
    while (st.length) { const k = st.pop(), x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy, n = b * W + a; if (a < 0 || b < 0 || a >= W || b >= H || seen[n] || wall[n] === 2 || wall[n] === 4) continue; seen[n] = 1; st.push(n); } }
    if (SPAWN.every(([x, y]) => seen[y * W + x])) return wall;
  }
  return new Uint8Array(W * H);
}

// ---------- o'yin dvigateli (retro.js ekrani bilan ishlaydi: tick, key, held, view) ----------
export function makeParty(ctx) {
  let room = ctx.room; const mySlot = room.me.slot, token = room.me.token;
  const g = { W, H, rate: 40, score: 0, over: false, held: new Set(), action: { icon: "💥", label: "Otish" }, noFire2: false };
  let wall, mine, shots, boom, round, phase, timer, kills, hits, broken, hitSeq, others, seen, sendT = 0, busy = 0, reqN = 0, applied = 0, wsT = 0, submitted, lastErr = 0, seq = 0, t = 0;
  const solid = (x, y) => { const a = Math.floor(x), b = Math.floor(y); if (a < 0 || b < 0 || a >= W || b >= H) return 2; return wall[b * W + a]; };
  const tanksAlive = () => [mine, ...Object.values(others).filter(o => o.fresh && o.a)].filter(o => o && o.alive !== false && (o === mine ? mine.alive : true));
  function free(x, y) {
    const e = .04; for (const [px, py] of [[x + e, y + e], [x + .95 - e, y + e], [x + e, y + .95 - e], [x + .95 - e, y + .95 - e]]) { const v = solid(px, py); if (v && v !== 3) return false; }
    return true; // online jangda tanklar bir-birini to'smaydi: kechikkan raqib pozitsiyasi sizni "qotirib" qo'ymasin
  }
  function startRound() {
    round = room.round; wall = tkMap(room.seed); const [x, y, d] = SPAWN[mySlot];
    mine = { x, y, d, alive: true, cool: 0 }; shots = []; boom = []; kills = 0; hits = []; broken = new Set(); hitSeq = 0; others = {}; seen = {}; submitted = false;
    phase = "count"; timer = COUNT;
    for (const p of room.players) if (p.slot !== mySlot) { const [ox, oy, od] = SPAWN[p.slot]; others[p.slot] = { x: ox, y: oy, dx: ox, dy: oy, d: od, a: 1, fresh: true, b: [], k: 0, name: p.name, at: Date.now(), snap: [], lastAt: 0 }; }
  }
  startRound();
  g.init = () => {};
  g.key = k => {
    if (k !== "ok" || phase !== "fight" || !mine.alive || mine.cool > 0 || shots.length >= 2) return;
    mine.cool = 14; shots.push({ x: mine.x + .5 + mine.d[0] * .5, y: mine.y + .5 + mine.d[1] * .5, d: mine.d, id: ++seq }); ctx.R.beep("tap");
  };
  function move(d) {
    mine.d = d; let nx = mine.x + d[0] * SP, ny = mine.y + d[1] * SP;
    if (d[0]) ny += (Math.round(mine.y) - mine.y) * .3; else nx += (Math.round(mine.x) - mine.x) * .3;
    if (free(nx, ny)) { mine.x = nx; mine.y = ny; }
  }
  const blast = (x, y, n = 16) => boom.push({ x, y, t: n });
  const myState = () => ({ r: round, x: +mine.x.toFixed(2), y: +mine.y.toFixed(2), d: mine.d, a: mine.alive ? 1 : 0, k: kills,
    b: shots.map(s => [+s.x.toFixed(2), +s.y.toFixed(2), s.d[0], s.d[1]]), h: hits.slice(-12), w: [...broken] });
  async function sync() {
    if (busy >= 2) return; busy++; const n = ++reqN;
    try {
      const r = await read("g_tk_sync", { p_id: room.id, p_slot: mySlot, p_token: token, p_st: myState() });
      if (r?.error) { if (Date.now() - lastErr > 4000) { lastErr = Date.now(); toast("Aloqa uzildi"); } return; }
      if (n < applied) return; applied = n; // kech kelgan eski javobni tashlaymiz
      apply(r);
    } catch (e) { /* tarmoq — keyingi safar */ } finally { busy--; }
  }
  // tezkor kanal (Supabase Realtime): holatni har ~50 ms da to'g'ridan-to'g'ri boshqalarga yuboradi; ishlamasa — server orqali almashuv qoladi
  const rt = ctx.realtime?.(room.id, (slot, st) => { if (slot !== mySlot) take(slot, st, 0); });
  function apply(r) {
    const nr = r.room; const prevPlayers = room.players; room = { ...room, ...nr, me: room.me };
    if (nr.status === "done") { finish(); return; }
    if (nr.round !== round) { if (nr.last) ctx.R.beep("bonus"); startRound(); g.banner = `${round}-raund · yangi xarita`; return; }
    for (const p of nr.players) if (p.slot !== mySlot && !others[p.slot]) { const [ox, oy, od] = SPAWN[p.slot]; others[p.slot] = { x: ox, y: oy, dx: ox, dy: oy, d: od, a: 1, fresh: true, b: [], k: 0, name: p.name, at: Date.now(), snap: [], lastAt: 0 }; }
    for (const [k, st] of Object.entries(r.live || {})) { const slot = +k; if (slot !== mySlot) take(slot, st, st.age || 0); }
    for (const o of Object.values(others)) o.fresh = Date.now() - o.at < 6000;
    void prevPlayers;
  }
  // raqib holatini qabul qilish (server yoki tezkor kanaldan): pozitsiyalar buferga yoziladi va ~150 ms orqadan silliq ko'rsatiladi
  function take(slot, st, age) {
    if (!st || st.r !== round) return;
    const o = others[slot]; if (!o) return;
    const at = performance.now() - age;
    if (at <= o.lastAt) return; o.lastAt = at;
    o.snap.push({ at, x: st.x, y: st.y }); if (o.snap.length > 12) o.snap.shift();
    o.x = st.x; o.y = st.y; o.d = st.d || o.d; o.k = st.k || 0; o.b = (st.b || []).map(([x, y, dx, dy]) => ({ x, y, d: [dx, dy] })); o.at = Date.now() - age;
    if (o.a && !st.a) blast(o.dx + .5, o.dy + .5);
    o.a = st.a;
    for (const i of st.w || []) if (wall[i] === 1) wall[i] = 0;
    for (const [v, id] of st.h || []) { const key = slot + ":" + id; if (seen[key]) continue; seen[key] = 1; if (v === mySlot && mine.alive) { mine.alive = false; blast(mine.x + .5, mine.y + .5); ctx.R.beep("die"); ctx.R.buzz("error"); g.banner = `💥 Sizni ${o.name} urdi!`; } }
    o.fresh = true;
  }
  function finish() {
    g.over = true; phase = "done";
    const rows = [...room.players].sort((a, b) => b.pts - a.pts || b.wins - a.wins || b.kills - a.kills);
    const meRow = rows.find(p => p.slot === mySlot); g.score = meRow?.pts || 0;
    g.finalHtml = `<b>${rows[0]?.slot === mySlot ? "🏆 Siz g'olibsiz!" : `🏆 ${esc(rows[0]?.name || "")} g'olib!`}</b>
      <div class="tk-tbl">${rows.map((p, i) => `<div class="${p.slot === mySlot ? "me" : ""}"><span>${["🥇", "🥈", "🥉", "4."][i]}</span><i style="background:${TK_COL[p.slot][0]}"></i><em>${esc(p.name)}</em><b>${p.pts}</b><small>⭐ ${p.kills} 🏁 ${p.wins}</small></div>`).join("")}</div>`;
  }
  function roundOver(winner) {
    if (phase !== "fight") return; phase = "end"; timer = 0;
    const pts = {}, kl = {}; pts[mySlot] = kills; kl[mySlot] = kills;
    for (const [k, o] of Object.entries(others)) { pts[k] = o.k || 0; kl[k] = o.k || 0; }
    if (winner != null) pts[winner] = (pts[winner] || 0) + 2;
    g.banner = winner == null ? "⏱ Vaqt tugadi!" : winner === mySlot ? "🏆 Raundni yutdingiz! +2" : `🏁 ${others[winner]?.name || ""} raundni yutdi`;
    // yetakchi: eng kichik raqamli faol o'yinchi natijani yuboradi
    const active = [mySlot, ...Object.entries(others).filter(([, o]) => o.fresh).map(([k]) => +k)];
    if (Math.min(...active) === mySlot && !submitted) { submitted = true; setTimeout(() => read("g_tk_round", { p_id: room.id, p_slot: mySlot, p_token: token, p_round: round, p_res: { pts, kills: kl, winner } }).catch(() => {}), 1800); }
  }
  g.tick = () => {
    t++; if (mine.cool) mine.cool--;
    if (++sendT >= (rt?.ok() ? 12 : 5)) { sendT = 0; sync(); } // tezkor kanal ishlasa — server kamroq so'raladi
    if (rt?.ok() && ++wsT >= 3) { wsT = 0; rt.send(mySlot, myState()); } // ~13 marta/s: Supabase cheklovidan oshmaslik uchun (aks holda kanal qotadi)
    boom.forEach(b => b.t--); boom = boom.filter(b => b.t > 0);
    // boshqalarning tanklari silliq siljiydi
    const rtNow = performance.now() - (rt?.ok() ? 170 : 280);
    for (const o of Object.values(others)) {
      // bufer bo'yicha interpolyatsiya: ikki snimka orasida silliq
      const sn = o.snap; let tx = o.x, ty = o.y;
      if (sn.length >= 2) { let i = sn.length - 1; while (i > 0 && sn[i - 1].at > rtNow) i--; const a = sn[Math.max(0, i - 1)], b = sn[i]; const f = b.at > a.at ? clamp01((rtNow - a.at) / (b.at - a.at)) : 1; tx = a.x + (b.x - a.x) * f; ty = a.y + (b.y - a.y) * f; }
      if (Math.hypot(tx - o.dx, ty - o.dy) > 3) { o.dx = tx; o.dy = ty; } else { o.dx += (tx - o.dx) * .5; o.dy += (ty - o.dy) * .5; } for (const b of o.b) { b.x += b.d[0] * .35; b.y += b.d[1] * .35; } o.b = o.b.filter(b => { const v = solid(b.x, b.y); return v !== 1 && v !== 2; }); }
    if (phase === "count") { if (--timer <= 0) { phase = "fight"; timer = 0; ctx.R.beep("bonus"); } return; }
    if (phase !== "fight") return;
    timer++;
    if (mine.alive) { const k = ["u", "d", "l", "r"].find(k => g.held.has(k)); if (k) move({ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[k]); }
    for (const s of shots) {
      s.x += s.d[0] * .35; s.y += s.d[1] * .35;
      const w = solid(s.x, s.y);
      if (w === 1 || w === 2) { s.dead = 1; if (w === 1) { const i = Math.floor(s.y) * W + Math.floor(s.x); wall[i] = 0; broken.add(i); } blast(s.x, s.y, 8); continue; }
      for (const [k, o] of Object.entries(others)) {
        if (!o.a || !o.fresh) continue;
        if (s.x > o.dx - .05 && s.x < o.dx + 1.05 && s.y > o.dy - .05 && s.y < o.dy + 1.05) { s.dead = 1; o.a = 0; kills++; hits.push([+k, ++hitSeq]); blast(o.dx + .5, o.dy + .5); ctx.R.beep("bonus"); ctx.R.buzz("ok"); g.banner = `🎯 ${o.name} yo'q qilindi!`; break; }
      }
    }
    shots = shots.filter(s => !s.dead);
    // raund oxiri: bitta (yoki hech kim) qolmasa yoki vaqt tugasa
    const alive = [mine.alive ? mySlot : null, ...Object.entries(others).filter(([, o]) => o.fresh && o.a).map(([k]) => +k)].filter(x => x != null);
    if (timer > 80 && alive.length <= 1) roundOver(alive[0] ?? null);
    else if (timer >= ROUND_T) roundOver(null);
    const p = room.players.find(p => p.slot === mySlot); g.score = (p?.pts || 0) + kills;
  };
  Object.defineProperty(g, "info", { get: () => `${round}/${room.rounds}-raund · ${room.players.map(p => `${["🟡", "🔵", "🟢", "🔴"][p.slot]}${p.pts + (p.slot === mySlot ? kills : 0)}`).join(" ")}` });
  g.view = () => ({ wall, W, H, t, inv: 0, pause: phase !== "fight", boom, foes: [], me: mine, p2: null,
    shots: [...shots.map(s => ({ x: s.x, y: s.y, who: 1 })), ...Object.values(others).flatMap(o => o.b.map(b => ({ x: b.x, y: b.y, who: 2 })))],
    tanks: [{ x: mine.x, y: mine.y, d: mine.d, c: TK_COL[mySlot][0], dk: TK_COL[mySlot][1], dead: !mine.alive, slot: mySlot, me: true },
      ...Object.entries(others).map(([k, o]) => ({ x: o.dx, y: o.dy, d: o.d, c: TK_COL[k][0], dk: TK_COL[k][1], dead: !o.a || !o.fresh, slot: +k, name: o.name }))],
    phase, timer, round, rounds: room.rounds, alive: mine.alive });
  g.hint = "";
  return g;
}
export function drawParty(ctx, g, w, h, t) {
  drawTank(ctx, g, w, h, t);
  const v = g.view(), s = Math.min(w / W, h / H), ox = (w - W * s) / 2, oy = (h - H * s) / 2;
  ctx.textAlign = "center"; ctx.font = `800 ${Math.round(s * .32)}px Inter, Arial`;
  for (const k of v.tanks) { if (k.dead || k.me) continue; ctx.fillStyle = "rgba(0,0,0,.55)"; const tw = ctx.measureText(k.name).width + 8; ctx.fillRect(ox + (k.x + .5) * s - tw / 2, oy + k.y * s - s * .45, tw, s * .4); ctx.fillStyle = k.c; ctx.fillText(k.name, ox + (k.x + .5) * s, oy + k.y * s - s * .14); }
  const me = v.tanks[0]; if (!me.dead) { ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox + (me.x + .5) * s, oy + me.y * s - s * .1); ctx.lineTo(ox + (me.x + .35) * s, oy + me.y * s - s * .35); ctx.lineTo(ox + (me.x + .65) * s, oy + me.y * s - s * .35); ctx.closePath(); ctx.stroke(); }
  const big = (txt, col, y = .45, size = 1.6) => { ctx.font = `900 ${Math.round(s * size)}px Inter, Arial`; ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillText(txt, w / 2 + 3, h * y + 3); ctx.fillStyle = col; ctx.fillText(txt, w / 2, h * y); };
  if (v.phase === "count") big(String(Math.ceil(v.timer / 40)), "#ffd23f", .45, 2.4);
  else if (v.phase === "fight" && !v.alive) { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, h * .4, w, s * 1.2); big("Kuzatyapsiz…", "#fff", .4 + s * .85 / h, .6); }
  else if (v.phase === "end") big("Raund tugadi", "#ffd23f", .45, .9);
  if (v.phase === "fight") { const left = Math.max(0, Math.ceil((ROUND_T - v.timer) / 40)); ctx.font = `800 ${Math.round(s * .38)}px Inter, Arial`; ctx.fillStyle = left < 20 ? "#ff6b6b" : "rgba(255,255,255,.85)"; ctx.fillText(`⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, w / 2, oy + H * s - s * .25); }
  ctx.textAlign = "start";
}

// ---------- tezkor kanal: Supabase Realtime (WebSocket, Phoenix protokoli) ----------
const RT_URL = "wss://ljilvblrbdhdizvgqtyc.supabase.co/realtime/v1/websocket?apikey=sb_publishable_dtWXod3KZbYtDS2U5_z8fQ_dMBma7IV&vsn=1.0.0";
export function tkRealtime(roomId, onState) {
  let ws = null, joined = false, ref = 1, hb = 0, closed = false, tries = 0;
  const topic = "realtime:" + roomId;
  const open = () => {
    if (closed || tries++ > 4) return;
    try { ws = new WebSocket(RT_URL); } catch (e) { return; }
    ws.onopen = () => { ws.send(JSON.stringify({ topic, event: "phx_join", payload: { config: { broadcast: { ack: false, self: false }, presence: { key: "" }, postgres_changes: [], private: false } }, ref: String(ref++), join_ref: "1" }));
      hb = setInterval(() => { try { ws.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(ref++) })); } catch (e) {} }, 25000); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (er) { return; }
      if (m.event === "phx_reply" && m.topic === topic && m.payload?.status === "ok") { joined = true; tries = 0; }
      else if (m.event === "broadcast" && m.payload?.event === "st") { const p = m.payload.payload; if (p) onState(p.s, p.st); } };
    ws.onclose = () => { joined = false; clearInterval(hb); if (!closed) setTimeout(open, 1500); };
    ws.onerror = () => {};
  };
  open();
  return {
    ok: () => joined && ws?.readyState === 1,
    send(slot, st) { if (!joined) return; try { ws.send(JSON.stringify({ topic, event: "broadcast", payload: { type: "broadcast", event: "st", payload: { s: slot, st } }, ref: String(ref++), join_ref: "1" })); } catch (e) {} },
    close() { closed = true; clearInterval(hb); try { ws?.close(); } catch (e) {} },
  };
}

// ---------- lobbi ----------
export async function tkCreate() { try { const r = await api("tk_create", { rounds: 3 }); if (!r?.id) return toast(r?.error === "need_name" ? "Avval profilda ismingizni kiriting" : "Xona ochilmadi"); show(tkLobby(r)); } catch (e) { toast(e.message); } }
export async function tkQuick() { try { const r = await api("tk_quick", {}); if (!r?.id) return toast("Xona topilmadi"); show(tkLobby(r)); } catch (e) { toast(e.message); } }
export async function tkJoin(code) {
  try {
    const r = await api("tk_join", { id: code });
    if (r?.error === "not_found") return toast("Bu jang endi mavjud emas");
    if (r?.error === "started") return toast("Bu jang allaqachon boshlangan");
    if (r?.error === "full") return toast("Xona to'la — 4 kishi bor");
    if (!r?.id) return toast("Qo'shilib bo'lmadi");
    if (r.status === "playing") return show(tkGame(r), false);
    show(tkLobby(r));
  } catch (e) { toast(e.message); }
}
function tkLobby(room) {
  let timer, alive = true, rounds = room.rounds || 3, started = false;
  const isHost = () => room.host === String(me()?.id ?? "");
  return {
    busy: true,
    render() {
      const draw = () => {
        if (!alive) return;
        const slots = [0, 1, 2, 3].map(s => room.players.find(p => p.slot === s));
        app().innerHTML = header("🪖 Tank jangi") + `
          <div class="card stack">
            <p class="muted" style="margin:0">2–4 kishi, har kim o'z telefonidan. Har raundda yangi xarita: dushmanni urish — <b>+1</b>, oxirgi tirik qolish — <b>+2</b> ball. Hamma raunddan keyin eng ko'p ball to'plagan — g'olib!</p>
            <div class="tk-slots">${slots.map((p, i) => `<div class="tk-slot${p ? "" : " empty"}"><i style="background:${TK_COL[i][0]}"></i><b>${p ? esc(p.name) : "Bo'sh joy"}</b><small>${p ? (p.id === room.host ? "👑 xona egasi" : TK_COL[i][2] + " tank") : "do'stingizni chaqiring"}</small></div>`).join("")}</div>
            ${isHost() ? `<p class="small muted" style="margin:6px 0 0">Raundlar soni:</p><div class="seg">${[1, 3, 5, 7].map(n => `<button data-rd="${n}" aria-pressed="${rounds === n}">${n}</button>`).join("")}</div>
              <button class="btn" data-go ${room.players.length < 2 ? "disabled" : ""}>${room.players.length < 2 ? "Kamida 2 kishi kerak" : `▶ Jangni boshlash (${room.players.length} kishi)`}</button>`
              : `<p class="center muted" style="margin:6px 0">Xona egasi jangni boshlashini kuting…</p>`}
            <button class="btn alt" data-share>📨 Do'stlarga havola yuborish</button>
            <p class="small muted center" style="margin:0">Xona kodi: <b>${esc(room.id)}</b></p>
            <button class="btn alt" data-x style="opacity:.75">Chiqish</button>
          </div>`;
        bindBack();
        app().querySelectorAll("[data-rd]").forEach(b => b.onclick = () => { rounds = +b.dataset.rd; haptic("light"); draw(); });
        app().querySelector("[data-share]").onclick = () => shareInvite(room.id, "Tank jangiga kel! 🪖 2–4 kishi, kim ko'p ball to'plasa — g'olib");
        app().querySelector("[data-x]").onclick = () => back();
        const go = app().querySelector("[data-go]");
        if (go) go.onclick = async () => { try { const r = await api("tk_start", { id: room.id, rounds }); if (r?.error === "few") return toast("Kamida 2 kishi kerak"); if (r?.status === "playing") { started = true; show(tkGame({ ...r, me: room.me }), false); } } catch (e) { toast(e.message); } };
      };
      draw();
      timer = setInterval(async () => {
        try {
          const r = await read("g_tk_get", { p_id: room.id }); if (!alive || !r || r.error) return;
          const changed = JSON.stringify(r.players) !== JSON.stringify(room.players) || r.host !== room.host;
          room = { ...room, ...r };
          if (r.status === "playing") { started = true; clearInterval(timer); haptic("ok"); return show(tkGame(room), false); }
          if (r.status === "done") { clearInterval(timer); toast("Xona yopildi"); return home(); }
          if (changed) { haptic("light"); draw(); }
        } catch (e) {}
      }, 1500);
    },
    leave() { alive = false; clearInterval(timer); if (!started) api("tk_leave", { id: room.id }).catch(() => {}); },
  };
}
// o'yin retro.js ekrani bilan ochiladi (bir xil boshqaruv: sensor yoki tugmalar)
function tkGame(room) {
  let inner = null, alive = true, rt = null, handler = null;
  return {
    busy: true, act: "retro:tankparty",
    render() { import("./retro.js").then(m => { if (!alive) return; rt = tkRealtime(room.id, (sl, st) => handler?.(sl, st));
      inner = m.retroGame("tank", { party: { room, make: R => makeParty({ room, R, realtime: (id, fn) => { handler = fn; return rt; } }), draw: drawParty } }); inner.render(); }); },
    leave() { alive = false; rt?.close(); inner?.leave(); },
  };
}
