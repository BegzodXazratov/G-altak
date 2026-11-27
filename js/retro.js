// Retro o'yinlar bo'limi: eski telefon o'yinlari zamonaviy ko'rinishda — har piksel yaltiroq kubik, neon yorug'lik,
// biroz qiya (3D) ekran, D-pad va A tugmasi. O'yin qoidalari: js/retro-games.js. Rekordlar: api/game.js → retro_score.
import { app, header, bindBack, show, home, api, read, toast, haptic, load, save, esc, me } from "./core.js";
import { RETRO, Pix } from "./retro-games.js";

export const RETRO_SOON = [["Mina", "💣"], ["Tank", "🪖"], ["Tennis", "🏓"]];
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

// ---------- rangni och/to'q qilish ----------
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = c => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

// ---------- o'yin ekrani ----------
export function retroGame(id) {
  const meta = RETRO[id];
  let g, px, cv, ctx, glow, gctx, bgc, s = 4, raf = 0, last = 0, acc = 0, state = "ready", root, keyH, keyU, visH, rep = {};
  const R = { rnd: Math.random, beep, buzz: t => haptic(t) };
  const shades = {};
  Object.entries(meta.pal).forEach(([v, c]) => shades[v] = { c, hi: shade(c, .45), lo: shade(c, -.45) });
  const q = sel => root.querySelector(sel);

  function size() {
    const box = q(".rt-screen"), maxW = Math.min(box.parentElement.clientWidth - 24, 420);
    const maxH = Math.max(220, window.innerHeight - 400);
    s = Math.max(3, Math.min(Math.floor(maxW / g.W), Math.floor(maxH / g.H), 26));
    cv.width = g.W * s; cv.height = g.H * s; cv.style.width = g.W * s + "px"; cv.style.height = g.H * s + "px";
    glow.width = g.W; glow.height = g.H;
    // fon: o'chiq "kataklar" bir marta chiziladi
    bgc = document.createElement("canvas"); bgc.width = cv.width; bgc.height = cv.height;
    const b = bgc.getContext("2d"), gr = b.createLinearGradient(0, 0, 0, bgc.height);
    gr.addColorStop(0, meta.bg[0]); gr.addColorStop(1, meta.bg[1]); b.fillStyle = gr; b.fillRect(0, 0, bgc.width, bgc.height);
    b.fillStyle = "rgba(255,255,255,.035)";
    for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) b.fillRect(x * s + 1, y * s + 1, s - 2, s - 2);
  }

  function draw() {
    g.draw(px);
    const W = g.W, H = g.H, d = Math.max(1, Math.round(s * .28)), gap = s >= 5 ? 1 : 0, e = Math.max(1, Math.round(s * .22));
    ctx.drawImage(bgc, 0, 0);
    // 1) neon yorug'lik: kichik rasmni xiralashtirib ustiga qo'shamiz
    const img = gctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const v = px.b[i]; if (!v || v === 7 || v === 9) continue; const c = parseInt(meta.pal[v].slice(1), 16); img.data[i * 4] = c >> 16; img.data[i * 4 + 1] = (c >> 8) & 255; img.data[i * 4 + 2] = c & 255; img.data[i * 4 + 3] = 255; }
    gctx.putImageData(img, 0, 0);
    const F = px.f || [];
    for (const [x, y, v, w, h] of F) { if (v === 9) continue; gctx.fillStyle = meta.pal[v] || "#fff"; gctx.fillRect(x, y, w, h); }
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .55; ctx.filter = `blur(${Math.min(18, s * 1.6)}px)`; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(glow, 0, 0, cv.width, cv.height); ctx.restore();
    // 2) soyalar — kubiklar ekrandan "ko'tarilib" turgandek
    ctx.fillStyle = "rgba(0,0,0,.45)";
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = px.b[y * W + x]; if (v && v !== 9) ctx.fillRect(x * s + d, y * s + d, s - gap, s - gap); }
    for (const [x, y, v, w, h] of F) if (v !== 9) ctx.fillRect(x * s + d, y * s + d, w * s - gap, h * s - gap);
    // 3) kubiklar: asosiy rang, tepa-chap yorug', past-o'ng to'q qirra
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = px.b[y * W + x]; if (!v) continue;
      const sh = shades[v] || shades[1], X = x * s, Y = y * s, w = s - gap;
      if (v === 9) { ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(X, Y, w, w); continue; }
      ctx.fillStyle = sh.c; ctx.fillRect(X, Y, w, w);
      if (s >= 4) { ctx.fillStyle = sh.lo; ctx.fillRect(X, Y + w - e, w, e); ctx.fillRect(X + w - e, Y, e, w); ctx.fillStyle = sh.hi; ctx.fillRect(X, Y, w - e, e); ctx.fillRect(X, Y, e, w - e); }
    }
    for (const [x, y, v, w0, h0] of F) { // silliq harakatlanuvchi kubiklar
      const sh = shades[v] || shades[1], X = x * s, Y = y * s, w = w0 * s - gap, h = h0 * s - gap;
      if (v === 9) { ctx.fillStyle = sh.c; ctx.globalAlpha = .6; ctx.fillRect(X, Y, w, h); ctx.globalAlpha = 1; continue; }
      const ee = Math.max(1, Math.min(e, w * .25, h * .25));
      ctx.fillStyle = sh.c; ctx.fillRect(X, Y, w, h);
      ctx.fillStyle = sh.lo; ctx.fillRect(X, Y + h - ee, w, ee); ctx.fillRect(X + w - ee, Y, ee, h);
      ctx.fillStyle = sh.hi; ctx.fillRect(X, Y, w - ee, ee); ctx.fillRect(X, Y, ee, h - ee);
    }
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (state !== "play") { draw(); last = t; return; }
    const step = 1000 / g.rate; acc += Math.min(250, t - (last || t)); last = t;
    while (acc >= step) { g.tick(); acc -= step; if (g.over) { gameOver(); break; } }
    draw();
    const sc = q(".rt-score"); if (sc) sc.textContent = g.score;
    const inf = q(".rt-info"); if (inf && inf.textContent !== (g.info || "")) inf.textContent = g.info || "";
  }

  function startGame() { g.init(); acc = 0; last = 0; state = "play"; msg(""); q(".rt-score").textContent = 0; }
  function pause(on) {
    if (on && state === "play") { state = "pause"; msg(`<b>Pauza</b><span>Davom ettirish uchun A yoki ekranni bosing</span>`); }
    else if (!on && state === "pause") { state = "play"; last = 0; msg(""); }
  }
  async function gameOver() {
    state = "over";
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
  function msg(html) { const m = q(".rt-msg"); m.innerHTML = html; m.classList.toggle("on", !!html); }

  // ---- boshqaruv ----
  function press(k) {
    if (state === "ready" || state === "over") { if (k === "ok" || state === "ready") startGame(); return; }
    if (state === "pause") { if (k === "ok") pause(false); return; }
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
    // ekranda barmoq: surish (yo'nalish) yoki bosish (A); "halves" rejimida — chap/o'ng yarmini bosib turish
    const scr = q(".rt-screen"); let t0 = null, side = null;
    scr.addEventListener("pointerdown", e => {
      if (e.target.closest("button")) return;
      e.preventDefault(); scr.setPointerCapture(e.pointerId);
      if (state !== "play") return press("ok");
      if (g.touch === "halves") { const r = scr.getBoundingClientRect(); side = e.clientX < r.left + r.width / 2 ? "l" : "r"; press(side); return; }
      if (g.touch === "follow") { aimAt(e); t0 = { x: e.clientX, y: e.clientY, moved: false, follow: true }; return; }
      t0 = { x: e.clientX, y: e.clientY, moved: false };
    });
    const aimAt = e => { const r = cv.getBoundingClientRect(); g.aim = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
    scr.addEventListener("pointermove", e => {
      if (!t0) return;
      if (t0.follow) { aimAt(e); if (Math.abs(e.clientX - t0.x) > 8) t0.moved = true; return; }
      const dx = e.clientX - t0.x, dy = e.clientY - t0.y, st = 24;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < st) return;
      const k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : (dy > 0 ? "d" : "u");
      g.key(k); t0 = { x: e.clientX, y: e.clientY, moved: true };
    });
    const end = () => { g.aim = null; if (side) { release(side); side = null; } else if (t0 && !t0.moved && state === "play") { g.key("ok"); } t0 = null; };
    scr.addEventListener("pointerup", end); scr.addEventListener("pointercancel", end);
    const K = { ArrowUp: "u", w: "u", 2: "u", ArrowDown: "d", s: "d", 8: "d", ArrowLeft: "l", a: "l", 4: "l", ArrowRight: "r", d: "r", 6: "r", Enter: "ok", " ": "ok", 5: "ok" };
    keyH = e => { const k = K[e.key]; if (k) { e.preventDefault(); if (!e.repeat) press(k); } else if (e.key === "p" || e.key === "Escape") pause(state === "play"); };
    keyU = e => { const k = K[e.key]; if (k) release(k); };
    document.addEventListener("keydown", keyH); document.addEventListener("keyup", keyU);
    visH = () => { if (document.hidden) pause(true); };
    document.addEventListener("visibilitychange", visH);
  }

  return {
    busy: true, act: "retro:" + id,
    render() {
      g = meta.make(R); px = new Pix(g.W, g.H); g.init();
      app().innerHTML = header(meta.name) + `
        <div class="rt-dev">
          <div class="rt-top"><span class="rt-title">${meta.icon} ${esc(meta.name)}</span><span class="rt-chip">⭐ <b class="rt-score">0</b></span><span class="rt-chip rt-best">🏆 ${bestOf(id)}</span></div>
          <div class="rt-info"></div>
          <div class="rt-screen"><canvas></canvas><i class="rt-gloss"></i>
            <div class="rt-msg on"><b>${meta.icon} ${esc(meta.name)}</b><span>${esc(g.hint)}</span><em>▶ Boshlash uchun bosing</em></div></div>
          <div class="rt-ctl">
            <div class="rt-dpad">
              <button data-k="u" class="u" aria-label="Yuqoriga">▲</button><button data-k="l" class="l" aria-label="Chapga">◀</button>
              <i></i><button data-k="r" class="r" aria-label="O'ngga">▶</button><button data-k="d" class="d" aria-label="Pastga">▼</button>
            </div>
            <div class="rt-mid"><button data-pause aria-label="Pauza">⏸</button><button data-snd aria-label="Ovoz">${soundOn() ? "🔊" : "🔇"}</button></div>
            <button class="rt-a" data-k="ok" aria-label="A">A</button>
          </div>
        </div>`;
      bindBack(); root = app();
      cv = q(".rt-screen canvas"); ctx = cv.getContext("2d"); glow = document.createElement("canvas"); gctx = glow.getContext("2d");
      size(); bind();
      raf = requestAnimationFrame(loop);
    },
    leave() {
      cancelAnimationFrame(raf); Object.values(rep).forEach(clearTimeout);
      document.removeEventListener("keydown", keyH); document.removeEventListener("keyup", keyU); document.removeEventListener("visibilitychange", visH);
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
        <p class="muted" style="margin:0 2px 12px">Eski telefondagi sevimli o'yinlar — zamonaviy 3D ko'rinishda. Rekord qo'ying va umumiy jadvalga chiqing!</p>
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
