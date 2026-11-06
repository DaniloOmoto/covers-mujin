// GET    /api/groups                      -> { groups: [...] }        (public)
// PUT    /api/groups?id=g-nmixx  { group } -> saves one group          (password)
// DELETE /api/groups?id=g-nmixx                                       (password)
// POST   /api/groups  { groups, replace }  -> bulk (suggested list)   (password)
import { redis, send, checkAuth, readBody, cleanGroup, validId, GROUP_KEY, requireDb } from "./_lib.js";
import { captureError } from "./_sentry.js";
import { logChange, describeGroup, withUndo, fieldOp } from "./_log.js";

const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };

export default async function handler(req, res) {
  const db = redis();
  const id = req.query && req.query.id ? String(req.query.id) : (new URL(req.url, "http://x").searchParams.get("id") || "");
  try {
    if (req.method === "GET") {
      const all = (await db.hgetall(GROUP_KEY)) || {};
      const groups = Object.entries(all).map(([k, v]) => { const g = parse(v); return g ? { ...g, id: k } : null; }).filter(Boolean);
      return send(res, 200, { groups }, { "Cache-Control": "no-store" });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (req.method === "PUT") {
      const body = (await readBody(req)) || {};
      const g = cleanGroup({ ...(body.group || {}), id });
      if (!g) return send(res, 400, { error: "Grupo inválido." });
      const before = parse(await db.hget(GROUP_KEY, g.id));
      await db.hset(GROUP_KEY, { [g.id]: JSON.stringify(g) });
      await logChange(req, withUndo(describeGroup(before, g), [fieldOp(GROUP_KEY, g.id, before, g)]));
      return send(res, 200, { group: g });
    }
    if (req.method === "DELETE") {
      if (!validId(id)) return send(res, 400, { error: "Grupo inválido." });
      const before = parse(await db.hget(GROUP_KEY, id));
      await db.hdel(GROUP_KEY, id);
      if (before) await logChange(req, withUndo(describeGroup(before, null), [fieldOp(GROUP_KEY, id, before, null)]));
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST") {
      const body = (await readBody(req)) || {};
      const list = Array.isArray(body.groups) ? body.groups.map(cleanGroup) : null;
      if (!list || !list.length || list.length > 500 || list.some((g) => !g)) return send(res, 400, { error: "Lista de grupos inválida." });
      if (body.replace) await db.del(GROUP_KEY);
      await db.hset(GROUP_KEY, Object.fromEntries(list.map((g) => [g.id, JSON.stringify(g)])));
      await logChange(req, { area: "grupos", action: "importado", title: "Grupos sugeridos carregados", details: [`${list.length} grupos`, body.replace ? "Substituindo todos os grupos" : "Somando aos que já existiam"] });
      return send(res, 200, { written: list.length });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
