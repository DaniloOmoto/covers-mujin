// Polls ("Enquetes"): validation and the public shape. Pure functions, tested in tests/polls.test.mjs.
// A poll: { id, question, options: [{ id, text }], createdAt, folder? (a folder id), closesAt?, closed? }
// A folder ("pasta"), shown as a card that holds polls, e.g. an awards show with one poll per category:
// { id, name, desc?, createdAt }; the votes live apart (a hash of counts).
export const POLL_KEY = "mujin:polls";                    // hash: poll id -> JSON
export const FOLDER_KEY = "mujin:pollfolders";            // hash: folder id -> JSON
export const voteKey = (id) => "mujin:pollvotes:" + id;   // hash: option id -> count
export const IP_LIMIT = 3;                                 // votes per network per poll (a family on one Wi-Fi can still vote)
export const MAX_OPTIONS = 40;
// who sees the results: "voted" (everyone, after voting or once it ends: the default) or "hidden" (only who edits)
export const RESULTS = ["voted", "hidden"];
const cleanResults = (v) => (RESULTS.includes(v) && v !== "voted" ? { results: v } : {});

const str = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
const ISO = (v) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

// what an editor sends -> a clean poll (null when it isn't one). Options keep their ids, so editing the text of an
// option keeps its votes; new options get the next free id.
export function cleanPoll(p, prev) {
  if (!p || typeof p !== "object" || !ID.test(String(p.id || ""))) return null;
  const question = str(p.question, 200); if (!question) return null;
  const used = new Set(), out = [];
  let next = 1;
  for (const o of ((prev && prev.options) || [])) { const n = Number(String(o.id).replace(/^o/, "")); if (n >= next) next = n + 1; }
  for (const o of (Array.isArray(p.options) ? p.options : []).slice(0, MAX_OPTIONS)) {
    const text = str(o && (typeof o === "string" ? o : o.text), 100); if (!text) continue;
    let id = o && typeof o === "object" && /^o\d{1,4}$/.test(String(o.id || "")) ? String(o.id) : "";
    if (!id || used.has(id)) id = "o" + next++;
    used.add(id); out.push({ id, text });
  }
  if (out.length < 2) return null;
  const closesAt = ISO(p.closesAt), folder = ID.test(String(p.folder || "")) ? String(p.folder) : "";
  return { id: String(p.id), question, options: out, createdAt: (prev && prev.createdAt) || ISO(p.createdAt) || new Date().toISOString(), ...(folder ? { folder } : {}), ...cleanResults(p.results), ...(closesAt ? { closesAt } : {}), ...(p.closed ? { closed: true } : {}) };
}
// closed by hand, or its end date passed
export const isOpen = (p, now = Date.now()) => !p.closed && !(p.closesAt && Date.parse(p.closesAt) <= now);
// the poll with its counts, as everyone sees it
export function withVotes(p, counts) {
  const options = p.options.map((o) => ({ ...o, votes: Math.max(0, Number((counts || {})[o.id]) || 0) }));
  return { ...p, options, total: options.reduce((n, o) => n + o.votes, 0), open: isOpen(p) };
}
// what an editor sends for a folder -> a clean folder (null without a name)
export function cleanFolder(f, prev) {
  if (!f || typeof f !== "object" || !ID.test(String(f.id || ""))) return null;
  const name = str(f.name, 80); if (!name) return null;
  const desc = String(f.desc == null ? "" : f.desc).replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 400);
  return { id: String(f.id), name, ...(desc ? { desc } : {}), ...cleanResults(f.results), createdAt: (prev && prev.createdAt) || new Date().toISOString() };
}
// the rule that applies to a poll: a card's rule covers all its categories
export const resultsRule = (p, folder) => (folder ? folder.results : p.results) || "voted";
// what a visitor gets: without the counts when the results are only for who edits
export function forPublic(p, folder, editor) {
  const rule = resultsRule(p, folder);
  if (editor || rule !== "hidden") return { ...p, rule };
  return { ...p, rule, options: p.options.map(({ id, text }) => ({ id, text })), total: null, hiddenResults: true };
}
