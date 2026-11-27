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
export function openRetroRoom(room, matching = false) {
  if (room.status === "playing" || room.status === "done") return show(retroGame(room.state?.mode || "snake", { room }));
  show(retroWaiting(room, matching));
}

export function retroGame(id, opt = {}) {
  const meta = RETRO[id];
  let room = opt.room || null, pollT = 0, finishing = false;
  const online = !!room, meKey = online && !isMe(room.p1) ? "p2" : "p1", themKey = meKey === "p1" ? "p2" : "p1";
  let g, stage, cv, raf = 0, last = 0, acc = 0, state = "ready", root, keyH, keyU, visH, rsH, rep = {}, alive = true, mode = "solo", bannerT = 0;
  const R = { rnd: online ? rng(Number(room.state?.seed) || 1) : Math.random, beep, buzz: t => haptic(t) };
  const q = sel => root.querySelector(sel);

  function size() {
    if (!stage) return;
    const box = q(".rt-screen"), maxW = Math.min(box.parentElement.clientWidth - 24, 440);
    const maxH = Math.max(240, window.innerHeight - (g.nopad ? 300 : 420) - (g.controls2 ? 190 : 0));
    const ar = meta.stage.aspect || (meta.flat || meta.stage.vertical ? g.W / g.H : Math.min(1.1, (g.W + 1) / (g.H * .9 + 1)));
    let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
    cv.style.width = Math.round(w) + "px"; cv.style.height = Math.round(h) + "px";
    stage.fit(Math.round(w), Math.round(h));
  }
  function loop(t) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (state === "play") {
      const step = 1000 / g.rate; acc += Math.min(250, t - (last || t)); last = t;
      while (acc >= step) { g.tick(); acc -= step; if (g.over) { gameOver(); break; } }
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
    const a = q(".rt-a[data-k=\"ok\"]"); if (!a || !g.action) return;
    const txt = `<b>${g.action.icon}</b><small>${esc(g.action.label)}</small>`;
    if (a.dataset.h !== txt) { a.innerHTML = txt; a.dataset.h = txt; }
    a.classList.toggle("lit", !!g.action.on);
  }
  function startGame(m = mode) {
    if (online && state === "over") return;
    if (online) R.rnd = rng(Number(room.state?.seed) || 1); // har doim bir xil boshlanadi — raqib bilan teng sharoit
    mode = m; g.init(mode); acc = 0; last = 0; state = "play"; msg("");
    q(".rt-p2")?.classList.toggle("on", !!g.controls2); size();
  }
  function modeButtons() {
    if (online) return `<em>▶ Boshlash uchun bosing</em><small>Raqib bilan aynan bir xil o'yin — kim ko'p ball yig'sa yutadi</small>`;
    const modes = g.modes || [{ id: "solo", label: "▶ Yolg'iz o'ynash" }];
    return `<div class="rt-modes">${modes.map(m => `<button data-mode="${m.id}">${esc(m.label)}</button>`).join("")}
      <button data-duel="create">👥 Do'st bilan bellashuv</button><button data-duel="match">⚡ Tasodifiy raqib bilan</button></div>`;
  }
  function bindModes() {
    root.querySelectorAll("[data-mode]").forEach(b => b.onclick = e => { e.stopPropagation(); startGame(b.dataset.mode); });
    root.querySelectorAll("[data-duel]").forEach(b => b.onclick = e => { e.stopPropagation(); duel(id, b.dataset.duel); });
  }
  function pause(on) {
    if (on && state === "play") { state = "pause"; msg(`<b>⏸ Pauza</b><span>Davom ettirish uchun ekranni bosing</span>`); }
    else if (!on && state === "pause") { state = "play"; last = 0; msg(""); }
  }
  async function gameOver() {
    state = "over";
    if (online) return duelOver();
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
      <div class="rt-mbtn"><button data-again>↻ Qayta</button><button data-top>🏆 Rekordlar</button></div><small class="rt-rank"></small>`);
    q("[data-again]").onclick = e => { e.stopPropagation(); startGame(); };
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
    root.querySelectorAll("[data-k]").forEach(b => {
      const k = b.dataset.k;
      b.addEventListener("pointerdown", e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add("on"); haptic("light"); press(k); });
      const up = () => { b.classList.remove("on"); release(k); };
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
    });
    q("[data-pause]").onclick = () => (state === "pause" ? pause(false) : pause(true));
    q("[data-snd]").onclick = () => { save("retro-sound", soundOn() ? "0" : "1"); q("[data-snd]").textContent = soundOn() ? "🔊" : "🔇"; };
    const scr = q(".rt-screen"); let t0 = null, side = null; const fingers = new Map();
    const aimAt = e => { const r = cv.getBoundingClientRect(); g.aim = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
    scr.addEventListener("pointerdown", e => {
      if (e.target.closest("button")) return;
      e.preventDefault(); scr.setPointerCapture(e.pointerId);
      if (state !== "play") return press("ok");
      if (g.touch === "tap") { const r = cv.getBoundingClientRect(), p = stage?.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); if (p) g.tap(p.x, p.y); return; }
      if (g.touch === "halves") { const r = scr.getBoundingClientRect(); side = e.clientX < r.left + r.width / 2 ? "l" : "r"; press(side); return; }
      if (g.touch === "follow") { aimAt(e); t0 = { x: e.clientX, y: e.clientY, moved: false, follow: true }; return; }
      if (g.touch === "follow2") { const r = cv.getBoundingClientRect(), top = g.duo && e.clientY < r.top + r.height / 2; fingers.set(e.pointerId, top); const a = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); if (top) g.aim2 = a; else g.aim = a; return; }
      t0 = { x: e.clientX, y: e.clientY, moved: false };
    });
    scr.addEventListener("pointermove", e => {
      if (fingers.has(e.pointerId)) { const r = cv.getBoundingClientRect(), a = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); if (fingers.get(e.pointerId)) g.aim2 = a; else g.aim = a; return; }
      if (!t0) return;
      if (t0.follow) { aimAt(e); if (Math.abs(e.clientX - t0.x) > 10) t0.moved = true; return; }
      const dx = e.clientX - t0.x, dy = e.clientY - t0.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      g.key(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : (dy > 0 ? "d" : "u")); t0 = { x: e.clientX, y: e.clientY, moved: true };
    });
    const end = e => {
      if (e && fingers.has(e.pointerId)) { if (fingers.get(e.pointerId)) g.aim2 = null; else g.aim = null; fingers.delete(e.pointerId); return; }
      if (side) { release(side); side = null; }
      else if (t0 && !t0.moved && state === "play") { if (g.tap) g.tap(); else if (g.action && !t0.follow) g.key("ok"); }
      g.aim = null; t0 = null;
    };
    scr.addEventListener("pointerup", end); scr.addEventListener("pointercancel", end);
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
      g = meta.make(R); if (online) delete g.modes; g.init();
      app().innerHTML = header(online ? `${meta.name} · bellashuv` : meta.name) + `
        <div class="rt-dev">
          <div class="rt-top"><span class="rt-title">${meta.icon} ${esc(meta.name)}</span><span class="rt-chip">⭐ <b class="rt-score">0</b></span><span class="rt-chip rt-best">🏆 ${bestOf(id)}</span></div>
          <div class="rt-info"></div>
          ${g.modes?.some(m => m.id === "duo") && !g.nopad && g.action ? `<div class="rt-ctl rt-p2" aria-label="2-o'yinchi">
            <div class="rt-dpad"><button data-k="d2" class="u">▲</button><button data-k="r2" class="l">◀</button><i></i><button data-k="l2" class="r">▶</button><button data-k="u2" class="d">▼</button></div>
            <span class="rt-p2l">2-o'yinchi</span><button class="rt-a" data-k="ok2"><b>${g.action.icon}</b><small>${esc(g.action.label)}</small></button></div>` : ""}
          <div class="rt-screen"><canvas></canvas><div class="rt-banner"></div>
            <div class="rt-msg on"><b>${meta.icon} ${esc(meta.name)}</b><span>${esc(g.hint)}</span>${modeButtons()}</div></div>
          <div class="rt-ctl ${g.nopad ? "nopad" : ""} ${g.action ? "" : "noact"}">
            ${g.nopad ? "" : `<div class="rt-dpad">
              <button data-k="u" class="u" aria-label="Yuqoriga">▲</button><button data-k="l" class="l" aria-label="Chapga">◀</button>
              <i></i><button data-k="r" class="r" aria-label="O'ngga">▶</button><button data-k="d" class="d" aria-label="Pastga">▼</button>
            </div>`}
            <div class="rt-mid"><button data-pause aria-label="Pauza">⏸</button><button data-snd aria-label="Ovoz">${soundOn() ? "🔊" : "🔇"}</button></div>
            ${g.action ? `<button class="rt-a" data-k="ok" aria-label="${esc(g.action.label)}"></button>` : ""}
          </div>
        </div>`;
      bindBack(); root = app();
      cv = q(".rt-screen canvas");
      bind(); bindModes();
      raf = requestAnimationFrame(loop);
      if (meta.flat) { stage = makeStage2D(cv, g, meta.pal, meta.stage || {}); size(); }
      else loadThree().then(() => {
        if (!alive) return;
        try { stage = makeStage(cv, g, meta.pal, meta.stage || {}); size(); }
        catch (e) { console.error(e); toast("3D grafika ochilmadi — telefoningiz WebGL'ni qo'llamasligi mumkin"); }
      });
    },
    leave() {
      alive = false; clearInterval(pollT); cancelAnimationFrame(raf); Object.values(rep).forEach(clearTimeout);
      document.removeEventListener("keydown", keyH); document.removeEventListener("keyup", keyU); document.removeEventListener("visibilitychange", visH);
      removeEventListener("resize", rsH);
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
        <p class="muted" style="margin:0 2px 12px">Eski telefondagi sevimli o'yinlar — endi haqiqiy 3D'da. Rekord qo'ying va umumiy jadvalga chiqing!</p>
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
