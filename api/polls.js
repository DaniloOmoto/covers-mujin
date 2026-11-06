// GET    /api/polls                              -> { polls: [...] } with the vote counts        (public)
// POST   /api/polls?id=enq-1  { vote, voter }    -> { poll } after one vote                       (public, once per browser)
// PUT    /api/polls?id=enq-1  { poll }           -> creates or edits (question, options, folder, end date, closed) (password)
// DELETE /api/polls?id=enq-1                                                                     (password)
// PUT    /api/polls?folder=pasta-1  { folder }   -> creates or edits a folder (name, description)      (password)
// DELETE /api/polls?folder=pasta-1               -> deletes the folder AND its polls                    (password)
import { createHash } from "node:crypto";
import { redis, send, checkAuth, isEditor, readBody, requireDb } from "./_lib.js";
import { captureError } from "./_sentry.js";
import { logChange, fieldOp } from "./_log.js";
import { POLL_KEY, FOLDER_KEY, voteKey, IP_LIMIT, cleanPoll, cleanFolder, withVotes, forPublic } from "./_polls.js";

const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };
// the voter's network, never stored as such: a hash that only lives as long as the poll can be voted on
const netOf = (req) => createHash("sha256").update(String((req.headers["x-forwarded-for"] || "").split(",")[0].trim() || (req.socket && req.socket.remoteAddress) || "?") + "|mujin-polls").digest("hex").slice(0, 24);

const folderOf = async (db, p) => (p && p.folder ? parse(await db.hget(FOLDER_KEY, p.folder)) : null);
// a poll as this caller may see it (no counts for visitors when the results are hidden)
const pub = async (db, req, p) => (p ? forPublic(p, await folderOf(db, p), isEditor(req)) : p);
async function load(db, id) {
  const p = parse(await db.hget(POLL_KEY, id));
  return p ? withVotes(p, (await db.hgetall(voteKey(id))) || {}) : null;
}

export default async function handler(req, res) {
  const db = redis();
  const qs = new URL(req.url, "http://x").searchParams;
  const id = String((req.query && req.query.id) || qs.get("id") || ""), fid = String((req.query && req.query.folder) || qs.get("folder") || "");
  try {
    if (req.method === "GET") {
      const all = (await db.hgetall(POLL_KEY)) || {};
      const polls = await Promise.all(Object.keys(all).map((k) => load(db, k)));
      const folders = Object.values((await db.hgetall(FOLDER_KEY)) || {}).map(parse).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const editor = isEditor(req), byId = Object.fromEntries(folders.map((f) => [f.id, f]));
      return send(res, 200, { polls: polls.filter(Boolean).map((p) => forPublic(p, byId[p.folder], editor)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), folders }, { "Cache-Control": "no-store" });
    }
    if (req.method === "POST") { // a vote
      if (!requireDb(res)) return;
      const body = (await readBody(req)) || {};
      const voter = String(body.voter || "");
      if (!/^[a-z0-9-]{16,64}$/i.test(voter)) return send(res, 400, { error: "Não foi possível registrar o voto." });
      const p = await load(db, id);
      if (!p) return send(res, 404, { error: "Essa enquete não existe mais." });
      if (!p.open) return send(res, 400, { error: "Essa enquete já foi encerrada.", poll: await pub(db, req, p) });
      if (!p.options.some((o) => o.id === body.vote)) return send(res, 400, { error: "Opção inválida.", poll: await pub(db, req, p) });
      // once per browser…
      const days = p.closesAt ? Math.max(1, Math.ceil((Date.parse(p.closesAt) - Date.now()) / 864e5) + 1) : 365;
      const first = await db.set(`mujin:pollvoter:${id}:${voter}`, body.vote, { nx: true, ex: days * 86400 });
      if (first === null) return send(res, 409, { error: "Você já votou nesta enquete.", poll: await pub(db, req, p) });
      // …and a few per network, so clearing the browser isn't enough to vote again and again
      const nk = `mujin:pollnet:${id}:${netOf(req)}`, n = await db.incr(nk);
      if (n === 1) await db.expire(nk, days * 86400);
      if (n > IP_LIMIT) return send(res, 429, { error: "Muitos votos vindos da mesma rede nesta enquete.", poll: await pub(db, req, p) });
      await db.hincrby(voteKey(id), body.vote, 1);
      return send(res, 200, { poll: await pub(db, req, await load(db, id)), vote: body.vote });
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (fid) { // a folder
      const prev = parse(await db.hget(FOLDER_KEY, fid));
      if (req.method === "PUT") {
        const body = (await readBody(req)) || {};
        const f = cleanFolder({ ...(body.folder || {}), id: fid }, prev);
        if (!f) return send(res, 400, { error: "O card precisa de um nome." });
        await db.hset(FOLDER_KEY, { [fid]: JSON.stringify(f) });
        const d = !prev ? [f.desc || "", f.results === "hidden" && "Resultado escondido do público"] : [prev.name !== f.name && `Nome: ${prev.name} → ${f.name}`, (prev.desc || "") !== (f.desc || "") && "Descrição alterada",
          (prev.results || "") !== (f.results || "") && (f.results === "hidden" ? "Resultado escondido do público" : "Resultado visível para o público")];
        await logChange(req, { area: "enquetes", action: prev ? "card editado" : "card criado", title: f.name, details: d.filter(Boolean), undo: [fieldOp(FOLDER_KEY, fid, prev, f)] });
        return send(res, 200, { folder: f });
      }
      if (req.method === "DELETE") {
        const all = (await db.hgetall(POLL_KEY)) || {};
        const inside = Object.entries(all).map(([k, v]) => [k, parse(v)]).filter(([, p]) => p && p.folder === fid);
        const undo = [fieldOp(FOLDER_KEY, fid, prev, null)];
        for (const [k, p] of inside) undo.push(fieldOp(POLL_KEY, k, p, null), { key: voteKey(k), hash: true, before: (await db.hgetall(voteKey(k))) || {}, after: {} });
        for (const [k] of inside) { await db.hdel(POLL_KEY, k); await db.del(voteKey(k)); }
        await db.hdel(FOLDER_KEY, fid);
        if (prev) await logChange(req, { area: "enquetes", action: "card excluído", title: prev.name, details: inside.map(([, p]) => "− " + p.question), undo });
        return send(res, 200, { ok: true, removed: inside.map(([k]) => k) });
      }
      return send(res, 405, { error: "Método não permitido." });
    }
    if (req.method === "PUT") {
      const body = (await readBody(req)) || {};
      const prev = parse(await db.hget(POLL_KEY, id));
      const p = cleanPoll({ ...(body.poll || {}), id }, prev);
      if (!p) return send(res, 400, { error: "A enquete precisa de uma pergunta e de pelo menos duas opções." });
      await db.hset(POLL_KEY, { [id]: JSON.stringify(p) });
      if (p.folder && !(await db.hget(FOLDER_KEY, p.folder))) return send(res, 400, { error: "Esse card não existe mais." });
      const fname = async (f) => { const x = f && parse(await db.hget(FOLDER_KEY, f)); return x ? x.name : "—"; };
      const d = !prev ? [p.question, ...(p.folder ? ["Pasta: " + (await fname(p.folder))] : []), ...p.options.map((o) => "+ " + o.text)]
        : [prev.question !== p.question && `Pergunta: ${p.question}`, !!prev.closed !== !!p.closed && (p.closed ? "Encerrada" : "Reaberta"),
          (prev.results || "") !== (p.results || "") && (p.results === "hidden" ? "Resultado escondido do público" : "Resultado visível para o público"),
          (prev.folder || "") !== (p.folder || "") && `Pasta: ${await fname(prev.folder)} → ${await fname(p.folder)}`,
          (prev.closesAt || "") !== (p.closesAt || "") && (p.closesAt ? "Encerra em " + new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(p.closesAt)) : "Sem data para encerrar"),
          ...p.options.filter((o) => !prev.options.some((x) => x.text === o.text)).map((o) => "+ " + o.text),
          ...prev.options.filter((o) => !p.options.some((x) => x.text === o.text)).map((o) => "− " + o.text)].filter(Boolean);
      await logChange(req, { area: "enquetes", action: prev ? "editada" : "criada", title: p.question, details: d.length ? d : ["Salva sem mudanças"], undo: [fieldOp(POLL_KEY, id, prev, p)] });
      return send(res, 200, { poll: await pub(db, req, await load(db, id)) });
    }
    if (req.method === "DELETE") {
      const prev = parse(await db.hget(POLL_KEY, id)), votes = (await db.hgetall(voteKey(id))) || {};
      await db.hdel(POLL_KEY, id); await db.del(voteKey(id));
      if (prev) await logChange(req, { area: "enquetes", action: "excluída", title: prev.question, details: [], undo: [fieldOp(POLL_KEY, id, prev, null), { key: voteKey(id), hash: true, before: votes, after: {} }] });
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
