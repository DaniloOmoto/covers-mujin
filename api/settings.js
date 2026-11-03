// GET /api/settings                    -> { marathon: { skip: [{ n, note }], lastEp }, agenda }   (public)
// GET /api/settings?live=1             -> { live: true | false | null }   is tohr streaming on Twitch right now (cached 60 s)
// PUT /api/settings  { marathon }      -> saves the marathon guide settings                      (password)
// PUT /api/settings  { agenda }        -> saves the live calendar (week, links, contents)        (password)
import { redis, send, checkAuth, readBody, requireDb, SETTINGS_KEY, cleanMarathon, cleanAgenda } from "./_lib.js";
import { logChange, describeAgenda, describeMarathon } from "./_log.js";
import { captureError } from "./_sentry.js";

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
    if (req.method === "GET") {
      const all = (await db.hgetall(SETTINGS_KEY)) || {};
      return send(res, 200, { marathon: cleanMarathon(parse(all.marathon)) || { skip: [] }, agenda: cleanAgenda(parse(all.agenda)) }, { "Cache-Control": "no-store" });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (req.method === "PUT") {
      const body = (await readBody(req)) || {};
      if (body.agenda !== undefined) {
        const ag = cleanAgenda(body.agenda);
        if (!ag) return send(res, 400, { error: "Agenda inválida." });
        const before = cleanAgenda(parse(await db.hget(SETTINGS_KEY, "agenda")));
        await db.hset(SETTINGS_KEY, { agenda: JSON.stringify(ag) });
        await logChange(req, describeAgenda(before, ag));
        return send(res, 200, { agenda: ag });
      }
      const m = cleanMarathon(body.marathon);
      if (!m) return send(res, 400, { error: "Configuração inválida." });
      const before = cleanMarathon(parse(await db.hget(SETTINGS_KEY, "marathon")));
      await db.hset(SETTINGS_KEY, { marathon: JSON.stringify(m) });
      await logChange(req, describeMarathon(before, m));
      return send(res, 200, { marathon: m });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
