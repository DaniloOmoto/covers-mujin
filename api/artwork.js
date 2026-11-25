// Artist and guest photos from the Deezer API, song covers and 30s previews from the iTunes Search API; cached in Redis.
// GET  /api/artwork?type=artist&name=IU                     -> { url | null }
// GET  /api/artwork?type=song&name=Ego&artist=Crush          -> { url | null, preview | null }
// GET  /api/artwork?type=guest&name=IVE Rei                 -> { url | null }  (falls back to the group: "IVE")
// GET  ...&all=1                                             -> { url, options: [{url, label}] }  (to pick another)
// POST /api/artwork  body { type, name, artist, url|null, preview? }   (password) -> saves the chosen image
// GET  /api/artwork?tracks=1&artist=IU&q=love wi            -> { tracks: [{ title, artist, album, source }] }
//                    official titles of that artist that match what was typed (Deezer first, then iTunes)
// GET  /api/artwork?poster=1&kind=Anime&name=Naruto       -> { url, alt, total, link, title } | { url: null }
//                    posters for the Agenda's "Reacts do Incentive": AniList (anime), TVmaze (K-dramas and series),
//                    iTunes (movies, AniList for anime movies) and Steam (games), with English Wikipedia's
//                    cover art as the last try for movies and games (found through Wikidata for Portuguese titles)
// GET  /api/artwork?img=https://site/foto.jpg              -> the image itself, served from this site, so the share
//                    images (html2canvas) can draw photos from sites that don't allow it from the browser
// POST /api/artwork  body { items: [{ type, name, artist }] }   (up to 100, no password)
//                    -> { results: [{ url, preview } | null] }  only what is already saved; null = ask with GET
import { get as blobGet } from "@vercel/blob";
import { IDOL_PH } from "./_debut.js";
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

// ---- posters for the Agenda ----
const POSTER_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(anilist\.co|tvmaze\.com|mzstatic\.com|steamstatic\.com|myanimelist\.net|wikimedia\.org)\//i;
export function posterKind(type) {
  const t = normText(type);
  if (/anime/.test(t)) return "anime";
  if (/drama|dorama|serie|series|show|reality|variedade/.test(t)) return "tv";
  if (/filme|movie|cinema/.test(t)) return "movie";
  if (/jogo|game/.test(t)) return "game";
  return "";
}
// "Hunter x Hunter (2011)" -> { q: "Hunter x Hunter", year: 2011 }
export function splitYear(name) {
  const m = String(name).match(/^(.*?)\s*\((\d{4})\)\s*$/);
  return m ? { q: m[1].trim(), year: Number(m[2]) } : { q: String(name).trim(), year: 0 };
}
const sameTitle = (a, b) => squash(a) === squash(b);
const titleNear = (a, b) => { const x = squash(a), y = squash(b); return x && y && (x === y || x.startsWith(y) || y.startsWith(x)); };
async function getJson(url, init) {
  const r = await fetch(url, { ...init, headers: { "User-Agent": "mujin-covers/1.0 (https://central-do-tohr.vercel.app)", Accept: "application/json", ...(init && init.headers) } });
  if (r.status === 429 || r.status === 403) throw rateError();
  if (!r.ok) throw new Error(new URL(url).host + " " + r.status);
  return r.json();
}
async function anilist(name, format) {
  const { q, year } = splitYear(name);
  const query = `query($s:String){Page(perPage:8){media(search:$s,type:ANIME,sort:SEARCH_MATCH){title{romaji english} seasonYear startDate{year} episodes format coverImage{extraLarge large} siteUrl}}}`;
  const j = await getJson("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables: { s: q } }) });
  let list = (((j || {}).data || {}).Page || {}).media || [];
  if (format === "MOVIE") list = list.filter((m) => m.format === "MOVIE");
  else list = list.filter((m) => m.format !== "MUSIC");
  const yr = (m) => m.seasonYear || (m.startDate && m.startDate.year) || 0;
  const score = (m) => (year && yr(m) === year ? 4 : 0) + ([m.title.english, m.title.romaji].some((t) => t && sameTitle(t, q)) ? 2 : [m.title.english, m.title.romaji].some((t) => t && titleNear(t, q)) ? 1 : 0) + (m.format === "TV" ? 0.5 : 0);
  const best = list.map((m, i) => ({ m, s: score(m) - i * 0.01 })).sort((a, b) => b.s - a.s)[0];
  if (!best || (year && yr(best.m) !== year && best.s < 2)) return null;
  const m = best.m, img = m.coverImage && (m.coverImage.extraLarge || m.coverImage.large);
  return img ? { url: img, total: m.episodes || 0, link: m.siteUrl || "", title: m.title.english || m.title.romaji || "" } : null;
}
async function tvmaze(name) {
  const { q, year } = splitYear(name);
  const list = await getJson("https://api.tvmaze.com/search/shows?" + new URLSearchParams({ q }));
  const shows = (Array.isArray(list) ? list : []).map((x) => x.show).filter((s) => s && s.image);
  const yr = (s) => Number(String(s.premiered || "").slice(0, 4)) || 0;
  const score = (s, i) => (year && yr(s) === year ? 4 : 0) + (sameTitle(s.name, q) ? 2 : titleNear(s.name, q) ? 1 : 0) + (s.language === "Korean" ? 0.5 : 0) - i * 0.1;
  const best = shows.map((s, i) => ({ s, v: score(s, i) })).sort((a, b) => b.v - a.v)[0];
  if (!best || best.v < 0.5) return null;
  let total = 0;
  try { const eps = await getJson(`https://api.tvmaze.com/shows/${best.s.id}/episodes`); total = Array.isArray(eps) ? eps.length : 0; } catch (e) { if (e.rate) throw e; }
  return { url: best.s.image.original || best.s.image.medium, alt: best.s.image.medium || "", total, link: best.s.url || "", title: best.s.name };
}
async function itunesMovie(name) {
  const { q, year } = splitYear(name);
  for (const country of ["BR", "US"]) {
    const results = await itunes({ term: q, entity: "movie", limit: "15", country });
    const yr = (r) => Number(String(r.releaseDate || "").slice(0, 4)) || 0;
    const score = (r, i) => (year && Math.abs(yr(r) - year) <= 1 ? 3 : 0) + (sameTitle(r.trackName, q) ? 2 : titleNear(r.trackName, q) ? 1 : 0) - i * 0.05;
    const best = results.filter((r) => r.artworkUrl100).map((r, i) => ({ r, v: score(r, i) })).sort((a, b) => b.v - a.v)[0];
    if (best && best.v >= (year ? 3.5 : 1.5)) {
      const r = best.r;
      return { url: r.artworkUrl100.replace(/\/\d+x\d+bb\./, "/600x900bb."), alt: r.artworkUrl100, total: 0, link: r.trackViewUrl || "", title: r.trackName };
    }
  }
  return null;
}
async function steam(name) {
  const { q } = splitYear(name);
  const j = await getJson("https://store.steampowered.com/api/storesearch/?" + new URLSearchParams({ term: q, cc: "br", l: "portuguese" }));
  const items = (j && Array.isArray(j.items) ? j.items : []).filter((x) => x && x.type === "app" && x.id);
  const best = items.find((x) => sameTitle(x.name, q)) || items.find((x) => titleNear(x.name, q));
  if (!best) return null;
  const base = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${best.id}/`;
  // newer games keep their images under a hashed folder, so ask Steam for the real header address
  let header = base + "header.jpg";
  try {
    const d = await getJson("https://store.steampowered.com/api/appdetails?" + new URLSearchParams({ appids: String(best.id), filters: "basic" }));
    const h = d && d[best.id] && d[best.id].data && d[best.id].data.header_image;
    if (typeof h === "string" && POSTER_HOSTS.test(h)) header = h;
  } catch (e) { if (e.rate) throw e; }
  // the portrait cover exists for most games; the page shows the wide header when it doesn't
  return { url: base + "library_600x900.jpg", alt: header, total: 0, link: `https://store.steampowered.com/app/${best.id}/`, title: best.name };
}
// English Wikipedia's cover art (games outside Steam, like Nintendo ones, and films iTunes doesn't sell)
const STOP = new Set(["the", "a", "an", "of", "and", "e", "o", "os", "as", "de", "do", "da", "part", "parte"]);
const words = (s) => normText(s).replace(/\(.*?\)/g, " ").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w));
export async function wikipedia(name, kind) {
  const { q, year } = splitYear(name);
  const term = `${q}${year ? " " + year : ""} ${kind === "game" ? "video game" : "film"}`;
  const j = await getJson("https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", formatversion: "2", generator: "search", gsrsearch: term, gsrlimit: "5",
    prop: "pageimages|info", inprop: "url", piprop: "thumbnail", pithumbsize: "600", pilicense: "any",
  }));
  const pages = ((j && j.query && j.query.pages) || []).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
  const want = words(q);
  for (const p of pages) {
    if (!p.thumbnail || !p.thumbnail.source) continue;
    const have = new Set(words(p.title));
    const hit = want.filter((w) => have.has(w)).length;
    if (!want.length || hit / want.length < 0.6) continue;
    return { url: p.thumbnail.source, total: 0, link: p.fullurl || "", title: p.title };
  }
  return null;
}
// Titles in Portuguese ("Os Vingadores", "Cães de Guerra"): Wikidata knows the item by its Portuguese name and
// links it to the English Wikipedia article, which has the cover art.
const KIND_DESC = { movie: /\b(film|movie)\b/i, game: /\bvideo ?game\b/i, tv: /\b(television|tv|web) (series|program|show)|\breality\b|\bvariety show\b|\bdrama\b/i };
export async function wikidata(name, kind) {
  const { q, year } = splitYear(name);
  const re = KIND_DESC[kind]; if (!re) return null;
  const seen = new Set(), ids = [];
  for (const language of ["pt", "en"]) {
    const j = await getJson("https://www.wikidata.org/w/api.php?" + new URLSearchParams({ action: "wbsearchentities", format: "json", search: q, language, uselang: "en", type: "item", limit: "10" }));
    for (const r of (j && j.search) || []) {
      const d = String(r.description || "");
      if (!re.test(d) || seen.has(r.id)) continue;
      if (year && kind !== "tv" && !d.includes(String(year))) continue;
      seen.add(r.id); ids.push(r.id);
    }
    if (ids.length) break;
  }
  if (!ids.length) return null;
  const e = await getJson("https://www.wikidata.org/w/api.php?" + new URLSearchParams({ action: "wbgetentities", format: "json", ids: ids.slice(0, 5).join("|"), props: "sitelinks", sitefilter: "enwiki" }));
  const titles = ids.slice(0, 5).map((id) => { const s = e && e.entities && e.entities[id] && e.entities[id].sitelinks && e.entities[id].sitelinks.enwiki; return s && s.title; }).filter(Boolean);
  if (!titles.length) return null;
  const w = await getJson("https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", formatversion: "2", titles: titles.join("|"), redirects: "1",
    prop: "pageimages|info", inprop: "url", piprop: "thumbnail", pithumbsize: "600", pilicense: "any",
  }));
  const pages = (w && w.query && w.query.pages) || [];
  const norm = (w && w.query && w.query.redirects) || [];
  for (const t0 of titles) {
    const t = (norm.find((r) => r.from === t0) || {}).to || t0;
    const p = pages.find((x) => x.title === t);
    if (p && p.thumbnail && p.thumbnail.source) return { url: p.thumbnail.source, total: 0, link: p.fullurl || "", title: p.title };
  }
  return null;
}
export async function findPoster(kind, name) {
  const soft = (p) => p.catch((e) => { if (e.rate) throw e; return null; });
  if (kind === "anime") return anilist(name);
  if (kind === "tv") return (await soft(tvmaze(name))) || soft(wikidata(name, "tv"));
  if (kind === "movie") return (await soft(itunesMovie(name))) || (await soft(anilist(name, "MOVIE"))) || (await soft(wikipedia(name, "movie"))) || soft(wikidata(name, "movie"));
  if (kind === "game") return (await soft(steam(name))) || (await soft(wikipedia(name, "game"))) || soft(wikidata(name, "game"));
  return null;
}
export const okPoster = (p) => !!(p && typeof p.url === "string" && POSTER_HOSTS.test(p.url));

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

// ---------- the image proxy: only http(s) images from public hosts, at most 4 MB; an honest user agent and this site
// as the referer, so a site that refuses other sites' pages refuses this too
const IMG_MAX = 4 * 1024 * 1024;
export function imgProxyOk(u) {
  let x; try { x = new URL(String(u || "")); } catch (e) { return false; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password || (x.port && !["80", "443"].includes(x.port))) return false;
  const h = x.hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || /\.(local|internal|localhost|lan|home|corp)$/.test(h)) return false;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return false; // IP addresses (v4 and v6)
  return String(u).length <= 2000;
}
export async function proxyImage(u, fetchFn = fetch, referer = "") {
  if (!imgProxyOk(u)) return { status: 400 };
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetchFn(u, { redirect: "follow", signal: ctl.signal, headers: { "User-Agent": "CentralDoTohr-ImagePreview/1.0", Accept: "image/*", ...(referer ? { Referer: referer } : {}) } });
    if (!r.ok) return { status: 502 };
    if (r.url && r.url !== u && !imgProxyOk(r.url)) return { status: 400 };
    const type = String(r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!/^image\/(png|jpe?g|gif|webp|avif|svg\+xml)$/.test(type)) return { status: 415 };
    if (Number(r.headers.get("content-length") || 0) > IMG_MAX) return { status: 413 };
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > IMG_MAX) return { status: 413 };
    return { status: 200, type, buf };
  } catch (e) { return { status: 504 }; } finally { clearTimeout(timer); }
}
export async function readIdolPhoto(ph, getFn = blobGet) {
  if (!IDOL_PH.test(ph)) return null;
  for (const access of ["private", "public"]) {
    try {
      const r = await getFn(ph, { access, useCache: true });
      if (r && r.statusCode === 200 && r.stream) {
        const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
        if (buf.length && buf.length <= IMG_MAX) return { type: /\.webp$/i.test(ph) ? "image/webp" : "image/jpeg", buf };
      }
    } catch (e) {}
  }
  return null;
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
    if (q.img) {
      const host = req.headers && (req.headers["x-forwarded-host"] || req.headers.host);
      const r = await proxyImage(String(q.img), fetch, host ? `https://${host}/` : "");
      if (r.status !== 200) { res.statusCode = r.status; res.setHeader("Cache-Control", "public, max-age=300"); return res.end(); }
      res.statusCode = 200; res.setHeader("Content-Type", r.type === "image/svg+xml" ? "image/svg+xml" : r.type); res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
      res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      return res.end(r.buf);
    }
    if (q.ph) { // an idol photo uploaded in the Debut editor (private Blob store); the name never changes, so cached for good
      const r = await readIdolPhoto(String(q.ph));
      if (!r) { res.statusCode = 404; res.setHeader("Cache-Control", "public, max-age=60"); return res.end(); }
      res.statusCode = 200; res.setHeader("Content-Type", r.type); res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.end(r.buf);
    }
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
    if (q.poster) {
      const name = String(q.name || "").trim().slice(0, 160), kind = posterKind(String(q.kind || ""));
      if (!name) return send(res, 400, { error: "Informe o nome." });
      if (!kind) return send(res, 200, { url: null }, cacheHeaders);
      const pk = `mujin:poster:v3:${kind}:${normText(name).replace(/\s+/g, " ")}`;
      const hit = await db.get(pk);
      if (hit) { const v = parse(hit); return send(res, 200, v, v.url ? cacheHeaders : { "Cache-Control": "public, max-age=60, s-maxage=300" }); }
      const found = await findPoster(kind, name);
      const out = okPoster(found) ? { url: found.url, alt: found.alt && POSTER_HOSTS.test(found.alt) ? found.alt : "", total: found.total || 0, link: /^https:\/\//.test(found.link || "") ? found.link : "", title: found.title || "" } : { url: null };
      await db.set(pk, JSON.stringify(out), { ex: out.url ? CACHE_DAYS * 86400 : 86400 });
      return send(res, 200, out, out.url ? cacheHeaders : { "Cache-Control": "public, max-age=60, s-maxage=300" });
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
