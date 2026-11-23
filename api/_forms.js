// Formulários (in the Enquetes tab): validation, answers and the public summary. Pure functions, tested in
// tests/forms.test.mjs; the route is /api/polls?form=<id> (no new serverless function).
// A form: { id, title, desc?, questions: [{ id, type, text, help?, required?, options?, max?, lo?, hi? }], createdAt,
//           closesAt?, closed?, results: "editors" | "public", edit (people may change their answer while it's open) }
// Answers live apart, one hash per form: voter id -> { at, a: { [question id]: value } }.
export const FORM_KEY = "mujin:forms";
export const respKey = (id) => "mujin:formresp:" + id;
export const Q_TYPES = ["short", "long", "single", "select", "multi", "scale", "number"];
// choices: one (buttons, or a drop-down list) or several; "Outro" (when the question allows it) is the person's own
// text, kept as "__other:<text>"
export const isChoice = (t) => t === "single" || t === "select" || t === "multi";
export const OTHER = "__other:";
export const MAX_QUESTIONS = 30, MAX_OPTIONS = 30, FORM_IP_LIMIT = 5, MAX_RESPONSES = 10000;

const str = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const text = (v, max) => String(v == null ? "" : v).replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
const ISO = (v) => (typeof v === "string" && v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const nextId = (list, re, pre) => { let n = 1; for (const x of list || []) { const m = String(x && x.id).match(re); if (m && Number(m[1]) >= n) n = Number(m[1]) + 1; } return () => pre + n++; };

// what an editor sends -> a clean form (null without a title or a question). Questions and options keep their ids,
// so editing a text keeps the answers already given; new ones get the next free id.
export function cleanForm(f, prev) {
  if (!f || typeof f !== "object" || !ID.test(String(f.id || ""))) return null;
  const title = str(f.title, 120); if (!title) return null;
  const prevQ = (prev && prev.questions) || [], newQ = nextId(prevQ.concat(Array.isArray(f.questions) ? f.questions : []), /^q(\d{1,4})$/, "q");
  const usedQ = new Set(), questions = [];
  for (const q of (Array.isArray(f.questions) ? f.questions : []).slice(0, MAX_QUESTIONS)) {
    const qt = str(q && q.text, 200); if (!qt) continue;
    const type = Q_TYPES.includes(q.type) ? q.type : "short";
    let id = /^q\d{1,4}$/.test(String(q.id || "")) ? String(q.id) : "";
    if (!id || usedQ.has(id)) id = newQ();
    usedQ.add(id);
    const out = { id, type, text: qt };
    const help = str(q.help, 200); if (help) out.help = help;
    if (q.required) out.required = true;
    if (isChoice(type)) {
      const pq = prevQ.find((x) => x.id === id), newO = nextId(((pq && pq.options) || []).concat(Array.isArray(q.options) ? q.options : []), /^o(\d{1,4})$/, "o"), usedO = new Set();
      out.options = [];
      for (const o of (Array.isArray(q.options) ? q.options : []).slice(0, MAX_OPTIONS)) {
        const ot = str(o && (typeof o === "string" ? o : o.text), 100); if (!ot) continue;
        let oid = o && typeof o === "object" && /^o\d{1,4}$/.test(String(o.id || "")) ? String(o.id) : "";
        if (!oid || usedO.has(oid)) oid = newO();
        usedO.add(oid); out.options.push({ id: oid, text: ot });
      }
      if (q.other) out.other = true;
      if (out.options.length + (out.other ? 1 : 0) < 2) continue; // a choice needs two options ("Outro" counts)
    }
    if (type === "scale") { out.max = Number(q.max) === 10 ? 10 : 5; const lo = str(q.lo, 40), hi = str(q.hi, 40); if (lo) out.lo = lo; if (hi) out.hi = hi; }
    questions.push(out);
  }
  if (!questions.length) return null;
  const desc = text(f.desc, 1000), closesAt = ISO(f.closesAt);
  return { id: String(f.id), title, ...(desc ? { desc } : {}), questions, createdAt: (prev && prev.createdAt) || new Date().toISOString(),
    results: f.results === "public" ? "public" : "editors", edit: f.edit !== false, ...(closesAt ? { closesAt } : {}), ...(f.closed ? { closed: true } : {}) };
}
export const formOpen = (f, now = Date.now()) => !f.closed && !(f.closesAt && Date.parse(f.closesAt) <= now);

// "Outro: …" as given -> "__other:<text>" (empty when the question has no "Outro" or nothing was written)
const otherOf = (q, v) => { if (!q.other || typeof v !== "string" || !v.startsWith(OTHER)) return ""; const t = str(v.slice(OTHER.length), 200); return t ? OTHER + t : ""; };
// one person's answers -> { a } with only valid values, or { error } naming the first required question left empty
export function cleanAnswers(form, a) {
  a = a && typeof a === "object" ? a : {};
  const out = {};
  for (const q of form.questions) {
    let v = a[q.id];
    if (q.type === "short") v = str(v, 300);
    else if (q.type === "long") v = text(v, 3000);
    else if (q.type === "single" || q.type === "select") v = q.options.some((o) => o.id === v) ? v : otherOf(q, v);
    else if (q.type === "multi") {
      const arr = Array.isArray(v) ? v : [], oth = arr.map((x) => otherOf(q, x)).find(Boolean);
      v = [...new Set(arr.filter((x) => q.options.some((o) => o.id === x)))].concat(oth ? [oth] : []);
    }
    else if (q.type === "scale") v = Number.isInteger(Number(v)) && v !== "" && v != null && Number(v) >= 1 && Number(v) <= q.max ? Number(v) : null;
    else if (q.type === "number") v = v !== "" && v != null && Number.isFinite(Number(v)) && Math.abs(Number(v)) < 1e12 ? Number(v) : null;
    const empty = v == null || v === "" || (Array.isArray(v) && !v.length);
    if (empty) { if (q.required) return { error: `Responda: “${q.text}”.`, question: q.id }; continue; }
    out[q.id] = v;
  }
  if (!Object.keys(out).length) return { error: "Responda pelo menos uma pergunta." };
  return { a: out };
}

// what visitors see of the answers when the form shows them: counts for the choices, scales and numbers; no texts
export function summarize(form, responses) {
  const list = responses.map((r) => (r && r.a) || {});
  const out = { total: list.length, questions: {} };
  for (const q of form.questions) {
    const given = list.map((a) => a[q.id]).filter((v) => v != null && v !== "" && !(Array.isArray(v) && !v.length));
    const s = { answered: given.length };
    if (isChoice(q.type)) {
      s.counts = Object.fromEntries(q.options.map((o) => [o.id, given.filter((v) => (Array.isArray(v) ? v.includes(o.id) : v === o.id)).length]));
      if (q.other) s.counts.__other = given.filter((v) => (Array.isArray(v) ? v : [v]).some((x) => String(x).startsWith(OTHER))).length;
    }
    if (q.type === "scale") s.counts = Object.fromEntries(Array.from({ length: q.max }, (_, i) => [i + 1, given.filter((v) => v === i + 1).length]));
    if (q.type === "scale" || q.type === "number") { const nums = given.map(Number); s.avg = nums.length ? nums.reduce((x, y) => x + y, 0) / nums.length : null; }
    out.questions[q.id] = s;
  }
  return out;
}
// the list of forms, as each caller sees it: everyone gets the questions and how many answered
export const formMeta = (f, count) => ({ ...f, count, open: formOpen(f) });

// How editors chose to show one form's text answers in the dashboard (juntar, ignorar, renomear, tirar do grupo, não
// juntar parecidas): kept apart from the answers, which never change. { q: { [question id]: { off, split, merge,
// ignore, rename } } }
export const FORMVIEW_KEY = "mujin:formview";
export function cleanView(v) {
  const out = {}, q = v && typeof v === "object" && v.q && typeof v.q === "object" ? v.q : {};
  const s = (x, n) => String(x == null ? "" : x).slice(0, n);
  for (const [id, o] of Object.entries(q).slice(0, MAX_QUESTIONS)) {
    if (!/^q\d{1,4}$/.test(id) || !o || typeof o !== "object") continue;
    const c = {};
    if (o.off) c.off = true;
    const split = (Array.isArray(o.split) ? o.split : []).map((x) => s(x, 300).trim()).filter(Boolean).slice(0, 300); if (split.length) c.split = [...new Set(split)];
    const merge = (Array.isArray(o.merge) ? o.merge : []).filter((p) => Array.isArray(p) && p.length === 2).map((p) => [s(p[0], 300), s(p[1], 300)]).filter((p) => p[0] && p[1]).slice(0, 300); if (merge.length) c.merge = merge;
    const ignore = (Array.isArray(o.ignore) ? o.ignore : []).map((x) => s(x, 610)).filter(Boolean).slice(0, 500); if (ignore.length) c.ignore = [...new Set(ignore)];
    const rename = Object.entries(o.rename && typeof o.rename === "object" ? o.rename : {}).map(([k, n]) => [s(k, 300), s(n, 80).trim()]).filter(([k, n]) => k && n).slice(0, 300); if (rename.length) c.rename = Object.fromEntries(rename);
    if (Object.keys(c).length) out[id] = c;
  }
  return { q: out };
}
