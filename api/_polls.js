// Polls ("Enquetes"): validation and the public shape. Pure functions, tested in tests/polls.test.mjs.
// A poll: { id, question, options: [{ id, text }], createdAt, closesAt?, closed? }; the votes live apart (a hash of counts).
export const POLL_KEY = "mujin:polls";                    // hash: poll id -> JSON
export const voteKey = (id) => "mujin:pollvotes:" + id;   // hash: option id -> count
export const IP_LIMIT = 3;                                 // votes per network per poll (a family on one Wi-Fi can still vote)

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
  for (const o of (Array.isArray(p.options) ? p.options : []).slice(0, 10)) {
    const text = str(o && (typeof o === "string" ? o : o.text), 100); if (!text) continue;
    let id = o && typeof o === "object" && /^o\d{1,3}$/.test(String(o.id || "")) ? String(o.id) : "";
    if (!id || used.has(id)) id = "o" + next++;
    used.add(id); out.push({ id, text });
  }
  if (out.length < 2) return null;
  const closesAt = ISO(p.closesAt);
  return { id: String(p.id), question, options: out, createdAt: (prev && prev.createdAt) || ISO(p.createdAt) || new Date().toISOString(), ...(closesAt ? { closesAt } : {}), ...(p.closed ? { closed: true } : {}) };
}
// closed by hand, or its end date passed
export const isOpen = (p, now = Date.now()) => !p.closed && !(p.closesAt && Date.parse(p.closesAt) <= now);
// the poll with its counts, as everyone sees it
export function withVotes(p, counts) {
  const options = p.options.map((o) => ({ ...o, votes: Math.max(0, Number((counts || {})[o.id]) || 0) }));
  return { ...p, options, total: options.reduce((n, o) => n + o.votes, 0), open: isOpen(p) };
}
