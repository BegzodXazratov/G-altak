// 💎 Diamond Rush — haqiqiy 3D sahna (Three.js). Modellar: KayKit Dungeon Remastered + Adventurers + Skeletons (CC0, Kay Lousberg).
// Qoidalar js/retro-adv.js → diamond(); bu fayl faqat g.view() ni chizadi. Interfeys: fit(w,h), pick, render(g,t), dispose.
import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import * as SkeletonUtils from "./vendor/SkeletonUtils.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const BASE = "/img/dr/";
const NAMES = ["wall", "floor_tile_small", "floor_tile_small_broken_A", "floor_tile_small_weeds_A", "floor_tile_small_decorated", "floor_tile_big_spikes", "torch_mounted", "wall_gated", "stairs", "key", "chest_gold", "column", "hero", "skel"];
let LOAD = null;
function loadAll() {
  if (!LOAD) { const L = new GLTFLoader(); LOAD = Promise.all(NAMES.map(n => L.loadAsync(BASE + n + ".glb").then(gl => [n, gl]))).then(Object.fromEntries); }
  return LOAD;
}
const hash = (x, y, k = 0) => { let n = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const PCOL = [0xffd23f, 0x4f8ff7, 0x3ccf6b, 0xf2555a];

// modelning barcha mesh'larini bitta InstancedMesh to'plamiga aylantiradi (yuzlab plitalar — bir necha chizish)
function instanced(gl, mats, shadow = { cast: false, recv: true }) {
  const out = []; gl.scene.updateMatrixWorld(true);
  gl.scene.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length); const tmp = new THREE.Matrix4();
    mats.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, o.matrixWorld))); im.castShadow = shadow.cast; im.receiveShadow = shadow.recv; im.instanceMatrix.needsUpdate = true; out.push(im); });
  return out;
}
const M = (x, y, z, s = 1, ry = 0, sx = s, sy = s, sz = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

export function makeStage(canvas, game, party) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0906); scene.fog = new THREE.Fog(0x0b0906, 8, 17);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 80);
  const pmrem = new THREE.PMREMGenerator(renderer), envTex = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.add(new THREE.HemisphereLight(0x8fa6c8, 0x2a1a0c, .55));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: .5, far: 30 }); sun.shadow.bias = -.0015; scene.add(sun, sun.target);
  const heroLight = new THREE.PointLight(0xffb060, 9, 5.5, 1.6); scene.add(heroLight);
  const torchLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xff8a2a, 0, 4.5, 1.7); scene.add(l); return l; });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x000000 })); under.rotation.x = -Math.PI / 2; under.position.y = -.9; scene.add(under);

  const CAM = { y: 8.2, z: 4.4 }; let EXT = null;
  // ekran burchaklari yerda qayerga tushadi (kameraga nisbatan) — fit() da hisoblanadi
  function extents() {
    if (EXT) return EXT;
    const c = camera.clone(); c.position.set(0, CAM.y, CAM.z); c.lookAt(0, 0, 0); c.updateMatrixWorld(); c.updateProjectionMatrix();
    const rc = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = (x, y) => { rc.setFromCamera(new THREE.Vector2(x, y), c); const p = new THREE.Vector3(); rc.ray.intersectPlane(pl, p); return p; };
    const tl = hit(-1, 1), tr = hit(1, 1), bl = hit(-1, -1), br = hit(1, -1);
    return (EXT = { l: Math.max(tl.x, bl.x), r: Math.min(tr.x, br.x), t: Math.min(tl.z, tr.z), b: Math.max(bl.z, br.z) });
  }
  let pits = [], rolls = {}; const pitGeo = new THREE.BoxGeometry(1, .9, 1), rimMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: .95 });
  let A = null, world = null, worldKey = "", dyn = null, dynKey = "", torches = [], clock = new THREE.Clock(), lastT = 0;
  // olmos: qirrali brilliant shakli (tepasi tekis, pasti uchli)
  const gemGeo = (() => { const pts = [new THREE.Vector2(0, -.3), new THREE.Vector2(.26, .02), new THREE.Vector2(.18, .13), new THREE.Vector2(0, .13)]; const g = new THREE.LatheGeometry(pts, 8); g.computeVertexNormals(); return g; })();
  const gemMat = new THREE.MeshPhysicalMaterial({ color: 0x1a7dff, metalness: .2, roughness: .05, clearcoat: 1, clearcoatRoughness: .02, emissive: 0x0a4fd8, emissiveIntensity: 1.4, envMap: envTex, envMapIntensity: 1.1, flatShading: true, iridescence: .6 });
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.35, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const glowMat = col => new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(.4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 1 + (hash(Math.round(v.x * 50), Math.round(v.y * 50), Math.round(v.z * 50)) - .5) * .22; p.setXYZ(i, v.x * k, v.y * k * .92, v.z * k); } g.computeVertexNormals(); return g; })();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b8478, roughness: .95, flatShading: true });
  const heartGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, -.18); s.bezierCurveTo(-.32, .02, -.18, .26, 0, .1); s.bezierCurveTo(.18, .26, .32, .02, 0, -.18); return new THREE.ExtrudeGeometry(s, { depth: .08, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }); })();
  const heartMat = new THREE.MeshStandardMaterial({ color: 0xff2b4f, roughness: .3, emissive: 0x550010 });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  let hero = null, mixer = null, acts = {}, curAct = "", skels = [], others = {}, fxs = [];

  loadAll().then(a => { A = a; }).catch(e => console.error("DR models", e));

  function setAct(name, fade = .2, once = false) {
    if (curAct === name || !acts[name]) return; const next = acts[name];
    next.reset(); if (once) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; } next.fadeIn(fade).play();
    if (acts[curAct]) acts[curAct].fadeOut(fade); curAct = name;
  }
  function makeHero(tint) {
    const o = SkeletonUtils.clone(A.hero.scene); o.scale.setScalar(.5);
    o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; if (tint != null) { m.material = m.material.clone(); m.material.color = new THREE.Color(tint).lerp(new THREE.Color(0xffffff), .45); } } });
    const mx = new THREE.AnimationMixer(o), ac = {}; for (const c of A.hero.animations) ac[c.name] = mx.clipAction(c);
    return { o, mx, ac, cur: "" };
  }
  function buildWorld(v) {
    if (world) { scene.remove(world); world.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    world = new THREE.Group(); torches = [];
    const W = v.MW, H = v.MH, isWall = (x, y) => x < 0 || y < 0 || x >= W || y >= H || v.tile[y * W + x] === 1;
    const fl = { floor_tile_small: [], floor_tile_small_broken_A: [], floor_tile_small_weeds_A: [], floor_tile_small_decorated: [] }, walls = [], cols = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = v.tile[y * W + x], cx = x + .5, cz = y + .5, r = hash(x, y);
      if (t === 1) {
        walls.push(M(cx, 0, cz, 1, 0, .25, .2, 1));
        if (!isWall(x, y + 1) && hash(x, y, 3) < .22) torches.push({ x: cx, z: y + 1 });
        continue;
      }
      if (t === 2) continue; // chuqur — pol yo'q
      const k = t === 3 || t === 5 ? "floor_tile_small" : r < .62 ? "floor_tile_small" : r < .78 ? "floor_tile_small_broken_A" : r < .92 ? "floor_tile_small_weeds_A" : "floor_tile_small_decorated";
      fl[k].push(M(cx, 0, cz, .5, Math.floor(hash(x, y, 1) * 4) * Math.PI / 2));
    }
    for (const [k, mats] of Object.entries(fl)) if (mats.length) world.add(...instanced(A[k], mats));
    if (walls.length) { const w = instanced(A.wall, walls, { cast: true, recv: true }); for (const m of w) { m.material = m.material.clone(); m.material.color = new THREE.Color(1.7, 1.55, 1.35); } world.add(...w); }
    // chuqurlar keyin (buildDyn) chiziladi: to'ldirilganda pol paydo bo'ladi
    pits = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (v.tile[y * W + x] === 2) pits.push(y * W + x);
    // devor mash'alalari
    const tm = torches.map(t => M(t.x, .4, t.z, .4));
    if (tm.length) world.add(...instanced(A.torch_mounted, tm, { cast: false, recv: false }));
    for (const t of torches) { const s = new THREE.Sprite(glowMat(0xffa040)); s.scale.setScalar(.8); s.position.set(t.x, .7, t.z + .22); world.add(s); t.spr = s; }
    scene.add(world);
  }
  // o'zgaruvchan narsalar: eshik, tikan, chiqish (tver o'zgarganda qayta quriladi)
  function buildDyn(v) {
    if (dyn) scene.remove(dyn);
    dyn = new THREE.Group(); dyn.userData = { spikes: [], exit: null };
    const W = v.MW;
    for (const k of pits) { // chuqur: ochiq — qora quduq; to'ldirilgan — singan pol va botib turgan tosh
      const x = k % W, y = (k / W) | 0, cx = x + .5, cz = y + .5;
      if (v.tile[k] === 2) { const m = new THREE.Mesh(pitGeo, holeMat); m.position.set(cx, -.47, cz); dyn.add(m);
        for (const [dx, dz, w, d] of [[0, -.47, 1, .06], [0, .47, 1, .06], [-.47, 0, .06, 1], [.47, 0, .06, 1]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w, .12, d), rimMat); r.position.set(cx + dx, -.02, cz + dz); r.receiveShadow = true; dyn.add(r); } }
      else { const f = A.floor_tile_small_broken_A.scene.clone(); f.scale.setScalar(.5); f.position.set(cx, -.04, cz); f.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); dyn.add(f);
        const r = new THREE.Mesh(rockGeo, rockMat); r.position.set(cx, -.18, cz); r.rotation.set(x, y, 0); r.receiveShadow = true; r.userData.fill = true; dyn.add(r); } // tosh chuqurga botgan — ustidan yurish mumkin
    }
    for (let y = 0; y < v.MH; y++) for (let x = 0; x < W; x++) {
      const t = v.tile[y * W + x], cx = x + .5, cz = y + .5;
      if (t === 4) { const d = A.wall_gated.scene.clone(); d.scale.set(.25, .3, .25); d.position.set(cx, 0, cz); d.traverse(m => { if (m.isMesh) m.castShadow = true; }); dyn.add(d); }
      if (t === 3) { const s = A.floor_tile_big_spikes.scene.clone(); s.scale.set(.25, .25, .25); s.position.set(cx, -.5, cz); dyn.add(s); dyn.userData.spikes.push({ o: s, x, y }); }
      if (t === 5) { const e = A.stairs.scene.clone(); e.scale.setScalar(.19); e.rotation.y = Math.PI; e.position.set(cx, -.02, cz + .38); dyn.add(e);
        const gl = new THREE.Sprite(glowMat(0xffd27a)); gl.scale.setScalar(1.8); gl.position.set(cx, .5, cz); dyn.add(gl);
        const lt = new THREE.PointLight(0xffc45a, 0, 4, 1.5); lt.position.set(cx, 1, cz); dyn.add(lt); dyn.userData.exit = { gl, lt, x, y }; }
    }
    scene.add(dyn);
  }
  // buyumlar: har kadrda kerakli sonda ob'ektlar
  const pools = { gem: [], key: [], rock: [], life: [], gemGlow: [] };
  function pool(kind, i, make) { const p = pools[kind]; while (p.length <= i) { const o = make(); scene.add(o); p.push(o); } p[i].visible = true; return p[i]; }
  const hidePools = () => { for (const p of Object.values(pools)) for (const o of p) o.visible = false; };

  function frame(g, t) {
    const v = g.view(); if (!v.tile || !A) return;
    const dt = Math.min(.1, t - (lastT || t)); lastT = t;
    const key = v.lvId + ":" + v.MW;
    if (key !== worldKey) { worldKey = key; buildWorld(v); dynKey = ""; }
    if (dynKey !== v.lvId + ":" + v.tver) { dynKey = v.lvId + ":" + v.tver; buildDyn(v); }
    // qahramon
    if (!hero) { const h = makeHero(party ? PCOL[party.mySlot] : null); hero = h.o; mixer = h.mx; acts = h.ac; scene.add(hero); setAct("Idle"); }
    const px = v.pp.x + .5, pz = v.pp.y + .5;
    hero.position.set(px, 0, pz);
    const d = v.p.d, ang = Math.atan2(d[0], d[1]);
    let dr = ang - hero.rotation.y; while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2; hero.rotation.y += dr * Math.min(1, dt * 14);
    if (v.dead) setAct("Death_A", .1, true); else if (v.won) setAct("Cheer"); else if (v.p.t > 0 || g.held.size) setAct("Running_A", .12); else setAct("Idle", .25);
    hero.visible = !(v.dead && v.dead < 12);
    mixer.update(dt);
    // kamera: orqa-tepadan, qahramon ortidan silliq
    const cx = px, cz = pz;
    // kamera xarita chegarasidan chiqib ketmaydi (bo'sh qora joy ko'rinmasin)
    let tx = cx, tz = cz; const ex = extents();
    const spanX = ex.r - ex.l, spanZ = ex.b - ex.t;
    tx = v.MW + .6 <= spanX ? v.MW / 2 - (ex.l + ex.r) / 2 : Math.min(Math.max(tx, -.3 - ex.l), v.MW + .3 - ex.r);
    tz = v.MH + .6 <= spanZ ? v.MH / 2 - (ex.t + ex.b) / 2 : Math.min(Math.max(tz, -.6 - ex.t), v.MH + .4 - ex.b);
    const want = new THREE.Vector3(tx, CAM.y, tz + CAM.z); if (camera.position.y < 1) camera.position.copy(want); else camera.position.lerp(want, Math.min(1, dt * 6));
    camera.lookAt(camera.position.x, 0, camera.position.z - CAM.z);
    sun.position.set(cx - 3, 9, cz + 4); sun.target.position.set(cx, 0, cz);
    heroLight.position.set(px, 1.4, pz + .2); heroLight.intensity = 8 + Math.sin(t * 9) * .6;
    // eng yaqin 4 mash'ala yonadi
    const near = torches.map(tc => [tc, (tc.x - px) ** 2 + (tc.z - pz) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 4);
    torchLights.forEach((l, i) => { const n = near[i]; if (!n) { l.intensity = 0; return; } l.position.set(n[0].x, .9, n[0].z + .45); l.intensity = 6 + Math.sin(t * 11 + i * 2) * 1.2; });
    for (const tc of torches) tc.spr.material.opacity = .7 + Math.sin(t * 13 + tc.x * 3) * .2;
    // tikanlar: chiqib-kirib turadi
    for (const s of dyn.userData.spikes) { const up = v.spikeUp(s.x, s.y), soon = v.spikeUp(s.x, s.y, v.clock + 22), target = up ? 0 : soon ? -.32 : -.5; s.o.position.y += (target - s.o.position.y) * Math.min(1, dt * 18); }
    const xt = dyn.userData.exit; if (xt) { const open = v.dia >= v.need; xt.gl.material.opacity = open ? .65 + Math.sin(t * 4) * .2 : .08; xt.lt.intensity = open ? 7 : 0; }
    // buyumlar
    hidePools(); const n = { gem: 0, key: 0, rock: 0, life: 0 };
    for (let y = 0; y < v.MH; y++) for (let x = 0; x < v.MW; x++) {
      const o = v.obj[y * v.MW + x]; if (!o) continue; const ox = x + .5, oz = y + .5;
      if (o === 1) { const m = pool("gem", n.gem, () => { const g2 = new THREE.Mesh(gemGeo, gemMat); g2.castShadow = true; return g2; }); m.position.set(ox, .42 + Math.sin(t * 2.4 + x + y) * .06, oz); m.rotation.y = t * 1.6 + x;
        const gl = pool("gemGlow", n.gem, () => { const s = new THREE.Sprite(glowMat(0x60d0ff)); s.scale.setScalar(.95); return s; }); gl.position.set(ox, .45, oz); gl.material.opacity = .55 + Math.sin(t * 4 + x) * .2; n.gem++; }
      else if (o === 2) { const m = pool("key", n.key++, () => { const k = A.key.scene.clone(); k.scale.setScalar(.55); k.traverse(q => { if (q.isMesh) q.castShadow = true; }); return k; }); m.position.set(ox - .1, .38 + Math.sin(t * 3) * .05, oz); m.rotation.y = t * 2; }
      else if (o === 3) { const m = pool("rock", n.rock++, () => { const r = new THREE.Mesh(rockGeo, rockMat); r.castShadow = true; r.receiveShadow = true; return r; });
        const ro = v.rolls?.find(q => q.x1 === x && q.y1 === y && !q.pit), e = ro ? (f => f * (2 - f))(Math.min(1, (v.clock - ro.c) / 9)) : 1; // silliq dumalash
        const dx = ro ? x - ro.x0 : 0, dz = ro ? y - ro.y0 : 0;
        m.position.set(x - dx * (1 - e) + .5, .4, y - dz * (1 - e) + .5);
        m.rotation.set(x * .7 + dz * (e - 1) * 2.5, y * 1.3, -dx * (e - 1) * 2.5); }
      else if (o === 4) { const m = pool("life", n.life++, () => { const h = new THREE.Mesh(heartGeo, heartMat); h.castShadow = true; return h; }); m.position.set(ox, .42 + Math.sin(t * 3) * .05, oz); m.rotation.y = t * 2; }
    }
    // chuqurga dumalab tushayotgan tosh
    for (const ro of v.rolls || []) { if (!ro.pit) continue; const a = (v.clock - ro.c) / 9; if (a > 1.8) continue;
      const m = pool("rock", n.rock++, () => { const r = new THREE.Mesh(rockGeo, rockMat); r.castShadow = true; return r; }); const f = Math.min(1, a);
      m.position.set(ro.x0 + (ro.x1 - ro.x0) * f + .5, a < 1 ? .4 : .4 - (a - 1) * .73, ro.y0 + (ro.y1 - ro.y0) * f + .5); m.rotation.set((ro.y1 - ro.y0) * a * 2, 0, -(ro.x1 - ro.x0) * a * 2); }
    // dushmanlar: skelet-qo'riqchilar
    while (skels.length < v.mons.length) { const o = SkeletonUtils.clone(A.skel.scene); o.scale.setScalar(.36); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); const mx = new THREE.AnimationMixer(o); const c = A.skel.animations.find(a => a.name === "Walking_A") || A.skel.animations[0]; mx.clipAction(c).play(); scene.add(o); skels.push({ o, mx }); }
    skels.forEach((s, i) => { const mo = v.mons[i]; if (!mo) { s.o.visible = false; return; } s.o.visible = true; const mp = v.mp[i]; s.o.position.set(mp.x + .5, 0, mp.y + .5); s.o.rotation.y = Math.atan2(mo.dx, mo.dy); s.mx.update(dt); });
    // jonli rejim: boshqa o'yinchilar
    if (v.peers) for (const pr of v.peers) {
      let h = others[pr.slot]; if (!h) { h = others[pr.slot] = makeHero(PCOL[pr.slot]); scene.add(h.o); const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.font = "800 34px Inter, Arial"; x.textAlign = "center"; x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(20, 6, 216, 50); x.fillStyle = "#" + PCOL[pr.slot].toString(16).padStart(6, "0"); x.fillText(pr.name.slice(0, 12), 128, 44); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(1.4, .35, 1); s.position.y = 2.9; h.o.add(s); h.label = s; }
      h.o.visible = true; h.o.position.set(pr.x + .5, 0, pr.y + .5); h.o.rotation.y = Math.atan2(pr.d[0], pr.d[1]);
      const want = pr.dead ? "Death_A" : pr.moving ? "Running_A" : "Idle"; if (h.cur !== want) { const a = h.ac[want]; a.reset(); if (want === "Death_A") { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } a.fadeIn(.15).play(); h.ac[h.cur]?.fadeOut(.15); h.cur = want; }
      h.mx.update(dt); h.seen = t;
    }
    for (const h of Object.values(others)) if (h.seen !== t) h.o.visible = false;
    // effektlar: olmos olinganda uchqunlar
    for (const f of v.fx) { const id = f.k + f.x + ":" + f.y + ":" + f.t; if (fxs.some(e => e.id === id)) continue; if (f.k !== "gem" && f.k !== "key" && f.k !== "dust") continue;
      const grp = new THREE.Group(); grp.position.set(f.x + .5, .5, f.y + .5); const col = f.k === "gem" ? 0x8fe8ff : f.k === "key" ? 0xffd25a : 0xb09070;
      for (let k = 0; k < 12; k++) { const s = new THREE.Sprite(glowMat(col)); s.scale.setScalar(.22); s.userData.v = new THREE.Vector3(Math.cos(k / 12 * 6.28) * 1.6, 1.5 + hash(k, f.t) * 1.5, Math.sin(k / 12 * 6.28) * 1.6); grp.add(s); }
      scene.add(grp); fxs.push({ id, grp, age: 0 }); }
    fxs = fxs.filter(e => { e.age += dt; for (const s of e.grp.children) { s.position.addScaledVector(s.userData.v, dt); s.userData.v.y -= 4 * dt; s.material.opacity = Math.max(0, 1 - e.age / .8); } if (e.age > .8) { scene.remove(e.grp); return false; } return true; });
    renderer.render(scene, camera);
  }
  return {
    fit(w, h) { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < .7 ? 50 : 40; camera.updateProjectionMatrix(); EXT = null; },
    pick() { return { x: 0, y: 0 }; },
    render(g, t) { try { frame(g, t); } catch (e) { console.error(e); } },
    dispose() { renderer.dispose(); pmrem.dispose(); },
  };
}
