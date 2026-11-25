// GET    /api/polls                              -> { polls: [...] } with the vote counts        (public)
// POST   /api/polls?id=enq-1  { vote, voter }    -> { poll } after one vote                       (public, once per browser)
// PUT    /api/polls?id=enq-1  { poll }           -> creates or edits (question, options, folder, end date, closed) (password)
// DELETE /api/polls?id=enq-1                                                                     (password)
// PUT    /api/polls?folder=pasta-1  { folder }   -> creates or edits a folder (name, description)      (password)
// DELETE /api/polls?folder=pasta-1               -> deletes the folder AND its polls                    (password)
// Formulários (api/_forms.js):
// GET    /api/polls?form=f-1                     -> { form, responses } (editors) | { form, summary } (public results) | { form }
// POST   /api/polls?form=f-1  { answers, voter }  -> saves one person's answers (again = changes them, if the form allows) (public)
// PUT    /api/polls?form=f-1  { form }            -> creates or edits a form                                        (password)
// DELETE /api/polls?form=f-1                     -> deletes the form and its answers; &resp=<rid> deletes one answer (password)
import { createHash } from "node:crypto";
import { readCache, redis, send, checkAuth, isEditor, readBody, requireDb, statInc } from "./_lib.js";
import { captureError } from "./_sentry.js";
import { logChange, fieldOp } from "./_log.js";
import { FORMVIEW_KEY, cleanView } from "./_forms.js";
import { FORM_KEY, respKey, FORM_IP_LIMIT, MAX_RESPONSES, cleanForm, cleanAnswers, formOpen, summarize, formMeta } from "./_forms.js";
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

// an answer's id for editors (to delete it) without showing the browser's id
const ridOf = (voter) => createHash("sha256").update(String(voter) + "|mujin-form").digest("hex").slice(0, 16);
const respList = (all) => Object.entries(all || {}).map(([v, x]) => { const r = parse(x); return r ? { rid: ridOf(v), at: r.at, ...(r.edited ? { edited: r.edited } : {}), a: r.a || {} } : null; }).filter(Boolean).sort((x, y) => String(y.at).localeCompare(String(x.at)));

async function formRoute(req, res, db, formId, qs) {
  const prev = parse(await db.hget(FORM_KEY, formId));
  if (req.method === "GET") {
    if (!prev) return send(res, 404, { error: "Esse formulário não existe mais." });
    const all = (await db.hgetall(respKey(formId))) || {}, f = formMeta(prev, Object.keys(all).length);
    if (isEditor(req)) return send(res, 200, { form: f, responses: respList(all), view: cleanView(parse(await db.hget(FORMVIEW_KEY, formId))) }, { "Cache-Control": "no-store" });
    if (prev.results === "public") return send(res, 200, { form: f, summary: summarize(prev, respList(all)) }, { "Cache-Control": "no-store" });
    return send(res, 200, { form: f }, { "Cache-Control": "no-store" });
  }
  if (req.method === "POST") { // one person's answers
    if (!requireDb(res)) return;
    const body = (await readBody(req)) || {}, voter = String(body.voter || "");
    if (!/^[a-z0-9-]{16,64}$/i.test(voter)) return send(res, 400, { error: "Não foi possível enviar a resposta." });
    if (!prev) return send(res, 404, { error: "Esse formulário não existe mais." });
    if (!formOpen(prev)) return send(res, 400, { error: "Esse formulário já foi encerrado." });
    const c = cleanAnswers(prev, body.answers);
    if (c.error) return send(res, 400, { error: c.error, question: c.question });
    const had = parse(await db.hget(respKey(formId), voter));
    if (had && !prev.edit) return send(res, 409, { error: "Você já respondeu este formulário." });
    if (!had) {
      const n0 = Object.keys((await db.hgetall(respKey(formId))) || {}).length;
      if (n0 >= MAX_RESPONSES) return send(res, 400, { error: "Este formulário já recebeu o máximo de respostas." });
      // a few per network, so clearing the browser isn't enough to answer again and again
      const days = prev.closesAt ? Math.max(1, Math.ceil((Date.parse(prev.closesAt) - Date.now()) / 864e5) + 1) : 365;
      const nk = `mujin:formnet:${formId}:${netOf(req)}`, n = await db.incr(nk);
      if (n === 1) await db.expire(nk, days * 86400);
      if (n > FORM_IP_LIMIT) return send(res, 429, { error: "Muitas respostas vindas da mesma rede neste formulário." });
    }
    const now = new Date().toISOString();
    await db.hset(respKey(formId), { [voter]: JSON.stringify({ at: had ? had.at : now, ...(had ? { edited: now } : {}), a: c.a }) });
    if (!had) await statInc(db, { answers: 1 });
    return send(res, 200, { ok: true, edited: !!had, answers: c.a });
  }
  if (!checkAuth(req, res)) return;
  if (!requireDb(res)) return;
  if (req.method === "PUT" && (qs.get("view") || (req.query && req.query.view))) { // the dashboard's adjustments (password)
    if (!prev) return send(res, 404, { error: "Esse formulário não existe mais." });
    const body = (await readBody(req)) || {}, view = cleanView(body.view);
    if (Object.keys(view.q).length) await db.hset(FORMVIEW_KEY, { [formId]: JSON.stringify(view) }); else await db.hdel(FORMVIEW_KEY, formId);
    return send(res, 200, { view });
  }
  if (req.method === "PUT") {
    const body = (await readBody(req)) || {};
    const f = cleanForm({ ...(body.form || {}), id: formId }, prev);
    if (!f) return send(res, 400, { error: "O formulário precisa de um título e de pelo menos uma pergunta (escolhas com duas opções ou mais)." });
    await db.hset(FORM_KEY, { [formId]: JSON.stringify(f) });
    const d = !prev ? [f.desc || "", ...f.questions.map((q) => "+ " + q.text)]
      : [prev.title !== f.title && `Título: ${f.title}`, !!prev.closed !== !!f.closed && (f.closed ? "Encerrado" : "Reaberto"),
        (prev.results || "") !== f.results && (f.results === "public" ? "Resumo das respostas visível para todos" : "Respostas só para quem edita"),
        ...f.questions.filter((q) => !prev.questions.some((x) => x.id === q.id)).map((q) => "+ " + q.text),
        ...prev.questions.filter((q) => !f.questions.some((x) => x.id === q.id)).map((q) => "− " + q.text),
        ...f.questions.filter((q) => { const o = prev.questions.find((x) => x.id === q.id); return o && JSON.stringify(o) !== JSON.stringify(q); }).map((q) => "Pergunta alterada: " + q.text)].filter(Boolean);
    await logChange(req, { area: "enquetes", action: prev ? "formulário editado" : "formulário criado", title: f.title, details: d.filter(Boolean).length ? d.filter(Boolean) : ["Salvo sem mudanças"], undo: [fieldOp(FORM_KEY, formId, prev, f)] });
    const all = (await db.hgetall(respKey(formId))) || {};
    return send(res, 200, { form: formMeta(f, Object.keys(all).length), responses: respList(all) });
  }
  if (req.method === "DELETE") {
    const all = (await db.hgetall(respKey(formId))) || {};
    const rid = String(qs.get("resp") || (req.query && req.query.resp) || "");
    if (rid) { // one answer (spam, a test)
      const voter = Object.keys(all).find((v) => ridOf(v) === rid);
      if (!voter) return send(res, 404, { error: "Essa resposta não existe mais." });
      await db.hdel(respKey(formId), voter);
      await logChange(req, { area: "enquetes", action: "resposta excluída", title: prev ? prev.title : formId, details: [], undo: [fieldOp(respKey(formId), voter, all[voter], null)] });
      const left = (await db.hgetall(respKey(formId))) || {};
      return send(res, 200, { form: prev ? formMeta(prev, Object.keys(left).length) : null, responses: respList(left) });
    }
    const viewRaw = await db.hget(FORMVIEW_KEY, formId);
    await db.hdel(FORM_KEY, formId); await db.del(respKey(formId)); await db.hdel(FORMVIEW_KEY, formId);
    if (prev) await logChange(req, { area: "enquetes", action: "formulário excluído", title: prev.title, details: [plural(Object.keys(all).length)], undo: [fieldOp(FORM_KEY, formId, prev, null), { key: respKey(formId), hash: true, before: all, after: {} }, ...(viewRaw ? [fieldOp(FORMVIEW_KEY, formId, viewRaw, null)] : [])] });
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { error: "Método não permitido." });
}
const plural = (n) => n + (n === 1 ? " resposta" : " respostas");

export default async function handler(req, res) {
  const db = redis();
  const qs = new URL(req.url, "http://x").searchParams;
  const id = String((req.query && req.query.id) || qs.get("id") || ""), fid = String((req.query && req.query.folder) || qs.get("folder") || "");
  const formId = String((req.query && req.query.form) || qs.get("form") || "");
  try {
    if (formId) {
      if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(formId)) return send(res, 400, { error: "Formulário inválido." });
      return await formRoute(req, res, db, formId, qs);
    }
    if (req.method === "GET") {
      const all = (await db.hgetall(POLL_KEY)) || {};
      const polls = await Promise.all(Object.keys(all).map((k) => load(db, k)));
      const folders = Object.values((await db.hgetall(FOLDER_KEY)) || {}).map(parse).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const editor = isEditor(req), byId = Object.fromEntries(folders.map((f) => [f.id, f]));
      const rawForms = Object.values((await db.hgetall(FORM_KEY)) || {}).map(parse).filter(Boolean);
      const forms = await Promise.all(rawForms.map(async (f) => formMeta(f, Object.keys((await db.hgetall(respKey(f.id))) || {}).length)));
      return send(res, 200, { polls: polls.filter(Boolean).map((p) => forPublic(p, byId[p.folder], editor)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), folders, forms: forms.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }, editor ? { "Cache-Control": "no-store" } : readCache(req, 20));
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
      await statInc(db, { votes: 1 });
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
