// GET    /api/episodes                 -> { episodes: [...] }            (public)
// PUT    /api/episodes?id=ep-186       body { episode, oldId? }           (password)
// DELETE /api/episodes?id=ep-186                                         (password)
// POST   /api/episodes                 body { episodes: [...], replace }  (password, bulk import)
import { redis, send, checkAuth, readBody, cleanEpisode, validId, EP_KEY, GROUP_KEY, SETTINGS_KEY, cleanMarathon, storageKind, requireDb } from "./_lib.js";
import { captureError } from "./_sentry.js";

function parse(v) { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } }

export default async function handler(req, res) {
  const db = redis();
  const u = new URL(req.url, "http://x");
  const id = req.query && req.query.id ? String(req.query.id) : (u.searchParams.get("id") || "");
  const isBoot = (req.query && req.query.boot === "1") || u.searchParams.get("boot") === "1";
  try {
    if (req.method === "GET") {
      if (isBoot) {
        const [allEps, allGroups, allSettings] = await Promise.all([
          db.hgetall(EP_KEY),
          db.hgetall(GROUP_KEY),
          db.hgetall(SETTINGS_KEY),
        ]);
        const episodes = Object.entries(allEps || {}).map(([k, v]) => { const e = parse(v); return e ? { ...e, id: k } : null; }).filter(Boolean);
        const groups = Object.entries(allGroups || {}).map(([k, v]) => { const g = parse(v); return g ? { ...g, id: k } : null; }).filter(Boolean);
        const marathon = cleanMarathon(parse((allSettings || {}).marathon)) || { skip: [] };
        return send(res, 200, { episodes, groups, marathon, storage: storageKind() }, { "Cache-Control": "no-store" });
      }
      const all = (await db.hgetall(EP_KEY)) || {};
      const episodes = Object.entries(all).map(([k, v]) => { const e = parse(v); return e ? { ...e, id: k } : null; }).filter(Boolean);
      return send(res, 200, { episodes, storage: storageKind() }, { "Cache-Control": "no-store" });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;

    if (req.method === "PUT") {
      const body = await readBody(req);
      const ep = cleanEpisode({ ...(body && body.episode), id });
      if (!ep) return send(res, 400, { error: "Episódio inválido." });
      await db.hset(EP_KEY, { [ep.id]: JSON.stringify(ep) });
      if (body && body.oldId && validId(body.oldId) && body.oldId !== ep.id) await db.hdel(EP_KEY, String(body.oldId));
      return send(res, 200, { episode: ep });
    }
    if (req.method === "DELETE") {
      if (!validId(id)) return send(res, 400, { error: "Episódio inválido." });
      await db.hdel(EP_KEY, id);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST") {
      const body = await readBody(req);
      const list = body && Array.isArray(body.episodes) ? body.episodes : null;
      if (!list || list.length > 2000) return send(res, 400, { error: "Lista de episódios inválida." });
      const clean = list.map(cleanEpisode);
      if (clean.some((e) => !e)) return send(res, 400, { error: "Há episódios inválidos no arquivo." });
      if (body.replace) await db.del(EP_KEY);
      for (let i = 0; i < clean.length; i += 200) {
        const chunk = clean.slice(i, i + 200);
        if (chunk.length) await db.hset(EP_KEY, Object.fromEntries(chunk.map((e) => [e.id, JSON.stringify(e)])));
      }
      return send(res, 200, { written: clean.length });
    }
    res.setHeader("Allow", "GET, PUT, DELETE, POST");
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
