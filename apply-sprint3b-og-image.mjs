#!/usr/bin/env node
// Uso:  node apply-sprint3b-og-image.mjs [caminho-do-repo] [--dry-run]
// Aplica a Rodada 3b: card com imagem via @vercel/og no runtime Edge.
// - Sobrescreve api/og.js (versão Edge, sem node:crypto, Redis via REST)
// - Limpa vercel.json: o runtime Edge é declarado só dentro de api/og.js (nunca em "functions")
// - Patcheia api/meta.js: injectMeta ganha parâmetro "image"; handler monta a URL do og
// - 100% idempotente; falha antes de escrever se alguma âncora não existir
// - NÃO instala dependência — você precisa rodar `npm install --save-exact @vercel/og@1.0.1`

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const root = resolve(args.find((a) => !a.startsWith("--")) || ".");
const log = (...a) => console.log("→", ...a);
const die = (msg) => { console.error("✗", msg); process.exit(1); };

function writeNew(rel, content) {
  const p = join(root, rel);
  if (DRY) { log("[dry] escreveria " + rel + " (" + content.split("\n").length + " linhas)"); return; }
  mkdirSync(p.substring(0, p.lastIndexOf("/")) || root, { recursive: true });
  writeFileSync(p, content);
  log("criado " + rel);
}

function patchFile(rel, patches) {
  const p = join(root, rel);
  if (!existsSync(p)) die(rel + " não encontrado em " + root);
  let src = readFileSync(p, "utf8");
  let changed = 0;
  for (const { label, from, to } of patches) {
    if (src.includes(to)) { log("  " + label + " — já aplicado"); continue; }
    if (!src.includes(from)) die("  " + label + " — âncora não encontrada em " + rel + ". Nada foi escrito.");
    src = src.replace(from, () => to);
    changed++;
    log("  " + label + " — ok");
  }
  if (DRY) { log("[dry] " + rel + ": " + changed + " patch(es) seriam aplicados"); return; }
  if (changed) { writeFileSync(p, src); log(rel + ": " + changed + " patch(es) aplicado(s)"); }
  else log(rel + ": nada a fazer");
}

// ============================================================
// 1) api/og.js — sobrescrever com versão Edge
// ============================================================
const OG_JS = `// api/og.js — Edge Runtime, sem dependência de _lib.js (node:crypto)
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
const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().trim();
const artistKey = (s) => norm(s).replace(/\\s+/g, " ");
const songKey = (s) => norm(s).replace(/[^\\p{L}\\p{N}]+/gu, "");
const safeDecode = (s) => { try { return /%[0-9A-Fa-f]{2}/.test(s) ? decodeURIComponent(s) : s; } catch { return s; } };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const initials = (s) => { const w = String(s || "?").replace(/\\(.*?\\)/g, "").trim().split(/\\s+/).filter(Boolean); return (((w[0] || "?")[0] || "") + (w[1] ? w[1][0] : "")).toUpperCase(); };
const hue = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 360; return h; };
const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };
const e = (type, props, ...kids) => { const children = kids.filter((c) => c != null && c !== false); return { type, props: { ...props, children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children } }; };

const BG = "#121418", INK = "#eceef1", MUTED = "#949baa", ACCENT = "#8a9bff";

// Episodes come from the site's own public route (/api/episodes), which already knows how to reach
// whatever database is connected (Upstash REST, Redis by URL…). Redis REST is only a fallback.
async function getEpisodes(origin) {
  try {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(origin + "/api/episodes", { signal: ctrl.signal, headers: { "user-agent": "og-card" } });
    clearTimeout(timer);
    if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.episodes) && j.episodes.length) return j.episodes; }
  } catch {}
  const raw = await redisHgetall("mujin:episodes");
  return Object.entries(raw).map(([id, v]) => { const x = parse(v); return x ? { ...x, id } : null; }).filter(Boolean);
}

// Geist regular and bold (the card's font; ImageResponse only ships the regular one). Korean or Japanese
// letters are still found automatically by @vercel/og. If Google Fonts can't be reached, the default font is used.
async function loadFonts(text) {
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Geist:wght@400;700&text=" + encodeURIComponent(text), {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1" }, // returns TTF
    })).text();
    const faces = [...css.matchAll(/font-weight:\\s*(\\d+);[\\s\\S]*?src:\\s*url\\(([^)]+)\\)\\s*format\\('(?:opentype|truetype)'\\)/g)];
    const fonts = [];
    for (const [, weight, src] of faces) { const r = await fetch(src); if (r.ok) fonts.push({ name: "Geist", data: await r.arrayBuffer(), weight: Number(weight), style: "normal" }); }
    return fonts.some((f) => f.weight === 700) ? fonts : null;
  } catch { return null; }
}
function textOf(node, out = []) {
  if (node == null || node === false) return out;
  if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out; }
  if (Array.isArray(node)) { for (const n of node) textOf(n, out); return out; }
  if (node.props) textOf(node.props.children, out);
  return out;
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

// Artist card: photo, name, the three numbers that matter, the songs sung the most and who sang them.
async function buildArtist(origin, name, episodes) {
  const ak = artistKey(name);
  let main = 0, feat = 0, intl = 0, shown = name; const eps = new Set(), guests = new Map();
  const all = new Map(), songs = new Map();
  for (const ep of episodes) for (const c of ep.covers || []) {
    const k = artistKey(c.artist); if (!k) continue;
    all.set(k, (all.get(k) || 0) + 1);
    if (k !== ak) continue;
    shown = c.artist || shown;
    if (c.feat) feat++; else main++;
    if (c.intl) intl++;
    eps.add(ep.id);
    if (ep.guest) guests.set(ep.guest, (guests.get(ep.guest) || 0) + 1);
    const sk = songKey(c.song);
    if (sk && !c.feat) { const s = songs.get(sk) || { title: c.song, n: 0 }; s.n++; songs.set(sk, s); }
  }
  const top = [...songs.values()].sort((x, y) => y.n - x.n || x.title.localeCompare(y.title)).slice(0, 3);
  const total = main + feat;
  const sorted = [...all.values()].sort((a, b) => b - a);
  const pos = total ? sorted.indexOf(total) + 1 : null;
  const avatar = await loadAvatar(origin, "artist", name);
  const isIntl = total && intl / total > 0.5;
  const stat = (big, small) => e("div", { style: { display: "flex", flexDirection: "column", padding: "14px 22px", borderRadius: "16px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)", minWidth: "150px" } },
    e("div", { style: { fontSize: "44px", fontWeight: 700, color: INK, lineHeight: 1 } }, big),
    e("div", { style: { fontSize: "20px", color: MUTED, marginTop: "6px" } }, small));
  const stats = total ? [
    stat(String(total), total === 1 ? "cover" : "covers"),
    stat(String(eps.size), eps.size === 1 ? "episódio" : "episódios"),
    ...(pos ? [stat(pos + "º", "no ranking")] : []),
  ] : [];
  const songList = top.length ? e("div", { style: { display: "flex", flexDirection: "column", gap: "8px", marginTop: "6px" } },
    e("div", { style: { fontSize: "18px", color: MUTED, textTransform: "uppercase", letterSpacing: "0.08em" } }, top.length > 1 ? "Mais cantadas" : "Música cantada"),
    ...top.map((s, i) => e("div", { style: { display: "flex", alignItems: "center", gap: "14px", fontSize: "28px", color: INK } },
      e("div", { style: { display: "flex", width: "34px", height: "34px", borderRadius: "50%", background: i === 0 ? ACCENT : "rgba(255,255,255,0.12)", color: i === 0 ? BG : INK, fontSize: "18px", fontWeight: 700, alignItems: "center", justifyContent: "center" } }, String(i + 1)),
      e("div", { style: { display: "flex", maxWidth: "560px", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" } }, s.title),
      s.n > 1 ? e("div", { style: { display: "flex", fontSize: "22px", color: MUTED } }, s.n + "×") : null,
    ))) : null;
  const who = [...guests.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  const whoLine = who.length ? e("div", { style: { display: "flex", fontSize: "21px", color: MUTED, maxWidth: "760px", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" } },
    "Cantado por " + who.slice(0, 3).join(", ") + (who.length > 3 ? " e mais " + (who.length - 3) : "")) : null;
  return e("div", { style: { display: "flex", width: "1200px", height: "630px", background: BG, backgroundImage: "radial-gradient(circle at 88% 12%, rgba(138,155,255,0.28), rgba(18,20,24,0) 55%), radial-gradient(circle at 0% 100%, rgba(255,107,90,0.16), rgba(18,20,24,0) 45%)", color: INK, padding: "54px 64px", fontFamily: "Geist, sans-serif", flexDirection: "column" } },
    e("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", color: MUTED, fontSize: "20px", letterSpacing: "0.08em", textTransform: "uppercase" } },
      e("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, e("div", { style: { width: "12px", height: "12px", borderRadius: "50%", background: "#ff6b5a" } }), "Covers no Lee Mujin Service"),
      e("div", { style: { display: "flex" } }, total ? (isIntl ? "Artista internacional" : "Artista original") : "Artista")),
    e("div", { style: { display: "flex", flex: 1, alignItems: "center", gap: "52px" } },
      avatarNode(shown, avatar, 250),
      e("div", { style: { display: "flex", flexDirection: "column", gap: "18px", flex: 1, minWidth: 0 } },
        e("div", { style: { display: "flex", fontSize: shown.length > 16 ? "60px" : "80px", fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.02em", maxWidth: "800px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, shown || "Artista"),
        stats.length ? e("div", { style: { display: "flex", gap: "14px" } }, ...stats) : e("div", { style: { display: "flex", fontSize: "30px", color: MUTED } }, "Ainda sem covers registrados"),
        songList, whoLine,
      )),
    e("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", color: MUTED, fontSize: "20px" } },
      e("div", { style: { display: "flex" } }, "covers-mujin.vercel.app/artista/" + shown),
      e("div", { style: { display: "flex", color: ACCENT } }, "Ranking dos covers no Mujin")));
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
    const episodes = await getEpisodes(origin);
    if (type === "artist") node = await buildArtist(origin, safeDecode(url.searchParams.get("name") || ""), episodes);
    else if (type === "episode") node = await buildEpisode(origin, safeDecode(url.searchParams.get("id") || ""), episodes);
    else if (type === "song") node = await buildSong(origin, safeDecode(url.searchParams.get("key") || ""), episodes);
    else node = fallbackCard();
  } catch {
    node = fallbackCard();
  }

  try {
    // Korean/Japanese letters (눈의 꽃) are fine: @vercel/og loads Noto Sans KR/JP from Google Fonts by itself.
    const fonts = await loadFonts([...new Set(textOf(node).join("") + "0123456789º×")].join(""));
    return new ImageResponse(node, { width: 1200, height: 630, headers: CARD_HEADERS, ...(fonts ? { fonts } : {}) });
  } catch {
    return new ImageResponse(fallbackCard(), { width: 1200, height: 630, headers: CARD_HEADERS });
  }
}
`;

// Sobrescreve sempre (o script é a fonte da verdade; se rodar duas vezes, é idempotente porque o conteúdo é o mesmo)
const ogPath = join(root, "api/og.js");
const prevOg = existsSync(ogPath) ? readFileSync(ogPath, "utf8") : null;
if (prevOg === OG_JS) log("api/og.js — já está atualizado");
else if (DRY) log("[dry] escreveria api/og.js (Edge, " + OG_JS.split("\n").length + " linhas)");
else {
  mkdirSync(join(root, "api"), { recursive: true });
  writeFileSync(ogPath, OG_JS);
  log("api/og.js — escrito (" + (prevOg ? "sobrescrito" : "novo") + ")");
}

// ============================================================
// 2) vercel.json — NÃO declarar o runtime aqui.
//    "functions": { "api/og.js": { "runtime": "edge" } } quebra o deploy
//    ("Function Runtimes must have a valid version"): esse campo só aceita runtimes
//    da comunidade com versão (ex.: vercel-php@0.7.1). O Edge já vem de
//    `export const config = { runtime: "edge" }` dentro de api/og.js.
//    Se uma versão anterior deste script adicionou o bloco, ele é removido.
// ============================================================
{
  const p = join(root, "vercel.json");
  if (existsSync(p)) {
    let v;
    try { v = JSON.parse(readFileSync(p, "utf8")); } catch (err) { die("vercel.json inválido: " + err.message); }
    if (v.functions && v.functions["api/og.js"]) {
      delete v.functions["api/og.js"];
      if (!Object.keys(v.functions).length) delete v.functions;
      if (DRY) log("[dry] vercel.json: removeria functions[\"api/og.js\"]");
      else { writeFileSync(p, JSON.stringify(v, null, 2) + "\n"); log("vercel.json — removido functions[\"api/og.js\"] (o runtime fica no próprio og.js)"); }
    } else log("vercel.json — nada a fazer");
  }
}

// ============================================================
// 3) api/meta.js — injectMeta ganha "image"; handler passa a URL do og
// ============================================================
const OLD_INJECT = `function injectMeta(html, { title, description, url }) {
  let out = html;
  if (/<title>[^<]*<\\/title>/.test(out)) out = out.replace(/<title>[^<]*<\\/title>/, "<title>" + esc(title) + "</title>");
  else out = out.replace("</head>", "<title>" + esc(title) + "</title>\\n</head>");
  out = out.replace(/<meta\\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>/gi, "");
  const tags = [
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(description) + '">',
    '<meta property="og:url" content="' + esc(url) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Ranking dos covers no Mujin">',
    '<meta name="twitter:card" content="summary">',
  ].join("\\n");
  return out.replace("</head>", tags + "\\n</head>");
}`;

const NEW_INJECT = `function injectMeta(html, { title, description, url, image }) {
  let out = html;
  if (/<title>[^<]*<\\/title>/.test(out)) out = out.replace(/<title>[^<]*<\\/title>/, "<title>" + esc(title) + "</title>");
  else out = out.replace("</head>", "<title>" + esc(title) + "</title>\\n</head>");
  out = out.replace(/<meta\\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>/gi, "");
  const tags = [
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(description) + '">',
    '<meta property="og:url" content="' + esc(url) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Ranking dos covers no Mujin">',
    ...(image ? [
      '<meta property="og:image" content="' + esc(image) + '">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="' + esc(title) + '">',
    ] : []),
    '<meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '">',
    ...(image ? ['<meta name="twitter:image" content="' + esc(image) + '">'] : []),
  ].join("\\n");
  return out.replace("</head>", tags + "\\n</head>");
}`;

const OLD_HANDLER = `  const url = proto + "://" + host + path;
  let html;
  try { html = await getShell(req); }
  catch (err) { html = buildFallback(title, description, url); }
  const final = injectMeta(html, { title, description, url });`;

const NEW_HANDLER = `  const url = proto + "://" + host + path;
  const image = type === "artist" && q.name
    ? proto + "://" + host + "/api/og?type=artist&name=" + encodeURIComponent(q.name)
    : type === "episode" && q.id
      ? proto + "://" + host + "/api/og?type=episode&id=" + encodeURIComponent(q.id)
      : type === "song" && q.key
        ? proto + "://" + host + "/api/og?type=song&key=" + encodeURIComponent(q.key)
        : "";
  let html;
  try { html = await getShell(req); }
  catch (err) { html = buildFallback(title, description, url); }
  const final = injectMeta(html, { title, description, url, image });`;

patchFile("api/meta.js", [
  { label: "injectMeta com image", from: OLD_INJECT, to: NEW_INJECT },
  { label: "handler passa image", from: OLD_HANDLER, to: NEW_HANDLER },
]);

// ============================================================
// Aviso final
// ============================================================
console.log("");
if (DRY) {
  log("[dry] Nada foi escrito. Rode sem --dry-run para aplicar.");
} else {
  const pkgPath = join(root, "package.json");
  let needsInstall = true;
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
      needsInstall = !(pkg.dependencies && pkg.dependencies["@vercel/og"]);
    } catch {}
  }
  if (needsInstall) {
    log("⚠️  Falta instalar @vercel/og. Rode:");
    console.log("     npm install --save-exact @vercel/og@1.0.1");
  }
  console.log("");
  log("Pronto. Faça deploy e teste:");
  log("  https://covers-mujin.vercel.app/api/og?type=artist&name=Crush");
}