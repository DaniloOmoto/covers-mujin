// GET /api/settings                    -> { marathon: { skip: [{ n, note }], lastEp }, agenda }   (public)
// GET /api/settings?live=1             -> { live: true | false | null }   is tohr streaming on Twitch right now (cached 60 s)
// PUT /api/settings  { marathon }      -> saves the marathon guide settings                      (password)
// PUT /api/settings  { agenda }        -> saves the live calendar (week, links, contents)        (password)
// PUT /api/settings  { palette: { ep, data } } -> fills one episode of the IU's Palette tab (Color Switch songs, video) (password)
// PUT /api/settings  { special: { event } | { del: id } } -> adds/edits/removes a special event shown above the agenda (password)
// PUT /api/settings  { upload: { data: "data:image/jpeg;base64,…" } } -> { url } an uploaded cover for a special event (password)
// GET /api/settings?favs=1             -> { favs: [episode ids] }  the editors' favorite episodes  (password)
// PUT /api/settings  { favs: { add, remove } } -> changes them, returns { favs }                   (password)
import { redis, send, checkAuth, readBody, requireDb, SETTINGS_KEY, cleanMarathon, cleanAgenda } from "./_lib.js";
import { logChange, describeAgenda, describeMarathon, withUndo, fieldOp } from "./_log.js";
import { captureError } from "./_sentry.js";
import { put as blobPut } from "@vercel/blob";

// favorite episodes of the editor mode: kept out of the browser so they follow the password to any device.
// Changes come as add/remove lists (not the whole list), so two devices saving at once don't undo each other.
const FAV_ID = /^[\w-]{1,80}$/, FAV_MAX = 2000;
export function applyFavs(cur, change) {
  const set = new Set((Array.isArray(cur) ? cur : []).filter((x) => typeof x === "string" && FAV_ID.test(x)));
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && FAV_ID.test(x)).slice(0, FAV_MAX) : []);
  for (const id of list(change && change.add)) set.add(id);
  for (const id of list(change && change.remove)) set.delete(id);
  return [...set].slice(-FAV_MAX);
}
// IU's Palette (lilac-mode tab): what editors filled in for each episode, { "21": { iu, guest, duet, yt } }
const PAL_EP = /^(\d{1,3}|sp\d{1,2})$/, YT = /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{6,}/;
export function cleanPalette(all) {
  const out = {};
  for (const [k, v] of Object.entries(all && typeof all === "object" ? all : {})) {
    if (!PAL_EP.test(k) || !v || typeof v !== "object") continue;
    const t = (x) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, 150);
    // iu: the IU song performed (by the guest, or as a duet); guest: the guest's song (by IU, or as a duet)
    const e = { iu: t(v.iu), iuDuet: !!v.iuDuet && !!t(v.iu), guest: t(v.guest), guestDuet: !!v.guestDuet && !!t(v.guest), yt: YT.test(String(v.yt || "")) ? String(v.yt).trim().slice(0, 200) : "",
      // a new episode added on the site (not in the built-in list): who, when, its title, and a name to find a photo
      name: t(v.name).slice(0, 80), date: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(v.date || "")) ? String(v.date) : "", title: t(v.title), art: t(v.art).slice(0, 80) };
    for (const f of Object.keys(e)) if (!e[f]) delete e[f];
    if (Object.keys(e).length) out[k] = e;
  }
  return out;
}
// Special events ("Programação especial"): banners above the agenda's week (MAMA, a game launch…)
// an uploaded cover kept inline when the Blob store can't take it (made small by the browser first)
const SP_IMG_DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{100,900000}$/;
export const SP_TYPES = ["award", "game", "show", "marathon", "birthday", "community", "other"];
const SP_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, SP_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const spLink = (u) => { u = String(u || "").trim(); return /^#[\w\-/%.]{1,120}$/.test(u) || /^https:\/\/[^\s<>"']{3,300}$/.test(u) ? u : ""; };
export function cleanSpecial(e) {
  if (!e || typeof e !== "object" || !/^sp-[a-z0-9]{3,20}$/.test(String(e.id || ""))) return null;
  const t = (x, n) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
  const title = t(e.title, 90), date = String(e.date || "");
  if (!title || !SP_DATE.test(date)) return null;
  const out = { id: String(e.id), type: SP_TYPES.includes(e.type) ? e.type : "other", title, date,
    desc: t(e.desc, 220), start: SP_TIME.test(String(e.start || "")) ? e.start : "", end: SP_TIME.test(String(e.end || "")) ? e.end : "",
    // several days: the last day (after the first, up to 60 days later); the times are those of each day
    endDate: SP_DATE.test(String(e.endDate || "")) && e.endDate > date && Date.parse(e.endDate) - Date.parse(date) <= 60 * 864e5 ? String(e.endDate) : "",
    where: t(e.where, 40), chip: t(e.chip, 16), color: /^#[0-9a-f]{6}$/i.test(String(e.color || "")) ? String(e.color).toLowerCase() : "",
    img: /^https:\/\/[^\s<>"']{3,400}$/.test(String(e.img || "")) || SP_IMG_DATA.test(String(e.img || "")) ? String(e.img) : "",
    showFrom: Math.max(0, Math.min(60, Math.round(Number(e.showFrom ?? 7)) || 0)),
    export: e.export !== false, bar: !!e.bar, theme: !!e.theme,
    buttons: (Array.isArray(e.buttons) ? e.buttons : []).map((b) => ({ label: t(b && b.label, 30), url: spLink(b && b.url) })).filter((b) => b.label && b.url).slice(0, 3) };
  for (const k of ["desc", "start", "end", "endDate", "where", "chip", "color", "img"]) if (!out[k]) delete out[k];
  if (!out.buttons.length) delete out.buttons;
  return out;
}
// how the banners show: stacked, or a carousel that turns by itself every `secs` seconds
export const cleanSpLayout = (v) => ({ mode: v && v.mode === "carousel" ? "carousel" : "stack", secs: Math.max(4, Math.min(30, Math.round(Number(v && v.secs)) || 8)) });
export const cleanSpecials = (list) => (Array.isArray(list) ? list.map(cleanSpecial).filter(Boolean).slice(0, 30) : []);
const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };

// Live or not, without an API key: Twitch's own preview image exists only while the channel is live
// (offline it redirects to a placeholder). DecAPI's uptime text is the backup.
const CHANNEL = "tohr", LIVE_KEY = "mujin:live:" + CHANNEL;
const LIVE_CACHE = { "Cache-Control": "public, max-age=30, s-maxage=60" };
export async function twitchLive(fetchImpl = fetch) {
  try {
    const r = await fetchImpl(`https://static-cdn.jtvnw.net/previews-ttv/live_user_${CHANNEL}-80x45.jpg`, { redirect: "manual", signal: AbortSignal.timeout(3000) });
    if (r.status === 200) return true;
    if (r.status >= 300 && r.status < 400) return false;
  } catch (e) { /* try the backup */ }
  try {
    const r = await fetchImpl(`https://decapi.me/twitch/uptime/${CHANNEL}`, { signal: AbortSignal.timeout(3000) });
    if (r.ok) { const t = (await r.text()).toLowerCase(); if (/offline/.test(t)) return false; if (/\d/.test(t)) return true; }
  } catch (e) { /* unknown */ }
  return null;
}

export default async function handler(req, res) {
  const db = redis();
  try {
    if (req.method === "GET" && (req.query ? req.query.live : new URL(req.url, "http://x").searchParams.get("live"))) {
      const hit = await db.get(LIVE_KEY).catch(() => null);
      if (hit != null) return send(res, 200, { live: parse(hit).live }, LIVE_CACHE);
      const live = await twitchLive();
      if (live !== null) await db.set(LIVE_KEY, JSON.stringify({ live }), { ex: 60 }).catch(() => {});
      return send(res, 200, { live }, live === null ? { "Cache-Control": "no-store" } : LIVE_CACHE);
    }
    if (req.method === "GET" && (req.query ? req.query.favs : new URL(req.url, "http://x").searchParams.get("favs"))) {
      if (!checkAuth(req, res)) return;
      return send(res, 200, { favs: applyFavs(parse(await db.hget(SETTINGS_KEY, "favs")), null) }, { "Cache-Control": "no-store" });
    }
    if (req.method === "GET") {
      const all = (await db.hgetall(SETTINGS_KEY)) || {};
      return send(res, 200, { marathon: cleanMarathon(parse(all.marathon)) || { skip: [] }, agenda: cleanAgenda(parse(all.agenda)), palette: cleanPalette(parse(all.palette)), specials: cleanSpecials(parse(all.specials)), spLayout: cleanSpLayout(parse(all.splayout)) }, { "Cache-Control": "no-store" });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (req.method === "PUT") {
      const body = (await readBody(req)) || {};
      if (body.favs !== undefined) { // not in "Modificações": a star is not an edit of the site
        const favs = applyFavs(parse(await db.hget(SETTINGS_KEY, "favs")), body.favs);
        await db.hset(SETTINGS_KEY, { favs: JSON.stringify(favs) });
        return send(res, 200, { favs });
      }
      if (body.upload !== undefined) { // a cover for a special event: to Vercel Blob (public), or kept inline
        const data = String((body.upload && body.upload.data) || "");
        if (!SP_IMG_DATA.test(data)) return send(res, 400, { error: "Imagem inválida ou grande demais (até cerca de 650 KB depois de reduzida)." });
        if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) {
          try {
            const [, type, b64] = data.match(/^data:image\/(\w+);base64,(.*)$/);
            const r = await blobPut(`specials/cover.${type === "jpeg" ? "jpg" : type}`, Buffer.from(b64, "base64"), { access: "public", addRandomSuffix: true, contentType: "image/" + type });
            return send(res, 200, { url: r.url, stored: "blob" });
          } catch (e) { console.warn("blob upload", e && e.message); }
        }
        return send(res, 200, { url: data, stored: "inline" });
      }
      if (body.spLayout !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "splayout"), next = cleanSpLayout(body.spLayout);
        await db.hset(SETTINGS_KEY, { splayout: JSON.stringify(next) });
        await logChange(req, withUndo({ area: "agenda", action: "editado", title: "Programação especial: " + (next.mode === "carousel" ? `carrossel (troca a cada ${next.secs} s)` : "empilhados"), details: [] }, [fieldOp(SETTINGS_KEY, "splayout", raw, next)]));
        return send(res, 200, { spLayout: next });
      }
      if (body.special !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "specials"), cur = cleanSpecials(parse(raw));
        let next, title, action;
        if (body.special && body.special.del) {
          const gone = cur.find((x) => x.id === body.special.del); if (!gone) return send(res, 404, { error: "Esse evento não existe mais." });
          next = cur.filter((x) => x.id !== gone.id); title = gone.title; action = "excluído";
        } else {
          const ev = cleanSpecial(body.special && body.special.event);
          if (!ev) return send(res, 400, { error: "O evento precisa de um título e de uma data." });
          const had = cur.some((x) => x.id === ev.id);
          next = had ? cur.map((x) => (x.id === ev.id ? ev : x)) : cur.concat(ev); title = ev.title; action = had ? "editado" : "criado";
        }
        next.sort((a, b) => a.date.localeCompare(b.date));
        await db.hset(SETTINGS_KEY, { specials: JSON.stringify(next) });
        await logChange(req, withUndo({ area: "agenda", action, title: "Programação especial: " + title, details: [] }, [fieldOp(SETTINGS_KEY, "specials", raw, next)]));
        return send(res, 200, { specials: next });
      }
      if (body.palette !== undefined) {
        const ep = String((body.palette && body.palette.ep) || "");
        if (!PAL_EP.test(ep)) return send(res, 400, { error: "Episódio inválido." });
        const raw = await db.hget(SETTINGS_KEY, "palette"), cur = cleanPalette(parse(raw));
        const next = cleanPalette({ ...cur, [ep]: body.palette.data || {} });
        if (!next[ep]) delete next[ep];
        await db.hset(SETTINGS_KEY, { palette: JSON.stringify(next) });
        const b = cur[ep] || {}, a = next[ep] || {}, lbl = { name: "Convidado", date: "Data", title: "Título", iu: "Música da IU", iuDuet: "Música da IU em dueto", guest: "Música do convidado", guestDuet: "Música do convidado em dueto", yt: "Vídeo" };
        const d = Object.keys(lbl).filter((f) => (b[f] || "") !== (a[f] || "")).map((f) => `${lbl[f]}: ${b[f] === true ? "sim" : b[f] || "—"} → ${a[f] === true ? "sim" : a[f] || "—"}`);
        await logChange(req, withUndo({ area: "agenda", action: !cur[ep] && next[ep] && next[ep].name ? "criado" : cur[ep] && cur[ep].name && !next[ep] ? "excluído" : "editado", title: `IU's Palette · Ep. ${ep.replace(/^sp/, "Especial ")}`, details: d.length ? d : ["Salvo sem mudanças"] }, [fieldOp(SETTINGS_KEY, "palette", raw, next)]));
        return send(res, 200, { palette: next });
      }
      if (body.agenda !== undefined) {
        const ag = cleanAgenda(body.agenda);
        if (!ag) return send(res, 400, { error: "Agenda inválida." });
        const raw = await db.hget(SETTINGS_KEY, "agenda"), before = cleanAgenda(parse(raw));
        await db.hset(SETTINGS_KEY, { agenda: JSON.stringify(ag) });
        await logChange(req, withUndo(describeAgenda(before, ag), [fieldOp(SETTINGS_KEY, "agenda", raw, ag)]));
        return send(res, 200, { agenda: ag });
      }
      const m = cleanMarathon(body.marathon);
      if (!m) return send(res, 400, { error: "Configuração inválida." });
      const raw = await db.hget(SETTINGS_KEY, "marathon"), before = cleanMarathon(parse(raw));
      await db.hset(SETTINGS_KEY, { marathon: JSON.stringify(m) });
      await logChange(req, withUndo(describeMarathon(before, m), [fieldOp(SETTINGS_KEY, "marathon", raw, m)]));
      return send(res, 200, { marathon: m });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
