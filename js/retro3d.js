// Retro o'yinlar uchun 3D sahna (Three.js). O'yin dvigateli har kadrda g.scene(S) orqali nimani qayerga
// qo'yishni aytadi: S.add(tur, x, y, eni, bo'yi, rang, qo'shimcha). Bu yerda har tur uchun haqiqiy 3D model bor:
// mashina, kema, tank, koptok, ilon, olma, g'isht va hokazo. Modellar qayta ishlatiladi (har kadr yangisi yaratilmaydi).
let T = null;
export async function loadThree() { return T || (T = await import("./vendor/three.module.min.js")); }

export function makeStage(canvas, game, pal, opt = {}) {
  const W = game.W, H = game.H;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const bg = new T.Color(opt.sky || "#0b1020");
  scene.background = bg; scene.fog = new T.Fog(bg, 30, 90);
  const cam = new T.PerspectiveCamera(opt.fov || 40, 1, 0.1, 200);
  scene.add(new T.HemisphereLight("#cfe4ff", "#1a1530", 1.1));
  const sun = new T.DirectionalLight("#fff4e0", 2.1);
  sun.position.set(-W * .35, Math.max(W, H) * 1.2, H * .55); sun.castShadow = true;
  if (opt.vertical) { sun.position.set(-W * .4, H * 1.4, H); sun.target.position.set(0, H / 2, 0); scene.add(sun.target); }
  sun.shadow.mapSize.set(1024, 1024);
  const R = Math.max(W, H) * .75;
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: Math.max(W, H) * 4 });
  sun.shadow.bias = -0.0006; scene.add(sun);
  const rim = new T.DirectionalLight(opt.rim || "#7aa8ff", .7); rim.position.set(W, 6, -H); scene.add(rim);

  // pol: o'yin maydoni va atrofi
  const floorMat = new T.MeshStandardMaterial({ color: opt.floor || "#151a2e", roughness: .85, metalness: .05 });
  const V = !!opt.vertical; // yon ko'rinish: o'yindagi "y" — balandlik (Koptok)
  const CH = opt.chase; // poyga: kamera mashina ortidan, yo'l ufqqacha
  const floor = new T.Mesh(new T.BoxGeometry(W + .4, .4, CH ? H + 140 : H + .4), floorMat);
  floor.position.y = -.2; if (CH) floor.position.z = -64; floor.receiveShadow = true; scene.add(floor);
  if (V) { // orqa devor: osmon gradienti va bulutlar
    floor.visible = false;
    const c = document.createElement("canvas"); c.width = 64; c.height = 256; const x = c.getContext("2d"), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#4aa8ff"); gr.addColorStop(1, "#d6f0ff"); x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
    const back = new T.Mesh(new T.PlaneGeometry(W * 4, H * 2.2), new T.MeshBasicMaterial({ map: tx, fog: false }));
    back.position.set(0, H / 2, -6); scene.add(back);
    const cm = new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .55, fog: false });
    for (let i = 0; i < 6; i++) { const cl = new T.Mesh(new T.SphereGeometry(1, 12, 8), cm); cl.scale.set(1.2 + Math.random(), .45, .3); cl.position.set((Math.random() - .5) * W * 1.4, 1 + Math.random() * (H - 2), -5.6); scene.add(cl); }
  }
  if (opt.grid !== false && !V) {
    const gridH = new T.GridHelper(Math.max(W, H), Math.max(W, H), opt.gridColor || "#ffffff", opt.gridColor || "#ffffff");
    gridH.material.transparent = true; gridH.material.opacity = .06; gridH.position.y = .002;
    gridH.scale.set(W / Math.max(W, H), 1, H / Math.max(W, H)); scene.add(gridH);
  }
  const ground = new T.Mesh(new T.PlaneGeometry(300, 300), new T.MeshStandardMaterial({ color: opt.ground || "#090c18", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.41; scene.add(ground);

  // ---------- materiallar (rang bo'yicha keshlanadi) ----------
  const mats = {};
  const col = c => (pal[c] || c || "#ffffff");
  const mat = (c, kind = "std") => {
    const key = kind + col(c);
    if (mats[key]) return mats[key];
    const color = col(c);
    return mats[key] = kind === "glow" ? new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: .4 })
      : kind === "glass" ? new T.MeshStandardMaterial({ color, transparent: true, opacity: .28, roughness: .2, depthWrite: false })
      : kind === "metal" ? new T.MeshStandardMaterial({ color, metalness: .55, roughness: .3 })
      : new T.MeshStandardMaterial({ color, roughness: .45, metalness: .12 });
  };
  const dark = new T.MeshStandardMaterial({ color: "#1b1d26", roughness: .6 });
  const white = new T.MeshStandardMaterial({ color: "#ffffff", roughness: .3 });
  const lamp = new T.MeshStandardMaterial({ color: "#fff6c8", emissive: "#fff2a0", emissiveIntensity: 2 });
  const red = new T.MeshStandardMaterial({ color: "#ff3a3a", emissive: "#ff2020", emissiveIntensity: 1.4 });

  // ---------- modellar ----------
  const RB = (w, h, d) => new T.BoxGeometry(w, h, d); // oddiy quti
  const shadowAll = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  const tint = (o, c) => o.traverse(m => { if (m.isMesh && m.userData.tint) m.material = mat(c, m.userData.tint); });
  const part = (geo, m, x = 0, y = 0, z = 0, tintKind) => { const me = new T.Mesh(geo, m); me.position.set(x, y, z); if (tintKind) me.userData.tint = tintKind; return me; };

  const MODELS = {
    car() { // poyga mashinasi: kuzov, kabina oynasi, g'ildiraklar, chiroqlar (uzunligi Z bo'ylab)
      const g = new T.Group();
      g.add(part(RB(2.3, .55, 3.6), null, 0, .55, 0, "metal"));
      g.add(part(RB(1.9, .5, 1.6), null, 0, 1.05, .15, "metal"));
      g.add(part(RB(1.75, .38, 1.4), new T.MeshStandardMaterial({ color: "#9fd8ff", metalness: .3, roughness: .05, transparent: true, opacity: .85 }), 0, 1.08, .15));
      const wg = new T.CylinderGeometry(.42, .42, .36, 16); wg.rotateZ(Math.PI / 2);
      for (const [x, z] of [[-1.12, -1.15], [1.12, -1.15], [-1.12, 1.15], [1.12, 1.15]]) g.add(part(wg, dark, x, .42, z));
      g.add(part(RB(.42, .16, .06), lamp, -.7, .62, -1.82), part(RB(.42, .16, .06), lamp, .7, .62, -1.82));
      g.add(part(RB(.42, .14, .06), red, -.7, .62, 1.82), part(RB(.42, .14, .06), red, .7, .62, 1.82));
      g.add(part(RB(2.1, .08, .5), dark, 0, .9, 1.55));
      return g;
    },
    ship() { // kosmik kema
      const g = new T.Group();
      const body = part(new T.ConeGeometry(.42, 1.8, 14), null, 0, .55, 0, "metal"); body.rotation.x = -Math.PI / 2; g.add(body);
      g.add(part(RB(2.6, .12, .7), null, 0, .5, .35, "metal"));
      g.add(part(new T.SphereGeometry(.26, 14, 10), new T.MeshStandardMaterial({ color: "#9fe9ff", metalness: .2, roughness: .05 }), 0, .72, -.05));
      const fl = part(new T.ConeGeometry(.22, .7, 10), new T.MeshStandardMaterial({ color: "#ffb347", emissive: "#ff7a1a", emissiveIntensity: 2.5 }), 0, .55, 1.15);
      fl.rotation.x = Math.PI / 2; fl.name = "flame"; g.add(fl);
      return g;
    },
    ufo() { // dushman
      const g = new T.Group();
      const d = part(new T.CylinderGeometry(.55, .62, .22, 18), null, 0, .55, 0, "metal"); g.add(d);
      g.add(part(new T.SphereGeometry(.32, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: "#d8f3ff", transparent: true, opacity: .8, roughness: .1 }), 0, .62, 0));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.add(part(new T.SphereGeometry(.07, 8, 6), lamp, Math.cos(a) * .5, .5, Math.sin(a) * .5)); }
      return g;
    },
    bullet() { return part(new T.CapsuleGeometry(.12, .4, 4, 8), null, 0, .5, 0, "glow"); },
    ball() { return part(new T.SphereGeometry(.5, 24, 18), null, 0, .5, 0, "metal"); },
    plat() { return part(RB(1, .35, 1), null, 0, .175, 0, "std"); },
    spikes() {
      const g = new T.Group(); g.add(part(RB(1, .25, 1), null, 0, .125, 0, "std"));
      const cg = new T.ConeGeometry(.22, .5, 8);
      for (let i = 0; i < 5; i++) g.add(part(cg, mat("#e8ecff", "metal"), -.4 + i * .2, .5, 0));
      g.userData.stretchChildren = true;
      return g;
    },
    coin() { const c = part(new T.CylinderGeometry(.32, .32, .08, 20), mat("#ffd23f", "metal"), 0, .5, 0); c.rotation.x = Math.PI / 2; c.name = "spin"; const g = new T.Group(); g.add(c); return g; },
    seg() { return part(new T.SphereGeometry(.47, 16, 12), null, 0, .45, 0, "std"); },
    head() {
      const g = new T.Group(); g.add(part(new T.SphereGeometry(.55, 18, 14), null, 0, .5, 0, "std"));
      for (const x of [-.22, .22]) { g.add(part(new T.SphereGeometry(.15, 10, 8), white, x, .72, -.36)); g.add(part(new T.SphereGeometry(.07, 8, 6), dark, x, .74, -.48)); }
      g.add(part(RB(.08, .03, .3), red, 0, .42, -.62));
      return g;
    },
    apple() {
      const g = new T.Group(); g.add(part(new T.SphereGeometry(.4, 18, 14), mat("#ff3b4e"), 0, .42, 0));
      g.add(part(new T.CylinderGeometry(.03, .03, .22, 6), mat("#6b3f1f"), 0, .88, 0));
      const lf = part(new T.SphereGeometry(.13, 8, 6), mat("#3ddc84"), .12, .9, 0); lf.scale.set(1, .4, .6); g.add(lf);
      return g;
    },
    bug() {
      const g = new T.Group(); const b = part(new T.SphereGeometry(.45, 16, 12), mat("#ffd23f", "metal"), 0, .4, 0); b.scale.set(1.3, .7, 1); g.add(b);
      for (const x of [-.25, .25]) g.add(part(new T.SphereGeometry(.07, 8, 6), dark, x, .5, -.38));
      for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) g.add(part(RB(.5, .05, .05), dark, s * .55, .2, i * .25));
      return g;
    },
    paddle() { const m = part(new T.CapsuleGeometry(.35, 1, 6, 12), null, 0, .4, 0, "metal"); m.rotation.z = Math.PI / 2; const g = new T.Group(); g.add(m); g.userData.stretchX = true; return g; },
    tank() {
      const g = new T.Group();
      g.add(part(RB(1.5, .45, 1.7), null, 0, .4, 0, "std"));
      for (const x of [-.82, .82]) g.add(part(RB(.35, .5, 1.85), dark, x, .3, 0));
      g.add(part(new T.CylinderGeometry(.45, .5, .35, 14), null, 0, .8, .05, "metal"));
      const br = part(new T.CylinderGeometry(.09, .09, 1.1, 8), dark, 0, .82, -.6); br.rotation.x = Math.PI / 2; g.add(br);
      return g;
    },
    mine() {
      const g = new T.Group(); g.add(part(new T.SphereGeometry(.32, 14, 10), dark, 0, .4, 0));
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, s = part(new T.ConeGeometry(.07, .3, 6), dark, Math.cos(a) * .35, .4, Math.sin(a) * .35); s.rotation.z = -Math.cos(a) * Math.PI / 2; s.rotation.x = Math.sin(a) * Math.PI / 2; g.add(s); }
      g.add(part(new T.SphereGeometry(.08, 8, 6), red, 0, .75, 0));
      return g;
    },
    flag() {
      const g = new T.Group(); g.add(part(new T.CylinderGeometry(.04, .04, .9, 6), mat("#e8ecff", "metal"), 0, .65, 0));
      const f = part(RB(.4, .26, .03), red, .2, .95, 0); g.add(f); return g;
    },
    tree() { const g = new T.Group(); g.add(part(new T.CylinderGeometry(.1, .14, .5, 6), mat("#6b3f1f"), 0, .25, 0)); g.add(part(new T.ConeGeometry(.55, 1.3, 8), mat("#2f9e5a"), 0, 1.05, 0)); return g; },
    num() { const m = new T.Mesh(new T.PlaneGeometry(.8, .8), new T.MeshBasicMaterial({ transparent: true })); m.rotation.x = -Math.PI / 2; m.position.y = .32; return m; },
  };
  // raqamlar (Mina uchun) — tekstura
  const numTex = {};
  const NUMC = ["", "#38a3ff", "#3ddc84", "#ff4d6d", "#b46bff", "#ff9a3d", "#38d6ff", "#e8ecff", "#9aa3c0"];
  function numMat(n) {
    if (numTex[n]) return numTex[n];
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
    x.font = "900 96px Onest, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = NUMC[n] || "#fff";
    x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 8; x.fillText(String(n), 64, 70);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return numTex[n] = new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
  }

  // ---------- ko'p takrorlanadigan oddiy narsalar: InstancedMesh ----------
  const INST = {
    box: { geo: (() => { const g = new T.BoxGeometry(.92, 1, .92); g.translate(0, .5, 0); return g; })(), n: 400, kind: "std" },
    glass: { geo: (() => { const g = new T.BoxGeometry(.9, 1, .9); g.translate(0, .5, 0); return g; })(), n: 8, kind: "glass" },
    star: { geo: new T.SphereGeometry(.06, 6, 4), n: 80, kind: "glow" },
    spark: { geo: new T.BoxGeometry(.22, .22, .22), n: 120, kind: "glow" },
    rail: { geo: (() => { const g = new T.BoxGeometry(.5, .7, .9); g.translate(0, .35, 0); return g; })(), n: 90, kind: "std" },
    stripe: { geo: new T.BoxGeometry(.18, .02, 1.2), n: 60, kind: "glow" },
    tile: { geo: (() => { const g = new T.BoxGeometry(.94, .3, .94); g.translate(0, .15, 0); return g; })(), n: 200, kind: "std" },
  };
  const inst = {};
  for (const [k, d] of Object.entries(INST)) {
    const m = new T.InstancedMesh(d.geo, d.kind === "glass" ? new T.MeshStandardMaterial({ transparent: true, opacity: .25, depthWrite: false, roughness: .2 })
      : d.kind === "glow" ? new T.MeshStandardMaterial({ emissive: "#ffffff", emissiveIntensity: 1.2, roughness: .5 })
      : new T.MeshStandardMaterial({ roughness: .4, metalness: .15 }), d.n);
    m.castShadow = d.kind === "std"; m.receiveShadow = true; m.count = 0;
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(d.n * 3), 3);
    m.frustumCulled = false; scene.add(m); inst[k] = { m, i: 0 };
  }
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpS = new T.Vector3(), tmpP = new T.Vector3(), tmpC = new T.Color(), eul = new T.Euler();

  const pools = {}; let used = {};
  function obj(kind, c) {
    const p = pools[kind] || (pools[kind] = []), i = used[kind] = (used[kind] || 0) + 1;
    let o = p[i - 1];
    if (!o) { o = shadowAll(MODELS[kind]()); o.userData.c = null; scene.add(o); p.push(o); }
    if (c != null && o.userData.c !== c) { tint(o, c); o.userData.c = c; }
    o.visible = true; return o;
  }

  const S = {
    t: 0,
    // x, y — o'yin koordinatalari (chap-yuqori burchak), w, h — o'lcham, c — rang kaliti
    add(kind, x, y, w = 1, h = 1, c = 1, o = {}) {
      const X = x + w / 2 - W / 2, Z = V ? 0 : y + h / 2 - H / 2;
      const baseY = V ? H - (y + h) : 0; // yon ko'rinishda modelning pasti — to'rtburchakning pastki chizig'i
      if (inst[kind]) {
        const it = inst[kind]; if (it.i >= it.m.instanceMatrix.count) return;
        const hh = o.hgt ?? (kind === "box" ? .85 : 1);
        eul.set(0, o.rot || 0, 0); tmpQ.setFromEuler(eul);
        tmpS.set(kind === "box" || kind === "glass" || kind === "tile" ? w : (o.sx || 1), kind === "box" || kind === "glass" ? hh : (o.sy || 1), kind === "box" || kind === "glass" || kind === "tile" ? h : (o.sz || 1));
        tmpP.set(X, baseY + (o.lift || (kind === "star" ? .5 : kind === "spark" ? .6 : 0)), Z);
        tmpM.compose(tmpP, tmpQ, tmpS); it.m.setMatrixAt(it.i, tmpM);
        tmpC.set(col(c)); it.m.setColorAt(it.i, tmpC); it.i++;
        return;
      }
      if (kind === "num") { const m = obj("num"); m.material = numMat(c); m.position.set(X, .32, Z); return; }
      const m = obj(kind, c);
      m.position.set(X, baseY + (o.lift || 0), Z);
      m.rotation.set(0, o.rot || 0, 0);
      if (kind === "car") m.scale.set(w / 2.6, w / 2.6, h / 3.8);
      else if (kind === "ship") m.scale.setScalar(w / 2.7);
      else if (kind === "ufo" || kind === "tank") m.scale.setScalar(Math.min(w, h) / 1.25);
      else if (kind === "plat" || kind === "spikes") V ? m.scale.set(w, h / .35, 1.2) : m.scale.set(w, 1, Math.max(h, .8));
      else if (kind === "paddle") m.scale.set(w / 1.7, 1, 1);
      else if (kind === "ball") m.scale.set(w, h, w);
      else m.scale.setScalar(Math.min(w, h));
      const sp = m.getObjectByName("spin");
      if (sp) { if (V) m.rotation.y = S.t * 3; else sp.rotation.z = S.t * 3; }
      const fl = m.getObjectByName("flame"); if (fl) fl.scale.set(1, .8 + Math.sin(S.t * 30) * .25, 1);
    },
  };

  function begin() { used = {}; for (const it of Object.values(inst)) it.i = 0; }
  function end() {
    for (const [k, p] of Object.entries(pools)) for (let i = (used[k] || 0); i < p.length; i++) p[i].visible = false;
    for (const it of Object.values(inst)) { it.m.count = it.i; it.m.instanceMatrix.needsUpdate = true; if (it.m.instanceColor) it.m.instanceColor.needsUpdate = true; }
  }

  // ---------- kamera: maydon ekranga to'liq sig'adigan masofani topamiz ----------
  const tilt = (opt.tilt ?? 28) * Math.PI / 180;
  function fit(wpx, hpx) {
    renderer.setSize(wpx, hpx, false); cam.aspect = wpx / hpx; cam.updateProjectionMatrix();
    if (CH) { // yo'l mashina turgan joyda ekran eniga to'liq sig'adi, oldinda ufqqacha cho'ziladi
      const hf = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), need = (W + 1.2) / 2 / Math.tan(hf / 2);
      const ang = CH.angle * Math.PI / 180, carZ = H / 2 - 3;
      cam.position.set(0, Math.sin(ang) * need, carZ + Math.cos(ang) * need); cam.lookAt(0, 0, carZ - CH.ahead);
      scene.fog.near = need * 1.6; scene.fog.far = need * 5.5;
      sun.position.set(-6, 22, H / 2 + 6); sun.target.position.set(0, 0, H / 2 - 10); scene.add(sun.target);
      return;
    }
    const corners = V ? [[-W / 2, 0, .6], [W / 2, 0, .6], [-W / 2, H, .6], [W / 2, H, .6]]
      : [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]].flatMap(([x, z]) => [[x, 0, z], [x, 1.2, z]]);
    const place = d => { if (V) { cam.position.set(0, H / 2 + Math.sin(tilt) * d, Math.cos(tilt) * d); cam.lookAt(0, H / 2, 0); } else { cam.position.set(0, Math.cos(tilt) * d, Math.sin(tilt) * d + (opt.camZ || 0)); cam.lookAt(0, 0, opt.camZ || 0); } };
    let lo = 2, hi = 400;
    for (let k = 0; k < 40; k++) {
      const d = (lo + hi) / 2;
      place(d); cam.updateMatrixWorld();
      const ok = corners.every(([x, y, z]) => { const v = new T.Vector3(x, y, z).project(cam); return Math.abs(v.x) <= .96 && Math.abs(v.y) <= .96; });
      if (ok) hi = d; else lo = d;
    }
    const d = hi; place(d);
    scene.fog.near = d * .9; scene.fog.far = d * 3;
  }
  // ekrandagi nuqta → o'yin katagi (Mina uchun)
  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), -.3), hitP = new T.Vector3();
  function pick(nx, ny) {
    ray.setFromCamera({ x: nx * 2 - 1, y: -(ny * 2 - 1) }, cam);
    if (!ray.ray.intersectPlane(plane, hitP)) return null;
    return { x: hitP.x + W / 2, y: hitP.z + H / 2 };
  }

  return {
    fit, pick,
    render(game, t) {
      S.t = t; begin(); game.scene(S); end();
      if (opt.shake && game.shake) { cam.position.x += (Math.random() - .5) * game.shake * .05; }
      renderer.render(scene, cam);
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss?.(); },
  };
}
