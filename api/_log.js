// Change log ("Modificações"): every write to the site is written down with the time, who did it (the name
// typed in the browser, if any), what part of the site it touched and what changed, in plain Portuguese.
// The describe* functions are pure (tested in tests/log.test.mjs); logChange stores one entry.
import { randomBytes } from "node:crypto";
import { redis } from "./_lib.js";

export const LOG_KEY = "mujin:log"; // list, newest first
export const LOG_MAX = 1000;        // the oldest entries go away after this
// Undo: a change can carry what it did, as "ops" ({ key, field, before, after }: one field of a hash, as objects,
// null = absent; or { key, hash: true, before, after }: a whole hash, e.g. a poll's votes). They are kept apart
// (they can be large, e.g. the agenda) for UNDO_DAYS, under UNDO_PREFIX + the entry's id.
export const UNDO_PREFIX = "mujin:undo:", UNDO_DAYS = 30;

const fmt = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "—");
const epLabel = (e) => (e ? (e.num != null ? "Ep. " + e.num : "Episódio especial") + (e.guest ? " · " + e.guest : "") : "Episódio");
// "Song — Artist feat. X" for each song (feat rows go with the song above them)
function songs(e) {
  const out = [];
  for (const c of (e && e.covers) || []) {
    if (c.feat && out.length) out[out.length - 1].feats.push(c.artist);
    else out.push({ song: c.song || "(sem título)", artist: c.artist, feats: [] });
  }
  return out.map((p) => `${p.song} — ${p.artist}${p.feats.length ? " feat. " + p.feats.join(", ") : ""}`);
}

export function describeEpisode(old, nw) {
  if (!old && nw) return { area: "episodios", action: "criado", title: epLabel(nw), details: songs(nw).map((s) => "+ " + s) };
  if (old && !nw) return { area: "episodios", action: "excluído", title: epLabel(old), details: songs(old).map((s) => "− " + s) };
  const d = [];
  if (old.num !== nw.num) d.push(`Número: ${old.num ?? "—"} → ${nw.num ?? "—"}`);
  if ((old.guest || "") !== (nw.guest || "")) d.push(`Convidado: ${old.guest || "—"} → ${nw.guest || "—"}`);
  if ((old.liveDate || "") !== (nw.liveDate || "")) d.push(`Data da live: ${fmt(old.liveDate)} → ${fmt(nw.liveDate)}`);
  if ((old.videoDate || "") !== (nw.videoDate || "")) d.push(`Data do vídeo: ${fmt(old.videoDate)} → ${fmt(nw.videoDate)}`);
  if ((old.vodUrl || "") !== (nw.vodUrl || "")) d.push(!old.vodUrl ? "Link do react adicionado" : !nw.vodUrl ? "Link do react removido" : "Link do react alterado");
  const a = songs(old), b = songs(nw);
  const gone = a.filter((s) => !b.includes(s)), added = b.filter((s) => !a.includes(s));
  d.push(...gone.map((s) => "− " + s), ...added.map((s) => "+ " + s));
  if (!gone.length && !added.length && a.join("|") !== b.join("|")) d.push("Ordem das músicas alterada");
  if (!gone.length && !added.length && JSON.stringify(old.covers || []) !== JSON.stringify(nw.covers || []) && a.join("|") === b.join("|")) d.push("Marcação de internacional alterada");
  return { area: "episodios", action: "editado", title: epLabel(nw), details: d.length ? d : ["Salvo sem mudanças"] };
}

const STATUS = { watching: "Vendo/jogando", todo: "Não iniciado", paused: "Pausado", done: "Finalizado", dropped: "Dropado" };
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const wd = (date) => WD[new Date(Date.parse(date + "T12:00:00Z")).getUTCDay()] || "";
// The live calendar and the Reacts list. The counters kept by the history (seen, last…) follow the progress, so they
// are not listed on their own.
export function describeAgenda(old, nw) {
  // nothing saved before: the site was showing the first version (from the spreadsheet), so there is nothing to compare
  if (!old) return { area: "agenda", action: "editado", title: "Agenda e Reacts", details: [`Agenda salva no site pela primeira vez (${(nw.contents || []).length} conteúdos nos Reacts, ${(nw.links || []).length} links)`] };
  const o = old, d = [], parts = new Set();
  // ---- Reacts do Incentive
  const before = new Map((o.contents || []).map((c) => [c.id, c]));
  const after = new Map((nw.contents || []).map((c) => [c.id, c]));
  for (const [id, c] of after) {
    const p = before.get(id);
    if (!p) { d.push(`Novo nos Reacts: ${c.name} (${c.type})`); parts.add("reacts"); continue; }
    const ch = [];
    if (p.name !== c.name) ch.push(`nome: ${p.name} → ${c.name}`);
    if (p.type !== c.type) ch.push(`tipo: ${p.type} → ${c.type}`);
    if ((p.progress || "") !== (c.progress || "")) ch.push(`${p.progress || "—"} → ${c.progress || "—"}`);
    if (p.status !== c.status) ch.push(`${STATUS[p.status] || p.status} → ${STATUS[c.status] || c.status}`);
    if ((p.img || "") !== (c.img || "")) ch.push("capa alterada");
    if ((p.total || 0) !== (c.total || 0)) ch.push(`total: ${p.total || "automático"} → ${c.total || "automático"}`);
    if ((p.started || "") !== (c.started || "") && !(!p.started && c.started && p.status === "todo")) ch.push(`começou em ${fmt(c.started)}`);
    if (ch.length) { d.push(`${c.name}: ${ch.join(" · ")}`); parts.add("reacts"); }
  }
  for (const [id, p] of before) if (!after.has(id)) { d.push(`Saiu dos Reacts: ${p.name}`); parts.add("reacts"); }
  // ---- the week
  const ow = o.week || [], nwk = nw.week || [];
  if (ow.length && nwk.length && ow[0].date !== nwk[0].date) { d.push(`Semana: ${fmt(ow[0].date)} → ${fmt(nwk[0].date)} a ${fmt(nwk[6] && nwk[6].date)}`); parts.add("semana"); }
  else {
    const days = nwk.filter((day, i) => JSON.stringify(day) !== JSON.stringify(ow[i] || {}));
    if (days.length) {
      parts.add("semana");
      for (const day of days.slice(0, 7)) d.push(`${wd(day.date)} ${fmt(day.date).slice(0, 5)}: ${day.off ? "sem live" : `${day.start || "?"}–${day.end || "?"} · ${day.items.length} ${day.items.length === 1 ? "item" : "itens"}`}`);
    }
  }
  // ---- official links
  const ol = new Map((o.links || []).map((l) => [l.label, l.url])), nl = new Map((nw.links || []).map((l) => [l.label, l.url]));
  const lch = [...[...nl.keys()].filter((k) => !ol.has(k)).map((k) => "+ " + k), ...[...ol.keys()].filter((k) => !nl.has(k)).map((k) => "− " + k), ...[...nl.keys()].filter((k) => ol.has(k) && ol.get(k) !== nl.get(k)).map((k) => k + " (endereço)")];
  if (lch.length) { d.push("Links: " + lch.join(", ")); parts.add("links"); }
  const title = parts.size === 1 ? { reacts: "Conteúdos e Reacts", semana: "Agenda da semana", links: "Links da live" }[[...parts][0]] : parts.size ? "Agenda e Conteúdos" : "Agenda";
  return { area: "agenda", action: "editado", title, details: d.length ? d : ["Salvo sem mudanças"] };
}

export function describeGroup(old, nw) {
  if (!old && nw) return { area: "grupos", action: "criado", title: nw.name, details: nw.members.length ? ["Integrantes: " + nw.members.map((m) => m.name).join(", ")] : [] };
  if (old && !nw) return { area: "grupos", action: "excluído", title: old.name, details: [] };
  const d = [];
  if (old.name !== nw.name) d.push(`Nome: ${old.name} → ${nw.name}`);
  const om = (old.members || []).map((m) => m.name), nm = (nw.members || []).map((m) => m.name);
  const add = nm.filter((x) => !om.includes(x)), rem = om.filter((x) => !nm.includes(x));
  if (add.length) d.push("+ " + add.join(", "));
  if (rem.length) d.push("− " + rem.join(", "));
  if ((old.aliases || []).join("|") !== (nw.aliases || []).join("|")) d.push("Outros nomes: " + ((nw.aliases || []).join(", ") || "—"));
  if ((old.debut || null) !== (nw.debut || null)) d.push(`Estreia: ${old.debut || "—"} → ${nw.debut || "—"}`);
  if ((old.genManual || null) !== (nw.genManual || null)) d.push(`Geração à mão: ${old.genManual ? old.genManual + "ª" : "—"} → ${nw.genManual ? nw.genManual + "ª" : "—"}`);
  if (!!old.complete !== !!nw.complete) d.push(nw.complete ? "Lista de integrantes completa" : "Lista de integrantes incompleta");
  return { area: "grupos", action: "editado", title: nw.name, details: d.length ? d : ["Salvo sem mudanças"] };
}

export function describeMarathon(old, nw) {
  const os = new Map(((old && old.skip) || []).map((s) => [s.n, s.note || ""])), ns = new Map((nw.skip || []).map((s) => [s.n, s.note || ""]));
  const d = [];
  for (const [n, note] of ns) if (!os.has(n)) d.push(`Ep. ${n} não conta${note ? " (" + note + ")" : ""}`);
  for (const [n] of os) if (!ns.has(n)) d.push(`Ep. ${n} volta a contar`);
  if (((old && old.lastEp) || 0) !== (nw.lastEp || 0)) d.push(`Episódios lançados: ${(old && old.lastEp) || "—"} → ${nw.lastEp || "—"}`);
  return { area: "episodios", action: "editado", title: "Guia de maratona", details: d.length ? d : ["Salvo sem mudanças"] };
}

// the name typed in "Seu nome" (header x-editor): short, no control characters
const who = (req) => String((req && req.headers && req.headers["x-editor"]) || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 40);
const clip = (s, n) => String(s || "").slice(0, n);

// Never fails the request it belongs to: a change that was saved must not look failed because of the log.
export async function logChange(req, e) {
  if (!e) return;
  try {
    const entry = { id: randomBytes(6).toString("hex"), at: new Date().toISOString(), who: (() => { try { return decodeURIComponent(who(req)); } catch { return who(req); } })(), area: e.area, action: e.action, title: clip(e.title, 120), details: (e.details || []).slice(0, 25).map((x) => clip(x, 200)) };
    const db = redis();
    const ops = (e.undo || []).filter(Boolean);
    if (ops.length) {
      await db.set(UNDO_PREFIX + entry.id, JSON.stringify({ area: entry.area, title: entry.title, at: entry.at, ops }), { ex: UNDO_DAYS * 86400 });
      entry.undo = true;
    }
    await db.lpush(LOG_KEY, JSON.stringify(entry));
    await db.ltrim(LOG_KEY, 0, LOG_MAX - 1);
  } catch (err) { console.error("log", err && err.message); }
}

// ---------------------------------------------------------------- undo
const asObj = (v) => { if (v == null) return null; if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return v; } };
const same = (a, b) => JSON.stringify(asObj(a)) === JSON.stringify(asObj(b));
// one field written by a route: what was there and what is there now
// a described change (or null: nothing to write) with what undoes it
export const withUndo = (d, ops) => (d ? { ...d, undo: ops } : d);
export const fieldOp = (key, field, before, after) => ({ key, field, before: asObj(before), after: asObj(after) });
// Put things back as they were before change `id`. Refused (409) when something it touched changed again
// afterwards: undoing then would also throw away the newer change. Writes its own entry, which can be undone too.
export async function undoChange(req, id) {
  if (!/^[0-9a-f]{12}$/.test(String(id || ""))) return { status: 400, error: "Modificação inválida." };
  const db = redis();
  const snap = asObj(await db.get(UNDO_PREFIX + id));
  if (!snap || !Array.isArray(snap.ops)) return { status: 410, error: `Não dá mais para desfazer esta modificação (ela fica disponível por ${UNDO_DAYS} dias e só uma vez).` };
  for (const op of snap.ops) {
    if (op.hash) continue; // whole hashes (votes) keep changing on their own: not a conflict
    if (!same(await db.hget(op.key, op.field), op.after)) return { status: 409, error: "Isso foi alterado de novo depois desta modificação. Desfaça primeiro as modificações mais recentes dele." };
  }
  for (const op of snap.ops) {
    if (op.hash) { await db.del(op.key); if (op.before && Object.keys(op.before).length) await db.hset(op.key, op.before); }
    else if (op.before == null) await db.hdel(op.key, op.field);
    else await db.hset(op.key, { [op.field]: JSON.stringify(op.before) });
  }
  await db.del(UNDO_PREFIX + id);
  const when = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(snap.at));
  await logChange(req, { area: snap.area, action: "desfeito", title: snap.title, details: ["Voltou como estava antes da modificação de " + when],
    undo: snap.ops.map((op) => ({ ...op, before: op.after, after: op.before })) });
  return { status: 200, area: snap.area };
}
