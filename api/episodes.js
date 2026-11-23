// GET    /api/episodes                   -> { episodes, storage }
// GET    /api/episodes?boot=1            -> { episodes, groups, marathon, agenda, storage }
// PUT    /api/episodes?id=ep-1  { episode, oldId? } -> { episode }   (password)
// DELETE /api/episodes?id=ep-1                                     (password)
// POST   /api/episodes  { episodes, replace }                      (password)
import { redis, send, checkAuth, readBody, cleanEpisode, validId, EP_KEY, GROUP_KEY, SETTINGS_KEY, cleanMarathon, cleanAgenda, storageKind, requireDb, cleanArtistAliases } from "./_lib.js";
import { captureError } from "./_sentry.js";
import { logChange, describeEpisode, withUndo, fieldOp } from "./_log.js";

const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };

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
        const agenda = cleanAgenda(parse((allSettings || {}).agenda));
        const artistAliases = cleanArtistAliases(parse((allSettings || {}).artistaliases));
        return send(res, 200, { episodes, groups, marathon, agenda, artistAliases, storage: storageKind() }, { "Cache-Control": "no-store" });
      }
      const all = (await db.hgetall(EP_KEY)) || {};
      const episodes = Object.entries(all).map(([k, v]) => { const e = parse(v); return e ? { ...e, id: k } : null; }).filter(Boolean);
      return send(res, 200, { episodes, storage: storageKind() }, { "Cache-Control": "no-store" });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (req.method === "PUT") {
      if (!validId(id)) return send(res, 400, { error: "Episódio inválido." });
      const body = (await readBody(req)) || {};
      const ep = cleanEpisode({ ...(body.episode || {}), id });
      if (!ep) return send(res, 400, { error: "Episódio inválido." });
      const oldId = typeof body.oldId === "string" && body.oldId !== id && validId(body.oldId) ? body.oldId : "";
      const before = parse(await db.hget(EP_KEY, oldId || id)); // for the change log
      const atId = oldId ? parse(await db.hget(EP_KEY, id)) : before; // renumbered: what was under the new id (for undo)
      if (oldId) await db.hdel(EP_KEY, oldId);
      await db.hset(EP_KEY, { [id]: JSON.stringify(ep) });
      await logChange(req, withUndo(describeEpisode(before, ep), [...(oldId ? [fieldOp(EP_KEY, oldId, before, null)] : []), fieldOp(EP_KEY, id, atId, ep)]));
      return send(res, 200, { episode: ep });
    }
    if (req.method === "DELETE") {
      if (!validId(id)) return send(res, 400, { error: "Episódio inválido." });
      const before = parse(await db.hget(EP_KEY, id));
      await db.hdel(EP_KEY, id);
      if (before) await logChange(req, withUndo(describeEpisode({ ...before, id }, null), [fieldOp(EP_KEY, id, before, null)]));
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST") {
      const body = (await readBody(req)) || {};
      const list = Array.isArray(body.episodes) ? body.episodes.map(cleanEpisode) : null;
      if (!list || !list.length || list.length > 2000 || list.some((e) => !e)) return send(res, 400, { error: "Lista de episódios inválida." });
      if (body.replace) await db.del(EP_KEY);
      for (let i = 0; i < list.length; i += 200) {
        await db.hset(EP_KEY, Object.fromEntries(list.slice(i, i + 200).map((e) => [e.id, JSON.stringify(e)])));
      }
      await logChange(req, { area: "episodios", action: "importado", title: "Planilha importada", details: [`${list.length} episódios`, body.replace ? "Substituindo todos os episódios" : "Somando aos que já existiam"] });
      return send(res, 200, { written: list.length });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
