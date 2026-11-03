// GET /api/meta?type=artist&name=Crush
// GET /api/meta?type=episode&id=ep-238
// GET /api/meta?type=song&key=iu|endingscene
// GET /api/meta?type=live&date=2026-10-27
// GET /api/meta?type=year&year=2026
//
// Lê o index.html do próprio site (fetch interno, cacheado no CDN),
// injeta meta tags de Open Graph e devolve o HTML. O SPA carrega normalmente
// e routeFromLocation() decide qual página renderizar.
//
// Não usa @vercel/og: o card fica sem imagem, mas o título e a descrição
// aparecem no Discord/Twitter/WhatsApp.
import { redis, send, EP_KEY } from "./_lib.js";
import { yearStats } from "./_year.js";

const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const artistKey = (s) => norm(s).replace(/\s+/g, " ");
const songKey = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, "");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeDecode = (s) => { try { return /%[0-9A-Fa-f]{2}/.test(s) ? decodeURIComponent(s) : s; } catch { return s; } };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

// Só aceita "host[:porta]" — impede header malicioso de virar <script>
function safeHost(h) { return /^[a-z0-9.\-]+(:\d+)?$/i.test(String(h || "")) ? String(h) : "localhost:3000"; }

function parse(v) { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } }

let cachedShell = null;
let cachedShellAt = 0;
const SHELL_TTL = 10 * 60 * 1000;

async function getShell(req) {
  const now = Date.now();
  if (cachedShell && now - cachedShellAt < SHELL_TTL) return cachedShell;
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = safeHost(req.headers.host);
  const r = await fetch(proto + "://" + host + "/", { headers: { "user-agent": "meta-bot" } });
  if (!r.ok) throw new Error("shell " + r.status);
  cachedShell = await r.text();
  cachedShellAt = now;
  return cachedShell;
}

function buildFallback(title, description, url) {
  return "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
    + "<title>" + esc(title) + "</title>"
    + "<meta property=\"og:title\" content=\"" + esc(title) + "\">"
    + "<meta property=\"og:description\" content=\"" + esc(description) + "\">"
    + "<meta property=\"og:url\" content=\"" + esc(url) + "\">"
    + "<meta property=\"og:type\" content=\"website\">"
    + "<meta name=\"twitter:card\" content=\"summary\">"
    + "</head><body><p>Redirecionando…</p><script>location.replace(" + JSON.stringify(url).replace(/</g, "\\u003c") + ")</script></body></html>";
}

function injectMeta(html, { title, description, url, image }) {
  let out = html;
  if (/<title>[^<]*<\/title>/.test(out)) out = out.replace(/<title>[^<]*<\/title>/, "<title>" + esc(title) + "</title>");
  else out = out.replace("</head>", "<title>" + esc(title) + "</title>\n</head>");
  out = out.replace(/<meta\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>/gi, "");
  const tags = [
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(description) + '">',
    '<meta property="og:url" content="' + esc(url) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Central do Tohr">',
    ...(image ? [
      '<meta property="og:image" content="' + esc(image) + '">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="' + esc(title) + '">',
    ] : []),
    '<meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '">',
    ...(image ? ['<meta name="twitter:image" content="' + esc(image) + '">'] : []),
  ].join("\n");
  return out.replace("</head>", tags + "\n</head>");
}

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const type = String(q.type || "").toLowerCase();
  const host = safeHost(req.headers.host);
  const proto = req.headers["x-forwarded-proto"] || "http";
  let title = "Central do Tohr";
  let description = "Agenda das lives do tohr, reacts do Incentive e o ranking dos covers no Lee Mujin Service.";
  let path = "/";
  try {
    const db = redis();
    const raw = (await db.hgetall(EP_KEY)) || {};
    const episodes = Object.entries(raw).map(([id, v]) => { const e = parse(v); return e ? { ...e, id } : null; }).filter(Boolean);

    if (type === "artist") {
      const name = safeDecode(String(q.name || ""));
      const ak = artistKey(name);
      if (ak) {
        let total = 0, eps = new Set();
        for (const ep of episodes) for (const c of ep.covers || []) {
          if (artistKey(c.artist) !== ak) continue;
          total++; eps.add(ep.id);
        }
        path = "/artista/" + encodeURIComponent(name);
        title = name + " · Covers no Mujin";
        description = total > 0
          ? plural(total, "cover", "covers") + " em " + plural(eps.size, "episódio", "episódios") + " do Lee Mujin Service."
          : "Artista ainda sem covers registrados no Mujin.";
      }
    } else if (type === "episode") {
      const id = safeDecode(String(q.id || ""));
      const ep = episodes.find((e) => e.id === id);
      if (ep) {
        const songs = (ep.covers || []).filter((c) => !c.feat).map((c) => c.song).filter(Boolean);
        path = "/episodio/" + encodeURIComponent(id);
        title = (ep.num != null ? "Ep. " + ep.num : "Episódio especial") + (ep.guest ? " · " + ep.guest : "");
        description = songs.length
          ? plural(songs.length, "música", "músicas") + ": " + songs.slice(0, 4).join(", ") + (songs.length > 4 ? "…" : "")
          : "Episódio do Lee Mujin Service.";
      }
    } else if (type === "live") {
      const date = String(q.date || "");
      const eps = /^\d{4}-\d{2}-\d{2}$/.test(date) ? episodes.filter((e) => e.liveDate === date) : [];
      if (eps.length) {
        const songs = eps.reduce((s, e) => s + (e.covers || []).filter((c) => !c.feat).length, 0);
        path = "/live/" + date;
        title = "Live de " + date.slice(8, 10) + "/" + date.slice(5, 7) + "/" + date.slice(0, 4) + " · Covers no Mujin";
        description = plural(eps.length, "episódio", "episódios") + " e " + plural(songs, "música", "músicas") + ": " + eps.map((e) => (e.num != null ? "Ep. " + e.num + " " : "") + (e.guest || "")).join(", ") + ".";
      }
    } else if (type === "year") {
      const s = yearStats(String(q.year || ""), episodes);
      if (s) {
        path = "/retrospectiva/" + s.year;
        title = "Retrospectiva " + s.year + " · Covers no Mujin";
        description = plural(s.episodes, "episódio", "episódios") + " e " + plural(s.songs, "música", "músicas") + " nas lives de " + s.year + "."
          + (s.topArtist ? " Artista mais cantado: " + s.topArtist.name + " (" + plural(s.topArtist.n, "cover", "covers") + ")." : "")
          + (s.topGuest ? " Convidado com mais músicas: " + s.topGuest.name + "." : "");
      }
    } else if (type === "song") {
      const key = safeDecode(String(q.key || ""));
      const [ak, sk] = key.split("|");
      if (ak && sk) {
        const singers = new Map();
        let artistName = "";
        for (const ep of episodes) for (const p of (ep.covers || [])) {
          if (p.feat) continue;
          if (artistKey(p.artist) === ak && songKey(p.song) === sk) {
            if (!artistName) artistName = p.artist;
            if (!singers.has(ep.id)) singers.set(ep.id, { title: p.song, ep });
          }
        }
        if (artistName) {
          path = "/musica/" + encodeURIComponent(key);
          title = artistName + " · " + [...singers.values()][0].title;
          description = singers.size > 1
            ? "Cantada em " + plural(singers.size, "episódio", "episódios") + " no Lee Mujin Service."
            : "Música do Lee Mujin Service.";
        }
      }
    }
  } catch (err) {
    console.error("meta", err && err.message);
  }

  const url = proto + "://" + host + path;
  const image = type === "artist" && q.name
    ? proto + "://" + host + "/api/og?type=artist&name=" + encodeURIComponent(q.name)
    : type === "episode" && q.id
      ? proto + "://" + host + "/api/og?type=episode&id=" + encodeURIComponent(q.id)
      : type === "live" && q.date
        ? proto + "://" + host + "/api/og?type=live&date=" + encodeURIComponent(q.date)
      : type === "song" && q.key
        ? proto + "://" + host + "/api/og?type=song&key=" + encodeURIComponent(q.key)
      : type === "year" && /^\d{4}$/.test(String(q.year || ""))
        ? proto + "://" + host + "/api/og?type=year&year=" + q.year
        : proto + "://" + host + "/api/og?type=home"; // anything else: the site's own card
  let html;
  try { html = await getShell(req); }
  catch (err) { html = buildFallback(title, description, url); }
  const final = injectMeta(html, { title, description, url, image });
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
  res.end(final);
}
