// 🪖 Tank — haqiqiy 3D sahna (Three.js). Qoidalar: retro-games.js → tank() va tankparty.js → makeParty().
// G'isht — KayKit tosh devor bloki (CC0), po'lat — yaltiroq metall blok, buta — barg to'dasi, suv — to'lqinlanadigan ko'l.
import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const BASE = "/img/dr/", NAMES = ["wall", "floor_dirt_large", "floor_dirt_large_rocky", "barrel_small", "rubble_half"];
let LOAD = null;
const loadAll = () => LOAD || (LOAD = Promise.all(NAMES.map(n => new GLTFLoader().loadAsync(BASE + n + ".glb").then(g => [n, g]))).then(Object.fromEntries));
const hash = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const M = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
function instanced(gl, mats, cast = false) {
  const out = []; gl.scene.updateMatrixWorld(true);
  gl.scene.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length), tmp = new THREE.Matrix4();
    mats.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, o.matrixWorld))); im.castShadow = cast; im.receiveShadow = true; out.push(im); });
  return out;
}
// tasma (zanjir) teksturasi — harakatda siljiydi
function treadTex() {
  const c = document.createElement("canvas"); c.width = 16; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#26282c"; x.fillRect(0, 0, 16, 64); x.fillStyle = "#4a4d54"; for (let i = 0; i < 8; i++) x.fillRect(0, i * 8, 16, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); return t;
}
function makeTank(color, dark) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .25 }), paintD = new THREE.MeshStandardMaterial({ color: dark, roughness: .6, metalness: .2 });
  const tt = treadTex(), tread = new THREE.MeshStandardMaterial({ map: tt, roughness: .9 });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; body.add(o); return o; };
  box(.2, .22, .92, tread, -.33, .12, 0); box(.2, .22, .92, tread, .33, .12, 0);               // tasmalar
  for (const sx of [-.33, .33]) for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .22, 10), paintD); w.rotation.z = Math.PI / 2; w.position.set(sx, .11, -.32 + i * .21); body.add(w); } // g'ildiraklar
  box(.5, .2, .84, paint, 0, .27, 0);                                                         // korpus
  const front = box(.5, .08, .2, paintD, 0, .33, -.36); front.rotation.x = -.5;
  box(.66, .04, .9, paintD, 0, .23, 0);                                                       // qanotlar
  const tur = new THREE.Group(); tur.position.set(0, .4, .04); body.add(tur);
  const tb = new THREE.Mesh(new THREE.CylinderGeometry(.19, .23, .15, 12), paint); tb.castShadow = true; tur.add(tb);
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .04, 10), paintD); hatch.position.set(.05, .09, .05); tur.add(hatch);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .5, 10), paintD); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, .02, -.32); barrel.castShadow = true; tur.add(barrel);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .07, 10), paintD); muzzle.rotation.x = Math.PI / 2; muzzle.position.set(0, .02, -.56); tur.add(muzzle);
  for (const sx of [-.17, .17]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.07, .05, .02), new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffe680, emissiveIntensity: .8 })); l.position.set(sx, .3, -.43); body.add(l); }
  g.userData = { tt, tur, barrel, recoil: 0 }; body.scale.setScalar(1.12);
  return g;
}

export function makeStage(canvas, game, party) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1d2416); scene.fog = new THREE.Fog(0x1d2416, 30, 60);
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 120);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x3b3020, .85));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 }); sun.shadow.bias = -.001; scene.add(sun, sun.target);
  const boomLight = new THREE.PointLight(0xffa040, 0, 5, 1.6); scene.add(boomLight);
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.3, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const glow = col => new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xaab3bd, metalness: .85, roughness: .32, envMap: env, envMapIntensity: 1.2 });
  const steelTop = new THREE.MeshStandardMaterial({ color: 0xc9d1da, metalness: .9, roughness: .25, envMap: env });
  const leafMats = [0x2f7a34, 0x3e9a40, 0x4fb14b].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .8, flatShading: true }));
  const leafGeo = new THREE.IcosahedronGeometry(.3, 0);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2a7fd6, metalness: .3, roughness: .08, envMap: env, envMapIntensity: 1.4, transparent: true, opacity: .92 });
  // g'isht: qizil-jigarrang g'ishtlar va qorishma chiziqlari (yon va tepa)
  const brickTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
    x.fillStyle = "#6b3a22"; x.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) { const ox = (r % 2) * 32 + k * 64; x.fillStyle = ["#b5552e", "#a84a26", "#c2623a", "#9d4524"][(r + k + 4) % 4]; x.fillRect(ox + 3, r * 32 + 3, 58, 26); x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(ox + 3, r * 32 + 3, 58, 4); x.fillStyle = "rgba(0,0,0,.18)"; x.fillRect(ox + 3, r * 32 + 25, 58, 4); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const brickGeo = new THREE.BoxGeometry(.98, .6, .98);
  const brickMats = new THREE.MeshStandardMaterial({ map: brickTex, roughness: .85 });
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb030, emissiveIntensity: 2 });
  const shellGeo = new THREE.SphereGeometry(.08, 8, 6);
  let A = null, world = null, wallsG = null, wallKey = "", worldKey = "", water = [], tanks = {}, shells = [], booms = [], lastT = 0, fitKey = "";
  loadAll().then(a => { A = a; }).catch(e => console.error("tank models", e));
  // ekran ustidagi yozuvlar (sanoq, kuzatuvchi rejimi, vaqt)
  const ov = document.createElement("div"); ov.className = "t3-ov"; canvas.parentElement?.appendChild(ov);

  function buildWorld(v) {
    if (world) scene.remove(world);
    world = new THREE.Group(); const W = v.W, H = v.H;
    // yer: tuproq plitalar (2x2 katak)
    const dirt = [], rocky = [];
    for (let y = -2; y < H + 2; y += 2) for (let x = -2; x < W + 2; x += 2) (hash(x, y) < .25 ? rocky : dirt).push(M(x + 1, 0, y + 1, .5, .5, .5, Math.floor(hash(x, y, 2) * 4) * Math.PI / 2));
    world.add(...instanced(A.floor_dirt_large, dirt), ...instanced(A.floor_dirt_large_rocky, rocky));
    // maydon chegarasi: past devor va bochkalar
    const rim = [];
    for (let x = -1; x <= W; x++) { rim.push(M(x + .5, 0, -.5, .25, .12, 1)); rim.push(M(x + .5, 0, H + .5, .25, .12, 1)); }
    for (let y = 0; y < H; y++) { rim.push(M(-.5, 0, y + .5, .25, .12, 1)); rim.push(M(W + .5, 0, y + .5, .25, .12, 1)); }
    const rw = instanced(A.wall, rim, true); for (const m of rw) { m.material = m.material.clone(); m.material.color = new THREE.Color(.75, .72, .66); } world.add(...rw);
    const bar = []; for (let k = 0; k < 10; k++) { const side = k % 4, t = hash(k, 3); bar.push(side === 0 ? M(-1.3, 0, t * H, .45) : side === 1 ? M(W + 1.3, 0, t * H, .45) : side === 2 ? M(t * W, 0, -1.3, .45) : M(t * W, 0, H + 1.3, .45)); }
    world.add(...instanced(A.barrel_small, bar, true));
    scene.add(world);
  }
  function buildWalls(v) {
    if (wallsG) scene.remove(wallsG);
    wallsG = new THREE.Group(); water = []; const W = v.W, H = v.H, bricks = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = v.wall[y * W + x], cx = x + .5, cz = y + .5;
      if (c === 1) bricks.push(M(cx, .3, cz, 1, 1, 1, (hash(x, y) < .5 ? 0 : Math.PI / 2)));
      else if (c === 2) { const b = new THREE.Mesh(new THREE.BoxGeometry(.96, .62, .96), steelMat); b.position.set(cx, .31, cz); b.castShadow = b.receiveShadow = true; wallsG.add(b);
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(.7, .06, .7), steelTop); t2.position.set(cx, .64, cz); wallsG.add(t2); }
      else if (c === 3) for (let k = 0; k < 5; k++) { const l = new THREE.Mesh(leafGeo, leafMats[k % 3]); l.position.set(cx + (hash(x, y, k) - .5) * .5, .35 + hash(x, y, k + 9) * .35, cz + (hash(x, y, k + 4) - .5) * .5); l.scale.setScalar(.9 + hash(x, y, k + 2) * .5); l.castShadow = true; wallsG.add(l); }
      else if (c === 4) { const g = new THREE.PlaneGeometry(1, 1, 6, 6); g.rotateX(-Math.PI / 2); const w = new THREE.Mesh(g, waterMat); w.position.set(cx, .04, cz); w.receiveShadow = true; wallsG.add(w); water.push(w);
        const pit = new THREE.Mesh(new THREE.BoxGeometry(1, .1, 1), new THREE.MeshStandardMaterial({ color: 0x173d63 })); pit.position.set(cx, -.1, cz); wallsG.add(pit); }
    }
    if (bricks.length) { const im = new THREE.InstancedMesh(brickGeo, brickMats, bricks.length); bricks.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; wallsG.add(im); }
    scene.add(wallsG);
  }
  function fitCamera(v) {
    const key = v.W + "x" + v.H + ":" + camera.aspect.toFixed(3); if (key === fitKey) return; fitKey = key;
    const cx = v.W / 2, cz = v.H / 2, pts = [[-.4, -.4], [v.W + .4, -.4], [-.4, v.H + .4], [v.W + .4, v.H + .4]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (let h = 8; h < 60; h += .5) {
      camera.position.set(cx, h, cz + h * .3); camera.lookAt(cx, 0, cz + .2); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      if (pts.every(p => { const q = p.clone().project(camera); return Math.abs(q.x) < .98 && Math.abs(q.y) < .97; })) break;
    }
    sun.position.set(cx - 6, 18, cz + 8); sun.target.position.set(cx, 0, cz);
  }
  function tankList(v) {
    if (v.tanks) return v.tanks.map(k => ({ id: "p" + k.slot, x: k.x, y: k.y, d: k.d, c: k.c, dk: k.dk, hide: k.dead, name: k.me ? null : k.name }));
    const blink = v.inv && (v.inv >> 2) % 2, out = [];
    if (v.me && !blink) out.push({ id: "me", x: v.me.x, y: v.me.y, d: v.me.d, c: "#e9bf3a", dk: "#8a6a12" });
    if (v.p2 && !blink) out.push({ id: "p2", x: v.p2.x, y: v.p2.y, d: v.p2.d, c: "#4f8ff7", dk: "#1d3f8a" });
    (v.foes || []).forEach((f, i) => out.push({ id: "f" + (f.id ?? i), key: f, x: f.x, y: f.y, d: f.d, c: "#9aa4b2", dk: "#4d5563" }));
    return out;
  }
  const foeIds = new WeakMap(); let foeN = 0;
  function frame(g, t) {
    const v = g.view(); if (!v.wall || !A) return;
    const dt = Math.min(.1, t - (lastT || t)); lastT = t;
    if (worldKey !== v.W + "x" + v.H) { worldKey = v.W + "x" + v.H; buildWorld(v); }
    let k = ""; for (let i = 0; i < v.wall.length; i++) k += v.wall[i]; if (k !== wallKey) { wallKey = k; buildWalls(v); }
    fitCamera(v);
    for (const w of water) { const p = w.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(t * 3 + p.getX(i) * 6 + w.position.x) * .025 + Math.cos(t * 2.3 + p.getZ(i) * 5 + w.position.z) * .02); p.needsUpdate = true; }
    // tanklar
    const list = tankList(v), seen = new Set();
    for (const tk of list) {
      let id = tk.id; if (tk.key) { if (!foeIds.has(tk.key)) foeIds.set(tk.key, "f" + (++foeN)); id = foeIds.get(tk.key); }
      seen.add(id); let o = tanks[id];
      if (!o) { o = tanks[id] = makeTank(tk.c, tk.dk); scene.add(o); o.userData.px = tk.x; o.userData.py = tk.y;
        if (tk.name) { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.font = "800 34px Inter, Arial"; x.textAlign = "center"; x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(16, 6, 224, 50); x.fillStyle = tk.c; x.fillText(tk.name.slice(0, 12), 128, 44); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(1.4, .35, 1); s.position.y = 1.1; o.add(s); } }
      o.visible = !tk.hide;
      const moving = Math.hypot(tk.x - o.userData.px, tk.y - o.userData.py) > .001; o.userData.px = tk.x; o.userData.py = tk.y;
      o.position.set(tk.x + .5, 0, tk.y + .5);
      const want = Math.atan2(-tk.d[0], -tk.d[1]); let dr = want - o.rotation.y; while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2; o.rotation.y += dr * Math.min(1, dt * 18);
      if (moving) o.userData.tt.offset.y -= dt * 2.2;
      o.children[0].position.y = moving ? Math.sin(t * 40) * .008 : 0;
      if (o.userData.recoil > 0) { o.userData.recoil -= dt; o.userData.barrel.position.z = -.32 + Math.max(0, o.userData.recoil) * .6; }
    }
    for (const [id, o] of Object.entries(tanks)) if (!seen.has(id)) { if (id.startsWith("f")) { scene.remove(o); delete tanks[id]; } else o.visible = false; }
    // snaryadlar
    const sh = v.shots || [];
    while (shells.length < sh.length) { const m = new THREE.Mesh(shellGeo, shellMat), s = new THREE.Sprite(glow(0xffb040)); s.scale.setScalar(.55); m.add(s); scene.add(m); shells.push(m); }
    shells.forEach((m, i) => { const s = sh[i]; m.visible = !!s; if (s) m.position.set(s.x, .42, s.y); });
    // portlashlar
    let big = 0;
    for (const b of v.boom || []) { const id = b.x.toFixed(2) + ":" + b.y.toFixed(2); if (!booms.some(e => e.id === id)) { const s = new THREE.Sprite(glow(0xff8a2a)); s.position.set(b.x, .5, b.y); scene.add(s); const fl = new THREE.Sprite(glow(0xfff2c0)); fl.position.copy(s.position); scene.add(fl); booms.push({ id, s, fl, age: 0, big: b.t > 10 }); } }
    booms = booms.filter(e => { e.age += dt; const k = e.age / (e.big ? .6 : .3); e.s.scale.setScalar((e.big ? 2.2 : .9) * (.4 + k)); e.s.material.opacity = Math.max(0, 1 - k); e.fl.scale.setScalar((e.big ? 1.2 : .5) * (1 - k)); e.fl.material.opacity = Math.max(0, 1 - k * 1.5); if (e.big) big = Math.max(big, 1 - k);
      if (k >= 1) { scene.remove(e.s, e.fl); return false; } return true; });
    if (booms.length) { const e = booms[booms.length - 1]; boomLight.position.set(e.s.position.x, 1, e.s.position.z); } boomLight.intensity = big * 12;
    // ustki yozuvlar (onlayn jang)
    let txt = "";
    if (v.phase === "count") txt = `<b class="big">${Math.ceil(v.timer / 40)}</b>`;
    else if (v.phase === "fight" && v.alive === false) txt = `<span>Kuzatyapsiz…</span>`;
    else if (v.phase === "end") txt = `<span>Raund tugadi</span>`;
    if (v.phase === "fight") { const left = Math.max(0, Math.ceil((150 * 40 - v.timer) / 40)); txt += `<i class="${left < 20 ? "low" : ""}">⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</i>`; }
    if (ov.dataset.h !== txt) { ov.innerHTML = txt; ov.dataset.h = txt; }
    renderer.render(scene, camera);
  }
  return {
    fit(w, h) { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = 40; camera.updateProjectionMatrix(); fitKey = ""; },
    pick() { return { x: 0, y: 0 }; },
    render(g, t) { try { frame(g, t); } catch (e) { console.error(e); } },
    dispose() { renderer.dispose(); pmrem.dispose(); ov.remove(); },
  };
}
