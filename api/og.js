// api/og.js — Edge Runtime, sem dependência de _lib.js (node:crypto)
// GET /api/og?type=artist&name=Crush
// GET /api/og?type=episode&id=ep-238
// GET /api/og?type=song&key=iu|endingscene
//
// Gera um PNG 1200×630 para o card no Discord/Twitter/WhatsApp.
// Lê o Redis via REST (funciona no Edge). Sem _lib.js, sem @upstash/redis.
import { ImageResponse } from "@vercel/og";

export const config = { runtime: "edge" };

// ---------- Redis via REST ----------
// Same lookup as _lib.js: Vercel's integrations sometimes prefix the names (STORAGE_KV_REST_API_URL…).
function envEnding(names) {
  for (const n of names) if (process.env[n]) return process.env[n];
  try {
    const re = new RegExp("(^|_)(" + names.join("|") + ")$");
    for (const [k, v] of Object.entries(process.env)) if (v && re.test(k)) return v;
  } catch {}
  return null;
}
async function redisHgetall(key) {
  const url = envEnding(["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]);
  const token = envEnding(["KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN"]);
  if (!url || !token) return {};
  try {
    const r = await fetch(url + "/hgetall/" + key, { headers: { Authorization: "Bearer " + token } });
    if (!r.ok) return {};
    const j = await r.json();
    const flat = Array.isArray(j && j.result) ? j.result : [];
    const out = {};
    for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
    return out;
  } catch { return {}; }
}

// ---------- helpers ----------
const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const artistKey = (s) => norm(s).replace(/\s+/g, " ");
const songKey = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, "");
const safeDecode = (s) => { try { return /%[0-9A-Fa-f]{2}/.test(s) ? decodeURIComponent(s) : s; } catch { return s; } };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const initials = (s) => { const w = String(s || "?").replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean); return (((w[0] || "?")[0] || "") + (w[1] ? w[1][0] : "")).toUpperCase(); };
const hue = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 360; return h; };
const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };
const e = (type, props, ...children) => ({ type, props: { ...props, children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children } });

const BG = "#121418", INK = "#eceef1", MUTED = "#949baa", ACCENT = "#8a9bff";

async function getEpisodes() {
  const raw = await redisHgetall("mujin:episodes");
  return Object.entries(raw).map(([id, v]) => { const x = parse(v); return x ? { ...x, id } : null; }).filter(Boolean);
}

async function loadAvatar(origin, type, name, artist) {
  try {
    const qs = "type=" + encodeURIComponent(type) + "&name=" + encodeURIComponent(name) + (artist ? "&artist=" + encodeURIComponent(artist) : "");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2000);
    const r = await fetch(origin + "/api/artwork?" + qs, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.url === "string" ? j.url : null;
  } catch { return null; }
}

function avatarNode(label, url, size) {
  if (url) return e("img", { src: url, width: size, height: size, style: { width: size + "px", height: size + "px", borderRadius: "50%", objectFit: "cover", border: "4px solid " + ACCENT } });
  return e("div", {
    style: {
      width: size + "px", height: size + "px", borderRadius: "50%",
      background: "hsl(" + hue(label) + ", 42%, 52%)",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: Math.floor(size * 0.38) + "px", fontWeight: 700, color: "#ffffff",
      border: "4px solid " + ACCENT,
    },
  }, initials(label));
}

function cardShell(badge, body) {
  return e("div", {
    style: { display: "flex", flexDirection: "column", justifyContent: "space-between", width: "1200px", height: "630px", background: BG, color: INK, padding: "60px 72px", fontFamily: "sans-serif" },
  },
    e("div", { style: { display: "flex", alignItems: "center", gap: "12px", color: MUTED, fontSize: "22px", letterSpacing: "0.08em", textTransform: "uppercase" } },
      e("div", { style: { width: "12px", height: "12px", borderRadius: "50%", background: "#ff6b5a" } }),
      "Lee Mujin Service · covers"
    ),
    body,
    e("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", color: MUTED, fontSize: "22px" } },
      e("span", {}, "covers-mujin.vercel.app"),
      e("span", { style: { color: ACCENT, fontWeight: 600 } }, badge || "")
    )
  );
}

function avatarBlock(avatar, lines) {
  return e("div", { style: { display: "flex", alignItems: "center", gap: "40px" } },
    avatar,
    e("div", { style: { display: "flex", flexDirection: "column", gap: "14px", minWidth: 0, flex: 1 } }, ...lines)
  );
}
const kicker = (t) => e("div", { style: { fontSize: "20px", color: MUTED, textTransform: "uppercase", letterSpacing: "0.08em" } }, t);
const bigText = (t) => e("div", { style: { fontSize: "72px", fontWeight: 700, lineHeight: 1.05, maxWidth: "780px", overflow: "hidden", textOverflow: "ellipsis" } }, t);
const sub = (t) => e("div", { style: { fontSize: "32px", color: MUTED } }, t);
const subAccent = (t) => e("div", { style: { fontSize: "30px", color: ACCENT, fontWeight: 600 } }, t);

async function buildArtist(origin, name, episodes) {
  const ak = artistKey(name);
  let main = 0, feat = 0; const eps = new Set();
  const all = new Map(), songs = new Map();
  for (const ep of episodes) for (const c of ep.covers || []) {
    const k = artistKey(c.artist); if (!k) continue;
    all.set(k, (all.get(k) || 0) + 1);
    if (k !== ak) continue;
    if (c.feat) feat++; else main++;
    eps.add(ep.id);
    const sk = songKey(c.song);
    if (sk && !c.feat) { const s = songs.get(sk) || { title: c.song, n: 0 }; s.n++; songs.set(sk, s); }
  }
  // the songs of this artist sung the most on the show
  const top = [...songs.values()].sort((x, y) => y.n - x.n || x.title.localeCompare(y.title)).slice(0, 3);
  const total = main + feat;
  const sorted = [...all.values()].sort((a, b) => b - a);
  const pos = total ? sorted.indexOf(total) + 1 : null;
  const avatar = await loadAvatar(origin, "artist", name);
  return cardShell(
    pos && pos <= 50 ? pos + "º no ranking" : "",
    avatarBlock(avatarNode(name, avatar, 220), [
      kicker("Artista original"),
      bigText(name || "Artista"),
      sub(total > 0 ? plural(total, "cover", "covers") + " em " + plural(eps.size, "episódio", "episódios") : "Ainda sem covers registrados"),
      ...(top.length ? [e("div", { style: { fontSize: "26px", color: INK, maxWidth: "780px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
        (top.length > 1 ? "Mais cantadas: " : "Música: ") + top.map((s) => s.title + (s.n > 1 ? " (" + s.n + "×)" : "")).join(" · "))] : []),
    ])
  );
}

async function buildEpisode(origin, id, episodes) {
  const ep = episodes.find((x) => x.id === id);
  const songs = ep ? (ep.covers || []).filter((c) => !c.feat).map((c) => c.song).filter(Boolean) : [];
  const avatar = ep && ep.guest ? await loadAvatar(origin, "guest", ep.guest) : null;
  return cardShell(
    ep && ep.videoDate ? ep.videoDate : "",
    avatarBlock(avatarNode(ep ? ep.guest || "?" : "?", avatar, 220), [
      kicker(ep && ep.num != null ? "Episódio " + ep.num : "Episódio especial"),
      bigText(ep ? (ep.guest || "Sem convidado") : "Episódio não encontrado"),
      sub(songs.length ? songs.slice(0, 3).join(" · ") + (songs.length > 3 ? " e mais " + (songs.length - 3) : "") : ""),
    ])
  );
}

async function buildSong(origin, key, episodes) {
  const parts = key.split("|");
  const ak = parts[0] || "", sk = parts[1] || "";
  let title = "", artist = ""; const eps = new Set();
  for (const ep of episodes) for (const p of ep.covers || []) {
    if (p.feat) continue;
    if (artistKey(p.artist) === ak && songKey(p.song) === sk) {
      if (!title) { title = p.song; artist = p.artist; }
      eps.add(ep.id);
    }
  }
  const avatar = title ? await loadAvatar(origin, "song", title, artist) : null;
  return cardShell(
    eps.size > 1 ? plural(eps.size, "episódio", "episódios") : "",
    avatarBlock(avatarNode(title || "?", avatar, 220), [
      kicker("Música original"),
      bigText(title || "Música"),
      subAccent(artist || ""),
      sub(eps.size ? "Cantada em " + plural(eps.size, "episódio", "episódios") + " do programa" : "Ainda sem covers"),
    ])
  );
}

function fallbackCard() {
  return cardShell("", e("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", flex: 1 } },
    e("div", { style: { fontSize: "64px", fontWeight: 700 } }, "Ranking dos covers no Mujin")
  ));
}

// Cards change when episodes are added: never let them be cached forever (the default of ImageResponse).
const CARD_HEADERS = { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" };

export default async function handler(req) {
  const url = new URL(req.url);
  const type = (url.searchParams.get("type") || "").toLowerCase();
  const origin = url.origin;

  let node;
  try {
    const episodes = await getEpisodes();
    if (type === "artist") node = await buildArtist(origin, safeDecode(url.searchParams.get("name") || ""), episodes);
    else if (type === "episode") node = await buildEpisode(origin, safeDecode(url.searchParams.get("id") || ""), episodes);
    else if (type === "song") node = await buildSong(origin, safeDecode(url.searchParams.get("key") || ""), episodes);
    else node = fallbackCard();
  } catch {
    node = fallbackCard();
  }

  try {
    // Korean/Japanese letters (눈의 꽃) are fine: @vercel/og loads Noto Sans KR/JP from Google Fonts by itself.
    return new ImageResponse(node, { width: 1200, height: 630, headers: CARD_HEADERS });
  } catch {
    return new ImageResponse(fallbackCard(), { width: 1200, height: 630, headers: CARD_HEADERS });
  }
}
