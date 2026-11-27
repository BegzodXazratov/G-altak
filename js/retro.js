// Retro o'yinlar bo'limi: eski telefon o'yinlari haqiqiy 3D ko'rinishda (Three.js, js/retro3d.js).
// O'yin qoidalari: js/retro-games.js. Rekordlar: api/game.js → retro_score.
import { app, header, bindBack, show, home, api, read, toast, haptic, load, save, esc, me, waitScreen, isMe, ratingLine, refreshProfile, nav } from "./core.js";
import { rng } from "./bambuk-engine.js";
import { RETRO } from "./retro-games.js";
import { loadThree, makeStage } from "./retro3d.js";
import { makeStage2D } from "./retro2d.js";

export const RETRO_SOON = [];
const bestOf = id => +load("retro-best-" + id) || 0;
const soundOn = () => load("retro-sound") !== "0";
const padMode = () => load("retro-ctl") === "pad"; // boshqaruv: "touch" — ekranda surish, "pad" — klassik tugmalar

// ---------- ovoz: eski telefon "pip"lari (WebAudio, fayl kerak emas) ----------
let AC = null;
function beep(type) {
  if (!soundOn()) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === "suspended") AC.resume();
    const seq = { eat: [[880, .05]], tap: [[660, .03]], bonus: [[880, .05], [1175, .05], [1568, .08]], die: [[440, .09], [330, .09], [220, .16]] }[type] || [[600, .04]];
    let t = AC.currentTime;
    for (const [f, d] of seq) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02); t += d;
    }
  } catch (e) {}
}

// ---------- o'yin ekrani ----------
// ---------- do'st bilan bellashuv: ikkalangizga bir xil o'yin (bir xil seed), ko'p ball yig'gan yutadi ----------
async function duel(id, kind) {
  let room; try { room = await api(kind, { game: "retro", sub: id, mode: id }); } catch (e) { return toast(e.message); }
  if (room?.error) return toast("Xona ochilmadi");
  openRetroRoom(room, kind === "match");
}
function retroWaiting(room, matching = false, invited = "") {
  const m = RETRO[room.state?.mode] || RETRO.snake;
  return waitScreen(room, { matching, invited, icon: m.icon, shareText: `${m.name}da kim ko'p ball yig'adi? 🕹`, onStart: r => show(retroGame(r.state.mode, { room: r }), false) });
}
// do'stlar ro'yxatidan taklif: yangi xona ochiladi va kutish ekrani ko'rsatiladi
export async function createRetroPrivate(id, invited = "") {
  const room = await api("create", { game: "retro", sub: id, mode: id });
  if (!room?.id) throw new Error("Xona ochilmadi");
  show(retroWaiting(room, false, invited));
  return room;
}
export function openRetroRoom(room, matching = false) {
  if (room.status === "playing" || room.status === "done") return show(retroGame(room.state?.mode || "snake", { room }));
  show(retroWaiting(room, matching));
}

export function retroGame(id, opt = {}) {
  const meta = RETRO[id];
  let room = opt.room || null, pollT = 0, finishing = false;
  const online = !!room, meKey = online && !isMe(room.p1) ? "p2" : "p1", themKey = meKey === "p1" ? "p2" : "p1";
  let blurH = null, g, stage, cv, raf = 0, last = 0, acc = 0, state = "ready", root, keyH, keyU, visH, rsH, rep = {}, alive = true, mode = "solo", bannerT = 0;
  const R = { rnd: online ? rng(Number(room.state?.seed) || 1) : Math.random, beep, buzz: t => haptic(t) };
  const q = sel => root.querySelector(sel);

  // o'yin ekrani telefonning bo'sh joyini to'liq egallaydi
  function size() {
    if (!stage) return;
    const box = q(".rt-screen"), maxW = q(".rt-dev").clientWidth || 360;
    const top = box.getBoundingClientRect().top + (window.scrollY || 0);
    const ctl = q(".rt-dev").classList.contains("pad") ? (q(".rt-ctl")?.offsetHeight || 0) + 12 : 0;
    const maxH = Math.max(240, (window.innerHeight || 700) - top - 14 - ctl);
    let w = maxW, h = maxH;
    if (!meta.stage?.fill) {
      const ar = meta.stage.aspect || (meta.flat || meta.stage.vertical ? g.W / g.H : Math.min(1.1, (g.W + 1) / (g.H * .9 + 1)));
      h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
    }
    cv.style.width = Math.round(w) + "px"; cv.style.height = Math.round(h) + "px";
    stage.fit(Math.round(w), Math.round(h));
  }
  function loop(t) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (state === "play") {
      const step = 1000 / g.rate; acc += Math.min(250, t - (last || t)); last = t;
      while (acc >= step) { g.tick(); acc -= step; if (g.over) { noteLv(); gameOver(); break; } }
      noteLv();
    } else last = t;
    if (stage) stage.render(g, t / 1000);
    const sc = q(".rt-score"); if (sc && sc.textContent !== String(g.score)) sc.textContent = g.score;
    const inf = q(".rt-info"); if (inf && inf.textContent !== (g.info || "")) inf.textContent = g.info || "";
    paintAction();
    if (g.banner) { // "2-bosqich!" kabi e'lon
      const b = q(".rt-banner"); b.textContent = g.banner; b.classList.remove("on"); void b.offsetWidth; b.classList.add("on");
      clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove("on"), 1900); g.banner = null; haptic("ok");
    }
  }
  function paintAction() {
    if (!g.action) return;
    const txt = `<b>${g.action.icon}</b><small>${esc(g.action.label)}</small>`;
    root.querySelectorAll('.rt-fire[data-k="ok"], .rt-a[data-k="ok"]').forEach(a => { if (a.dataset.h !== txt) { a.innerHTML = txt; a.dataset.h = txt; } a.classList.toggle("lit", !!g.action.on); });
  }
  // bosqichlar: eng yuqori yetilgan bosqich eslab qolinadi, undan oldingilari ham ochiq
  const lvKey = "retro-lv-" + id, maxLv = () => Math.max(1, Number(load(lvKey)) || 1);
  let startLv = maxLv();
  function noteLv() { if (online || opt.party || mode === "duo" || !g.level) return; if (g.level > maxLv()) { save(lvKey, String(g.level)); } }
  function startGame(m = mode) {
    if (online && state === "over") return;
    if (online) R.rnd = rng(Number(room.state?.seed) || 1); // har doim bir xil boshlanadi — raqib bilan teng sharoit
    mode = m; g.init(mode, online || opt.party || mode === "duo" ? 1 : startLv); acc = 0; last = 0; state = "play"; msg("");
    q(".rt-fire.p2")?.classList.toggle("on", !!g.controls2); size();
  }
  function modeButtons() {
    if (opt.party) return "";
    if (online) return `<em>▶ Boshlash uchun bosing</em><small>Raqib bilan aynan bir xil o'yin — kim ko'p ball yig'sa yutadi</small>`;
    const top = maxLv(), modes = (g.modes || [{ id: "solo", label: "▶ Yolg'iz o'ynash" }]).map(m => m.id === "solo" && top > 1 ? { ...m, label: `▶ ${top}-bosqichdan davom etish` } : m);
    const lvRow = top > 1 ? `<div class="rt-lvs"><small>Ochilgan bosqichlar — istaganini tanlang:</small><div>${Array.from({ length: Math.min(top, 30) }, (_, i) => i + 1).map(n => `<button data-lv="${n}" class="${n === top ? "on" : ""}">${n}</button>`).join("")}</div></div>` : "";
    return `${lvRow}<div class="rt-modes">${modes.map(m => `<button data-mode="${m.id}">${esc(m.label)}</button>`).join("")}
      ${["tank", "rally", "bounce2", "diamond"].includes(id) ? `<button data-party="create">👥 Do'stlar bilan birga (2–4 kishi)</button><button data-party="quick">⚡ Tasodifiy raqiblar bilan</button>` : ""}</div>`;
  }
  function bindModes() {
    root.querySelectorAll("[data-mode]").forEach(b => b.onclick = e => { e.stopPropagation(); if (b.dataset.mode === "solo") startLv = maxLv(); startGame(b.dataset.mode); });
    root.querySelectorAll("[data-lv]").forEach(b => b.onclick = e => { e.stopPropagation(); startLv = +b.dataset.lv; haptic("light"); startGame("solo"); });
    root.querySelectorAll("[data-duel]").forEach(b => b.onclick = e => { e.stopPropagation(); duel(id, b.dataset.duel); });
    root.querySelectorAll("[data-party]").forEach(b => b.onclick = e => { e.stopPropagation(); import("./party.js").then(m => b.dataset.party === "quick" ? m.partyQuick(id) : m.partyCreate(id)); });
  }
  function pause(on) {
    if (opt.party) return; // online jangda pauza yo'q
    if (on && state === "play") { state = "pause"; g.joy = g.joy2 = null; msg(`<b>⏸ Pauza</b><span>Davom ettirish uchun ekranni bosing</span>`); }
    else if (!on && state === "pause") { state = "play"; last = 0; msg(""); }
  }
  async function gameOver() {
    state = "over";
    if (online) return duelOver();
    if (opt.party) {
      msg(`${g.finalHtml || "<b>Jang tugadi</b>"}<div class="rt-mbtn"><button data-again>🔁 Yangi jang</button><button data-menu>Menyu</button></div>`);
      q("[data-again]").onclick = e => { e.stopPropagation(); opt.party.again?.(); };
      q("[data-menu]").onclick = e => { e.stopPropagation(); home(); };
      return;
    }
    if (g.duo) { // 2 kishilik o'yin: g'olib e'lon qilinadi, rekordga yozilmaydi
      msg(`<b>🏆 ${esc(g.winner || "G'olib")} yutdi!</b><span>${esc(g.info || "")}</span>
        <div class="rt-mbtn"><button data-again>↻ Yana o'ynash</button><button data-menu>Rejim tanlash</button></div>`);
      q("[data-again]").onclick = e => { e.stopPropagation(); startGame(); };
      q("[data-menu]").onclick = e => { e.stopPropagation(); state = "ready"; msg(`<b>${meta.icon} ${esc(meta.name)}</b><span>${esc(g.hint)}</span>${modeButtons()}`); bindModes(); };
      return;
    }
    const sc = g.score, prev = bestOf(id), isNew = sc > prev;
    if (isNew) save("retro-best-" + id, sc);
    q(".rt-best").textContent = "🏆 " + Math.max(sc, prev);
    msg(`<b>O'yin tugadi</b><big>${sc}</big><span>${isNew && sc > 0 ? "🎉 Yangi rekord!" : `Rekord: ${prev}`}</span>
      <div class="rt-mbtn"><button data-again>↻ ${g.level > 1 && mode !== "duo" ? `${g.level}-bosqichdan` : "Qayta"}</button><button data-lvls>📋 Bosqichlar</button><button data-top>🏆</button></div><small class="rt-rank"></small>`);
    const diedAt = g.level || 1;
    q("[data-again]").onclick = e => { e.stopPropagation(); startLv = diedAt; startGame(); }; // yetgan bosqichdan qayta
    q("[data-lvls]").onclick = e => { e.stopPropagation(); state = "ready"; msg(`<b>${meta.icon} ${esc(meta.name)}</b>${modeButtons()}`); bindModes(); };
    q("[data-top]").onclick = e => { e.stopPropagation(); show(retroTop(id)); };
    if (sc > 0) try {
      const r = await api("retro_score", { game: id, score: sc });
      const el = q(".rt-rank"); if (el && r?.rank) el.textContent = `Umumiy jadvalda ${r.rank}-o'rin`;
    } catch (e) {}
  }
  // ---- bellashuv natijasi ----
  async function duelOver() {
    const sc = g.score; if (sc > bestOf(id)) save("retro-best-" + id, sc);
    msg(`<b>Natijangiz: ${sc}</b><span>Raqib o'yinini tugatishini kutyapmiz…</span><div class="radar sm"><span></span><span></span><b>${meta.icon}</b></div>`);
    for (let k = 0; k < 4; k++) { try { const r = await api("retro_duel", { id: room.id, score: sc }); if (r?.id) { room = r; break; } if (r?.error) { toast("Natija qabul qilinmadi"); break; } } catch (e) { await new Promise(r => setTimeout(r, 800)); } }
    duelShow();
    pollT = setInterval(async () => {
      if (!alive) return clearInterval(pollT);
      try {
        const r = await read("g_room_get", { p_id: room.id });
        if (r && !r.error && r.version >= room.version) { const was = room.status; room = r; if (r.status === "done" && was !== "done") { refreshProfile(); haptic("ok"); } duelShow(); }
        const at = room.state?.res?.[meKey]?.at;
        if (room.status === "playing" && at && Date.now() > at + 605000 && !finishing) { finishing = true; const rr = await api("retro_duel_finish", { id: room.id }).catch(() => null); if (rr?.id) { room = rr; duelShow(); } finishing = false; }
      } catch (e) {}
      if (room.status === "done") clearInterval(pollT);
    }, 1500);
  }
  function duelShow() {
    if (room.status !== "done") return;
    const res = room.result || {}, my = room.state?.res?.[meKey]?.score ?? g.score, th = room.state?.res?.[themKey]?.score, name = (meKey === "p1" ? room.p2_name : room.p1_name) || "Raqib";
    const offer = room.state?.rematch && !isMe(room.state.rematch_by);
    msg(`<b>${res.winner === "draw" ? "Durang 🤝" : res.winner === meKey ? "Siz yutdingiz! 🏆" : `${esc(name)} yutdi`}</b>
      <div class="bb-vs"><div><b>${my}</b><small>Siz</small></div><span>:</span><div><b>${th ?? "—"}</b><small>${esc(name)}</small></div></div>
      ${ratingLine(room)}
      <div class="rt-mbtn"><button data-rm>${offer ? "✅ Revansh" : "🔁 Revansh"}</button><button data-hm>Menyu</button></div>`);
    q("[data-hm]").onclick = e => { e.stopPropagation(); home(); };
    q("[data-rm]").onclick = async e => {
      e.stopPropagation();
      try { const r = await api("rematch", { id: room.id, game: "retro", sub: id, mode: id }); if (r.error) return toast("Revansh ochilmadi"); openRetroRoom(r); } catch (er) { toast(er.message); }
    };
  }
  function msg(html) { const m = q(".rt-msg"); m.innerHTML = html; m.classList.toggle("on", !!html); }

  // ---- boshqaruv ----
  function press(k) {
    if (state === "ready" || state === "over") { if (!g.modes || state === "over") startGame(); return; }
    if (state === "pause") { pause(false); return; }
    g.held.add(k); g.key(k); beep("tap0");
    if (g.repeat?.includes(k)) { clearTimeout(rep[k]); rep[k] = setTimeout(function again() { if (!g.held.has(k)) return; g.key(k); rep[k] = setTimeout(again, 65); }, 190); }
  }
  function release(k) { g.held.delete(k); clearTimeout(rep[k]); }
  function bind() {
    root.querySelectorAll("[data-k]").forEach(b => { // ekrandagi "Otish"/"Bayroq" kabi tugmalar
      const k = b.dataset.k;
      b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add("on"); haptic("light"); press(k); });
      const up = () => { b.classList.remove("on"); release(k); };
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
    });
    q("[data-pause]").onclick = () => (state === "pause" ? pause(false) : pause(true));
    q("[data-snd]").onclick = () => { save("retro-sound", soundOn() ? "0" : "1"); q("[data-snd]").textContent = soundOn() ? "🔊" : "🔇"; };
    q("[data-ctl]").onclick = () => { // sensor ⇄ tugmalar
      save("retro-ctl", padMode() ? "touch" : "pad"); q(".rt-dev").classList.toggle("pad", padMode());
      q("[data-ctl]").textContent = padMode() ? "👆" : "🎮"; toast(padMode() ? "🎮 Tugmali boshqaruv" : "👆 Sensorli boshqaruv: ekranda suring"); size();
    };
    // ---- sensorli boshqaruv: Labirintdagidek — barmoqni ekranning istalgan joyiga qo'yib suring ----
    const scr = q(".rt-screen"), fingers = new Map(), sticks = { 1: null, 2: null }, R0 = 46;
    const knobs = { 1: q(".rt-joy.j1"), 2: q(".rt-joy.j2") };
    const cvRect = () => cv.getBoundingClientRect();
    const showKnob = (team, st) => {
      const el = knobs[team]; if (!el) return; const r = scr.getBoundingClientRect();
      if (!st) { el.style.opacity = 0; return; }
      el.style.opacity = 1; el.style.left = st.ax - r.left + "px"; el.style.top = st.ay - r.top + "px";
      el.firstElementChild.style.transform = `translate(calc(-50% + ${st.dx}px), calc(-50% + ${st.dy}px))`;
    };
    const setDir = (team, st, dir) => {
      if (st.dir === dir) return; const sfx = team === 2 ? "2" : "";
      if (st.dir) release(st.dir + sfx);
      st.dir = dir; if (dir) press(dir + sfx);
    };
    const setJoy = (team, st) => { const v = st ? { x: st.dx / R0, y: st.dy / R0 } : null; if (team === 2) g.joy2 = v; else g.joy = v; };
    scr.addEventListener("pointerdown", e => {
      if (e.target.closest("button")) return;
      e.preventDefault(); scr.setPointerCapture(e.pointerId);
      if (state !== "play") return press("ok");
      const r = cvRect(), nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
      if (g.touch === "tap") { const p = stage?.pick(nx, ny); if (p) g.tap(p.x, p.y); return; }
      if (g.touch === "follow2") { const top = g.duo && ny < .5; fingers.set(e.pointerId, { aim: top ? 2 : 1 }); const a = Math.max(0, Math.min(1, nx)); if (top) g.aim2 = a; else g.aim = a; return; }
      const team = g.duo && g.controls2 && ny < .5 ? 2 : 1;
      if (g.touch === "follow") {
        if (sticks[1]) { fingers.set(e.pointerId, { fire: "ok" }); press("ok"); return; }
        sticks[1] = { id: e.pointerId, follow: true, x0: e.clientX, t: performance.now(), moved: false }; fingers.set(e.pointerId, { team: 1 });
        g.aim = Math.max(0, Math.min(1, nx)); return;
      }
      if (sticks[team]) { if (g.noFire2) return; const k = team === 2 ? "ok2" : "ok"; fingers.set(e.pointerId, { fire: k }); press(k); return; } // ikkinchi barmoq — otish/sakrash
      const st = { id: e.pointerId, ax: e.clientX, ay: e.clientY, dx: 0, dy: 0, dir: null, t: performance.now(), moved: false };
      sticks[team] = st; fingers.set(e.pointerId, { team }); setJoy(team, st); showKnob(team, st);
    });
    scr.addEventListener("pointermove", e => {
      const f = fingers.get(e.pointerId); if (!f) return;
      const r = cvRect();
      if (f.aim) { const a = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); if (f.aim === 2) g.aim2 = a; else g.aim = a; return; }
      if (!f.team) return; const st = sticks[f.team]; if (!st || st.id !== e.pointerId) return;
      if (st.follow) { g.aim = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); if (Math.abs(e.clientX - st.x0) > 10) st.moved = true; return; }
      let dx = e.clientX - st.ax, dy = e.clientY - st.ay; const l = Math.hypot(dx, dy);
      if (l > R0) { st.ax += dx * (1 - R0 / l); st.ay += dy * (1 - R0 / l); dx *= R0 / l; dy *= R0 / l; } // halqa barmoq ortidan suriladi
      st.dx = dx; st.dy = dy; if (l > 10) st.moved = true;
      setJoy(f.team, st); showKnob(f.team, st);
      setDir(f.team, st, l < 16 ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : (dy > 0 ? "d" : "u"));
    });
    const end = e => {
      const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
      if (f.aim) { if (f.aim === 2) g.aim2 = null; else g.aim = null; return; }
      if (f.fire) { release(f.fire); return; }
      const st = sticks[f.team]; if (!st || st.id !== e.pointerId) return;
      sticks[f.team] = null;
      if (st.follow) { g.aim = null; if (!st.moved && performance.now() - st.t < 320 && state === "play" && g.action) { g.key("ok"); } return; }
      setDir(f.team, st, null); setJoy(f.team, null); showKnob(f.team, null);
      if (!st.moved && performance.now() - st.t < 320 && state === "play") { const k = f.team === 2 ? "ok2" : "ok"; if (g.tap) g.tap(); else { g.held.add(k); g.key(k); setTimeout(() => g.held.delete(k), 120); } }
    };
    scr.addEventListener("pointerup", end); scr.addEventListener("pointercancel", end); scr.addEventListener("lostpointercapture", end);
    // iOS ba'zan pointerup yubormaydi — barcha barmoqlar ko'tarilganda joystikni majburan qo'yib yuboramiz (aks holda qahramon o'zi yuraveradi)
    const reset = () => {
      for (const team of [1, 2]) { const st = sticks[team]; if (!st) continue; sticks[team] = null; if (!st.follow) { setDir(team, st, null); setJoy(team, null); showKnob(team, null); } else g.aim = null; }
      for (const f of fingers.values()) if (f.fire) release(f.fire);
      fingers.clear(); g.aim2 = null;
      for (const k of [...g.held]) if (!root.querySelector(`[data-k="${k}"].on`)) release(k);
    };
    scr.addEventListener("touchend", e => { if (!e.touches.length) reset(); });
    scr.addEventListener("touchcancel", e => { if (!e.touches.length) reset(); });
    blurH = reset; addEventListener("blur", reset);
    const K = { ArrowUp: "u", w: "u", 2: "u", ArrowDown: "d", s: "d", 8: "d", ArrowLeft: "l", a: "l", 4: "l", ArrowRight: "r", d: "r", 6: "r", Enter: "ok", " ": "ok", 5: "ok", x: "x" };
    keyH = e => { const k = K[e.key]; if (k) { e.preventDefault(); if (!e.repeat) press(k); } else if (e.key === "p" || e.key === "Escape") pause(state === "play"); };
    keyU = e => { const k = K[e.key]; if (k) release(k); };
    document.addEventListener("keydown", keyH); document.addEventListener("keyup", keyU);
    visH = () => { if (document.hidden) pause(true); };
    document.addEventListener("visibilitychange", visH);
    rsH = () => size(); addEventListener("resize", rsH);
  }

  return {
    busy: true, act: "retro:" + id,
    render() {
      alive = true;
      g = opt.party ? opt.party.make(R) : meta.make(R); if (online) delete g.modes; g.init();
      app().innerHTML = header(opt.party ? `${meta.icon} ${meta.name} · birga` : online ? `${meta.icon} ${meta.name} · bellashuv` : `${meta.icon} ${meta.name}`,
        `<span class="rt-chip">⭐ <b class="rt-score">0</b></span><span class="rt-chip rt-best">🏆 ${bestOf(id)}</span><button class="rt-ib" data-pause aria-label="Pauza">⏸</button><button class="rt-ib" data-snd aria-label="Ovoz">${soundOn() ? "🔊" : "🔇"}</button><button class="rt-ib" data-ctl aria-label="Boshqaruv turi">${padMode() ? "👆" : "🎮"}</button>`) + `
        <div class="rt-dev${padMode() ? " pad" : ""}">
          <div class="rt-screen"><canvas></canvas><div class="rt-info"></div><div class="rt-banner"></div>
            <div class="rt-joy j1"><i></i></div><div class="rt-joy j2"><i></i></div>
            ${g.action ? `<button class="rt-fire" data-k="ok" aria-label="${esc(g.action.label)}"></button>` : ""}
            ${g.action && g.modes?.some(m => m.id === "duo") && !g.nopad ? `<button class="rt-fire p2" data-k="ok2"><b>${g.action.icon}</b><small>${esc(g.action.label)}</small></button>` : ""}
            <div class="rt-msg on"><b>${meta.icon} ${esc(meta.name)}</b><span>${esc(g.hint)}</span>${modeButtons()}</div></div>
          <div class="rt-ctl ${g.nopad ? "nopad" : ""} ${g.action ? "" : "noact"}">
            ${g.nopad ? "" : `<div class="rt-dpad">
              <button data-k="u" class="u" aria-label="Yuqoriga">▲</button><button data-k="l" class="l" aria-label="Chapga">◀</button>
              <i></i><button data-k="r" class="r" aria-label="O'ngga">▶</button><button data-k="d" class="d" aria-label="Pastga">▼</button></div>`}
            ${g.action ? `<button class="rt-a" data-k="ok" aria-label="${esc(g.action.label)}"></button>` : ""}
          </div>
        </div>`;
      bindBack(); root = app();
      root.querySelector(".top")?.classList.add("rt-head");
      cv = q(".rt-screen canvas");
      bind(); bindModes();
      raf = requestAnimationFrame(loop);
      if (meta.stage?.mod) import(meta.stage.mod).then(m => { // haqiqiy 3D sahna (Diamond Rush)
        if (!alive) return;
        try { stage = m.makeStage(cv, g, opt.party ? { mySlot: opt.party.room?.me?.slot } : null); size(); if (opt.party) startGame("solo"); }
        catch (e) { console.error(e); toast("3D grafika ochilmadi — telefoningiz WebGL'ni qo'llamasligi mumkin"); }
      });
      else if (meta.flat) { stage = makeStage2D(cv, g, meta.pal, opt.party ? { draw: opt.party.draw } : meta.stage || {}); size(); if (opt.party) startGame("solo"); }
      else loadThree().then(() => {
        if (!alive) return;
        try { stage = makeStage(cv, g, meta.pal, meta.stage || {}); size(); }
        catch (e) { console.error(e); toast("3D grafika ochilmadi — telefoningiz WebGL'ni qo'llamasligi mumkin"); }
      });
    },
    leave() {
      alive = false; clearInterval(pollT); cancelAnimationFrame(raf); Object.values(rep).forEach(clearTimeout);
      document.removeEventListener("keydown", keyH); document.removeEventListener("keyup", keyU); document.removeEventListener("visibilitychange", visH);
      removeEventListener("resize", rsH); if (blurH) removeEventListener("blur", blurH);
      stage?.dispose();
    },
  };
}

// ---------- rekordlar jadvali ----------
export function retroTop(id) {
  let cur = id;
  return {
    async render() {
      const draw = (rows) => {
        app().innerHTML = header("🏆 Retro rekordlar") + `
          <div class="seg" style="margin-top:4px">${Object.entries(RETRO).map(([k, m]) => `<button data-g="${k}" aria-pressed="${k === cur}" title="${m.name}">${m.icon}</button>`).join("")}</div>
          <div class="card" style="margin-top:12px">${rows === null ? `<p class="muted">Yuklanmoqda…</p>` : rows.length ? rows.map((r, i) => `
            <div class="lbrow${r.h === me()?.h ? " me" : ""}"><span class="rk">${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span><span class="nm">${esc(r.name || "O'yinchi")}</span><b>${r.best}</b></div>`).join("")
            : `<p class="muted center">Hali hech kim o'ynamagan — birinchi bo'ling!</p>`}</div>
          <p class="small muted center" style="margin-top:10px"><b>${RETRO[cur].icon} ${RETRO[cur].name}</b> · Sizning rekordingiz: <b>${bestOf(cur)}</b></p>
          <button class="btn" data-play style="margin-top:8px">${RETRO[cur].icon} ${RETRO[cur].name} o'ynash</button>`;
        bindBack();
        app().querySelectorAll("[data-g]").forEach(b => b.onclick = () => { cur = b.dataset.g; this.render(); });
        app().querySelector("[data-play]").onclick = () => show(retroGame(cur));
      };
      draw(null);
      let rows = []; try { rows = (await read("g_retro_top", { p_game: cur })) || []; } catch (e) {}
      if (Array.isArray(rows)) draw(rows); else draw([]);
    },
  };
}

// pastki menyudagi «Retro» bo'limi
export function retroTab() {
  return {
    tab: "retro",
    render() {
      app().innerHTML = header("🕹 Retro o'yinlar") + `
        <p class="muted" style="margin:0 2px 12px">Eski Nokia'dagi sevimli o'yinlar: Ilon, Diamond Rush, Koptok sarguzashti, Tank va boshqalar. Rekord qo'ying, do'stingiz bilan bellashing!</p>
        <div class="rt-grid">
          ${Object.entries(RETRO).map(([k, m]) => `<button class="rt-card" data-retro="${k}"><span class="rt-ic">${m.icon}</span><b>${m.name}</b><small>${m.about}</small><i>🏆 ${bestOf(k)}</i></button>`).join("")}
          ${RETRO_SOON.map(([n, i]) => `<div class="rt-card soon"><span class="rt-ic">${i}</span><b>${n}</b><small>Tez orada</small></div>`).join("")}
        </div>
        <button class="btn alt" data-retro-top style="margin-top:14px">🏆 Retro rekordlar jadvali</button>`;
      bindBack();
      app().querySelectorAll("[data-retro]").forEach(b => b.onclick = () => show(retroGame(b.dataset.retro)));
      app().querySelector("[data-retro-top]").onclick = () => show(retroTop(Object.keys(RETRO)[0]));
    },
  };
}
