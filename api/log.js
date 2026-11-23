// GET  /api/log?start=0&limit=80&area=episodios   (password)
//   -> { entries: [{ id, at, who, area, action, title, details, canUndo }], total, more }   newest first
// POST /api/log?undo=<entry id>                  (password) -> puts back what that change changed (see undoChange)
// The change log written by every save (see _log.js). area: episodios | agenda | grupos | enquetes | backups (optional).
import { redis, send, checkAuth, requireDb } from "./_lib.js";
import { LOG_KEY, LOG_MAX, UNDO_PREFIX, undoChange } from "./_log.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") return send(res, 405, { error: "Método não permitido." });
  if (!checkAuth(req, res)) return;
  const q = new URL(req.url, "http://x").searchParams;
  if (req.method === "POST") {
    if (!requireDb(res)) return;
    try { const r = await undoChange(req, q.get("undo")); return send(res, r.status, r.status === 200 ? { ok: true, area: r.area } : { error: r.error }); }
    catch (e) { console.error(e); return send(res, 500, { error: "Não foi possível desfazer agora." }); }
  }
  const start = Math.max(0, Number(q.get("start")) || 0), limit = Math.min(200, Math.max(1, Number(q.get("limit")) || 80));
  const area = ["episodios", "artistas", "agenda", "grupos", "enquetes", "backups"].includes(q.get("area")) ? q.get("area") : "";
  try {
    const raw = (await redis().lrange(LOG_KEY, 0, LOG_MAX - 1)) || [];
    const all = raw.map((v) => { try { return typeof v === "string" ? JSON.parse(v) : v; } catch { return null; } }).filter((e) => e && (!area || e.area === area));
    const page = all.slice(start, start + limit);
    // which of them can still be undone (the saved "before" lasts 30 days, and goes away once used)
    const withUndo = page.filter((e) => e.undo && e.id);
    if (withUndo.length) {
      const got = await redis().mget(...withUndo.map((e) => UNDO_PREFIX + e.id));
      withUndo.forEach((e, i) => { e.canUndo = got[i] != null; });
    }
    for (const e of page) delete e.undo;
    return send(res, 200, { entries: page, total: all.length, more: start + limit < all.length }, { "Cache-Control": "no-store" });
  } catch (e) {
    return send(res, 500, { error: "Não consegui ler as modificações agora." });
  }
}
