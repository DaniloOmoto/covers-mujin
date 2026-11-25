// GET /api/settings                    -> { marathon: { skip: [{ n, note }], lastEp }, agenda }   (public)
// GET /api/settings?live=1             -> { live: true | false | null }   is tohr streaming on Twitch right now (cached 60 s)
// PUT /api/settings  { marathon }      -> saves the marathon guide settings                      (password)
// PUT /api/settings  { agenda }        -> saves the live calendar (week, links, contents)        (password)
// PUT /api/settings  { palette: { ep, data } } -> fills one episode of the IU's Palette tab (Color Switch songs, video) (password)
// PUT /api/settings  { special: { event } | { del: id } } -> adds/edits/removes a special event shown above the agenda (password)
// PUT /api/settings  { upload: { data: "data:image/jpeg;base64,…" } } -> { url } an uploaded cover for a special event (password)
// GET /api/settings?archive=1          -> { weeks: [week, ...] } every week the agenda has shown, newest first (public)
// PUT /api/settings  { archive: { fromBackups: true } } -> adds the weeks found in the backups to the archive (password)
// PUT /api/settings  { agSched: { at: "YYYY-MM-DDTHH:MM", week } | null } -> schedules a week to be published (Brasília time) (password)
// PUT /api/settings  { artistAlias: { name, aliases: [...] } } -> other names of an artist, counted together (password)
// PUT /api/settings  { agLayout: { order, hidden } } -> the order of the Agenda's blocks, and which ones visitors don't see (password)
// PUT /api/settings  { ytPromo }      -> the "Vídeos novos nos canais" banner of the Agenda (channels, how many, pinned) (password)
// GET /api/settings?ably=1&cid=<player> -> an Ably token request for the Debut multiplayer rooms (public; 503 without the key)
// GET /api/settings?debut=1           -> { debutIdols } the Debut game's idols as the editors adjusted them (public)
// PUT /api/settings  { debutIdol: { key, s, p } | { key, reset: true } } -> adjusts one idol of the game (password)
// POST /api/settings?hit=1  { v, first } -> counts one page view (and one visitor on the first one of the day)  (public)
// GET  /api/settings?stats=1&days=30     -> { days: [{ date, views, visitors, votes, answers, v: { section: n } }] } (password)
// GET /api/settings?favs=1             -> { favs: [episode ids] }  the editors' favorite episodes  (password)
// PUT /api/settings  { debutBatch: [{ key, s, ... } | { key, reset: true }] } -> many idols at once (CSV import) (password)
// PUT /api/settings  { debutGroupOff: { group, off } } -> switches a whole group off (or back on) in the Idol Draft (password)
// PUT /api/settings  { gameOn: true | false } -> the Idol Draft open to every visitor (otherwise only in the UAENA mode) (password)
// PUT /api/settings  { favs: { add, remove } } -> changes them, returns { favs }                   (password)
import { readCache, STATS_PREFIX, STAT_VIEWS, statDay, statInc } from "./_lib.js";
import { redis, send, checkAuth, isEditor, readBody, requireDb, SETTINGS_KEY, cleanMarathon, cleanAgenda, cleanArtistAliases } from "./_lib.js";
import { logChange, describeAgenda, describeMarathon, withUndo, fieldOp } from "./_log.js";
import { captureError } from "./_sentry.js";
import { put as blobPut } from "@vercel/blob";
import { listBackups, readBackup } from "./_backup.js";
import { cleanPromo } from "./_ytpromo.js";
import { cleanDebutOff, cleanDebutIdols, applyDebutIdol, ablyTokenRequest, okPid, cleanAblyKey, ablyCheck } from "./_debut.js";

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
const IDOL_IMG_DATA = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]{100,280000}$/;
const SP_IMG_DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{100,900000}$/;
export const SP_TYPES = ["award", "game", "show", "marathon", "birthday", "community", "other"];
const SP_STAMP = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;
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
    // scheduled: hidden from visitors until this moment (Brasília time)
    pubAt: SP_STAMP.test(String(e.pubAt || "")) ? String(e.pubAt) : "",
    buttons: (Array.isArray(e.buttons) ? e.buttons : []).map((b) => ({ label: t(b && b.label, 30), url: spLink(b && b.url) })).filter((b) => b.label && b.url).slice(0, 3) };
  for (const k of ["desc", "start", "end", "endDate", "where", "chip", "color", "img", "pubAt"]) if (!out[k]) delete out[k];
  if (!out.buttons.length) delete out.buttons;
  return out;
}
// how the banners show: stacked, or a carousel that turns by itself every `secs` seconds
export const cleanSpLayout = (v) => ({ mode: v && v.mode === "carousel" ? "carousel" : "stack", secs: Math.max(4, Math.min(30, Math.round(Number(v && v.secs)) || 8)) });
export const cleanSpecials = (list) => (Array.isArray(list) ? list.map(cleanSpecial).filter(Boolean).slice(0, 30) : []);
// Brasília time now, as "YYYY-MM-DDTHH:MM" (the stamps editors type are Brasília time)
export function brNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
// Arquivo de agendas: every week the agenda showed, by its Monday (the last version saved of it)
export const ARCHIVE_KEY = "mujin:agarchive";
const ARCHIVE_MAX = 520; // ten years
async function archiveWeeks(db, weeks) {
  const add = {};
  for (const w of weeks) if (Array.isArray(w) && w.length === 7 && w[0] && w[0].date) add[w[0].date] = JSON.stringify(w);
  if (Object.keys(add).length) await db.hset(ARCHIVE_KEY, add);
}
// a week scheduled to be published: { at, week } (the week in the agenda's own format)
export function cleanSched(v) {
  if (!v || typeof v !== "object" || !SP_STAMP.test(String(v.at || ""))) return null;
  const ag = cleanAgenda({ week: v.week, links: [], contents: [] });
  return ag ? { at: String(v.at), week: ag.week } : null;
}
// its time came: the first request after it publishes it (once: only the request that removes it does)
async function publishDue(db, req, all) {
  const sched = cleanSched(parse(all.agsched));
  if (!sched || sched.at > brNow()) return all;
  if (!(await db.hdel(SETTINGS_KEY, "agsched"))) return { ...all, agsched: null };
  const raw = all.agenda, cur = cleanAgenda(parse(raw));
  const next = { week: sched.week, links: cur ? cur.links : [], contents: cur ? cur.contents : [] };
  await db.hset(SETTINGS_KEY, { agenda: JSON.stringify(next) });
  await archiveWeeks(db, [cur && cur.week, next.week]);
  const d = describeAgenda(cur, next);
  await logChange(req, withUndo({ ...d, title: "Agenda publicada no horário agendado", details: d.details }, [fieldOp(SETTINGS_KEY, "agenda", raw, next)]));
  return { ...all, agenda: JSON.stringify(next), agsched: null };
}
// the Agenda page in blocks: their order and the ones hidden from visitors (the week can't be hidden)
export const AG_BLOCKS = ["status", "links", "videos", "specials", "week", "reacts"];
export function cleanAgLayout(v) {
  const given = Array.isArray(v && v.order) ? v.order.filter((x, i, a) => AG_BLOCKS.includes(x) && a.indexOf(x) === i) : [];
  const order = given.concat(AG_BLOCKS.filter((x) => !given.includes(x)));
  const hidden = Array.isArray(v && v.hidden) ? [...new Set(v.hidden.filter((x) => AG_BLOCKS.includes(x) && x !== "week"))] : [];
  return { order, hidden };
}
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
    const qp = new URL(req.url, "http://x").searchParams;
    if (req.method === "POST" && (qp.get("hit") || (req.query && req.query.hit))) { // a page view, anonymous
      const body = (await readBody(req)) || {}, v = String(body.v || "");
      if (!STAT_VIEWS.includes(v)) return send(res, 204, {});
      await statInc(db, { views: 1, ["v:" + v]: 1, ...(body.first ? { visitors: 1 } : {}) });
      return send(res, 204, {});
    }
    if (req.method === "GET" && (qp.get("stats") || (req.query && req.query.stats))) {
      if (!checkAuth(req, res)) return;
      const n = Math.min(400, Math.max(1, Number(qp.get("days") || (req.query && req.query.days)) || 30)), days = [];
      for (let i = n - 1; i >= 0; i--) {
        const date = statDay(new Date(Date.now() - i * 864e5)), h = (await db.hgetall(STATS_PREFIX + date)) || {}, v = {};
        for (const [k, x] of Object.entries(h)) if (k.startsWith("v:")) v[k.slice(2)] = Number(x) || 0;
        days.push({ date, views: Number(h.views) || 0, visitors: Number(h.visitors) || 0, votes: Number(h.votes) || 0, answers: Number(h.answers) || 0, v });
      }
      return send(res, 200, { days }, { "Cache-Control": "no-store" });
    }
    if (req.method === "GET" && (req.query ? req.query.favs : new URL(req.url, "http://x").searchParams.get("favs"))) {
      if (!checkAuth(req, res)) return;
      return send(res, 200, { favs: applyFavs(parse(await db.hget(SETTINGS_KEY, "favs")), null) }, { "Cache-Control": "no-store" });
    }
    if (req.method === "GET" && (qp.get("ably") || (req.query && req.query.ably))) { // a token for the Debut rooms
      const key = cleanAblyKey(process.env.ABLY_API_KEY), cid = String(qp.get("cid") || (req.query && req.query.cid) || "");
      if (!key) return send(res, 503, { error: "O multiplayer ainda não foi configurado (falta a chave do Ably na Vercel).", code: "no-key" }, { "Cache-Control": "no-store" });
      if (cid === "check") return send(res, 200, await ablyCheck(key), { "Cache-Control": "no-store" }); // the key, tested with Ably
      if (!okPid(cid)) return send(res, 400, { error: "Jogador inválido." });
      const tr = ablyTokenRequest(key, cid);
      if (!tr) return send(res, 500, { error: "A chave do Ably está num formato inválido." });
      return send(res, 200, tr, { "Cache-Control": "no-store" });
    }
    if (req.method === "GET" && (qp.get("debut") || (req.query && req.query.debut))) {
      const [ids, off] = await Promise.all([db.hget(SETTINGS_KEY, "debutidols"), db.hget(SETTINGS_KEY, "debutoff")]);
      return send(res, 200, { debutIdols: cleanDebutIdols(parse(ids)), debutOff: cleanDebutOff(parse(off)) }, readCache(req));
    }
    if (req.method === "GET" && (req.query ? req.query.archive : new URL(req.url, "http://x").searchParams.get("archive"))) {
      const all = (await db.hgetall(ARCHIVE_KEY)) || {};
      const weeks = Object.entries(all).map(([, v]) => cleanAgenda({ week: parse(v), links: [], contents: [] })).filter(Boolean).map((a) => a.week)
        .sort((a, b) => b[0].date.localeCompare(a[0].date)).slice(0, ARCHIVE_MAX);
      return send(res, 200, { weeks }, readCache(req));
    }
    if (req.method === "GET") {
      let all = (await db.hgetall(SETTINGS_KEY)) || {};
      if (all.agsched) all = await publishDue(db, req, all);
      const editor = isEditor(req), now = brNow();
      // scheduled banners stay hidden from visitors until their time
      const specials = cleanSpecials(parse(all.specials)).filter((e) => editor || !e.pubAt || e.pubAt <= now);
      return send(res, 200, { marathon: cleanMarathon(parse(all.marathon)) || { skip: [] }, agenda: cleanAgenda(parse(all.agenda)), palette: cleanPalette(parse(all.palette)), specials, spLayout: cleanSpLayout(parse(all.splayout)), gameOn: parse(all.gameon) === true, artistAliases: cleanArtistAliases(parse(all.artistaliases)), ytPromo: cleanPromo(parse(all.ytpromo)), agLayout: cleanAgLayout(parse(all.aglayout)),
        ...(editor ? { agSched: cleanSched(parse(all.agsched)) } : {}) }, editor ? { "Cache-Control": "no-store" } : readCache(req));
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
      if (body.upload !== undefined && body.upload && body.upload.kind === "idol") { // a Debut idol's photo: Blob only
        const data = String(body.upload.data || "");
        if (!IDOL_IMG_DATA.test(data)) return send(res, 400, { error: "Foto inválida ou grande demais (até cerca de 200 KB depois de reduzida)." });
        if (!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)) return send(res, 503, { error: "O Vercel Blob não está conectado: cole o endereço de uma imagem." });
        const [, type, b64] = data.match(/^data:image\/(\w+);base64,(.*)$/), ext = type === "jpeg" ? "jpg" : type;
        const opts = { addRandomSuffix: true, contentType: "image/" + type, cacheControlMaxAge: 31536000 }, buf = Buffer.from(b64, "base64");
        try { // the backups' store is private: the photo is then served by /api/artwork?ph=
          const r = await blobPut(`debut/idol.${ext}`, buf, { ...opts, access: "private" });
          return send(res, 200, { url: "/api/artwork?ph=" + r.pathname });
        } catch (e) {
          if (!/access|private|public/i.test(String(e && e.message))) { console.warn("idol upload", e && e.message); return send(res, 502, { error: "Não foi possível guardar a foto agora." }); }
          const r = await blobPut(`debut/idol.${ext}`, buf, { ...opts, access: "public" }); // a public store
          return send(res, 200, { url: r.url });
        }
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
      if (body.debutGroupOff !== undefined) {
        const o = body.debutGroupOff || {}, g = String(o.group || "").trim().slice(0, 60); if (!g) return send(res, 400, { error: "Grupo inválido." });
        const raw = await db.hget(SETTINGS_KEY, "debutoff"), before = cleanDebutOff(parse(raw)), key = cleanDebutOff([g])[0];
        const next = cleanDebutOff(o.off ? [...before, key] : before.filter((x) => x !== key));
        await db.hset(SETTINGS_KEY, { debutoff: JSON.stringify(next) });
        await logChange(req, withUndo({ area: "debut", action: "editado", title: `Idol Draft: grupo ${g} ${o.off ? "desativado" : "ativado"}`, details: [] }, [fieldOp(SETTINGS_KEY, "debutoff", raw, next)]));
        return send(res, 200, { debutOff: next });
      }
      if (body.debutBatch !== undefined) { // the CSV import of the Idols tab: every change in one go, undone together
        const list = Array.isArray(body.debutBatch) ? body.debutBatch.slice(0, 800) : [];
        if (!list.length) return send(res, 400, { error: "Nenhuma mudança para salvar." });
        const raw = await db.hget(SETTINGS_KEY, "debutidols"); let cur = cleanDebutIdols(parse(raw)), n = 0;
        const names = [];
        for (const c of list) { const r = applyDebutIdol(cur, c || {}); if (r.error) continue; cur = r.idols; n++; if (names.length < 40) names.push(String((c && c.label) || r.key).slice(0, 80)); }
        if (!n) return send(res, 400, { error: "Nenhuma linha válida." });
        await db.hset(SETTINGS_KEY, { debutidols: JSON.stringify(cur) });
        await logChange(req, withUndo({ area: "debut", action: "editado", title: `Idols do Idol Draft: ${n} ${n === 1 ? "idol importado" : "idols importados"} (CSV)`, details: names.length < n ? [...names, `… e mais ${n - names.length}`] : names }, [fieldOp(SETTINGS_KEY, "debutidols", raw, cur)]));
        return send(res, 200, { debutIdols: cur, applied: n });
      }
      if (body.debutIdol !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "debutidols"), before = cleanDebutIdols(parse(raw)), r = applyDebutIdol(before, body.debutIdol);
        if (r.error) return send(res, 400, { error: r.error });
        await db.hset(SETTINGS_KEY, { debutidols: JSON.stringify(r.idols) });
        const k = r.key, b = before[k], a = r.idols[k], name = String(body.debutIdol.label || (a && a.add ? `${a.n} (${a.g})` : k)).slice(0, 120);
        const L = { voc: "Vocal", dan: "Dança", rap: "Rap", vis: "Visual", stg: "Palco" };
        const d = !a ? [b && b.add ? "Excluído do jogo" : "Voltou aos números do jogo"] : [
          a.add && !b && "Adicionado ao jogo" + (a.k ? ` (${{ girl: "girl group", boy: "boy group", coed: "grupo misto" }[a.k]})` : ""),
          ...(a.s ? Object.keys(L).filter((x) => !b || !b.s || b.s[x] !== a.s[x]).map((x) => `${L[x]}: ${a.s[x]}`) : b && b.s ? ["Atributos: os do jogo"] : []),
          (a.p || "") !== ((b && b.p) || "") && (a.p ? "Foto trocada" : "Foto: a automática")].filter(Boolean);
        await logChange(req, withUndo({ area: "debut", action: "editado", title: `Idol do Idol Draft: ${name}`, details: d.length ? d : ["Salvo sem mudanças"] }, [fieldOp(SETTINGS_KEY, "debutidols", raw, r.idols)]));
        return send(res, 200, { debutIdols: r.idols });
      }
      if (body.agLayout !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "aglayout"), before = cleanAgLayout(parse(raw)), next = cleanAgLayout(body.agLayout);
        await db.hset(SETTINGS_KEY, { aglayout: JSON.stringify(next) });
        const NAMES = { status: "Aviso da live", links: "Links", videos: "Vídeos novos", specials: "Programação especial", week: "Semana", reacts: "Reacts" };
        const d = [JSON.stringify(before.order) !== JSON.stringify(next.order) && "Ordem: " + next.order.map((x) => NAMES[x]).join(" → "),
          ...next.hidden.filter((x) => !before.hidden.includes(x)).map((x) => `${NAMES[x]}: escondido`), ...before.hidden.filter((x) => !next.hidden.includes(x)).map((x) => `${NAMES[x]}: visível`)].filter(Boolean);
        await logChange(req, withUndo({ area: "agenda", action: "editado", title: "Organização da página da Agenda", details: d.length ? d : ["Salvo sem mudanças"] }, [fieldOp(SETTINGS_KEY, "aglayout", raw, next)]));
        return send(res, 200, { agLayout: next });
      }
      if (body.ytPromo !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "ytpromo"), before = cleanPromo(parse(raw)), next = cleanPromo(body.ytPromo);
        await db.hset(SETTINGS_KEY, { ytpromo: JSON.stringify(next) });
        const d = [before.on !== next.on && (next.on ? "Ligado" : "Desligado"), before.title !== next.title && `Título: ${next.title}`,
          JSON.stringify(before.channels) !== JSON.stringify(next.channels) && `Canais: ${next.channels.map((c) => c.label).join(", ") || "nenhum"}`,
          before.per !== next.per && `${next.per} por canal`, before.max !== next.max && `Até ${next.max} vídeos`, before.shorts !== next.shorts && (next.shorts ? "Com Shorts" : "Sem Shorts"),
          JSON.stringify(before.pinned) !== JSON.stringify(next.pinned) && `${next.pinned.length} em destaque`].filter(Boolean);
        await logChange(req, withUndo({ area: "agenda", action: "editado", title: "Vídeos novos nos canais", details: d.length ? d : ["Salvo sem mudanças"] }, [fieldOp(SETTINGS_KEY, "ytpromo", raw, next)]));
        return send(res, 200, { ytPromo: next });
      }
      if (body.artistAlias !== undefined) {
        const e = body.artistAlias || {}, name = String(e.name || "").trim().slice(0, 80);
        if (!name) return send(res, 400, { error: "Artista inválido." });
        const raw = await db.hget(SETTINGS_KEY, "artistaliases"), cur = cleanArtistAliases(parse(raw));
        const k = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
        const old = cur.find((x) => k(x.name) === k(name));
        const wanted = (Array.isArray(e.aliases) ? e.aliases : []).map((a) => String(a || "").trim()).filter(Boolean);
        // a name already used by another artist (as its name or one of its other names) can't be taken
        const clash = wanted.find((a) => cur.some((x) => k(x.name) !== k(name) && [x.name, ...x.aliases].some((y) => k(y) === k(a))));
        if (clash) return send(res, 400, { error: `“${clash}” já é outro nome de ${cur.find((x) => [x.name, ...x.aliases].some((y) => k(y) === k(clash))).name}.` });
        const next = cleanArtistAliases([...cur.filter((x) => x !== old), { name, aliases: wanted }]);
        await db.hset(SETTINGS_KEY, { artistaliases: JSON.stringify(next) });
        const was = old ? old.aliases : [], now = (next.find((x) => k(x.name) === k(name)) || { aliases: [] }).aliases;
        const d = [...now.filter((a) => !was.some((b) => k(b) === k(a))).map((a) => `+ ${a}`), ...was.filter((a) => !now.some((b) => k(b) === k(a))).map((a) => `− ${a}`)];
        await logChange(req, withUndo({ area: "artistas", action: "editado", title: `Outros nomes de ${name}`, details: d.length ? d : ["Salvo sem mudanças"] }, [fieldOp(SETTINGS_KEY, "artistaliases", raw, next)]));
        return send(res, 200, { artistAliases: next });
      }
      if (body.agSched !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "agsched"), before = cleanSched(parse(raw));
        if (body.agSched === null) {
          if (!before) return send(res, 200, { agSched: null });
          await db.hdel(SETTINGS_KEY, "agsched");
          await logChange(req, withUndo({ area: "agenda", action: "excluído", title: "Agendamento da semana cancelado", details: [`Era para publicar em ${before.at.replace("T", " ")}`] }, [fieldOp(SETTINGS_KEY, "agsched", raw, null)]));
          return send(res, 200, { agSched: null });
        }
        const next = cleanSched(body.agSched);
        if (!next) return send(res, 400, { error: "Escolha a data e a hora da publicação." });
        if (next.at <= brNow()) return send(res, 400, { error: "Escolha um horário que ainda não passou." });
        await db.hset(SETTINGS_KEY, { agsched: JSON.stringify(next) });
        const fmt = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
        await logChange(req, withUndo({ area: "agenda", action: before ? "editado" : "criado", title: "Semana agendada", details: [`Semana de ${fmt(next.week[0].date)} a ${fmt(next.week[6].date)}, publicada em ${fmt(next.at)} às ${next.at.slice(11)}`] }, [fieldOp(SETTINGS_KEY, "agsched", raw, next)]));
        return send(res, 200, { agSched: next });
      }
      if (body.archive !== undefined) { // bring back the weeks the backups still hold (the newest 30 days)
        const have = new Set(Object.keys((await db.hgetall(ARCHIVE_KEY)) || {})), found = new Map();
        let read = 0;
        for (const { b } of await listBackups()) {
          try { const data = await readBackup(b); read++; const ag = cleanAgenda(data && data.agenda); if (ag && !have.has(ag.week[0].date) && !found.has(ag.week[0].date)) found.set(ag.week[0].date, ag.week); } catch (e) {}
        }
        const cur = cleanAgenda(parse(await db.hget(SETTINGS_KEY, "agenda")));
        if (cur && !have.has(cur.week[0].date)) found.set(cur.week[0].date, cur.week);
        await archiveWeeks(db, [...found.values()]);
        return send(res, 200, { added: found.size, read });
      }
      if (body.gameOn !== undefined) {
        const raw = await db.hget(SETTINGS_KEY, "gameon"), next = body.gameOn === true;
        await db.hset(SETTINGS_KEY, { gameon: JSON.stringify(next) });
        await logChange(req, withUndo({ area: "debut", action: "editado", title: next ? "Idol Draft liberado para todos" : "Idol Draft só no modo UAENA", details: [] }, [fieldOp(SETTINGS_KEY, "gameon", raw, next)]));
        return send(res, 200, { gameOn: next });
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
        await archiveWeeks(db, [before && before.week, ag.week]);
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
