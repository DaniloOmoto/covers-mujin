// GET    /api/polls                              -> { polls: [...] } with the vote counts        (public)
// POST   /api/polls?id=enq-1  { vote, voter }    -> { poll } after one vote                       (public, once per browser)
// PUT    /api/polls?id=enq-1  { poll }           -> creates or edits (question, options, end date, closed) (password)
// DELETE /api/polls?id=enq-1                                                                     (password)
import { createHash } from "node:crypto";
import { redis, send, checkAuth, readBody, requireDb } from "./_lib.js";
import { captureError } from "./_sentry.js";
import { logChange } from "./_log.js";
import { POLL_KEY, voteKey, IP_LIMIT, cleanPoll, isOpen, withVotes } from "./_polls.js";

const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };
// the voter's network, never stored as such: a hash that only lives as long as the poll can be voted on
const netOf = (req) => createHash("sha256").update(String((req.headers["x-forwarded-for"] || "").split(",")[0].trim() || (req.socket && req.socket.remoteAddress) || "?") + "|mujin-polls").digest("hex").slice(0, 24);

async function load(db, id) {
  const p = parse(await db.hget(POLL_KEY, id));
  return p ? withVotes(p, (await db.hgetall(voteKey(id))) || {}) : null;
}

export default async function handler(req, res) {
  const db = redis();
  const id = String((req.query && req.query.id) || new URL(req.url, "http://x").searchParams.get("id") || "");
  try {
    if (req.method === "GET") {
      const all = (await db.hgetall(POLL_KEY)) || {};
      const polls = await Promise.all(Object.keys(all).map((k) => load(db, k)));
      return send(res, 200, { polls: polls.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }, { "Cache-Control": "no-store" });
    }
    if (req.method === "POST") { // a vote
      if (!requireDb(res)) return;
      const body = (await readBody(req)) || {};
      const voter = String(body.voter || "");
      if (!/^[a-z0-9-]{16,64}$/i.test(voter)) return send(res, 400, { error: "Não foi possível registrar o voto." });
      const p = await load(db, id);
      if (!p) return send(res, 404, { error: "Essa enquete não existe mais." });
      if (!p.open) return send(res, 400, { error: "Essa enquete já foi encerrada.", poll: p });
      if (!p.options.some((o) => o.id === body.vote)) return send(res, 400, { error: "Opção inválida.", poll: p });
      // once per browser…
      const days = p.closesAt ? Math.max(1, Math.ceil((Date.parse(p.closesAt) - Date.now()) / 864e5) + 1) : 365;
      const first = await db.set(`mujin:pollvoter:${id}:${voter}`, body.vote, { nx: true, ex: days * 86400 });
      if (first === null) return send(res, 409, { error: "Você já votou nesta enquete.", poll: p });
      // …and a few per network, so clearing the browser isn't enough to vote again and again
      const nk = `mujin:pollnet:${id}:${netOf(req)}`, n = await db.incr(nk);
      if (n === 1) await db.expire(nk, days * 86400);
      if (n > IP_LIMIT) return send(res, 429, { error: "Muitos votos vindos da mesma rede nesta enquete.", poll: p });
      await db.hincrby(voteKey(id), body.vote, 1);
      return send(res, 200, { poll: await load(db, id), vote: body.vote });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (req.method === "PUT") {
      const body = (await readBody(req)) || {};
      const prev = parse(await db.hget(POLL_KEY, id));
      const p = cleanPoll({ ...(body.poll || {}), id }, prev);
      if (!p) return send(res, 400, { error: "A enquete precisa de uma pergunta e de pelo menos duas opções." });
      await db.hset(POLL_KEY, { [id]: JSON.stringify(p) });
      const d = !prev ? [p.question, ...p.options.map((o) => "+ " + o.text)]
        : [prev.question !== p.question && `Pergunta: ${p.question}`, !!prev.closed !== !!p.closed && (p.closed ? "Encerrada" : "Reaberta"),
          (prev.closesAt || "") !== (p.closesAt || "") && (p.closesAt ? "Encerra em " + new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(p.closesAt)) : "Sem data para encerrar"),
          ...p.options.filter((o) => !prev.options.some((x) => x.text === o.text)).map((o) => "+ " + o.text),
          ...prev.options.filter((o) => !p.options.some((x) => x.text === o.text)).map((o) => "− " + o.text)].filter(Boolean);
      await logChange(req, { area: "enquetes", action: prev ? "editada" : "criada", title: p.question, details: d.length ? d : ["Salva sem mudanças"] });
      return send(res, 200, { poll: await load(db, id) });
    }
    if (req.method === "DELETE") {
      const prev = parse(await db.hget(POLL_KEY, id));
      await db.hdel(POLL_KEY, id); await db.del(voteKey(id));
      if (prev) await logChange(req, { area: "enquetes", action: "excluída", title: prev.question, details: [] });
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
