import { toggleTheme, app, setupTelegram, show, startParam, tg, inTelegram, api, setProfile, profile, me, score, esc, toast,
  header, bindBack, read, refreshProfile, haptic, nav, scoreCard, level, botUsername, back, gameSeconds, setGameSeconds, TIMES, isBusy, MAX_SCORE, goTab, currentAct, currentTab } from "./core.js";
import { shashkaMenu, joinRoom, createPrivate as newShashka } from "./shashka.js";
import { sozMenu, createPrivate as newSoz } from "./soz.js";
import { gugurtMenu, createPrivate as newGug } from "./gugurt.js";
import { kimMenu, createPrivate as newKim } from "./kim.js";
import { shchMenu, createPrivate as newShch } from "./shch.js";
import { molMenu, createPrivate as newMol } from "./mol.js";
import { chessMenu, createPrivate as newChess } from "./chess.js";
import { archMenu, createPrivate as newArch } from "./arch.js";
import { bambukMenu, createPrivate as newBam } from "./bambuk.js";
import { avatar, applyPing, addFriend, social, paintBadge, profileScreen, friendsScreen, chatsScreen } from "./social.js";
import { xoMenu, createPrivate as newXo } from "./xo.js";
import { labMenu, createPrivate as newLab } from "./lab.js";
import { retroTab } from "./retro.js";
import { roomSeen } from "./room.js";
nav.tabs = { ...nav.tabs, retro: () => retroTab() }; // pastki menyudagi «Retro» bo'limi

setupTelegram();

// ---------- ro'yxatdan o'tish: ism + raqam bot chatida (odatiy "Raqamni yuborish" tugmasi) ----------
function registerScreen() {
  let name = profile?.needs_name === false ? profile.name : "";
  let asked = false, poll = null;
  return {
    render() {
      app().innerHTML = `
        <section class="welcome">
          <img src="img/logo.png" alt="" class="wlogo">
          <h1>G'altak <span>o'yinlari</span></h1>
          <p class="muted">Do'stlar bilan bellashing va 1000 ballik reytingda chempion bo'ling.</p>
        </section>
        <div class="card stack">
          <div><label class="lbl" for="nm">1. Ismingiz — majburiy (boshqa o'yinchilar faqat ism va balingizni ko'radi)</label>
            <input class="inp" id="nm" maxlength="24" value="${esc(name)}" placeholder="Masalan: Begzod" autocomplete="given-name"></div>
          ${profile?.has_phone ? `<button class="btn" data-reg>Davom etish →</button>` : `<div><label class="lbl">2. Telefon raqam</label>
            ${asked ? `<div class="hint">✅ Bot chatiga xabar yubordik. Chatdagi pastki <b>«📱 Raqamni yuborish»</b> tugmasini bosing — keyin shu yerga qayting.</div>
              <button class="btn" data-chat>💬 Bot chatini ochish</button>`
              : `<button class="btn" data-reg>📱 Raqamni bot orqali yuborish</button>`}</div>`}
          <p class="small muted" style="margin:0">Raqam Telegram'ning standart tugmasi orqali olinadi va hech kimga ko'rsatilmaydi.</p>
        </div>`;
      const inp = app().querySelector("#nm");
      inp.oninput = () => name = inp.value;
      const reg = app().querySelector("[data-reg]");
      if (reg) reg.onclick = async () => {
        name = inp.value.trim();
        if (name.length < 2 || name.toLowerCase() === "o'yinchi") { toast("Haqiqiy ismingizni yozing (kamida 2 harf)"); return inp.focus(); }
        try {
          const p = await api("register", { name });
          if (p.error === "bad_name") { toast("Bu ism to'g'ri emas — harflar bilan yozing"); return inp.focus(); }
          setProfile(p);
          if (p.has_phone) return enter();
          await api("askphone");
          asked = true; this.render(); haptic("ok");
          startPoll();
        } catch (e) { toast(e.message); }
      };
      const chat = app().querySelector("[data-chat]");
      if (chat) chat.onclick = async () => {
        const bot = await botUsername();
        if (bot && tg?.openTelegramLink) tg.openTelegramLink(`https://t.me/${bot}`);
        else tg?.close?.();
      };
    },
    leave() { clearInterval(poll); },
  };
  function startPoll() {
    clearInterval(poll);
    poll = setInterval(async () => {
      try {
        const p = await read("g_profile", { p_id: me().id });
        if (p?.has_phone) { clearInterval(poll); setProfile(p); haptic("ok"); enter(); }
      } catch (e) {}
    }, 2000);
  }
}

let promoShown = false;
function showPromo() {
  if (promoShown) return; promoShown = true; // har kirganda faqat bir marta
  const el = document.createElement("div");
  el.id = "promo"; el.className = "promo";
  el.innerHTML = `<span class="pi">💌</span><span class="pt"><b>O'yinni tarqatishda o'z hissangizni qo'shing</b><small>Do'stlaringizga taklif yuboring — birga o'ynash qiziqroq</small></span><button class="pgo" data-go>Taklif</button><button class="px" aria-label="Yopish">✕</button>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("on"));
  const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 400); };
  const t = setTimeout(close, 9000);
  el.querySelector(".px").onclick = e => { e.stopPropagation(); clearTimeout(t); close(); };
  el.querySelector(".pgo").onclick = e => { e.stopPropagation(); clearTimeout(t); close(); shareApp(); };
  haptic("light");
}
function enter() {
  show(menu, false);
  startPresence();
  const room = startParam();
  if (room) joinRoom(room);
}
nav.askName = () => show(registerScreen(), false);

// ---------- onlayn holat va takliflar ----------
const GNAME = { shashka: "Shashka", soz: "Topqir", gugurt: "Gugurt", kim: "Kim topadi?", shch: "SH-chyot", chess: "Shaxmat", arch: "Kamonchi", ww4: "World War 4", mol: "Molekula", bambuk: "Bambuk", xo: "X | O", lab: "Labirint" };
const GICON = { shashka: "⚫", soz: "🔤", gugurt: "🔥", kim: "🔢", shch: "🧮", chess: "♞", arch: "🏹", ww4: "⚔️", mol: "⬡", bambuk: "🐼", xo: "❌", lab: "🌀" };
let presence = null, lastTab = "";
const seenInv = new Set();
function startPresence() {
  if (presence) return;
  const ping = async () => {
    if (document.hidden) return;
    try {
      const t = currentTab(), tab = t && t !== lastTab ? t : undefined; // statistika: bo'lim almashganda bir marta
      const r = await api("ping", { act: currentAct(), rl: roomSeen() || 0, tab });
      if (tab) lastTab = tab;
      applyPing(r);
      (r.declined || []).forEach(n => toast(`${n} taklifni rad etdi`));
      if (r.busy || isBusy()) return; // o'yin paytida takliflar xalaqit bermaydi
      const inv = (r.invites || []).find(i => !seenInv.has(i.id));
      if (inv) { seenInv.add(inv.id); invitePopup(inv); }
    } catch (e) {}
  };
  ping();
  presence = setInterval(ping, 6000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ping(); });
}
function invitePopup(inv) {
  document.getElementById("invpop")?.remove();
  const el = document.createElement("div");
  el.id = "invpop"; el.className = "invpop";
  el.innerHTML = `<div class="card"><div class="invic">${GICON[inv.game] || "🎮"}</div>
    <p><b>${esc(inv.from_name)}</b> sizni <b>${({ ...GNAME, retro: "Retro bellashuv", tank: "Tank jangi", rally: "Poyga", diamond: "Diamond Rush", bounce2: "Koptok poygasi" })[inv.game] || "o'yin"}</b>ga chaqirmoqda!</p>
    <div class="row"><button class="btn green" data-a="1">✅ Qabul qilish</button><button class="btn alt" data-a="0">Rad etish</button></div>
    ${inv.from_h ? `<button class="linkbtn" data-blk>🚫 Bloklash</button>` : ""}</div>`;
  document.body.appendChild(el);
  haptic("ok");
  const close = () => el.remove();
  const t = setTimeout(close, 60000);
  const blk = el.querySelector("[data-blk]");
  if (blk) blk.onclick = async () => {
    if (!confirm(`${inv.from_name} bloklansinmi? U sizni o'yinga chaqira, yoza va do'stlik so'rovi yubora olmaydi.`)) return;
    clearTimeout(t); close();
    try { await api("block", { h: inv.from_h }); await api("answer", { invite: inv.id, accept: false }).catch(() => {}); haptic("ok"); toast("Bloklandi 🚫"); } catch (e) { toast(e.message); }
  };
  el.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
    clearTimeout(t); close();
    const accept = b.dataset.a === "1";
    try {
      const r = await api("answer", { invite: inv.id, accept });
      if (accept) { if (r.room) joinRoom(r.room); else toast("Bu taklif eskirgan — do'stingiz boshqa o'yinga o'tgan"); }
    } catch (e) { toast(e.message); }
  });
}

// do'stlik belgisi: do'st yoki do'st emas
const fchip = p => p.fs === "friend" ? `<em class="fchip on">🤝 do'st</em>` : `<em class="fchip">do'st emas</em>`;
nav.online = () => show(onlineScreen());
nav.pick = (h, name) => pickGame(h, name);
function onlineScreen() {
  let list = null, timer = null;
  return {
    render() { draw(); load(); timer = setInterval(load, 6000); },
    leave() { clearInterval(timer); },
  };
  async function load() { try { list = await api("online"); } catch (e) { list = list || []; } if (document.querySelector(".onl")) draw(); }
  function draw() {
    app().innerHTML = header("🟢 Onlayn o'yinchilar") + `
      <p class="small muted" style="margin:0 4px 12px">Hozir ilovada turganlar. Istalgan o'yinchini o'yinga chaqirishingiz mumkin. <b>🤝 do'st</b> belgisi — sizning do'stingiz. Yozishish (chat) esa faqat do'stlar o'rtasida: <b>➕</b> bilan do'stlik so'rovi yuboring.</p>
      <div class="onl">${list === null ? `<p class="muted">Yuklanmoqda…</p>` : list.length ? list.map(p => `
        <div class="onrow">${avatar(p, "sm")}
          <span class="nm">${esc(p.name)}<small>${fchip(p)}${level(p.rating).icon} ${p.rating} ball</small></span>
          ${p.busy ? `<span class="busy">o'yinda</span>` : `<button class="pill" data-h="${esc(p.h)}" data-n="${esc(p.name)}">🎮 Taklif</button>`}
          ${p.fs === "friend" ? ""
            : p.fs === "sent" ? `<span class="busy">yuborildi</span>`
            : `<button class="pill ghost" data-fr="${esc(p.h)}" aria-label="${p.fs === "got" ? "Do'stlikni qabul qilish" : "Do'stlik so'rovi yuborish"}">${p.fs === "got" ? "✅ Qabul" : "➕"}</button>`}</div>`).join("")
        : `<div class="card center"><p style="margin:0">Hozir hech kim onlayn emas 😴</p><p class="small muted">Do'stlaringizni chaqiring — havola yuboring.</p>
           <button class="btn" data-share>📨 Do'stni chaqirish</button></div>`}</div>`;
    bindBack();
    app().querySelectorAll("[data-h]").forEach(b => b.onclick = () => pickGame(b.dataset.h, b.dataset.n));
    app().querySelectorAll("[data-fr]").forEach(b => b.onclick = async () => { await addFriend(b.dataset.fr); load(); });
    const sh = app().querySelector("[data-share]"); if (sh) sh.onclick = shareApp;
  }
}
// tanlangan o'yin uchun do'stga taklif: xona ochiladi, taklif yuboriladi (o'yin qayta so'ralmaydi)
async function startInvite(h, name, game, sub, party) {
  if (party) { // jonli xonaga (Tank, Poyga, Koptok, Diamond Rush) taklif — xona allaqachon ochiq
    try { const r = await api("invite", { h, game, room: party }); if (r.ok) { haptic("ok"); toast(`✅ ${name} ga taklif yuborildi`); return back(); }
      toast(r.error === "offline" ? `${name} hozir onlayn emas` : r.error === "busy" ? `${name} hozir boshqa o'yinda` : r.error === "wait" ? "Biroz kuting, keyin yana chaqiring" : "Taklif yuborilmadi"); } catch (e) { toast(e.message); }
    return;
  }
  const timed = game === "soz" || game === "gugurt" || game === "mol", secs = timed ? gameSeconds(game) : 0;
  try {
    const room = await ({ shashka: newShashka, soz: newSoz, gugurt: newGug, kim: newKim, shch: newShch, chess: newChess, arch: newArch, mol: newMol, bambuk: newBam, xo: newXo, lab: newLab,
      retro: async n => (await import("./retro.js")).createRetroPrivate(sub || "snake", n) })[game](name);
    const r = await api("invite", { h, game, room: room.id, seconds: secs });
    if (r.ok) { haptic("ok"); return; }
    toast(r.error === "offline" ? `${name} hozir onlayn emas` : r.error === "busy" ? `${name} hozir boshqa o'yinda — keyinroq chaqiring` : r.error === "blocked_by_me" ? `${name} bloklangan — avval «Do'stlar» bo'limidan blokdan chiqaring`
      : r.error === "wait" ? "Biroz kuting, keyin yana chaqiring" : "Taklif yuborilmadi");
    back(); // kutish xonasini yopamiz
  } catch (e) { toast(e.message); }
}
nav.inviteGame = startInvite;
function pickGame(h, name) {
  document.getElementById("ov2")?.remove();
  const el = document.createElement("div");
  el.id = "ov2"; el.className = "overlay";
  let secs = gameSeconds("soz");
  const draw = () => {
    el.innerHTML = `<div class="card stack center"><h2 style="margin:0">${esc(name)} bilan</h2><p class="muted" style="margin:0">Qaysi o'yin?</p>
      ${Object.keys(GNAME).filter(g => g !== "ww4").map(g => `<button class="btn alt" data-g="${g}">${GICON[g]} ${GNAME[g]}</button>`).join("")}
      <p class="small muted" style="margin:4px 0 0">Topqir, Molekula va Gugurt vaqti:</p>
      <div class="seg tpick">${TIMES.map(t => `<button data-t="${t}" aria-pressed="${secs === t}">${t / 60} daq</button>`).join("")}</div>
      <button class="btn alt" data-x style="opacity:.7">Bekor qilish</button></div>`;
    el.querySelectorAll("[data-t]").forEach(b => b.onclick = e => { e.stopPropagation(); secs = +b.dataset.t; draw(); });
    el.querySelectorAll("[data-g]").forEach(b => b.onclick = () => go(b.dataset.g));
    el.querySelector("[data-x]").onclick = () => el.remove();
  };
  el.onclick = e => { if (e.target === el) el.remove(); };
  async function go(game) {
    el.remove();
    if (game === "soz" || game === "gugurt" || game === "mol") setGameSeconds(game, secs);
    startInvite(h, name, game);
  }
  draw();
  document.body.appendChild(el);
}
async function shareApp() {
  const bot = await botUsername(), link = bot ? `https://t.me/${bot}` : location.origin;
  const text = "G'altak'da bellashamizmi? Shashka, Topqir, Gugurt va yana ko'p o'yinlar — 1 vs 1 🎮";
  if (tg?.openTelegramLink) tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
  else if (navigator.share) navigator.share({ text: text + "\n" + link }).catch(() => {});
}

// ---------- reyting ----------
const TABS = [["all", "Umumiy"], ["shashka", "Shashka"], ["soz", "Topqir"], ["mol", "Molekula"], ["gugurt", "Gugurt"], ["xo", "X | O"]];
function leaderboard(game = "all") {
  let list = null;
  return {
    async render() {
      draw();
      try { list = await read("g_leaderboard", { p_game: game }); await refreshProfile(); } catch (e) { list = []; }
      draw();
    },
  };
  function draw() {
    const st = profile?.stats?.[game];
    app().innerHTML = header("🏆 Reyting") + scoreCard() + `
      <div class="seg tabs4" style="margin:14px 0">${TABS.map(([k, l]) => `<button data-g="${k}" aria-pressed="${k === game}">${l}</button>`).join("")}</div>
      ${st ? `<p class="small muted" style="margin:0 4px 10px">Siz${game === "all" ? "" : " bu o'yinda"}: ${st.wins} g'alaba · ${st.losses} mag'lubiyat · ${st.draws} durang${game === "all" ? ` · ${st.rank}-o'rin` : ""}</p>` : ""}
      <div class="lb">${list === null ? `<p class="muted">Yuklanmoqda…</p>` : list.length ? list.map((p, i) => lbRow(p, i)).join("")
        : `<p class="muted">Hali hech kim o'ynamagan. Birinchi bo'ling!</p>`}</div>`;
    bindBack();
    app().querySelectorAll("[data-g]").forEach(b => b.onclick = () => show(leaderboard(b.dataset.g), false));
    app().querySelectorAll("[data-fr]").forEach(b => b.onclick = () => addFriend(b.dataset.fr));
  }
}
const lbRow = (p, i) => `<div class="lbrow ${p.h === me().h ? "me" : ""}"><span class="pos">${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>
  ${avatar(p, "xs")}<span class="nm">${esc(p.name)}<small>${level(p.rating).icon} ${level(p.rating).name}</small></span><b>${p.rating}</b>
  ${p.h === me().h ? "" : `<button class="pill sm" data-fr="${esc(p.h)}" aria-label="Do'st qo'shish">➕</button>`}</div>`;
nav.leaderboard = leaderboard;

// ---------- menyu ----------
const menu = {
  tab: "home",
  async render() {
    let top = null, online = null, onlineAll = null;
    const onbarHtml = () => `<span class="dot"></span><span><b>${onlineAll === null ? "Onlayn o'yinchilar" : onlineAll.length ? `${onlineAll.length} ta o'yinchi onlayn` : "Hozir hech kim onlayn emas"}</b>
          <small>${onlineAll?.length ? onlineAll.slice(0, 3).map(p => esc(p.name)).join(", ") + (onlineAll.length > 3 ? "…" : "") + " · chaqiring" : "Sherik topib, o'yinga chaqiring"}</small></span><i>→</i>`;
    const draw = () => {
      app().innerHTML = `
        <section class="mini">
          ${avatar({ avatar: profile?.avatar, name: me().name })}
          <div class="mi"><b>${esc(me().name)} <em class="edit">✎</em></b><span>${level().icon} ${level().name}</span>
            <div class="mbar"><i style="width:${Math.min(100, (profile?.stats?.all?.rating ?? 0) / MAX_SCORE * 100)}%"></i></div></div>
          <div class="mscore"><b>${profile?.stats?.all?.rating ?? 0}</b><small>/${MAX_SCORE}</small></div>
          <button class="themebtn" data-theme aria-label="Kunduz / tun rejimi">${document.documentElement.dataset.scheme === "dark" ? "☀️" : "🌙"}</button>
        </section>
        <div class="qrow">
          <button class="qbtn" data-lb><span>🏆</span><b>Reyting</b><i>${profile?.stats?.all?.rank && profile.stats.all.wins + profile.stats.all.losses + profile.stats.all.draws > 0 ? profile.stats.all.rank + "-o'rin" : top?.length ? "top " + Math.min(top.length, 30) : ""}</i></button>
          <button class="qbtn" data-friends><span>👥</span><b>Do'stlar</b><i></i></button>
        </div>
        <button class="onbar" data-online>${onbarHtml()}</button>
        <h2 class="sect">O'yinlar · 1 vs 1 yoki yolg'iz</h2>
        <div class="cats" role="tablist">
          ${[["all","🎮 Hammasi"],["strategy","♟ Strategiya"],["word","🔤 So'z"],["logic","🧩 Mantiq"],["math","🧮 Hisob"],["skill","🎯 Aniqlik"]].map(([k,t]) => `<button class="cat${(window.__cat||"all")===k?" on":""}" data-catb="${k}">${t}</button>`).join("")}
        </div>
        <div class="games">
          <button class="game g-shashka" data-go="shashka" data-cat="strategy">
            <span class="tag">Strategiya</span>
            <h2>Shashka</h2><p>Tasodifiy raqib, do'st yoki kompyuter bilan</p>
            <span class="art" aria-hidden="true">⚫</span>
          </button>
          <button class="game g-chess" data-go="chess" data-cat="strategy">
            <span class="tag">Strategiya</span>
            <h2>Shaxmat</h2><p>Klassik shaxmat: do'st, tasodifiy raqib yoki kompyuter</p>
            <span class="art" aria-hidden="true">♞</span>
          </button>
          <button class="game g-arch" data-go="arch" data-cat="skill">
            <span class="tag">Aniqlik · 1 vs 1</span>
            <h2>Kamonchi</h2><p>Burchak va kuchni topib, raqibning 5 jonini oling</p>
            <span class="art" aria-hidden="true">🏹</span>
          </button>
          <button class="game g-shch" data-go="xo" data-cat="logic">
            <span class="tag">Yangi · mantiq · 3×3, 4×4, 5×5</span>
            <h2>X | O</h2><p>Krestik-nolik: 1, 3 yoki 5 raund, kompyuter yoki do'st bilan</p>
            <span class="art" aria-hidden="true">❌</span>
          </button>
          <button class="game g-lab" data-go="lab" data-cat="logic">
            <span class="tag">Yangi · 3D · 1 vs 1</span>
            <h2>Labirint</h2><p>Katta 3D labirintdan yo'l topib, raqibdan oldin chiqing</p>
            <span class="art" aria-hidden="true">🌀</span>
          </button>
          <button class="game g-bam" data-go="bambuk" data-cat="skill">
            <span class="tag">Yangi · aniqlik · yolg'iz</span>
            <h2>Bambuk</h2><p>Chap yoki o'ngni bosib bambukni kesing — qoziqqa urilmang!</p>
            <span class="art" aria-hidden="true">🎋</span>
          </button>
          <button class="game g-soz" data-go="soz" data-cat="word">
            <span class="tag">So'z · 1–3 daqiqa</span>
            <h2>Topqir</h2><p>Harflardan o'zbekcha so'zlarni raqibdan tezroq toping</p>
            <span class="art" aria-hidden="true">🔤</span>
          </button>
          <button class="game g-mol" data-go="mol" data-cat="word">
            <span class="tag">Yangi · so'z · 1–3 daqiqa</span>
            <h2>Molekula</h2><p>Atrofdagi 6 ta va o'rtadagi harfdan so'z yasang — kim ko'p topsa, yutadi</p>
            <span class="art" aria-hidden="true">⬡</span>
          </button>
          <button class="game g-kim" data-go="kim" data-cat="logic">
            <span class="tag">Mantiq · 1 vs 1</span>
            <h2>Kim topadi?</h2><p>Raqibning 5 xonali yashirin sonini birinchi bo'lib toping</p>
            <span class="art" aria-hidden="true">🔢</span>
          </button>
          <button class="game g-shch" data-go="shch" data-cat="math">
            <span class="tag">Hisob · 3–5 daqiqa</span>
            <h2>SH-chyot</h2><p>Kataklardagi sonlarni qo'shib, maqsad sonlarni toping</p>
            <span class="art" aria-hidden="true">🧮</span>
          </button>
          <button class="game g-gug" data-go="gugurt" data-cat="logic">
            <span class="tag">Mantiq · 1–3 daqiqa</span>
            <h2>Gugurt</h2><p>Bitta cho'pni ko'chirib, tenglamani to'g'rilang</p>
            <span class="art" aria-hidden="true">🔥</span>
          </button>
        </div>
        <button class="invite" data-invite><span>📨</span><span><b>Do'stlarni chaqiring</b><small>Birga o'ynash qiziqroq — havolani yuboring</small></span><i>→</i></button>
        <footer class="foot">G'altak · o'ynang, yuting, chempion bo'ling 👑</footer>`;
      app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => {
        const g = b.dataset.go;
        if (g === "shashka") show(shashkaMenu());
        if (g === "soz") show(sozMenu());
        if (g === "gugurt") show(gugurtMenu());
        if (g === "mol") show(molMenu());
        if (g === "kim") show(kimMenu());
        if (g === "shch") show(shchMenu());
        else if (g === "bambuk") show(bambukMenu());
        else if (g === "lab") show(labMenu());
        if (g === "xo") show(xoMenu());
        if (g === "chess") show(chessMenu());
        if (g === "arch") show(archMenu());
      });
      const applyCat = () => {
        const c = window.__cat || "all";
        app().querySelectorAll(".game[data-cat]").forEach(g => g.style.display = c === "all" || g.dataset.cat === c ? "" : "none");
        app().querySelectorAll("[data-catb]").forEach(b => b.classList.toggle("on", b.dataset.catb === c));
      };
      app().querySelectorAll("[data-catb]").forEach(b => b.onclick = () => { window.__cat = b.dataset.catb; applyCat(); });
      applyCat();
      app().querySelector("[data-theme]")?.addEventListener("click", (e) => { e.stopPropagation(); toggleTheme(); e.currentTarget.textContent = document.documentElement.dataset.scheme === "dark" ? "☀️" : "🌙"; });
      app().querySelectorAll("[data-lb]").forEach(b => b.onclick = () => show(leaderboard()));
      app().querySelector("[data-invite]").onclick = shareApp;
      app().querySelector("[data-friends]").onclick = () => goTab("friends");
      app().querySelector("[data-online]").onclick = () => nav.online();
      app().querySelector(".mini").onclick = () => goTab("profile");
      paintBadge();
    };
    draw();
    const [a, b, c] = await Promise.allSettled([read("g_leaderboard", { p_game: "all" }), api("friends"), api("online"), refreshProfile()]);
    onlineAll = c.status === "fulfilled" && Array.isArray(c.value) ? c.value : [];
    top = a.status === "fulfilled" && Array.isArray(a.value) ? a.value : [];
    online = b.status === "fulfilled" && Array.isArray(b.value?.friends) ? b.value.friends : [];
    social.friendsOnline = online.filter(f => f.online).length;
    if (document.querySelector(".qrow")) draw();
    // bosh sahifada turganda onlayn tugmasi yangilanib turadi
    clearInterval(this._t);
    this._t = setInterval(async () => {
      const bar = document.querySelector(".onbar[data-online]");
      if (!bar || document.hidden) return;
      try { onlineAll = await api("online"); bar.innerHTML = onbarHtml(); } catch (e) {}
    }, 8000);
  },
  leave() { clearInterval(this._t); },
};

function outside() {
  app().innerHTML = `<section class="welcome"><img src="img/logo.png" alt="" class="wlogo"><h1>G'altak <span>o'yinlari</span></h1>
    <p class="muted">O'yinlar Telegram ichida ishlaydi. Botni oching va «O'ynash» tugmasini bosing.</p></section>`;
}

async function boot() {
  if (!inTelegram()) return outside();
  app().innerHTML = `<section class="welcome"><img src="img/logo.png" alt="" class="wlogo"><p class="muted">Yuklanmoqda…</p></section>`;
  try {
    const p = await api("me");
    setProfile(p);
    if (!p.has_phone || p.needs_name) return show(registerScreen(), false);
    enter();
  } catch (e) {
    app().innerHTML = `<section class="welcome"><img src="img/logo.png" alt="" class="wlogo"><p class="muted">${esc(e.message)}. Qayta oching.</p></section>`;
  }
}
boot();

nav.homeScreen = menu;
