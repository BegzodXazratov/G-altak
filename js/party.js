// Jonli sheriklik rejimi (2–4 kishi, bitta maydonda, bir vaqtda): Tank, Poyga, Koptok, Diamond Rush.
// Xona va raundlar — Supabase (g_tk_*), tezkor almashuv — Supabase Realtime kanali (~20 marta/s), u ishlamasa server orqali.
import { app, header, bindBack, show, home, api, read, toast, haptic, esc, shareInvite, back, me } from "./core.js";
import { rng } from "./bambuk-engine.js";

export const P_COL = [["#e9bf3a", "#8a6a12", "Sariq"], ["#4f8ff7", "#1d3f8a", "Ko'k"], ["#3ccf6b", "#1b6b35", "Yashil"], ["#f2555a", "#8a1f22", "Qizil"]];
export const PGAMES = {
  tank: { name: "Tank jangi", icon: "🪖", rules: "Har raundda yangi xarita: dushmanni urish — <b>+1</b>, oxirgi tirik qolish — <b>+2</b> ball.", share: "Tank jangiga kel! 🪖" },
  rally: { name: "Poyga", icon: "🏎", rules: "Hammangiz bitta trassada, bir vaqtda, 3 aylana. 1-o'rin — <b>+3</b>, 2-o'rin — <b>+2</b>, 3-o'rin — <b>+1</b> ball.", share: "Poygaga kel, kim tezroq? 🏎" },
  bounce2: { name: "Koptok poygasi", icon: "🔴", rules: "Hammangizga bir xil bosqich: halqalarni yig'ib, kim birinchi darvozaga yetsa — <b>+3</b>, keyingilar <b>+2</b>, <b>+1</b>.", share: "Koptok poygasiga kel! 🔴" },
  diamond: { name: "Diamond Rush", icon: "💎", rules: "Bitta ma'badda hammangiz: har bir olmos — <b>+1</b>, chiqishga birinchi yetgan — <b>+2</b> ball.", share: "Diamond Rush'da olmos talashamiz! 💎" },
};

// ---------- Supabase Realtime (WebSocket, Phoenix protokoli) ----------
const RT_URL = "wss://ljilvblrbdhdizvgqtyc.supabase.co/realtime/v1/websocket?apikey=sb_publishable_dtWXod3KZbYtDS2U5_z8fQ_dMBma7IV&vsn=1.0.0";
export function realtime(roomId, onState) {
  let ws = null, joined = false, ref = 1, hb = 0, closed = false, tries = 0;
  const topic = "realtime:" + roomId;
  const open = () => {
    if (closed || tries++ > 6) return;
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

// ---------- tarmoq yordamchisi: o'yin har kadrda net.step(holat) chaqiradi ----------
// net.peers[slot] = { st, at, fresh } · net.room — xona holati · net.round / net.done — raund va oxir
export function makeNet(room0) {
  let room = room0, busy = 0, reqN = 0, applied = 0, lastDb = 0, lastRt = 0, lastErr = 0, closed = false;
  const mySlot = room.me.slot, token = room.me.token;
  const net = { room, mySlot, peers: {}, onPeer: null, submitted: {} };
  const take = (slot, st, age) => {
    if (slot === mySlot || !st) return;
    const at = performance.now() - age, p = net.peers[slot] || (net.peers[slot] = { snap: [], lastAt: 0 });
    if (at <= p.lastAt) return; p.lastAt = at; p.st = st; p.wall = Date.now() - age;
    if (st.x != null) { p.snap.push({ at, x: st.x, y: st.y, a: st.a }); if (p.snap.length > 14) p.snap.shift(); }
    net.onPeer?.(slot, st, age);
  };
  const rt = realtime(room.id, (s, st) => take(s, st, 0));
  async function db(st) {
    if (busy >= 2 || closed) return; busy++; const n = ++reqN;
    try {
      const r = await read("g_tk_sync", { p_id: room.id, p_slot: mySlot, p_token: token, p_st: st });
      if (r?.error) { if (Date.now() - lastErr > 5000) { lastErr = Date.now(); toast("Aloqa uzildi"); } return; }
      if (n < applied) return; applied = n;
      room = net.room = { ...room, ...r.room, me: room.me };
      for (const [k, s] of Object.entries(r.live || {})) take(+k, s, s.age || 0);
    } catch (e) {} finally { busy--; }
  }
  net.step = st => {
    const now = performance.now();
    if (rt.ok() && now - lastRt > 75) { lastRt = now; rt.send(mySlot, st); } // ~13 marta/s
    if (now - lastDb > (rt.ok() ? 350 : 130)) { lastDb = now; db(st); }
  };
  net.fresh = slot => slot === mySlot || (net.peers[slot] && Date.now() - net.peers[slot].wall < 6000);
  net.players = () => room.players;
  net.others = () => room.players.filter(p => p.slot !== mySlot);
  net.leader = () => Math.min(...room.players.filter(p => net.fresh(p.slot)).map(p => p.slot)) === mySlot;
  // raqib pozitsiyasi ~120 ms orqadan, ikki snimka orasida silliq
  net.pos = slot => {
    const p = net.peers[slot]; if (!p?.snap.length) return null;
    const sn = p.snap, t = performance.now() - (rt.ok() ? 170 : 260);
    let i = sn.length - 1; while (i > 0 && sn[i - 1].at > t) i--;
    const a = sn[Math.max(0, i - 1)], b = sn[i], f = b.at > a.at ? Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at))) : 1;
    let da = (b.a ?? 0) - (a.a ?? 0); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: (a.a ?? 0) + da * f };
  };
  net.submit = (round, res) => { if (net.submitted[round]) return; net.submitted[round] = 1; setTimeout(() => read("g_tk_round", { p_id: room.id, p_slot: mySlot, p_token: token, p_round: round, p_res: res }).catch(() => {}), 1500); };
  net.rng = k => rng(((room.seed >>> 0) + k * 7919) >>> 0);
  net.close = () => { closed = true; rt.close(); };
  net.name = slot => room.players.find(p => p.slot === slot)?.name || "O'yinchi";
  return net;
}
// natija jadvali (o'yin oxirida)
export function finalHtml(room, mySlot) {
  const rows = [...room.players].sort((a, b) => b.pts - a.pts || b.wins - a.wins);
  return `<b>${rows[0]?.slot === mySlot ? "🏆 Siz g'olibsiz!" : `🏆 ${esc(rows[0]?.name || "")} g'olib!`}</b>
    <div class="tk-tbl">${rows.map((p, i) => `<div class="${p.slot === mySlot ? "me" : ""}"><span>${["🥇", "🥈", "🥉", "4."][i]}</span><i style="background:${P_COL[p.slot][0]}"></i><em>${esc(p.name)}</em><b>${p.pts}</b><small>🏁 ${p.wins} marta birinchi</small></div>`).join("")}</div>`;
}

// ---------- lobbi ----------
const errText = e => e === "need_name" ? "Avval profilda ismingizni kiriting" : "Xona ochilmadi";
export async function partyCreate(game) { try { const r = await api("tk_create", { rounds: 3, game }); if (!r?.id) return toast(errText(r?.error)); show(partyLobby(r)); } catch (e) { toast(e.message); } }
export async function partyQuick(game) { try { const r = await api("tk_quick", { game }); if (!r?.id) return toast(errText(r?.error)); show(partyLobby(r)); } catch (e) { toast(e.message); } }
export async function partyJoin(code) {
  try {
    const r = await api("tk_join", { id: code });
    if (r?.error === "not_found") return toast("Bu xona endi mavjud emas");
    if (r?.error === "started") return toast("Bu o'yin allaqachon boshlangan");
    if (r?.error === "full") return toast("Xona to'la — 4 kishi bor");
    if (!r?.id) return toast("Qo'shilib bo'lmadi");
    if (r.status === "playing") return show(partyGame(r), false);
    show(partyLobby(r));
  } catch (e) { toast(e.message); }
}
function partyLobby(room) {
  let timer, alive = true, rounds = room.rounds || 3, started = false, keep = false;
  const G = PGAMES[room.game] || PGAMES.tank;
  const isHost = () => room.host === String(me()?.id ?? "");
  return {
    busy: true,
    render() {
      alive = true; keep = false;
      const draw = () => {
        if (!alive) return;
        const slots = [0, 1, 2, 3].map(s => room.players.find(p => p.slot === s));
        app().innerHTML = header(`${G.icon} ${G.name}`) + `
          <div class="card stack">
            <p class="muted" style="margin:0">2–4 kishi, har kim o'z telefonidan, <b>bitta maydonda bir vaqtda</b>. ${G.rules} Oxirida eng ko'p ball to'plagan — g'olib!</p>
            <div class="tk-slots">${slots.map((p, i) => `<div class="tk-slot${p ? "" : " empty"}"><i style="background:${P_COL[i][0]}"></i><b>${p ? esc(p.name) : "Bo'sh joy"}</b><small>${p ? (p.id === room.host ? "👑 xona egasi" : P_COL[i][2]) : "do'stingizni chaqiring"}</small></div>`).join("")}</div>
            ${isHost() ? `<p class="small muted" style="margin:6px 0 0">Raundlar soni:</p><div class="seg">${[1, 3, 5, 7].map(n => `<button data-rd="${n}" aria-pressed="${rounds === n}">${n}</button>`).join("")}</div>
              <button class="btn" data-go ${room.players.length < 2 ? "disabled" : ""}>${room.players.length < 2 ? "Kamida 2 kishi kerak" : `▶ Boshlash (${room.players.length} kishi)`}</button>`
              : `<p class="center muted" style="margin:6px 0">Xona egasi boshlashini kuting…</p>`}
            <button class="btn" data-online style="background:var(--accent2,#3b82f6)">👥 Onlayn do'stni chaqirish</button>
            <button class="btn alt" data-share>📨 Havola yuborish</button>
            <p class="small muted center" style="margin:0">Xona kodi: <b>${esc(room.id)}</b></p>
            <button class="btn alt" data-x style="opacity:.75">Chiqish</button>
          </div>`;
        bindBack();
        app().querySelectorAll("[data-rd]").forEach(b => b.onclick = () => { rounds = +b.dataset.rd; haptic("light"); draw(); });
        app().querySelector("[data-share]").onclick = () => shareInvite(room.id, G.share);
        app().querySelector("[data-online]").onclick = () => { keep = true; import("./social.js").then(m => show(m.friendsScreen({ game: room.game, party: room.id }))); }; // xona yopilmaydi, taklifdan keyin shu yerga qaytamiz
        app().querySelector("[data-x]").onclick = () => back();
        const go = app().querySelector("[data-go]");
        if (go) go.onclick = async () => { try { const r = await api("tk_start", { id: room.id, rounds }); if (r?.error === "few") return toast("Kamida 2 kishi kerak"); if (r?.status === "playing") { started = true; show(partyGame({ ...r, me: room.me, game: room.game }), false); } } catch (e) { toast(e.message); } };
      };
      draw();
      timer = setInterval(async () => {
        try {
          const r = await read("g_tk_get", { p_id: room.id }); if (!alive || !r || r.error) return;
          const changed = JSON.stringify(r.players) !== JSON.stringify(room.players) || r.host !== room.host;
          room = { ...room, ...r };
          if (r.status === "playing") { started = true; clearInterval(timer); haptic("ok"); return show(partyGame(room), false); }
          if (r.status === "done") { clearInterval(timer); toast("Xona yopildi"); return home(); }
          if (changed) { haptic("light"); draw(); }
        } catch (e) {}
      }, 1500);
    },
    leave() { alive = false; clearInterval(timer); if (!started && !keep) api("tk_leave", { id: room.id }).catch(() => {}); },
  };
}
// o'yin ekrani — retro.js (bir xil boshqaruv: sensor yoki tugmalar)
export function partyGame(room) {
  let inner = null, alive = true, cleanup = null;
  return {
    busy: true, act: "retro:party",
    render() {
      Promise.all([import("./retro.js"), import("./retro-games.js"), room.game === "tank" ? import("./tankparty.js") : null]).then(([R, G, T]) => {
        if (!alive) return;
        let party;
        if (room.game === "tank") { const rt = realtime(room.id, (sl, st) => h?.(sl, st)); let h = null; cleanup = () => rt.close();
          party = { room, make: Rr => T.makeParty({ room, R: Rr, realtime: (id, fn) => { h = fn; return rt; } }), draw: T.drawParty }; }
        else { const meta = G.RETRO[room.game]; const net = makeNet(room); cleanup = () => net.close();
          party = { room, make: Rr => meta.make(Rr, { net, finalHtml }), draw: meta.stage.draw }; }
        party.again = () => partyCreate(room.game);
        inner = R.retroGame(room.game === "tank" ? "tank" : room.game, { party }); inner.render();
      });
    },
    leave() { alive = false; cleanup?.(); inner?.leave(); },
  };
}
