// Shared helpers for the API routes (files starting with "_" are not routes on Vercel).
import { Redis } from "@upstash/redis";
import { timingSafeEqual, createHash } from "node:crypto";

export const EP_KEY = "mujin:episodes"; // hash: episode id -> JSON
export const GROUP_KEY = "mujin:groups"; // hash: group id -> JSON
export const SETTINGS_KEY = "mujin:settings"; // hash: name -> JSON (marathon: episodes that don't count, last episode released; agenda: the live calendar)

let memStore = null;
function memoryRedis() {
  // Local fallback when no database is configured (e.g. `vercel dev` before linking Redis).
  if (!memStore) memStore = { kv: new Map(), hashes: new Map(), lists: new Map() };
  const { kv, hashes, lists } = memStore;
  return {
    async hgetall(key) { const h = hashes.get(key); return h && h.size ? Object.fromEntries(h) : null; },
    async hset(key, obj) { const h = hashes.get(key) || new Map(); for (const [f, v] of Object.entries(obj)) h.set(f, v); hashes.set(key, h); return Object.keys(obj).length; },
    async hget(key, field) { const h = hashes.get(key); return h && h.has(field) ? h.get(field) : null; },
    async hdel(key, ...fields) { const h = hashes.get(key); let n = 0; if (h) for (const f of fields) n += h.delete(f) ? 1 : 0; return n; },
    async del(key) { hashes.delete(key); kv.delete(key); lists.delete(key); return 1; },
    async get(key) { const e = kv.get(key); if (!e) return null; if (e.exp && e.exp < Date.now()) { kv.delete(key); return null; } return e.v; },
    async set(key, v, opts) {
      if (opts && opts.nx && (await this.get(key)) != null) return null; // only if it doesn't exist yet
      kv.set(key, { v, exp: opts && opts.ex ? Date.now() + opts.ex * 1000 : 0 }); return "OK";
    },
    async incr(key) { const n = Number((await this.get(key)) || 0) + 1; const e = kv.get(key); kv.set(key, { v: String(n), exp: e ? e.exp : 0 }); return n; },
    async expire(key, secs) { const e = kv.get(key); if (e) e.exp = Date.now() + secs * 1000; return e ? 1 : 0; },
    async hincrby(key, field, by) { const h = hashes.get(key) || new Map(); const n = Number(h.get(field) || 0) + by; h.set(field, String(n)); hashes.set(key, h); return n; },
    async mget(...keys) { return Promise.all(keys.map((k) => this.get(k))); },
    // lists (the change log): newest first, like Redis
    async lpush(key, ...vals) { const l = lists.get(key) || []; l.unshift(...vals.reverse()); lists.set(key, l); return l.length; },
    async ltrim(key, start, stop) { const l = lists.get(key) || []; lists.set(key, l.slice(start, stop + 1)); return "OK"; },
    async lrange(key, start, stop) { const l = lists.get(key) || []; return l.slice(start, stop < 0 ? undefined : stop + 1); },
  };
}

// Find the database settings. Vercel's integrations sometimes add a prefix to the names
// (e.g. STORAGE_KV_REST_API_URL), so look for any variable that ends with the expected name.
function envEnding(names) {
  for (const n of names) if (process.env[n]) return process.env[n];
  const re = new RegExp("(^|_)(" + names.join("|") + ")$");
  for (const [k, v] of Object.entries(process.env)) if (v && re.test(k)) return v;
  return null;
}
function tcpRedis(url) {
  // Plain Redis connection (REDIS_URL / KV_URL), for stores that don't offer the REST API.
  let ready = null;
  const conn = async () => {
    if (!ready) ready = (async () => {
      const { createClient } = await import("redis");
      const c = createClient({ url });
      c.on("error", (e) => console.error("redis", e && e.message));
      await c.connect();
      return c;
    })().catch((e) => { ready = null; throw e; });
    return ready;
  };
  return {
    async hgetall(key) { const r = await (await conn()).hGetAll(key); return r && Object.keys(r).length ? r : null; },
    async hset(key, obj) { return (await conn()).hSet(key, obj); },
    async hget(key, field) { return (await conn()).hGet(key, field); },
    async hdel(key, ...fields) { return (await conn()).hDel(key, fields); },
    async del(key) { return (await conn()).del(key); },
    async get(key) { return (await conn()).get(key); },
    async set(key, v, opts) { const o = {}; if (opts && opts.ex) o.EX = opts.ex; if (opts && opts.nx) o.NX = true; return (await conn()).set(key, v, Object.keys(o).length ? o : undefined); },
    async incr(key) { return (await conn()).incr(key); },
    async expire(key, secs) { return (await conn()).expire(key, secs); },
    async hincrby(key, field, by) { return (await conn()).hIncrBy(key, field, by); },
    async mget(...keys) { return (await conn()).mGet(keys); },
    async lpush(key, ...vals) { return (await conn()).lPush(key, vals); },
    async ltrim(key, start, stop) { return (await conn()).lTrim(key, start, stop); },
    async lrange(key, start, stop) { return (await conn()).lRange(key, start, stop); },
  };
}

let client = null, kind = "memory";
export function redis() {
  if (client) return client;
  const url = envEnding(["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]);
  const token = envEnding(["KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN"]);
  const tcp = envEnding(["REDIS_URL", "KV_URL"]);
  if (url && token) { client = new Redis({ url, token, automaticDeserialization: false }); kind = "redis"; }
  else if (tcp) { client = tcpRedis(tcp); kind = "redis"; }
  else client = memoryRedis();
  return client;
}
// "redis" when a real database is connected, "memory" otherwise (data is lost between requests).
export function storageKind() { redis(); return kind; }
// On Vercel, refuse to write when no database is connected, so nothing looks saved and then vanishes.
export function requireDb(res) {
  if (storageKind() === "memory" && process.env.VERCEL) {
    send(res, 503, { error: "O banco de dados não está conectado ao site. Conecte o Redis (Upstash) ao projeto na Vercel e faça um Redeploy.", code: "no_db" });
    return false;
  }
  return true;
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

// Writes require the password set in the APP_PASSWORD environment variable.
// the right password was sent (no reply on failure: for public routes that show more to editors)
export function isEditor(req) {
  const expected = process.env.APP_PASSWORD; if (!expected) return false;
  const a = createHash("sha256").update(String(req.headers["x-app-password"] || "")).digest();
  return timingSafeEqual(a, createHash("sha256").update(expected).digest());
}
// the public reads: kept a minute in Vercel's cache (served from there while it refreshes), so the same data is not read
// from Redis for every visitor. Editors' reads (?ed=1, or the password) always come fresh.
export function readCache(req, seconds = 60) {
  const ed = /[?&]ed=1(&|$)/.test(String(req.url || "")) || (req.query && req.query.ed === "1") || !!(req.headers && req.headers["x-app-password"]);
  return { "Cache-Control": ed ? "no-store" : `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 5}` };
}
export function checkAuth(req, res) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) { send(res, 500, { error: "Defina a variável APP_PASSWORD no painel da Vercel." }); return false; }
  const given = String(req.headers["x-app-password"] || "");
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) { send(res, 401, { error: "Senha incorreta." }); return false; }
  return true;
}

export async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return null; } }
    if (Buffer.isBuffer(req.body)) { try { return JSON.parse(req.body.toString("utf8")); } catch { return null; } }
    return req.body;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "null"); } catch { return null; }
}

export function normText(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");

// Returns a clean episode or null if it is not valid.
export function cleanEpisode(e) {
  if (!e || typeof e !== "object" || !ID_RE.test(String(e.id || ""))) return null;
  const num = e.num === null || e.num === undefined || e.num === "" ? null : Number(e.num);
  if (num !== null && (!Number.isInteger(num) || num < 0 || num > 100000)) return null;
  const covers = (Array.isArray(e.covers) ? e.covers : []).slice(0, 200).map((c) => ({
    artist: str(c && c.artist, 200), song: str(c && c.song, 300), intl: !!(c && c.intl), feat: !!(c && c.feat),
  })).filter((c) => c.artist);
  return { id: String(e.id), num, guest: str(e.guest, 200), liveDate: date(e.liveDate), ...(typeof e.vodUrl === "string" && /^https?:\/\/\S+$/i.test(e.vodUrl.trim()) ? { vodUrl: e.vodUrl.trim().slice(0, 300) } : {}), videoDate: date(e.videoDate), covers, seq: Number.isFinite(Number(e.seq)) ? Number(e.seq) : 0 };
}
export const validId = (id) => ID_RE.test(String(id || ""));

// K-pop group: { id, name, aliases[], members[{ name, aka?, manual?, wd? }], complete, debut?, debutSource?, genManual?, genReason? }
export function cleanGroup(g) {
  if (!g || typeof g !== "object" || !ID_RE.test(String(g.id || ""))) return null;
  const name = str(g.name, 80); if (!name) return null;
  const aliases = (Array.isArray(g.aliases) ? g.aliases : []).map((a) => str(a, 80)).filter(Boolean).slice(0, 10);
  const members = (Array.isArray(g.members) ? g.members : []).slice(0, 60).map((m) => {
    const aka = (m && Array.isArray(m.aka) ? m.aka : []).map((x) => str(x, 60)).filter(Boolean).slice(0, 5);
    const wd = m && /^Q\d{1,12}$/.test(String(m.wd || "")) ? String(m.wd) : null; // Wikidata id: same person in several groups
    return { name: str(m && m.name, 60), ...(aka.length ? { aka } : {}), ...(m && m.manual ? { manual: true } : {}), ...(wd ? { wd } : {}) };
  }).filter((m) => m.name);
  // Generation data (all optional, so groups saved before these fields existed keep working):
  //   debut        year of the official debut (1950-2100); the generation is calculated from it
  //   debutSource  where the year came from: "wikidata:Q123:P2031", "manual"…
  //   genManual    a generation set by hand (1-6), which the calculation never overwrites; genReason explains it
  // Migration: "gen" (manual generation from the previous version) becomes genManual.
  const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
  const debut = int(g.debut, 1950, 2100);
  const debutSource = debut ? str(g.debutSource, 120) : "";
  let genManual = int(g.genManual, 1, 6), genReason = str(g.genReason, 200);
  if (!genManual && int(g.gen, 1, 6)) { genManual = int(g.gen, 1, 6); genReason = genReason || "Definida à mão antes da classificação automática"; }
  return {
    id: String(g.id), name, aliases, members, complete: !!g.complete,
    ...(debut ? { debut } : {}), ...(debutSource ? { debutSource } : {}),
    ...(genManual ? { genManual, ...(genReason ? { genReason } : {}) } : {}),
  };
}

// Marathon guide: { skip: [{ n, note }], lastEp } — recaps/specials that won't be watched, and how far the show has gone.
// Other names of an artist ("아이유" for IU): [{ name, aliases: [...] }]. They count together in the ranking.
const aKey = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
export function cleanArtistAliases(list) {
  const out = [], taken = new Set();
  for (const e of Array.isArray(list) ? list : []) {
    const name = str(e && e.name, 80); if (!name || taken.has(aKey(name))) continue;
    const aliases = [];
    for (const a of Array.isArray(e.aliases) ? e.aliases : []) { const v = str(a, 80); if (v && aKey(v) !== aKey(name) && !taken.has(aKey(v)) && !aliases.some((x) => aKey(x) === aKey(v))) aliases.push(v); }
    if (!aliases.length) continue;
    taken.add(aKey(name)); for (const a of aliases.slice(0, 10)) taken.add(aKey(a));
    out.push({ name, aliases: aliases.slice(0, 10) });
    if (out.length >= 500) break;
  }
  return out;
}
export function cleanMarathon(m) {
  if (!m || typeof m !== "object") return null;
  const seen = new Set(), skip = [];
  for (const s of Array.isArray(m.skip) ? m.skip.slice(0, 500) : []) {
    const n = Number(s && typeof s === "object" ? s.n : s);
    if (!Number.isInteger(n) || n < 0 || n > 9999 || seen.has(n)) continue;
    seen.add(n);
    const note = String((s && s.note) || "").replace(/\s+/g, " ").trim().slice(0, 60);
    skip.push(note ? { n, note } : { n });
  }
  skip.sort((a, b) => a.n - b.n);
  const out = { skip };
  const last = Number(m.lastEp);
  if (Number.isInteger(last) && last > 0 && last <= 9999) out.lastEp = last;
  return out;
}

// Live calendar ("Agenda"): the week's schedule, official links and the list of contents being watched.
// { week: [7 × { date, off, start, end, items[] }], links: [{ label, url }], contents: [{ id, type, name, status, progress, img?, total?, started?, finished?, last?, seen?, seenD? }] }
const AG_STATUS = ["watching", "todo", "done", "paused", "dropped"];
// episodes seen per day ("YYYY-MM-DD": n), for the week and month filters; the last 1000 days are kept
function cleanSeenDays(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = {};
  for (const k of Object.keys(v).filter((k) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(k)).sort().slice(-1000)) {
    const n = Number(v[k]); if (Number.isInteger(n) && n > 0 && n < 10000) out[k] = n;
  }
  return Object.keys(out).length ? out : null;
}
function cleanSeen(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = {};
  for (const k of Object.keys(v).filter((k) => /^\d{4}-(0[1-9]|1[0-2])$/.test(k)).sort().slice(-120)) {
    const n = Number(v[k]); if (Number.isInteger(n) && n > 0 && n < 10000) out[k] = n;
  }
  return Object.keys(out).length ? out : null;
}
export function cleanAgenda(a) {
  if (!a || typeof a !== "object") return null;
  const time = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")) ? String(v) : "");
  const week = (Array.isArray(a.week) ? a.week : []).slice(0, 7).map((d) => ({
    date: date(d && d.date), off: !!(d && d.off), start: time(d && d.start), end: time(d && d.end),
    items: (d && Array.isArray(d.items) ? d.items : []).map((x) => str(x, 140)).filter(Boolean).slice(0, 25),
  }));
  if (week.length !== 7 || week.some((d) => !d.date)) return null;
  const links = (Array.isArray(a.links) ? a.links : []).slice(0, 30).map((l) => ({ label: str(l && l.label, 80), url: str(l && l.url, 400) }))
    .filter((l) => l.label && /^https:\/\/[^\s"<>]+$/i.test(l.url));
  const seen = new Set();
  const contents = (Array.isArray(a.contents) ? a.contents : []).slice(0, 600).map((c) => ({
    id: ID_RE.test(String(c && c.id || "")) ? String(c.id) : "", type: str(c && c.type, 40) || "Outro", name: str(c && c.name, 160),
    status: AG_STATUS.includes(c && c.status) ? c.status : "todo", progress: str(c && c.progress, 60),
    // optional: a poster chosen by hand and the number of episodes, when the automatic lookup gets it wrong
    ...(typeof (c && c.img) === "string" && /^https:\/\/[^\s"<>]+$/i.test(c.img.trim()) ? { img: c.img.trim().slice(0, 400) } : {}),
    ...(Number.isInteger(c && c.total) && c.total > 0 && c.total < 10000 ? { total: c.total } : {}),
    // history: when it started / ended, when the progress last moved, episodes seen per month ("YYYY-MM": n)
    ...(date(c && c.started) ? { started: date(c.started) } : {}),
    ...(date(c && c.finished) ? { finished: date(c.finished) } : {}),
    ...(date(c && c.dropped) ? { dropped: date(c.dropped) } : {}), // the day it was given up ("Dropado")
    ...(date(c && c.last) ? { last: date(c.last) } : {}),
    ...(cleanSeen(c && c.seen) ? { seen: cleanSeen(c.seen) } : {}),
    ...(cleanSeenDays(c && c.seenD) ? { seenD: cleanSeenDays(c.seenD) } : {}),
  })).filter((c) => c.id && c.name && !seen.has(c.id) && seen.add(c.id));
  return { week, links, contents };
}

// ---------- visits (Planilha → Visitas): counters per day, nothing about who. A hash per day (Brasília date):
// views, visitors (browsers on their first visit that day), v:<section>, votes, answers. Kept 400 days.
export const STATS_PREFIX = "mujin:stats:";
export const STAT_VIEWS = ["agenda", "enquetes", "ranking", "episodios", "grupos", "conexoes", "planilha", "palette", "artista", "convidado", "conteudo", "formulario", "enquete", "debut"];
export const statDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export async function statInc(db, fields) {
  try {
    const k = STATS_PREFIX + statDay();
    for (const [f, n] of Object.entries(fields)) await db.hincrby(k, f, n);
    await db.expire(k, 400 * 86400);
  } catch (e) {} // counting never gets in the way
}
