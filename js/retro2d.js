// Klassik 2D uslubdagi o'yinlar uchun sahna (Bloklar, Mina, Ilon): retro3d.js bilan bir xil interfeys —
// fit(eni, bo'yi), pick(nx, ny), render(o'yin, vaqt), dispose(). O'yin g.scene(S) orqali S.add(tur, x, y, w, h, rang) chaqiradi.
export function makeStage2D(canvas, game, pal, opt = {}) {
  if (opt.draw) { // o'yin o'zi chizadi (Ilon, Poyga, Tank, Diamond Rush, Koptok)
    const c2 = canvas.getContext("2d");
    return {
      fit(wpx, hpx) { const d = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(wpx * d); canvas.height = Math.round(hpx * d); },
      pick(nx, ny) { return { x: nx * game.W, y: ny * game.H }; },
      render(g, t) { c2.save(); opt.draw(c2, g, canvas.width, canvas.height, t); c2.restore(); },
      dispose() {},
    };
  }
  const W = game.W, H = game.H, ctx = canvas.getContext("2d");
  let s = 20, ox = 0, oy = 0, dpr = 1;
  const col = c => pal[c] || c || "#fff";
  const shade = (hex, k) => {
    const n = parseInt(String(hex).slice(1), 16); if (Number.isNaN(n)) return hex;
    const f = c => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

  // ---- fon ----
  function board() {
    ctx.fillStyle = opt.bg || "#111"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (opt.style === "snake") { // Google Snake'dagidek shaxmat-katak yashil maydon
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { ctx.fillStyle = (x + y) % 2 ? "#a2d149" : "#aad751"; ctx.fillRect(ox + x * s, oy + y * s, s + .5, s + .5); }
    } else if (opt.style === "tetris") {
      ctx.fillStyle = "#0b0f1e"; ctx.fillRect(ox, oy, 10 * s, H * s);
      ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1;
      for (let x = 0; x <= 10; x++) { ctx.beginPath(); ctx.moveTo(ox + x * s, oy); ctx.lineTo(ox + x * s, oy + H * s); ctx.stroke(); }
      for (let y = 0; y <= H; y++) { ctx.beginPath(); ctx.moveTo(ox, oy + y * s); ctx.lineTo(ox + 10 * s, oy + y * s); ctx.stroke(); }
      ctx.strokeStyle = "#8fa0ff55"; ctx.lineWidth = 2; ctx.strokeRect(ox - 1, oy - 1, 10 * s + 2, H * s + 2);
      ctx.fillStyle = "#ffffff99"; ctx.font = `700 ${Math.round(s * .55)}px Onest, sans-serif`; ctx.fillText("KEYINGI", ox + 10.5 * s, oy + .8 * s);
    } else if (opt.style === "mines") {
      ctx.fillStyle = "#7b8496"; rr(ox - 6, oy - 6, W * s + 12, H * s + 12, 10); ctx.fill();
    }
  }

  // ---- har bir tur ----
  const D = {
    box(x, y, w, h, c, o) {
      const X = ox + x * s, Y = oy + y * s, ww = w * s, hh = h * s, b = Math.max(2, s * .14), k = col(c);
      if (opt.style === "mines") { // ochilmagan katak: bo'rtib turgan klassik tugma
        ctx.fillStyle = "#c3c9d6"; ctx.fillRect(X, Y, ww, hh);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(X, Y, ww, b); ctx.fillRect(X, Y, b, hh);
        ctx.fillStyle = "#7b8496"; ctx.fillRect(X, Y + hh - b, ww, b); ctx.fillRect(X + ww - b, Y, b, hh);
        return;
      }
      // Tetris bloki: rangli kvadrat, yorug' chet va to'q chet, ichida yaltiroq
      ctx.fillStyle = k; ctx.fillRect(X + .5, Y + .5, ww - 1, hh - 1);
      ctx.fillStyle = shade(k, .45); ctx.fillRect(X + .5, Y + .5, ww - 1, b); ctx.fillRect(X + .5, Y + .5, b, hh - 1);
      ctx.fillStyle = shade(k, -.4); ctx.fillRect(X + .5, Y + hh - b - .5, ww - 1, b); ctx.fillRect(X + ww - b - .5, Y + .5, b, hh - 1);
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(X + b * 1.6, Y + b * 1.6, ww * .28, hh * .14);
    },
    glass(x, y, w, h, c) { const X = ox + x * s, Y = oy + y * s; ctx.strokeStyle = col(c); ctx.globalAlpha = .55; ctx.lineWidth = 2; ctx.strokeRect(X + 2, Y + 2, w * s - 4, h * s - 4); ctx.globalAlpha = 1; },
    tile(x, y, w, h, c) {
      const X = ox + x * s, Y = oy + y * s;
      if (opt.style === "mines") { ctx.fillStyle = "#e3e7ef"; ctx.fillRect(X, Y, w * s, h * s); ctx.strokeStyle = "#a7afc0"; ctx.lineWidth = 1; ctx.strokeRect(X + .5, Y + .5, w * s - 1, h * s - 1); return; }
      ctx.fillStyle = "rgba(255,255,255,.04)"; ctx.fillRect(X, Y, w * s, h * s);
    },
    num(x, y, w, h, n) {
      const C = ["", "#1f5fff", "#1e8f3a", "#e0262b", "#1b1f8f", "#8a1c1c", "#138a8a", "#111", "#777"];
      ctx.fillStyle = C[n] || "#111"; ctx.font = `900 ${Math.round(s * .66)}px Onest, Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(n), ox + (x + .5) * s, oy + (y + .55) * s); ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
    },
    mine(x, y, w, h, c, o) {
      const cx = ox + (x + .5) * s, cy = oy + (y + .5) * s, r = s * .24;
      if (o.lift) { ctx.fillStyle = "#e3e7ef"; ctx.fillRect(ox + x * s, oy + y * s, s, s); }
      if (o.boom) { ctx.fillStyle = "#ff3b3b"; ctx.fillRect(ox + x * s, oy + y * s, s, s); }
      ctx.strokeStyle = "#111"; ctx.lineWidth = Math.max(1.5, s * .07);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * r * 1.55, cy - Math.sin(a) * r * 1.55); ctx.lineTo(cx + Math.cos(a) * r * 1.55, cy + Math.sin(a) * r * 1.55); ctx.stroke(); }
      ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx - r * .35, cy - r * .35, r * .28, 0, 7); ctx.fill();
    },
    flag(x, y) {
      const X = ox + x * s, Y = oy + y * s;
      ctx.fillStyle = "#111"; ctx.fillRect(X + s * .48, Y + s * .2, s * .07, s * .55); ctx.fillRect(X + s * .3, Y + s * .72, s * .42, s * .08);
      ctx.fillStyle = "#e0262b"; ctx.beginPath(); ctx.moveTo(X + s * .55, Y + s * .18); ctx.lineTo(X + s * .2, Y + s * .34); ctx.lineTo(X + s * .55, Y + s * .5); ctx.fill();
    },
    seg(x, y, w, h, c) { // ilon tanasi: dumaloq, qo'shnisiga ulangan (keyin chiziladi)
      ctx.fillStyle = "#4a75f0"; const X = ox + x * s, Y = oy + y * s; rr(X - s * .02, Y - s * .02, w * s + s * .04, h * s + s * .04, s * .3); ctx.fill();
    },
    head(x, y, w, h, c, o) {
      const X = ox + x * s, Y = oy + y * s, dx = -Math.sin(o.rot || 0), dy = -Math.cos(o.rot || 0);
      ctx.fillStyle = "#4a75f0"; rr(X, Y, s, s, s * .38); ctx.fill();
      const cx = X + s / 2, cy = Y + s / 2, px = -dy, py = dx;
      for (const k of [-1, 1]) {
        const ex = cx + dx * s * .12 + px * k * s * .2, ey = cy + dy * s * .12 + py * k * s * .2;
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, s * .15, 0, 7); ctx.fill();
        ctx.fillStyle = "#1b1b2b"; ctx.beginPath(); ctx.arc(ex + dx * s * .05, ey + dy * s * .05, s * .07, 0, 7); ctx.fill();
      }
    },
    apple(x, y) {
      const cx = ox + (x + .5) * s, cy = oy + (y + .55) * s, r = s * .36;
      ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.beginPath(); ctx.ellipse(cx, cy + r * .9, r * .8, r * .25, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#e7471d"; ctx.beginPath(); ctx.arc(cx - r * .3, cy, r * .78, 0, 7); ctx.arc(cx + r * .3, cy, r * .78, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(cx - r * .45, cy - r * .3, r * .22, 0, 7); ctx.fill();
      ctx.strokeStyle = "#6b3f1f"; ctx.lineWidth = s * .07; ctx.beginPath(); ctx.moveTo(cx, cy - r * .6); ctx.lineTo(cx + r * .15, cy - r * 1.05); ctx.stroke();
      ctx.fillStyle = "#3a9e3a"; ctx.beginPath(); ctx.ellipse(cx + r * .4, cy - r * .9, r * .32, r * .15, -.5, 0, 7); ctx.fill();
    },
    rock(x, y) { // ilon yo'lidagi tosh to'siq
      const X = ox + x * s, Y = oy + y * s;
      ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(X + s * .5, Y + s * .84, s * .4, s * .12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#7b8190"; ctx.beginPath(); ctx.moveTo(X + s * .12, Y + s * .8); ctx.lineTo(X + s * .2, Y + s * .38); ctx.lineTo(X + s * .45, Y + s * .14); ctx.lineTo(X + s * .78, Y + s * .26); ctx.lineTo(X + s * .9, Y + s * .78); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#a3a9b6"; ctx.beginPath(); ctx.moveTo(X + s * .22, Y + s * .42); ctx.lineTo(X + s * .45, Y + s * .18); ctx.lineTo(X + s * .6, Y + s * .3); ctx.lineTo(X + s * .36, Y + s * .5); ctx.closePath(); ctx.fill();
    },
    bug(x, y, w, h, c, o) {
      const cx = ox + (x + .5) * s, cy = oy + (y + .5) * s, r = s * .34, a = (o.rot || 0) * .3;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(a) * .3);
      ctx.strokeStyle = "#222"; ctx.lineWidth = s * .05;
      for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(-r * 1.2, k * r * .5); ctx.lineTo(r * 1.2, k * r * .5); ctx.stroke(); }
      ctx.fillStyle = "#ffc400"; ctx.beginPath(); ctx.ellipse(0, 0, r, r * .8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#222"; ctx.fillRect(-r * .06, -r * .8, r * .12, r * 1.6);
      for (const [px, py] of [[-.45, -.2], [.45, -.2], [-.4, .35], [.4, .35]]) { ctx.beginPath(); ctx.arc(px * r, py * r, r * .14, 0, 7); ctx.fill(); }
      ctx.restore();
    },
  };

  return {
    fit(wpx, hpx) {
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(wpx * dpr); canvas.height = Math.round(hpx * dpr);
      s = Math.min(canvas.width / W, canvas.height / H);
      ox = (canvas.width - W * s) / 2; oy = (canvas.height - H * s) / 2;
    },
    pick(nx, ny) { return { x: (nx * canvas.width - ox) / s, y: (ny * canvas.height - oy) / s }; },
    render(g, t) {
      board();
      const list = [];
      g.scene({ t, add: (k, x, y, w = 1, h = 1, c = 1, o = {}) => list.push([k, x, y, w, h, c, o]) });
      // ilon tanasi: bo'g'imlarni bir-biriga ulaymiz
      if (opt.style === "snake") {
        const segs = list.filter(i => i[0] === "seg" || i[0] === "head");
        ctx.strokeStyle = "#4a75f0"; ctx.lineWidth = s * .78; ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.beginPath(); segs.forEach(([, x, y, w], i) => { const cx = ox + (Math.round(x) + .5) * s, cy = oy + (Math.round(y) + .5) * s; i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); }); ctx.stroke();
      }
      for (const [k, x, y, w, h, c, o] of list) if (D[k] && !(opt.style === "snake" && k === "seg")) D[k](x, y, w, h, c, o);
    },
    dispose() {},
  };
}
