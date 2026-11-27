// Yangilanish xabari: /api/broadcast?key=WEBHOOK_SECRET — har versiya uchun faqat bir marta yuboriladi.
import { rpc, noteReach } from "./_lib.js";
import { APP_VERSION, NEWS, NEWS_IMG } from "../js/version.js";

// xabar: rasm bo'lsa sendPhoto (izoh bilan), bo'lmasa oddiy matn
function send(host, chat_id) {
  const markup = { inline_keyboard: [[{ text: "▶️ O'ynash", web_app: { url: `https://${host}/` } }]] };
  const body = NEWS_IMG ? { chat_id, photo: `https://${host}${NEWS_IMG}`, caption: NEWS, reply_markup: markup } : { chat_id, text: NEWS, reply_markup: markup };
  return fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${NEWS_IMG ? "sendPhoto" : "sendMessage"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export default async function handler(req, res) {
  const key = new URL(req.url, "http://x").searchParams.get("key");
  if (!process.env.WEBHOOK_SECRET || key !== process.env.WEBHOOK_SECRET) return res.status(403).json({ error: "forbidden" });
  const q = new URL(req.url, "http://x").searchParams;
  // ?rest=<ISO vaqt>: shu vaqtdan oldin xabar olmaganlarga (blok qilmaganlarga) davom ettirib yuborish, 120 tadan
  if (q.get("test")) { // sinov: faqat adminlarga, versiya belgilanmaydi
    const ids = (process.env.IQ_ADMINS || "").split(",").map(x => x.trim()).filter(Boolean); const out = [];
    for (const id of ids) { const j = await (await send(req.headers.host, id)).json(); out.push(j.ok ? "ok" : j.description); }
    return res.status(200).json({ test: true, out });
  }
  if (q.get("rest")) return res.status(200).json(await broadcastRest(req.headers.host, q.get("rest"), 120));
  res.status(200).json(await broadcast(req.headers.host));
}

export async function broadcastRest(host, before, limit) {
  const claim = await rpc("g_broadcast_rest", { p_before: before, p_limit: limit });
  const ids = claim.ids || [];
  let sent = 0, failed = 0;
  for (let i = 0; i < ids.length; i += 6) {
    await Promise.all(ids.slice(i, i + 6).map(async chat_id => {
      try {
        const r = await send(host, chat_id);
        const j = await r.json(); await noteReach(chat_id, j);
        j.ok ? sent++ : failed++;
      } catch (e) { failed++; }
    }));
    await new Promise(r => setTimeout(r, 250));
  }
  return { ok: true, picked: ids.length, sent, failed };
}

export async function broadcast(host) {
  const claim = await rpc("g_broadcast_claim", { p_ver: APP_VERSION });
  if (claim?.error) return { ok: false, reason: "Bu versiya uchun xabar allaqachon yuborilgan", version: APP_VERSION };
  const url = `https://${host}/`;
  let sent = 0, failed = 0;
  for (const chat_id of claim.ids || []) {
    try {
      const r = await send(host, chat_id);
      const j = await r.json(); await noteReach(chat_id, j);
      j.ok ? sent++ : failed++;
    } catch (e) { failed++; }
    await new Promise(r => setTimeout(r, 40)); // Telegram cheklovi: sekundiga ~25 ta
  }
  return { ok: true, version: APP_VERSION, sent, failed };
}
