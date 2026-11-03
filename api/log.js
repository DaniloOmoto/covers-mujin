// GET /api/log?start=0&limit=80&area=episodios   (password)
//   -> { entries: [{ at, who, area, action, title, details }], total, more }   newest first
// The change log written by every save (see _log.js). area: episodios | agenda | grupos | enquetes | backups (optional).
import { redis, send, checkAuth } from "./_lib.js";
import { LOG_KEY, LOG_MAX } from "./_log.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Método não permitido." });
  if (!checkAuth(req, res)) return;
  const q = new URL(req.url, "http://x").searchParams;
  const start = Math.max(0, Number(q.get("start")) || 0), limit = Math.min(200, Math.max(1, Number(q.get("limit")) || 80));
  const area = ["episodios", "agenda", "grupos", "enquetes", "backups"].includes(q.get("area")) ? q.get("area") : "";
  try {
    const raw = (await redis().lrange(LOG_KEY, 0, LOG_MAX - 1)) || [];
    const all = raw.map((v) => { try { return typeof v === "string" ? JSON.parse(v) : v; } catch { return null; } }).filter((e) => e && (!area || e.area === area));
    return send(res, 200, { entries: all.slice(start, start + limit), total: all.length, more: start + limit < all.length }, { "Cache-Control": "no-store" });
  } catch (e) {
    return send(res, 500, { error: "Não consegui ler as modificações agora." });
  }
}
