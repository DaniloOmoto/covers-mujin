// GET /api/settings                    -> { marathon: { skip: [{ n, note }], lastEp }, agenda }   (public)
// PUT /api/settings  { marathon }      -> saves the marathon guide settings                      (password)
// PUT /api/settings  { agenda }        -> saves the live calendar (week, links, contents)        (password)
import { redis, send, checkAuth, readBody, requireDb, SETTINGS_KEY, cleanMarathon, cleanAgenda } from "./_lib.js";
import { captureError } from "./_sentry.js";

const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };

export default async function handler(req, res) {
  const db = redis();
  try {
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
        await db.hset(SETTINGS_KEY, { agenda: JSON.stringify(ag) });
        return send(res, 200, { agenda: ag });
      }
      const m = cleanMarathon(body.marathon);
      if (!m) return send(res, 400, { error: "Configuração inválida." });
      await db.hset(SETTINGS_KEY, { marathon: JSON.stringify(m) });
      return send(res, 200, { marathon: m });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
