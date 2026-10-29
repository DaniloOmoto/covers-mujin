// Artist and guest photos from the Deezer API, song covers and 30s previews from the iTunes Search API; cached in Redis.
// GET  /api/artwork?type=artist&name=IU                     -> { url | null }
// GET  /api/artwork?type=song&name=Ego&artist=Crush          -> { url | null, preview | null }
// GET  /api/artwork?type=guest&name=IVE Rei                 -> { url | null }  (falls back to the group: "IVE")
// GET  ...&all=1                                             -> { url, options: [{url, label}] }  (to pick another)
// POST /api/artwork  body { type, name, artist, url|null, preview? }   (password) -> saves the chosen image
// GET  /api/artwork?tracks=1&artist=IU&q=love wi            -> { tracks: [{ title, artist, album, source }] }
//                    official titles of that artist that match what was typed (Deezer first, then iTunes)
// POST /api/artwork  body { items: [{ type, name, artist }] }   (up to 100, no password)
//                    -> { results: [{ url, preview } | null] }  only what is already saved; null = ask with GET
import { redis, send, checkAuth, readBody, normText } from "./_lib.js";
import { captureError } from "./_sentry.js";

const CACHE_DAYS = 60, MISS_DAYS = 7;
const COUNTRIES = ["US", "KR", "JP", "BR"];
const key = (type, name, artist) => `mujin:art:v2:${type}:${normText(name).replace(/\s+/g, " ")}${type === "song" ? "|" + normText(artist).replace(/\s+/g, " ") : ""}`;
const squash = (s) => normText(s).replace(/[^\p{L}\p{N}]+/gu, "");
const bigger = (u) => String(u || "").replace(/\/\d+x\d+bb\./, "/300x300bb.");
const okUrl = (u) => typeof u === "string" && (/^https:\/\/[a-z0-9-]+\.mzstatic\.com\//i.test(u) || /^https:\/\/([a-z0-9-]+\.)*dzcdn\.net\//i.test(u));
const okPreview = (u) => typeof u === "string" && /^https:\/\/([a-z0-9-]+\.)*(itunes\.apple\.com|mzstatic\.com)\//i.test(u);
const rateError = () => { const e = new Error("rate"); e.rate = true; return e; };

function artistScore(resultArtist, wanted) {
  const r = squash(resultArtist), w = squash(wanted);
  if (!r || !w) return 0;
  if (r === w) return 3;
  // Korean names in either order: "Baek Ye Rin" matches "Yerin Baek"
  const t = normText(wanted).split(/[\s-]+/).filter(Boolean);
  if (t.length >= 2 && (squash(t.slice(1).join("") + t[0]) === r || squash(t[t.length - 1] + t.slice(0, -1).join("")) === r)) return 3;
  const parts = normText(resultArtist).split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b|\band\b)\s*/).map(squash).filter(Boolean);
  if (parts.includes(w)) return 2;
  if (r.includes(w) && w.length >= 3) return 1;
  return 0;
}

// ---- Deezer: real artist photos, no key needed ----
async function deezerArtists(name, minScore = 2) {
  const r = await fetch("https://api.deezer.com/search/artist?" + new URLSearchParams({ q: name, limit: "25" }));
  if (r.status === 429 || r.status === 403) throw rateError();
  if (!r.ok) throw new Error("deezer " + r.status);
  const j = await r.json();
  if (j && j.error) { if (j.error.code === 4) throw rateError(); throw new Error("deezer " + (j.error.message || "error")); }
  const out = [];
  for (const a of Array.isArray(j.data) ? j.data : []) {
    const pic = a.picture_medium || a.picture_big;
    if (!pic || /\/artist\/\//.test(pic)) continue; // Deezer's placeholder for artists without a photo
    const score = artistScore(a.name, name);
    if (score < minScore) continue;
    out.push({ url: pic, score: 10 + score, fans: a.nb_fan || 0, label: `${a.name} · Deezer` });
  }
  return out.sort((x, y) => y.score - x.score || y.fans - x.fans);
}

// ---- iTunes: song covers, and album covers as a fallback for artists ----
async function itunes(params) {
  const url = "https://itunes.apple.com/search?" + new URLSearchParams(params);
  const r = await fetch(url, { headers: { "User-Agent": "mujin-covers/1.0" } });
  if (r.status === 403 || r.status === 429) throw rateError();
  if (!r.ok) throw new Error("itunes " + r.status);
  const j = await r.json();
  return Array.isArray(j.results) ? j.results : [];
}
async function itunesCandidates(type, name, artist, exhaustive) {
  const seen = new Set(), out = [];
  for (const country of COUNTRIES) {
    const results = type === "song"
      ? await itunes({ term: `${artist} ${name}`, entity: "song", limit: "25", country })
      : await itunes({ term: name, entity: "album", attribute: "artistTerm", limit: "25", country });
    for (const r of results) {
      const a = artistScore(r.artistName, type === "song" ? artist : name);
      let score = a;
      if (type === "song") {
        const t = squash(r.trackName), w = squash(name);
        if (t === w) score += 3; else if (t.startsWith(w) || w.startsWith(t)) score += 1; else score -= 2;
        if (a === 0) score -= 3;
      }
      if (score <= 0 || !r.artworkUrl100) continue;
      const url = bigger(r.artworkUrl100);
      if (seen.has(url)) continue;
      seen.add(url);
      out.push({ url, score, preview: type === "song" && okPreview(r.previewUrl) ? r.previewUrl : null, label: [type === "song" ? r.trackName : r.collectionName, r.artistName].filter(Boolean).join(" · ") + " · iTunes" });
    }
    if (exhaustive ? out.length >= 12 : out.some((c) => c.score >= (type === "song" ? 4 : 2))) break;
  }
  return out.sort((x, y) => y.score - x.score);
}

// Guests are often "GROUP Member" (IVE Rei): try the full name, then shorter prefixes down to the group.
async function guestCandidates(name, exhaustive) {
  const words = name.replace(/[&,+].*$/, "").trim().split(/\s+/).filter(Boolean);
  const tries = [name];
  for (let n = words.length - 1; n >= 1; n--) { const p = words.slice(0, n).join(" "); if (!tries.includes(p)) tries.push(p); }
  const out = [], seen = new Set();
  for (let i = 0; i < tries.length && i < 4; i++) {
    const found = await deezerArtists(tries[i], i === 0 ? 2 : 3);
    for (const c of found) if (!seen.has(c.url)) { seen.add(c.url); out.push({ ...c, score: c.score - i }); }
    if (out.length && !exhaustive) break;
  }
  return out;
}

async function candidates(type, name, artist, exhaustive) {
  if (type === "song") return itunesCandidates(type, name, artist, exhaustive);
  if (type === "guest") {
    let guests = [];
    try { guests = await guestCandidates(name, exhaustive); } catch (e) { if (!exhaustive) throw e; }
    if (guests.length && !exhaustive) return guests;
    let covers = [];
    try { covers = await itunesCandidates("artist", name, "", exhaustive); } catch (e) { if (!guests.length) throw e; }
    return [...guests, ...covers];
  }
  let photos = [];
  try { photos = await deezerArtists(name); } catch (e) { if (!exhaustive) throw e; }
  if (photos.length && !exhaustive) return photos;
  // No photo on Deezer (or the picker wants every option): add iTunes album covers after the photos
  let covers = [];
  try { covers = await itunesCandidates("artist", name, "", exhaustive); } catch (e) { if (!photos.length) throw e; }
  return [...photos, ...covers];
}

// Official track titles for the episode form. Only tracks whose artist really matches are returned.
// Does a track title match what was typed? Every word typed must start a word of the title
// (one typo allowed in words of 4+ letters), or the whole thing appears inside the title.
const titleWords = (s) => normText(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function near(a, b) { // one letter wrong, missing, extra, or two letters swapped
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) { let i = 0; while (a[i] === b[i]) i++; if (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true; }
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}
function titleMatches(title, term) {
  if (squash(title).includes(squash(term))) return true;
  const tw = titleWords(title), qw = titleWords(term);
  if (!qw.length) return false;
  return qw.every((w) => tw.some((x) => x.startsWith(w) || (w.length >= 4 && (near(x, w) || near(x.slice(0, w.length), w)))));
}
const VERSION_RE = /\b(instrumental|inst|mr|karaoke|sped up|slowed)\b/i;
async function trackSearch(artist, term) {
  const out = [], seen = new Set();
  const wantsVersion = VERSION_RE.test(term);
  const push = (title, who, album, source) => {
    if (!title || artistScore(who, artist) < 2 || !titleMatches(title, term)) return;
    if (!wantsVersion && VERSION_RE.test(title)) return;
    const k = squash(title.replace(/\s*[(\[].*?[)\]]/g, "")) + "|" + squash(title);
    if (seen.has(k)) return; seen.add(k);
    out.push({ title, artist: who, album: album || "", source });
  };
  try {
    for (const q of [`artist:"${artist}" track:"${term}"`, `${artist} ${term}`]) {
      const r = await fetch("https://api.deezer.com/search?" + new URLSearchParams({ q, limit: "25" }));
      if (r.status === 429 || r.status === 403) throw rateError();
      const j = r.ok ? await r.json() : {};
      if (j && j.error && j.error.code === 4) throw rateError();
      for (const t of Array.isArray(j.data) ? j.data : []) push(t.title, t.artist && t.artist.name, t.album && t.album.title, "Deezer");
      if (out.length) break;
    }
  } catch (e) { if (!e.rate) console.error("deezer tracks", e && e.message); }
  if (out.length < 3) {
    try {
      for (const r of await itunes({ term: `${artist} ${term}`, entity: "song", limit: "25", country: "US" })) push(r.trackName, r.artistName, r.collectionName, "iTunes");
    } catch (e) { if (out.length === 0 && e.rate) throw e; }
  }
  const t = squash(term);
  const rank = (x) => { const s = squash(x.title); return s.startsWith(t) ? 0 : s.includes(t) ? 1 : 2; };
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, 8);
}

const TYPES = ["artist", "song", "guest"];
const cacheHeaders = { "Cache-Control": "public, max-age=300, s-maxage=3600" };
const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v);
const MATCH_VERSION = 2; // bump when the matching rules improve, so old "not found" results are retried
const BULK_MAX = 100;

// Saved images for many avatars in one Redis call. Never searches Deezer or iTunes.
async function bulk(db, items) {
  const list = items.slice(0, BULK_MAX).map((it) => {
    if (!it || !TYPES.includes(it.type) || !it.name || (it.type === "song" && !it.artist)) return null;
    return { type: it.type, k: key(it.type, String(it.name).slice(0, 200), String(it.artist || "").slice(0, 200)) };
  });
  const keys = list.filter(Boolean).map((x) => x.k);
  const vals = keys.length ? await db.mget(...keys) : [];
  let i = 0;
  return list.map((x) => {
    if (!x) return null;
    const raw = vals[i++];
    if (!raw) return null;
    let v; try { v = parse(raw); } catch (e) { return null; }
    if (!v || (!v.url && !v.chosen && v.mv !== MATCH_VERSION)) return null; // old miss: retry with GET
    if (x.type === "song" && !("preview" in v)) return null; // needs the preview upgrade done by GET
    return { url: v.url || null, preview: v.preview || null };
  });
}

export default async function handler(req, res) {
  const db = redis();
  try {
    if (req.method === "POST") {
      const b = (await readBody(req)) || {};
      if (Array.isArray(b.items)) return send(res, 200, { results: await bulk(db, b.items) }, { "Cache-Control": "no-store" });
      if (!checkAuth(req, res)) return;
      if (!TYPES.includes(b.type) || !b.name) return send(res, 400, { error: "Pedido inválido." });
      if (b.url !== null && !okUrl(b.url)) return send(res, 400, { error: "Imagem inválida." });
      const preview = b.type === "song" && okPreview(b.preview) ? b.preview : null;
      await db.set(key(b.type, b.name, b.artist), JSON.stringify({ url: b.url, preview, chosen: true }));
      return send(res, 200, { url: b.url, preview });
    }
    if (req.method !== "GET") return send(res, 405, { error: "Método não permitido." });
    const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
    if (q.tracks) {
      const artist = String(q.artist || "").trim().slice(0, 120), term = String(q.q || "").trim().slice(0, 120);
      if (!artist || term.length < 2) return send(res, 400, { error: "Informe o artista e pelo menos 2 letras do título." });
      const ck = `mujin:tracks:v2:${normText(artist)}|${normText(term)}`;
      const hit = await db.get(ck);
      if (hit) return send(res, 200, parse(hit), cacheHeaders);
      const tracks = await trackSearch(artist, term);
      await db.set(ck, JSON.stringify({ tracks }), { ex: (tracks.length ? 14 : 2) * 86400 });
      return send(res, 200, { tracks }, cacheHeaders);
    }
    const type = TYPES.includes(q.type) ? q.type : "artist";
    const name = String(q.name || "").slice(0, 200), artist = String(q.artist || "").slice(0, 200);
    if (!name || (type === "song" && !artist)) return send(res, 400, { error: "Informe o nome." });
    const k = key(type, name, artist);

    if (q.all) {
      const options = (await candidates(type, name, artist, true)).slice(0, 12).map(({ url, label, preview }) => ({ url, label, preview: preview || null }));
      const cur = await db.get(k);
      const curUrl = cur ? parse(cur).url : null;
      return send(res, 200, { url: curUrl, options }, { "Cache-Control": "no-store" });
    }

    const cachedRaw = await db.get(k);
    const cachedVal = cachedRaw ? parse(cachedRaw) : null;
    const cached = cachedVal && !cachedVal.url && !cachedVal.chosen && cachedVal.mv !== MATCH_VERSION ? null : cachedRaw;
    if (cached) {
      const v = parse(cached);
      // Song entries saved before previews existed: look the preview up once and keep the chosen cover.
      if (type === "song" && !("preview" in v)) {
        const list = await candidates(type, name, artist);
        const match = list.find((c) => c.url === v.url) || list[0];
        v.preview = match ? match.preview || null : null;
        await db.set(k, JSON.stringify(v), v.chosen ? undefined : { ex: (v.url ? CACHE_DAYS : MISS_DAYS) * 86400 });
      }
      return send(res, 200, { url: v.url || null, preview: v.preview || null }, cacheHeaders);
    }
    const best = (await candidates(type, name, artist))[0];
    const url = best ? best.url : null, preview = best && best.preview ? best.preview : null;
    await db.set(k, JSON.stringify({ url, preview, mv: MATCH_VERSION }), { ex: (url ? CACHE_DAYS : MISS_DAYS) * 86400 });
    return send(res, 200, { url, preview }, cacheHeaders);
  } catch (err) {
    if (err && err.rate) return send(res, 503, { error: "O serviço de imagens pediu uma pausa. Tente de novo em instantes." }, { "Retry-After": "20" });
    await captureError(err);
    console.error(err);
    return send(res, 502, { error: "Não foi possível buscar a imagem agora." });
  }
}
