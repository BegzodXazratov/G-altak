// Labirint: katta 3D labirintdan yo'l topib chiqish. Yolg'iz (vaqtga) va 1 vs 1 poyga — ikkalangizga bir xil labirint,
// kim birinchi chiqsa yutadi. Yo'l serverda qayta tekshiriladi (api/game.js → lab_submit).
import { app, header, bindBack, show, home, api, read, toast, haptic, load, save, scoreCard, ratingLine, refreshProfile, waitScreen, isMe, esc, nav } from "./core.js";
import { makeMaze, distMap, SPEED, SIZES } from "./lab-engine.js";

const bestKey = n => "lab-best-" + n;
const best = n => +load(bestKey(n)) || 0;
const fmt = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
let THREE = null;
const three = async () => THREE || (THREE = await import("./vendor/three.module.min.js"));

export function labMenu() {
  let size = +load("lab-size") || 21;
  return {
    render() {
      app().innerHTML = header("Labirint") + scoreCard() + `
        <div class="card soz-intro" style="margin-top:12px">
          <b>Qanday o'ynaladi:</b> siz katta yashil labirintning bir burchagidasiz. <b>Oltin nur</b> ko'rinib turgan chiqishga yo'l toping.
          <p class="small muted" style="margin:8px 0 0">Barmog'ingizni ekranda yuriting — qahramon o'sha tomonga yuradi. Yuqoridagi xaritada bosib o'tgan joylaringiz ochilib boradi.
          1 vs 1 da ikkalangizga <b>bir xil labirint</b> chiqadi: kim birinchi chiqsa — yutadi.</p>
        </div>
        <div class="stack" style="margin-top:12px">
          <button class="bigbtn b-fast" data-act="match"><span class="ic">⚡</span><span><b>Tezkor o'yin</b><small>Tasodifiy raqib · reyting uchun · katta labirint</small></span></button>
          <button class="bigbtn b-friend" data-act="create"><span class="ic">👥</span><span><b>Do'stni chaqirish</b><small>Do'stlar yoki havola orqali</small></span></button>
          <div class="card" style="padding:12px">
            <div class="seg">${Object.entries(SIZES).map(([n, t]) => `<button data-size="${n}" aria-pressed="${+n === size}">${t}</button>`).join("")}</div>
            <button class="bigbtn b-ai" data-act="solo" style="margin-top:10px"><span class="ic">🌀</span><span><b>Yolg'iz o'ynash</b><small>Rekord: ${best(size) ? fmt(best(size)) : "hali yo'q"}</small></span></button>
          </div>
        </div>
        <p class="small muted center" style="margin-top:12px">Kompyuterda W A S D yoki ← ↑ → ↓ tugmalari ishlaydi.</p>`;
      bindBack();
      app().querySelectorAll("[data-size]").forEach(b => b.onclick = () => { size = +b.dataset.size; save("lab-size", size); this.render(); });
      app().querySelector('[data-act="solo"]').onclick = () => show(labGame({ size }));
      app().querySelector('[data-act="create"]').onclick = () => startOnline("create");
      app().querySelector('[data-act="match"]').onclick = () => startOnline("match");
    },
  };
}

async function startOnline(kind) {
  let room;
  try { room = await api(kind, { game: "lab" }); } catch (e) { return toast(e.message); }
  openLabRoom(room, kind === "match");
}
export function openLabRoom(room, matching = false) {
  if (room.status === "playing" || room.status === "done") return show(labGame({ room }));
  show(labWaiting(room, matching));
}
export async function createPrivate(invited = "") {
  const room = await api("create", { game: "lab" });
  if (!room?.id) throw new Error("Xona ochilmadi");
  show(labWaiting(room, false, invited));
  return room;
}
function labWaiting(room, matching, invited = "") {
  return waitScreen(room, { matching, invited, icon: "🌀", shareText: "Labirintdan kim birinchi chiqadi? 🌀", onStart: r => show(labGame({ room: r }), false) });
}

// ---------- o'yin ----------
export function labGame(opt = {}) {
  let room = opt.room || null;
  const online = !!room;
  const meKey = online && !isMe(room.p1) ? "p2" : "p1", themKey = meKey === "p1" ? "p2" : "p1";
  const seed = online ? Number(room.state?.seed) : (Math.random() * 2 ** 31) | 0;
  const n = online ? Number(room.state?.size) || 21 : opt.size || 21;
  const M = makeMaze(seed, n), D = distMap(M), W = M.W, startDist = D[M.start[1] * W + M.start[0]];
  const R = 0.28; // qahramon "yarim kengligi"

  let root, renderer, scene, camera, raf = 0, alive = true, over = false, running = false, t0 = 0;
  let me, them, beam, lightD, cdT, pollT, posT, keyH, resizeH, visH;
  let px = M.start[0] + 0.5, pz = M.start[1] + 0.5, face = 0, walk = 0, cell = [...M.start], steps = [];
  let ox = null, oz = null, otx = null, otz = null, oface = 0, owalk = 0;
  let joy = null, keys = new Set(), camFar = false, lastPos = "", submitted = false, finishing = false;
  const seen = new Uint8Array(W * W);
  const q = s => root.querySelector(s);

  // ---- sahna ----
  async function build() {
    const T = await three();
    if (!alive) return;
    const st = q(".lab-stage"), cv = q("canvas");
    renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene();
    const sky = new T.Color("#a9d8f5");
    scene.background = sky; scene.fog = new T.Fog(sky, 7, 17);
    camera = new T.PerspectiveCamera(50, 1, 0.1, 80);

    scene.add(new T.HemisphereLight("#dff3ff", "#5b7a3a", 1.15));
    lightD = new T.DirectionalLight("#fff1d6", 1.7);
    lightD.castShadow = true; lightD.shadow.mapSize.set(1024, 1024);
    Object.assign(lightD.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
    lightD.shadow.bias = -0.0008;
    scene.add(lightD, lightD.target);

    // pol: qum-tosh yo'lak teksturasi
    const tc = document.createElement("canvas"); tc.width = tc.height = 128;
    const g = tc.getContext("2d"); g.fillStyle = "#d9c49a"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${70 + Math.random() * 40},${40},${Math.random() * 0.16})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 3, 2 + Math.random() * 3); }
    g.strokeStyle = "rgba(120,95,60,.25)"; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126);
    const tex = new T.CanvasTexture(tc); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(W, W); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const floor = new T.Mesh(new T.PlaneGeometry(W, W), new T.MeshLambertMaterial({ map: tex }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, W / 2); floor.receiveShadow = true; scene.add(floor);
    const grass = new T.Mesh(new T.PlaneGeometry(W + 80, W + 80), new T.MeshLambertMaterial({ color: "#7fb35a" }));
    grass.rotation.x = -Math.PI / 2; grass.position.set(W / 2, -0.01, W / 2); scene.add(grass);

    // devorlar: yashil to'siq (butazor) — bitta InstancedMesh, tepasi och rangli
    const walls = []; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (M.g[y * W + x]) walls.push([x, y]);
    const H = 1.3;
    const leaf = (a, b) => { // butazor barglari: mayda dog'lar
      const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
      x.fillStyle = a; x.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 260; i++) { x.fillStyle = Math.random() < 0.5 ? b : "rgba(0,0,0,.18)"; x.beginPath(); x.arc(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 2.6, 0, 7); x.fill(); }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
    };
    const body = new T.InstancedMesh(new T.BoxGeometry(1, H, 1), new T.MeshLambertMaterial({ map: leaf("#cfd9c8", "#ffffff") }), walls.length);
    const top = new T.InstancedMesh(new T.BoxGeometry(1.04, 0.16, 1.04), new T.MeshLambertMaterial({ map: leaf("#e3ecd9", "#ffffff") }), walls.length);
    const mtx = new T.Matrix4(), col = new T.Color();
    walls.forEach(([x, y], i) => {
      const h = ((x * 73856093) ^ (y * 19349663)) % 100 / 100;
      mtx.makeTranslation(x + 0.5, H / 2, y + 0.5); body.setMatrixAt(i, mtx);
      col.setHSL(0.30 + h * 0.03, 0.45, 0.27 + h * 0.06); body.setColorAt(i, col);
      mtx.makeTranslation(x + 0.5, H + 0.05, y + 0.5); top.setMatrixAt(i, mtx);
      col.setHSL(0.27 + h * 0.03, 0.5, 0.42 + h * 0.06); top.setColorAt(i, col);
    });
    body.castShadow = true; body.receiveShadow = true; top.receiveShadow = true;
    scene.add(body, top);

    // chiqish: oltin darvoza va baland nur (devorlar ustidan uzoqdan ko'rinadi)
    const [ex, ey] = M.exit, gold = new T.MeshStandardMaterial({ color: "#f2c14e", metalness: 0.6, roughness: 0.35, emissive: "#6b4a00", emissiveIntensity: 0.4 });
    const arch = new T.Mesh(new T.TorusGeometry(0.55, 0.08, 10, 24, Math.PI), gold);
    arch.position.set(ex + 0.5, 1.45, ey + 0.5); scene.add(arch);
    [-0.55, 0.55].forEach(dx => { const p = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1.45, 10), gold); p.position.set(ex + 0.5 + dx, 0.72, ey + 0.5); scene.add(p); });
    beam = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 14, 20, 1, true), new T.MeshBasicMaterial({ color: "#ffe27a", transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    beam.position.set(ex + 0.5, 7, ey + 0.5); scene.add(beam);

    me = hero(T, "#ff8a3d", "#ffd2a8");
    const ring = new T.Mesh(new T.RingGeometry(0.34, 0.44, 28), new T.MeshBasicMaterial({ color: "#ff8a3d", transparent: true, opacity: 0.75, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; me.add(ring);
    scene.add(me);
    if (online) { them = hero(T, "#4f7cff", "#c9d6ff"); them.visible = false; scene.add(them); them.add(label(T, (meKey === "p1" ? room.p2_name : room.p1_name) || "Raqib")); }

    resizeH = () => { const w = st.clientWidth, h = st.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resizeH(); addEventListener("resize", resizeH);
    reveal(); minimap(); hud();
    if (!online) begin(); // yolg'iz: vaqt grafika yuklangandan keyin boshlanadi
    loop(performance.now());
  }

  function hero(T, c1, c2) {
    const g = new T.Group(), m1 = new T.MeshStandardMaterial({ color: c1, roughness: 0.55 }), m2 = new T.MeshStandardMaterial({ color: c2, roughness: 0.6 }), dk = new T.MeshBasicMaterial({ color: "#1d1d24" });
    const bodyM = new T.Mesh(new T.CapsuleGeometry(0.2, 0.22, 6, 14), m1); bodyM.position.y = 0.4; bodyM.castShadow = true;
    const head = new T.Mesh(new T.SphereGeometry(0.2, 18, 14), m2); head.position.y = 0.78; head.castShadow = true;
    const e1 = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), dk), e2 = e1.clone();
    e1.position.set(-0.07, 0.8, 0.17); e2.position.set(0.07, 0.8, 0.17);
    const cap = new T.Mesh(new T.ConeGeometry(0.15, 0.2, 14), m1); cap.position.y = 0.99;
    const f1 = new T.Mesh(new T.SphereGeometry(0.085, 10, 8), m1), f2 = f1.clone(); f1.position.set(-0.09, 0.08, 0); f2.position.set(0.09, 0.08, 0);
    f1.scale.y = f2.scale.y = 0.6; f1.name = "f1"; f2.name = "f2";
    const sh = new T.Mesh(new T.CircleGeometry(0.26, 16), new T.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.22, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.01;
    const inner = new T.Group(); inner.name = "in"; inner.add(bodyM, head, e1, e2, cap, f1, f2);
    g.add(inner, sh); g.scale.setScalar(1.25);
    return g;
  }
  function label(T, text) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 64;
    const x = c.getContext("2d"); x.font = "700 30px Onest, sans-serif"; x.textAlign = "center";
    x.fillStyle = "rgba(20,30,60,.75)"; const w = Math.min(250, x.measureText(text).width + 28); x.beginPath(); x.roundRect((256 - w) / 2, 10, w, 44, 22); x.fill();
    x.fillStyle = "#fff"; x.fillText(text.slice(0, 16), 128, 43);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.3, 0.33, 1); s.position.y = 1.45; s.renderOrder = 9;
    return s;
  }
  function animHero(h, f, w, moving) {
    h.rotation.y = f;
    const inn = h.getObjectByName("in"); inn.position.y = moving ? Math.abs(Math.sin(w * 2)) * 0.06 : 0;
    inn.getObjectByName("f1").position.z = moving ? Math.sin(w * 2) * 0.09 : 0;
    inn.getObjectByName("f2").position.z = moving ? -Math.sin(w * 2) * 0.09 : 0;
  }

  // ---- harakat va to'qnashuv ----
  const wall = (x, y) => M.wall(Math.floor(x), Math.floor(y));
  function blocked(x, z) { return wall(x - R, z - R) || wall(x + R, z - R) || wall(x - R, z + R) || wall(x + R, z + R); }
  function move(dt) {
    let ix = 0, iz = 0;
    if (joy && joy.dx * joy.dx + joy.dy * joy.dy > 64) { const l = Math.hypot(joy.dx, joy.dy); ix = joy.dx / l; iz = joy.dy / l; }
    if (keys.has("l")) ix -= 1; if (keys.has("r")) ix += 1; if (keys.has("u")) iz -= 1; if (keys.has("d")) iz += 1;
    const l = Math.hypot(ix, iz); if (!l) return false;
    if (!walk) q(".lab-hint")?.remove();
    ix /= l; iz /= l;
    const sp = SPEED * dt;
    // burilishga yordam: asosiy yo'nalishda yo'lak ochiq bo'lsa, yon tomonga yo'lak o'rtasiga tortamiz
    if (Math.abs(ix) > Math.abs(iz)) { const cz = Math.floor(pz) + 0.5, ax = px + Math.sign(ix) * 0.6; if (!wall(ax, cz)) pz += Math.max(-sp, Math.min(sp, cz - pz)) * 0.9; }
    else { const cx = Math.floor(px) + 0.5, az = pz + Math.sign(iz) * 0.6; if (!wall(cx, az)) px += Math.max(-sp, Math.min(sp, cx - px)) * 0.9; }
    const nx = px + ix * sp; if (!blocked(nx, pz)) px = nx;
    const nz = pz + iz * sp; if (!blocked(px, nz)) pz = nz;
    const tf = Math.atan2(ix, iz); let d = tf - face; d = Math.atan2(Math.sin(d), Math.cos(d)); face += d * Math.min(1, dt * 12);
    walk += dt * 6;
    return true;
  }
  function trackCell() {
    const cx = Math.floor(px), cz = Math.floor(pz);
    if (cx === cell[0] && cz === cell[1]) return;
    cell = [cx, cz];
    if (running) steps.push([cx, cz, Math.max(0, Math.round(performance.now() - t0))]);
    reveal(); minimap(); hud();
    if (cx === M.exit[0] && cz === M.exit[1]) finish();
  }
  function reveal() { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = cell[0] + dx, y = cell[1] + dy; if (x >= 0 && y >= 0 && x < W && y < W) seen[y * W + x] = 1; } }

  function loop(prev) {
    raf = requestAnimationFrame(now => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      const moving = running && !over && move(dt);
      if (moving) trackCell();
      animHero(me, face, walk, moving);
      me.position.set(px, 0, pz);
      if (them && otx !== null) {
        if (ox === null) { ox = otx; oz = otz; }
        const dx = otx - ox, dz = otz - oz, dist = Math.hypot(dx, dz), om = dist > 0.03;
        if (dist > 6) { ox = otx; oz = otz; } else { ox += dx * Math.min(1, dt * 4); oz += dz * Math.min(1, dt * 4); }
        if (om) { oface = Math.atan2(dx, dz); owalk += dt * 6; }
        them.visible = true; them.position.set(ox, 0, oz); animHero(them, oface, owalk, om);
      }
      beam.material.opacity = 0.28 + Math.sin(now / 400) * 0.08;
      // kamera: ekran eniga ~8 (yaqin) yoki ~13 (uzoq) katak sig'adigan balandlikda, 74° burchak ostida
      const view = camFar ? 13 : 8, hf = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
      const dist = view / (2 * Math.tan(hf / 2)), ang = 74 * Math.PI / 180;
      // labirint chetida ekran bo'sh o'tlik bilan to'lmasin: kamera markazi labirint ichida ushlab turiladi
      const hw = view / 2, hh = Math.min(W / 2, dist * Math.tan(camera.fov * Math.PI / 360) / Math.sin(ang) * 0.9);
      const cxp = W <= view ? W / 2 : Math.max(hw, Math.min(W - hw, px)), czp = Math.max(hh, Math.min(W - hh * 0.75, pz));
      camera.position.lerp({ x: cxp, y: dist * Math.sin(ang), z: czp + dist * Math.cos(ang) }, Math.min(1, dt * 6));
      camera.lookAt(camera.position.x, 0.3, camera.position.z - dist * Math.cos(ang));
      scene.fog.near = dist + 2; scene.fog.far = dist + 12;
      lightD.position.set(px + 5, 12, pz + 3); lightD.target.position.set(px, 0, pz);
      if (running && !over) clock();
      if (!document.hidden) renderer.render(scene, camera);
      loop(now);
    });
  }

  // ---- HUD: vaqt, xarita, kim qancha qoldi ----
  function clock() {
    const el = q(".lab-time"); if (!el) return;
    if (online) {
      const left = Number(room.state?.ends_at || 0) - Date.now();
      el.textContent = fmt(left); el.classList.toggle("low", left < 30000);
      if (left <= 0) timeUp();
    } else el.textContent = fmt(performance.now() - t0);
  }
  const progOf = (x, y) => { const d = D[Math.floor(y) * W + Math.floor(x)]; return d >= 0 ? Math.max(0, Math.min(1, 1 - d / startDist)) : 0; };
  function hud() {
    const a = q(".lab-me i"); if (a) a.style.width = Math.round(progOf(px, pz) * 100) + "%";
    const b = q(".lab-op i"); if (b && otx !== null) b.style.width = Math.round(progOf(otx, otz) * 100) + "%";
  }
  function minimap() {
    const c = q(".lab-map"); if (!c) return;
    const s = c.width / W, x = c.getContext("2d");
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = "rgba(10,25,15,.55)"; x.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < W; y++) for (let i = 0; i < W; i++) {
      if (!seen[y * W + i]) continue;
      x.fillStyle = M.g[y * W + i] ? "#3d7a3a" : "#f1e2bd"; x.fillRect(i * s, y * s, s + 0.5, s + 0.5);
    }
    x.fillStyle = "#ffd84a"; x.beginPath(); x.arc((M.exit[0] + 0.5) * s, (M.exit[1] + 0.5) * s, Math.max(2.5, s * 0.9), 0, 7); x.fill();
    x.fillStyle = "#ff7a2e"; x.beginPath(); x.arc(px * s, pz * s, Math.max(2.5, s * 0.8), 0, 7); x.fill();
  }

  // ---- boshqaruv: barmoq bilan yuritish (joystik) va klaviatura ----
  function bindControls() {
    const pad = q(".lab-pad"), knob = q(".lab-knob");
    const end = () => { joy = null; knob.style.opacity = 0; };
    pad.addEventListener("pointerdown", e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); const r = pad.getBoundingClientRect(); joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; knob.style.left = e.clientX - r.left + "px"; knob.style.top = e.clientY - r.top + "px"; knob.style.opacity = 1; knob.firstElementChild.style.transform = "translate(-50%,-50%)"; });
    pad.addEventListener("pointermove", e => {
      if (!joy || e.pointerId !== joy.id) return;
      let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const l = Math.hypot(dx, dy), mx = 46;
      if (l > mx) { joy.x += dx * (1 - mx / l); joy.y += dy * (1 - mx / l); dx *= mx / l; dy *= mx / l; const r = pad.getBoundingClientRect(); knob.style.left = joy.x - r.left + "px"; knob.style.top = joy.y - r.top + "px"; }
      joy.dx = dx; joy.dy = dy; knob.firstElementChild.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end);
    const K = { ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r", ArrowUp: "u", w: "u", W: "u", ArrowDown: "d", s: "d", S: "d" };
    keyH = e => { const k = K[e.key]; if (!k) return; e.preventDefault(); if (e.type === "keydown") keys.add(k); else keys.delete(k); };
    document.addEventListener("keydown", keyH); document.addEventListener("keyup", keyH);
    q("[data-cam]").onclick = () => { camFar = !camFar; haptic("light"); q("[data-cam]").textContent = camFar ? "🔍" : "🔭"; };
  }

  function begin() {
    if (running || over) return;
    running = true;
    t0 = online ? performance.now() - Math.max(0, Date.now() - Number(room.state?.starts_at || Date.now())) : performance.now();
  }

  // ---- tugash ----
  function finish() {
    if (over) return; over = true; running = false;
    haptic("ok");
    const ms = Math.round(performance.now() - t0);
    if (online) return finishOnline(ms);
    const prev = best(n), isNew = !prev || ms < prev;
    if (isNew) save(bestKey(n), ms);
    overlay(`<div class="card center stack"><div style="font-size:38px">🏁</div><h2 style="margin:0">Chiqdingiz!</h2>
      <div class="bb-big">${fmt(ms)}</div><p class="muted" style="margin:0">${isNew ? "🏆 Yangi rekord!" : `Rekord: ${fmt(prev)}`} · ${SIZES[n]} labirint</p>
      <button class="btn green" data-again>Yangi labirint</button><button class="btn alt" data-menu>Menyu</button></div>`);
    q("[data-again]").onclick = () => show(labGame({ size: n }), false);
    q("[data-menu]").onclick = () => show(labMenu(), false);
  }
  function overlay(html) { q(".bb-over")?.remove(); const ov = document.createElement("div"); ov.className = "bb-over"; ov.innerHTML = html; q(".lab-stage").appendChild(ov); }

  async function finishOnline() {
    overlay(`<div class="card center stack"><div class="radar sm"><span></span><span></span><b>🌀</b></div><h2 style="margin:0">Chiqdingiz!</h2><p class="muted" style="margin:0">Natija tekshirilmoqda…</p></div>`);
    for (let k = 0; k < 4 && !submitted; k++) {
      try {
        const r = await api("lab_submit", { id: room.id, steps });
        if (r?.id) { room = r; submitted = true; if (r.status === "done") refreshProfile(); }
        else if (r?.error) { submitted = true; toast("Natija qabul qilinmadi"); }
      } catch (e) { await new Promise(r => setTimeout(r, 800)); }
    }
    result();
  }
  function timeUp() {
    if (over) return; over = true; running = false;
    overlay(`<div class="card center stack"><div style="font-size:34px">⏰</div><h2 style="margin:0">Vaqt tugadi</h2><p class="muted" style="margin:0">Natija kutilmoqda…</p></div>`);
  }
  // raqibning joylashuvi va xona holati
  async function poll() {
    if (!alive) return;
    try {
      const r = await read("g_room_get", { p_id: room.id });
      if (r && !r.error && r.version >= room.version) {
        const was = room.status; room = r;
        const p = r.state?.pos?.[themKey]; if (Array.isArray(p)) { otx = +p[0]; otz = +p[1]; hud(); }
        if (r.status === "done" && was !== "done") { over = true; running = false; refreshProfile(); haptic(r.result?.winner === meKey ? "ok" : "error"); result(); }
      }
      if (room.status === "playing" && !finishing && Date.now() > Number(room.state?.ends_at || 0) + 15000) {
        finishing = true; try { const rr = await api("lab_finish", { id: room.id }); if (rr?.id) { room = rr; if (rr.status === "done") { refreshProfile(); result(); } } } catch (e) {} finishing = false;
      }
    } catch (e) {}
  }
  function sendPos() {
    if (!running || over) return;
    const k = px.toFixed(2) + "," + pz.toFixed(2); if (k === lastPos) return; lastPos = k;
    api("lab_pos", { id: room.id, x: +px.toFixed(2), y: +pz.toFixed(2) }).catch(() => {});
  }
  function result() {
    if (!root?.isConnected || room.status !== "done") return;
    const res = room.result || {}, name = (meKey === "p1" ? room.p2_name : room.p1_name) || "Raqib";
    const won = res.winner === meKey, draw = res.winner === "draw";
    const myMs = room.state?.res?.[meKey]?.ms, thMs = room.state?.res?.[themKey]?.ms;
    const offer = room.state?.rematch && !isMe(room.state.rematch_by);
    overlay(`<div class="card center stack"><div style="font-size:38px">${won ? "🏆" : draw ? "🤝" : "🌀"}</div>
      <h2 style="margin:0">${draw ? "Hech kim chiqmadi — durang" : won ? "Siz birinchi chiqdingiz!" : `${esc(name)} birinchi chiqdi`}</h2>
      <p class="muted" style="margin:0">${won && myMs ? `Vaqtingiz: <b>${fmt(myMs)}</b>` : !won && thMs ? `Raqib vaqti: <b>${fmt(thMs)}</b> · siz chiqishgacha ${Math.round(progOf(px, pz) * 100)}% yo'l bosdingiz` : ""}</p>
      ${ratingLine(room)}
      <button class="btn green" data-end="rematch">${offer ? "✅ Revanshni qabul qilish" : "🔁 Revansh"}</button>
      <button class="btn alt" data-end="lb">🏆 Reyting</button><button class="btn alt" data-end="menu">Menyuga</button></div>`);
    root.querySelectorAll("[data-end]").forEach(b => b.onclick = async () => {
      const a = b.dataset.end;
      if (a === "menu") return home();
      if (a === "lb") return show(nav.leaderboard("all"));
      try {
        const r = await api("rematch", { id: room.id, game: "lab" });
        if (r.error) return toast("Revansh ochilmadi");
        if (r.status === "playing") show(labGame({ room: r }), false); else show(labWaiting(r, false), false);
      } catch (e) { toast(e.message); }
    });
  }

  return {
    busy: true, act: online ? "lab:online" : "lab:solo",
    render() {
      const vs = online ? esc((meKey === "p1" ? room.p2_name : room.p1_name) || "Raqib") : "";
      app().innerHTML = header("Labirint") + `<div class="lab-wrap"><div class="lab-stage">
        <canvas></canvas>
        <div class="lab-hud">
          <span class="lab-time">${online ? fmt((Number(room.state?.seconds) || 420) * 1000) : "0:00"}</span>
          <div class="lab-bars">
            <div class="lab-bar lab-me"><small>Siz</small><b><i></i></b></div>
            ${online ? `<div class="lab-bar lab-op"><small>${vs}</small><b><i></i></b></div>` : `<div class="lab-rec">🏆 ${best(n) ? fmt(best(n)) : "—"} · ${SIZES[n]}</div>`}
          </div>
          <canvas class="lab-map" width="${W * 3}" height="${W * 3}"></canvas>
        </div>
        <button class="lab-cam" data-cam aria-label="Kamera">🔭</button>
        <div class="lab-pad"><div class="lab-knob"><i></i></div></div>
        <div class="lab-hint">${online ? "" : "Barmog'ingizni bosib, yurmoqchi bo'lgan tomonga suring"}</div>
        <div class="bb-cd"></div>
      </div></div>`;
      bindBack(); root = app();
      bindControls();
      build().catch(e => { console.error(e); toast("3D grafika ochilmadi — telefoningiz WebGL'ni qo'llamasligi mumkin"); });
      visH = () => { if (!document.hidden && renderer) renderer.render(scene, camera); };
      document.addEventListener("visibilitychange", visH);
      if (online) {
        const startsAt = Number(room.state?.starts_at) || Date.now();
        cdT = setInterval(() => {
          const cd = q(".bb-cd"); if (!cd) return clearInterval(cdT);
          const left = startsAt - Date.now();
          if (left <= 0) { clearInterval(cdT); cd.textContent = "Boshlang!"; setTimeout(() => cd.remove(), 600); begin(); }
          else cd.textContent = Math.ceil(left / 1000);
        }, 100);
        pollT = setInterval(poll, 900);
        posT = setInterval(sendPos, 650);
        if (room.status === "done") { over = true; setTimeout(result, 300); }
      }
    },
    leave() {
      // poyga davomida chiqib ketilsa — taslim bo'lish (raqib yutadi)
      if (online && room.status === "playing" && !over) api("resign", { id: room.id }).catch(() => {});
      alive = false; over = true; cancelAnimationFrame(raf); clearInterval(cdT); clearInterval(pollT); clearInterval(posT);
      document.removeEventListener("keydown", keyH); document.removeEventListener("keyup", keyH); document.removeEventListener("visibilitychange", visH);
      removeEventListener("resize", resizeH);
      if (renderer) { renderer.dispose(); renderer.forceContextLoss?.(); }
    },
  };
}
