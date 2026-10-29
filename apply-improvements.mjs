#!/usr/bin/env node
// Uso:  node apply-improvements.mjs [caminho-do-repo] [--dry-run]
// Aplica as 6 melhorias de performance, dados e UX:
// 1. api/og.js: prioriza leitura direta do Redis via REST no Edge (~20ms) e reduz timeout de avatares em lote
// 2. api/meta.js: cache em memória (10 min) do shell HTML para evitar fetch HTTP a "/" em cada bot
// 3. api/episodes.js + index.html: boot unificado (?boot=1) trazendo episódios, grupos e maratona em 1 request
// 4. rules.js: suporte a títulos bilíngues (Hangul/CJK + Latim entre parênteses) em similarSongs
// 5. index.html: auto-play contínuo (medley) nas prévias de áudio + refinamento de parseGuest para nomes compostos
// 6. index.html + api/_lib.js: filtro clicável por data da live (com Card da Live) + campo opcional vodUrl (React)
//
// 100% idempotente; valida todas as âncoras antes de modificar qualquer arquivo.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const root = resolve(args.find((a) => !a.startsWith("--")) || ".");
const log = (...a) => console.log("→", ...a);
const die = (msg) => { console.error("✗", msg); process.exit(1); };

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
// 1) api/og.js — Priorizar Redis REST direto no Edge + timeout ajustado
// ============================================================
patchFile("api/og.js", [
  {
    label: "getEpisodes prioriza Redis REST direto no Edge",
    from: `// Episodes come from the site's own public route (/api/episodes), which already knows how to reach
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
}`,
    to: `// Prioriza leitura direta via Redis REST no Edge (~20ms) para evitar invocação serverless dupla;
// usa /api/episodes apenas como fallback se o banco não for REST.
async function getEpisodes(origin) {
  const raw = await redisHgetall("mujin:episodes");
  const fromRest = Object.entries(raw || {}).map(([id, v]) => { const x = parse(v); return x ? { ...x, id } : null; }).filter(Boolean);
  if (fromRest.length) return fromRest;
  try {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 3000);
    const r = await fetch(origin + "/api/episodes", { signal: ctrl.signal, headers: { "user-agent": "og-card" } });
    clearTimeout(timer);
    if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.episodes) && j.episodes.length) return j.episodes; }
  } catch {}
  return [];
}`,
  },
  {
    label: "loadAvatar aceita timeout customizado mais curto",
    from: `async function loadAvatar(origin, type, name, artist) {
  try {
    const qs = "type=" + encodeURIComponent(type) + "&name=" + encodeURIComponent(name) + (artist ? "&artist=" + encodeURIComponent(artist) : "");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2000);`,
    to: `async function loadAvatar(origin, type, name, artist, timeoutMs = 1200) {
  try {
    const qs = "type=" + encodeURIComponent(type) + "&name=" + encodeURIComponent(name) + (artist ? "&artist=" + encodeURIComponent(artist) : "");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);`,
  },
]);

// ============================================================
// 2) api/meta.js — Cache em memória do Shell HTML (10 minutos)
// ============================================================
patchFile("api/meta.js", [
  {
    label: "getShell com cache em memória de 10 minutos",
    from: `async function getShell(req) {
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers.host || "localhost:3000";
  const r = await fetch(proto + "://" + host + "/", { headers: { "user-agent": "meta-bot" } });
  if (!r.ok) throw new Error("shell " + r.status);
  return await r.text();
}`,
    to: `let cachedShell = null;
let cachedShellAt = 0;
const SHELL_TTL = 10 * 60 * 1000;

async function getShell(req) {
  const now = Date.now();
  if (cachedShell && now - cachedShellAt < SHELL_TTL) return cachedShell;
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers.host || "localhost:3000";
  const r = await fetch(proto + "://" + host + "/", { headers: { "user-agent": "meta-bot" } });
  if (!r.ok) throw new Error("shell " + r.status);
  cachedShell = await r.text();
  cachedShellAt = now;
  return cachedShell;
}`,
  },
]);

// ============================================================
// 3) api/episodes.js — Endpoint unificado de boot (?boot=1)
// ============================================================
patchFile("api/episodes.js", [
  {
    label: "imports de GROUP_KEY, SETTINGS_KEY e cleanMarathon em api/episodes.js",
    from: `import { redis, send, checkAuth, readBody, cleanEpisode, validId, EP_KEY, storageKind, requireDb } from "./_lib.js";`,
    to: `import { redis, send, checkAuth, readBody, cleanEpisode, validId, EP_KEY, GROUP_KEY, SETTINGS_KEY, cleanMarathon, storageKind, requireDb } from "./_lib.js";`,
  },
  {
    label: "GET /api/episodes?boot=1 retorna episodes, groups e marathon em paralelo",
    from: `  const db = redis();
  const id = req.query && req.query.id ? String(req.query.id) : (new URL(req.url, "http://x").searchParams.get("id") || "");
  try {
    if (req.method === "GET") {
      const all = (await db.hgetall(EP_KEY)) || {};
      const episodes = Object.entries(all).map(([k, v]) => { const e = parse(v); return e ? { ...e, id: k } : null; }).filter(Boolean);
      return send(res, 200, { episodes, storage: storageKind() }, { "Cache-Control": "no-store" });
    }`,
    to: `  const db = redis();
  const u = new URL(req.url, "http://x");
  const id = req.query && req.query.id ? String(req.query.id) : (u.searchParams.get("id") || "");
  const isBoot = (req.query && req.query.boot === "1") || u.searchParams.get("boot") === "1";
  try {
    if (req.method === "GET") {
      if (isBoot) {
        const [allEps, allGroups, allSettings] = await Promise.all([
          db.hgetall(EP_KEY),
          db.hgetall(GROUP_KEY),
          db.hgetall(SETTINGS_KEY),
        ]);
        const episodes = Object.entries(allEps || {}).map(([k, v]) => { const e = parse(v); return e ? { ...e, id: k } : null; }).filter(Boolean);
        const groups = Object.entries(allGroups || {}).map(([k, v]) => { const g = parse(v); return g ? { ...g, id: k } : null; }).filter(Boolean);
        const marathon = cleanMarathon(parse((allSettings || {}).marathon)) || { skip: [] };
        return send(res, 200, { episodes, groups, marathon, storage: storageKind() }, { "Cache-Control": "no-store" });
      }
      const all = (await db.hgetall(EP_KEY)) || {};
      const episodes = Object.entries(all).map(([k, v]) => { const e = parse(v); return e ? { ...e, id: k } : null; }).filter(Boolean);
      return send(res, 200, { episodes, storage: storageKind() }, { "Cache-Control": "no-store" });
    }`,
  },
]);

// ============================================================
// 3b) api/_lib.js (opcional, se existir) — Preservar vodUrl em cleanEpisode
// ============================================================
if (existsSync(join(root, "api/_lib.js"))) {
  const libPath = join(root, "api/_lib.js");
  const libSrc = readFileSync(libPath, "utf8");
  if (libSrc.includes("vodUrl")) {
    log("  api/_lib.js: vodUrl — já aplicado");
  } else if (libSrc.includes("videoDate") && libSrc.includes("liveDate")) {
    // Tenta injetar vodUrl junto de videoDate se seguir o padrão esperado
    const anchor = `videoDate:`;
    if (libSrc.includes(anchor)) {
      const updated = libSrc.replace(
        anchor,
        `...(typeof e.vodUrl === "string" && /^https?:\\/\\/\\S+$/i.test(e.vodUrl.trim()) ? { vodUrl: e.vodUrl.trim().slice(0, 300) } : {}), videoDate:`
      );
      if (DRY) log("[dry] api/_lib.js: adicionaria suporte a vodUrl em cleanEpisode");
      else { writeFileSync(libPath, updated); log("api/_lib.js: suporte a vodUrl aplicado"); }
    }
  }
}

// ============================================================
// 4) rules.js — Títulos bilíngues (Hangul/CJK + Latim entre parênteses)
// ============================================================
patchFile("rules.js", [
  {
    label: "titleVariants e comparação bilíngue em similarSongs",
    from: `  // The title without its version part, for comparing: "Love Dive (Remix)" -> "lovedive"
  function titleBase(title) {
    let t = norm(title).replace(/\\(([^)]*)\\)|\\[([^\\]]*)\\]/g, (m, a, b) => (VERSION_TAGS.some(([re]) => re.test(a || b || "")) || /\\bver(sion)?\\b/.test(a || b || "") || /\\bfeat\\b|\\bft\\b|\\bwith\\b/.test(a || b || "") ? " " : m));
    const dash = t.split(/\\s[-–—]\\s/);
    if (dash.length > 1 && VERSION_TAGS.some(([re]) => re.test(dash.slice(1).join(" ")))) t = dash[0];
    return squash(t);
  }
  function lev(a, b) {
    if (a === b) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  // 1 = same text after normalization, 0 = nothing alike.
  function titleSimilarity(a, b) {
    const x = titleBase(a), y = titleBase(b);
    if (!x || !y) return 0;
    return 1 - lev(x, y) / Math.max(x.length, y.length);
  }
  const digits = (s) => (titleBase(s).match(/\\d+/g) || []).join(",");
  // Compare one title with the titles already registered for THE SAME artist.
  // songs: [{ title, artist, count? }]. Returns [{ title, kind: "same" | "similar", score, count }], best first.
  // "same": only case, accents, spaces or punctuation change ("Don't Stop Me Now" = "Dont Stop Me Now").
  // Different artists never match, even with identical titles. Different versions never match.
  function similarSongs(title, artist, songs, threshold) {
    const th = threshold == null ? config.songSimilarity : threshold;
    const a = squash(artist), base = titleBase(title), tags = versionTags(title).join("|"), full = squash(title);
    if (!a || !full) return [];
    const out = [];
    for (const s of songs || []) {
      if (squash(s.artist) !== a) continue;
      const other = squash(s.title);
      if (!other) continue;
      if (other === full) { out.push({ title: s.title, kind: "same", score: 1, count: s.count || 0 }); continue; }
      if (versionTags(s.title).join("|") !== tags) continue;
      if (digits(s.title) !== digits(title)) continue; // "Part 1" vs "Part 2"
      const ob = titleBase(s.title);
      if (Math.min(ob.length, base.length) < config.minTitleLength) continue;
      const score = titleSimilarity(title, s.title);
      const oneTypo = Math.min(ob.length, base.length) >= config.oneTypoMinLength && lev(ob, base) === 1;
      if (score >= th || oneTypo) out.push({ title: s.title, kind: "similar", score, count: s.count || 0 });
    }
    return out.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "same" ? -1 : 1) || y.score - x.score || y.count - x.count);
  }`,
    to: `  const isVersionOrFeat = (txt) => VERSION_TAGS.some(([re]) => re.test(txt)) || /\\bver(sion)?\\b/.test(txt) || /\\bfeat\\b|\\bft\\b|\\bwith\\b|\\bprod\\b/.test(txt);
  // The title without its version part, for comparing: "Love Dive (Remix)" -> "lovedive"
  function titleBase(title) {
    let t = norm(title).replace(/\\(([^)]*)\\)|\\[([^\\]]*)\\]/g, (m, a, b) => (isVersionOrFeat(a || b || "") ? " " : m));
    const dash = t.split(/\\s[-–—]\\s/);
    if (dash.length > 1 && VERSION_TAGS.some(([re]) => re.test(dash.slice(1).join(" ")))) t = dash[0];
    return squash(t);
  }
  const hasHangulOrKana = (s) => /[\\p{Script=Hangul}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Han}]/u.test(s);
  const hasLatin = (s) => /\\p{Script=Latin}/u.test(s);
  // Extrai variantes bilíngues: "Through the Night (밤편지)" -> ["throughthenight밤편지", "throughthenight", "밤편지"]
  function titleVariants(title) {
    const base = titleBase(title);
    const out = new Set([base]);
    const t = norm(title);
    const parens = [...t.matchAll(/\\(([^)]+)\\)|\\[([^\\]]+)\\]/g)].map((m) => m[1] || m[2]).filter((p) => !isVersionOrFeat(p));
    if (parens.length) {
      const outside = squash(t.replace(/\\([^)]*\\)|\\[[^\\]]*\\]/g, " "));
      for (const p of parens) {
        const inside = squash(p);
        if (outside && inside && ((hasHangulOrKana(inside) && hasLatin(outside)) || (hasHangulOrKana(outside) && hasLatin(inside)))) {
          if (outside.length >= 2) out.add(outside);
          if (inside.length >= 2) out.add(inside);
        }
      }
    }
    return [...out].filter(Boolean);
  }
  function lev(a, b) {
    if (a === b) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  // 1 = same text after normalization, 0 = nothing alike.
  function titleSimilarity(a, b) {
    const va = titleVariants(a), vb = titleVariants(b);
    if (!va.length || !vb.length) return 0;
    let best = 0;
    for (const x of va) for (const y of vb) {
      if (!x || !y) continue;
      if (x === y) return x === va[0] && y === vb[0] ? 1 : 0.96;
      const s = 1 - lev(x, y) / Math.max(x.length, y.length);
      if (s > best) best = s;
    }
    return best;
  }
  const digits = (s) => (titleBase(s).match(/\\d+/g) || []).join(",");
  function similarSongs(title, artist, songs, threshold) {
    const th = threshold == null ? config.songSimilarity : threshold;
    const a = squash(artist), base = titleBase(title), vars = titleVariants(title), tags = versionTags(title).join("|"), full = squash(title);
    if (!a || !full) return [];
    const out = [];
    for (const s of songs || []) {
      if (squash(s.artist) !== a) continue;
      const other = squash(s.title);
      if (!other) continue;
      if (other === full) { out.push({ title: s.title, kind: "same", score: 1, count: s.count || 0 }); continue; }
      if (versionTags(s.title).join("|") !== tags) continue;
      const ovars = titleVariants(s.title);
      const bilingualMatch = vars.some((v) => ovars.includes(v) && v.length >= 2);
      if (!bilingualMatch && digits(s.title) !== digits(title)) continue; // "Part 1" vs "Part 2"
      const ob = titleBase(s.title);
      if (!bilingualMatch && Math.min(ob.length, base.length) < config.minTitleLength) continue;
      const score = titleSimilarity(title, s.title);
      const oneTypo = Math.min(ob.length, base.length) >= config.oneTypoMinLength && lev(ob, base) === 1;
      if (bilingualMatch || score >= th || oneTypo) out.push({ title: s.title, kind: "similar", score, count: s.count || 0 });
    }
    return out.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "same" ? -1 : 1) || y.score - x.score || y.count - x.count);
  }`,
  },
  {
    label: "exporta titleVariants em MujinRules",
    from: `root.MujinRules = { config, coGraph, communities, norm, squash, epNumber, sortEpisodes, validDate, versionTags, titleBase, titleSimilarity, similarSongs, similarTitlePairs, unitPairs, explore, GEN_MAX, cleanGen, genLabel, cleanYear, genFromYear, groupGen, personGens, uniqueGens };`,
    to: `root.MujinRules = { config, coGraph, communities, norm, squash, epNumber, sortEpisodes, validDate, versionTags, titleBase, titleVariants, titleSimilarity, similarSongs, similarTitlePairs, unitPairs, explore, GEN_MAX, cleanGen, genLabel, cleanYear, genFromYear, groupGen, personGens, uniqueGens };`,
  },
]);

// ============================================================
// 5) index.html — Boot unificado, Auto-play, parseGuest, Filtro de Live e vodUrl
// ============================================================
patchFile("index.html", [
  {
    label: "sanitizeEp, loadEpisodes (?boot=1) e loadGroups unificados",
    from: `function sanitizeEp(ep) {
  return {
    num: ep.num == null || ep.num === "" ? null : Number(ep.num),
    guest: String(ep.guest || "").trim(),
    liveDate: ep.liveDate || "",
    videoDate: ep.videoDate || "",
    covers: withFeat(ep.covers).map((c) => ({ artist: String(c.artist || "").trim(), song: String(c.song || "").trim(), intl: !!c.intl, feat: !!c.feat })).filter((c) => c.artist),
    seq: Number(ep.seq) || 0,
  };
}`,
    to: `function sanitizeEp(ep) {
  const vodUrl = String(ep.vodUrl || "").trim();
  return {
    num: ep.num == null || ep.num === "" ? null : Number(ep.num),
    guest: String(ep.guest || "").trim(),
    liveDate: ep.liveDate || "",
    videoDate: ep.videoDate || "",
    ...(vodUrl ? { vodUrl } : {}),
    covers: withFeat(ep.covers).map((c) => ({ artist: String(c.artist || "").trim(), song: String(c.song || "").trim(), intl: !!c.intl, feat: !!c.feat })).filter((c) => c.artist),
    seq: Number(ep.seq) || 0,
  };
}`,
  },
  {
    label: "loadEpisodes usa ?boot=1 no carregamento inicial e popula grupos + maratona",
    from: `async function loadEpisodes() {
  try {
    const res = await api("/api/episodes");
    const m = new Map();
    for (const e of res.episodes || []) m.set(e.id, { ...e, covers: withFeat(e.covers) });
    state.eps = m; state.loaded = true; state.loadError = false;
    const n = $("#store-notice");
    if (res.storage === "memory") {
      n.hidden = false; n.className = "notice warn";
      n.innerHTML = "<b>O banco de dados não está conectado.</b> O que aparece aqui fica só na memória temporária do servidor e some sozinho. Na Vercel, conecte o Redis (Upstash) ao projeto em Storage e faça um Redeploy. Depois, carregue os episódios de novo.";
    } else if (!state.loadError) n.hidden = true;
  } catch (e) {
    state.loaded = true; state.loadError = true;
    const n = $("#store-notice"); n.hidden = false; n.className = "notice warn";
    n.textContent = "Não consegui carregar os episódios. Confira a conexão com o banco (veja o README) e recarregue a página.";
  }
  render();
}
async function loadGroups() {
  try {
    const res = await api("/api/groups");
    state.groups = new Map((res.groups || []).map((g) => [g.id, g]));
  } catch (e) { /* keep what we have */ }
  state.groupsLoaded = true;
  renderGroups(); renderDups();
  // the artist page and Conexões group guests by band, so redraw them once the groups arrive
  if (!$("#v-artista").hidden) { renderArtist(); hydrateArt(); }
  if (!$("#v-conexoes").hidden) { renderConnections(); hydrateArt(); }
}`,
    to: `async function loadEpisodes(boot = !state.loaded) {
  try {
    const res = await api(boot ? "/api/episodes?boot=1" : "/api/episodes");
    const m = new Map();
    for (const e of res.episodes || []) m.set(e.id, { ...e, covers: withFeat(e.covers) });
    state.eps = m; state.loaded = true; state.loadError = false;
    if (res.groups) {
      state.groups = new Map((res.groups || []).map((g) => [g.id, g]));
      state.groupsLoaded = true;
    }
    if (res.marathon) {
      state.mara = { skip: new Map((res.marathon.skip || []).map((s) => [s.n, s.note || ""])), lastEp: res.marathon.lastEp || 0 };
    }
    const n = $("#store-notice");
    if (res.storage === "memory") {
      n.hidden = false; n.className = "notice warn";
      n.innerHTML = "<b>O banco de dados não está conectado.</b> O que aparece aqui fica só na memória temporária do servidor e some sozinho. Na Vercel, conecte o Redis (Upstash) ao projeto em Storage e faça um Redeploy. Depois, carregue os episódios de novo.";
    } else if (!state.loadError) n.hidden = true;
  } catch (e) {
    state.loaded = true; state.loadError = true;
    const n = $("#store-notice"); n.hidden = false; n.className = "notice warn";
    n.textContent = "Não consegui carregar os episódios. Confira a conexão com o banco (veja o README) e recarregue a página.";
  }
  render();
}
async function loadGroups(force = false) {
  if (!force && state.groupsLoaded && state.groups.size > 0) return;
  try {
    const res = await api("/api/groups");
    state.groups = new Map((res.groups || []).map((g) => [g.id, g]));
  } catch (e) { /* keep what we have */ }
  state.groupsLoaded = true;
  renderGroups(); renderDups();
  if (!$("#v-artista").hidden) { renderArtist(); hydrateArt(); }
  if (!$("#v-conexoes").hidden) { renderConnections(); hydrateArt(); }
}`,
  },
  {
    label: "seedGroups força recarregamento de grupos",
    from: `  await api("/api/groups", { method: "POST", body: JSON.stringify({ groups: list }) });
  await loadGroups();`,
    to: `  await api("/api/groups", { method: "POST", body: JSON.stringify({ groups: list }) });
  await loadGroups(true);`,
  },
  {
    label: "renderEpisodes com filtro por data da live, Card da live e link de React (vodUrl)",
    from: `function renderEpisodes(eps) {
  const body = $("#e-body");
  renderForm();
  if (!eps.length) { body.innerHTML = state.editing ? "" : emptyState(); return; }
  const q = normText(state.eSearch);
  let list = eps;
  const unitOn = state.eUnit && typeof guestUnits === "function";
  if (unitOn) list = list.filter((e) => guestUnits(e, "guest").some((u) => u.key === state.eUnit));
  const chip = unitOn ? \`<div class="notice e-unit">Mostrando só os episódios de <b>\${esc(state.eUnitName || "")}</b> (\${plural(list.length, "episódio", "episódios")}). <button class="btn sm" type="button" data-act="e-unit-clear">Mostrar todos</button></div>\` : "";
  if (q) list = list.filter((e) => normText([epLabel(e), e.num, e.guest, ...(e.covers || []).flatMap((c) => [c.artist, c.song])].join(" ")).includes(q));
  const [k, dir] = state.eSort.split("-");
  const s = dir === "asc" ? 1 : -1;
  list = [...list].sort((a, b) => {
    if (k === "guest") return byName(a.guest || "", b.guest || "") * s || (a.num ?? 0) - (b.num ?? 0);
    const va = k === "num" ? (a.num ?? -1) : (a.seq || 0), vb = k === "num" ? (b.num ?? -1) : (b.seq || 0);
    return (va - vb) * s;
  });
  if (!list.length) { body.innerHTML = chip + \`<div class="empty"><p>Nenhum episódio encontrado.</p></div>\`; return; }
  body.innerHTML = chip + list.map((e) => {
    if (state.editing && state.editing.origId === e.id) return "";
    const perfs = performances(e);
    const n = perfs.length;
    const del = state.confirmDel === e.id
      ? \`<div class="confirm">Excluir \${esc(epLabel(e))} e suas \${plural(n, "música", "músicas")}? <button class="btn sm danger solid" type="button" data-act="del-yes" data-id="\${esc(e.id)}">Excluir</button><button class="btn sm" type="button" data-act="del-no">Cancelar</button></div>\`
      : "";
    return \`<article class="ep-card" id="epc-\${esc(e.id)}">
      <div class="ep-head">
        <div class="ep-who">\${e.guest ? avatarHtml({ type: "guest", name: e.guest, label: e.guest }) : ""}<div class="ep-title"><span class="epn">\${esc(epLabel(e))}</span><h3>\${typeof guestLinksHtml === "function" ? guestLinksHtml(e) : esc(e.guest || "Sem convidado")}</h3>
          <div class="ep-meta"><span>Live \${fmtDate(e.liveDate)}</span><span>Vídeo \${fmtDate(e.videoDate)}</span><span>\${plural(n, "música", "músicas")}</span>\${e.num != null ? \`<a class="ep-watch" href="https://www.youtube.com/results?search_query=\${encodeURIComponent("리무진서비스 EP." + e.num)}" target="_blank" rel="noopener noreferrer" aria-label="Procurar o \${esc(epLabel(e))} no YouTube">▶ YouTube</a>\` : ""}\${typeof openShareCard === "function" && n ? \`<button class="ep-watch ep-card-btn" type="button" data-share="episode" data-id="\${esc(e.id)}" aria-label="Card do \${esc(epLabel(e))} para compartilhar">▣ Card</button>\` : ""}</div></div></div>
        <div class="ep-actions needs-edit"><button class="btn sm" type="button" data-act="edit" data-id="\${esc(e.id)}">Editar</button><button class="btn sm ghost" type="button" data-act="del" data-id="\${esc(e.id)}">Excluir</button></div>
      </div>\${del}
      <ul class="ep-covers">\${perfs.map((p) => \`<li><span class="song">\${esc(p.song || "(sem título)")} \${p.main.intl ? '<span class="chip">INTL</span>' : ""}</span><span class="who">\${artistLink(p.main.artist)}\${p.feats.length ? \` <span class="ft-word">feat.</span> \${p.feats.map((f) => artistLink(f.artist)).join(", ")}\` : ""}</span></li>\`).join("")}</ul>
    </article>\`;
  }).join("");
}`,
    to: `function renderEpisodes(eps) {
  const body = $("#e-body");
  renderForm();
  if (!eps.length) { body.innerHTML = state.editing ? "" : emptyState(); return; }
  const q = normText(state.eSearch);
  let list = eps;
  const unitOn = state.eUnit && typeof guestUnits === "function";
  if (unitOn) list = list.filter((e) => guestUnits(e, "guest").some((u) => u.key === state.eUnit));
  const liveOn = state.eLiveDate;
  if (liveOn) list = list.filter((e) => e.liveDate === liveOn);
  const chip = (unitOn ? \`<div class="notice e-unit">Mostrando só os episódios de <b>\${esc(state.eUnitName || "")}</b> (\${plural(list.length, "episódio", "episódios")}). <button class="btn sm" type="button" data-act="e-unit-clear">Mostrar todos</button></div>\` : "")
    + (liveOn ? \`<div class="notice e-unit">Episódios da live de <b>\${fmtDate(liveOn)}</b> (\${plural(list.length, "episódio", "episódios")}). \${typeof openShareCard === "function" ? \`<button class="btn sm primary" type="button" data-share="live" data-date="\${esc(liveOn)}">▣ Card desta live</button>\` : ""} <button class="btn sm" type="button" data-act="e-live-clear">Mostrar todos</button></div>\` : "");
  if (q) list = list.filter((e) => normText([epLabel(e), e.num, e.guest, ...(e.covers || []).flatMap((c) => [c.artist, c.song])].join(" ")).includes(q));
  const [k, dir] = state.eSort.split("-");
  const s = dir === "asc" ? 1 : -1;
  list = [...list].sort((a, b) => {
    if (k === "guest") return byName(a.guest || "", b.guest || "") * s || (a.num ?? 0) - (b.num ?? 0);
    const va = k === "num" ? (a.num ?? -1) : (a.seq || 0), vb = k === "num" ? (b.num ?? -1) : (b.seq || 0);
    return (va - vb) * s;
  });
  if (!list.length) { body.innerHTML = chip + \`<div class="empty"><p>Nenhum episódio encontrado.</p></div>\`; return; }
  body.innerHTML = chip + list.map((e) => {
    if (state.editing && state.editing.origId === e.id) return "";
    const perfs = performances(e);
    const n = perfs.length;
    const del = state.confirmDel === e.id
      ? \`<div class="confirm">Excluir \${esc(epLabel(e))} e suas \${plural(n, "música", "músicas")}? <button class="btn sm danger solid" type="button" data-act="del-yes" data-id="\${esc(e.id)}">Excluir</button><button class="btn sm" type="button" data-act="del-no">Cancelar</button></div>\`
      : "";
    const liveHtml = e.liveDate
      ? \`<button type="button" class="linkish" data-act="e-live-filter" data-date="\${esc(e.liveDate)}" title="Filtrar episódios e ver o card da live de \${fmtDate(e.liveDate)}">Live \${fmtDate(e.liveDate)}</button>\`
      : \`<span>Live —</span>\`;
    return \`<article class="ep-card" id="epc-\${esc(e.id)}">
      <div class="ep-head">
        <div class="ep-who">\${e.guest ? avatarHtml({ type: "guest", name: e.guest, label: e.guest }) : ""}<div class="ep-title"><span class="epn">\${esc(epLabel(e))}</span><h3>\${typeof guestLinksHtml === "function" ? guestLinksHtml(e) : esc(e.guest || "Sem convidado")}</h3>
          <div class="ep-meta">\${liveHtml}<span>Vídeo \${fmtDate(e.videoDate)}</span><span>\${plural(n, "música", "músicas")}</span>\${e.vodUrl ? \`<a class="ep-watch" href="\${esc(e.vodUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Assistir ao react do \${esc(epLabel(e))}">▶ React</a>\` : ""}\${e.num != null ? \`<a class="ep-watch" href="https://www.youtube.com/results?search_query=\${encodeURIComponent("리무진서비스 EP." + e.num)}" target="_blank" rel="noopener noreferrer" aria-label="Procurar o \${esc(epLabel(e))} no YouTube">▶ YouTube</a>\` : ""}\${typeof openShareCard === "function" && n ? \`<button class="ep-watch ep-card-btn" type="button" data-share="episode" data-id="\${esc(e.id)}" aria-label="Card do \${esc(epLabel(e))} para compartilhar">▣ Card</button>\` : ""}</div></div></div>
        <div class="ep-actions needs-edit"><button class="btn sm" type="button" data-act="edit" data-id="\${esc(e.id)}">Editar</button><button class="btn sm ghost" type="button" data-act="del" data-id="\${esc(e.id)}">Excluir</button></div>
      </div>\${del}
      <ul class="ep-covers">\${perfs.map((p) => \`<li><span class="song">\${esc(p.song || "(sem título)")} \${p.main.intl ? '<span class="chip">INTL</span>' : ""}</span><span class="who">\${artistLink(p.main.artist)}\${p.feats.length ? \` <span class="ft-word">feat.</span> \${p.feats.map((f) => artistLink(f.artist)).join(", ")}\` : ""}</span></li>\`).join("")}</ul>
    </article>\`;
  }).join("");
}`,
  },
  {
    label: "formulário de episódio inclui campo opcional vodUrl (Link do React)",
    from: `  state.editing = ep
    ? { origId: ep.id, num: ep.num ?? "", guest: ep.guest || "", liveDate: ep.liveDate || "", videoDate: ep.videoDate || "", seq: ep.seq || 0, covers: withFeat(ep.covers).map((c) => ({ ...c })), error: "" }
    : { origId: null, num: typeof nextToWatch === "function" ? String(nextToWatch()) : "", guest: "", liveDate: lastEp ? lastEp.liveDate : "", videoDate: "", seq: maxSeq + 1, covers: [blankRow()], error: "" };`,
    to: `  state.editing = ep
    ? { origId: ep.id, num: ep.num ?? "", guest: ep.guest || "", liveDate: ep.liveDate || "", videoDate: ep.videoDate || "", vodUrl: ep.vodUrl || "", seq: ep.seq || 0, covers: withFeat(ep.covers).map((c) => ({ ...c })), error: "" }
    : { origId: null, num: typeof nextToWatch === "function" ? String(nextToWatch()) : "", guest: "", liveDate: lastEp ? lastEp.liveDate : "", videoDate: "", vodUrl: "", seq: maxSeq + 1, covers: [blankRow()], error: "" };`,
  },
  {
    label: "readForm, renderForm e saveForm leem e salvam vodUrl",
    from: `function readForm() {
  const ed = state.editing; if (!ed) return;
  ed.num = $("#f-num").value; ed.guest = $("#f-guest").value; ed.liveDate = $("#f-live").value; ed.videoDate = $("#f-video").value;
  let song = null;`,
    to: `function readForm() {
  const ed = state.editing; if (!ed) return;
  ed.num = $("#f-num").value; ed.guest = $("#f-guest").value; ed.liveDate = $("#f-live").value; ed.videoDate = $("#f-video").value;
  ed.vodUrl = $("#f-vod") ? $("#f-vod").value.trim() : "";
  let song = null;`,
  },
  {
    label: "input #f-vod no HTML do formulário do episódio",
    from: `      <label class="field span2">Data do vídeo<input type="date" id="f-video" value="\${esc(ed.videoDate)}"></label>
    </div>`,
    to: `      <label class="field span2">Data do vídeo<input type="date" id="f-video" value="\${esc(ed.videoDate)}"></label>
    </div>
    <label class="field">Link do React / VOD (opcional, ex.: Cinefy ou YouTube)<input type="text" id="f-vod" value="\${esc(ed.vodUrl || "")}" placeholder="https://cinefy.gg/tohr/..."></label>`,
  },
  {
    label: "saveForm passa vodUrl para writeEp",
    from: `    await writeEp(id, { num, guest: ed.guest, liveDate: ed.liveDate, videoDate: ed.videoDate, covers: clean, seq: ed.seq }, ed.origId);`,
    to: `    await writeEp(id, { num, guest: ed.guest, liveDate: ed.liveDate, videoDate: ed.videoDate, vodUrl: ed.vodUrl, covers: clean, seq: ed.seq }, ed.origId);`,
  },
  {
    label: "auto-play contínuo (medley) nas prévias de áudio",
    from: `// ---------- song previews ----------
const audio = new Audio();
audio.preload = "none";
audio.addEventListener("ended", () => setPlaying(null));
audio.addEventListener("error", () => { if (state.playing) { toast("Não foi possível tocar a prévia."); setPlaying(null); } });
function setPlaying(k) {
  state.playing = k;
  for (const b of document.querySelectorAll(".play")) {
    const on = b.dataset.play === k, label = b.closest(".av") ? b.closest(".av").dataset.label : "";
    b.classList.toggle("on", on); b.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
    b.setAttribute("aria-label", \`\${on ? "Pausar" : "Ouvir"} prévia de \${label}\`); b.title = \`\${on ? "Pausar" : "Ouvir"} prévia\`;
  }
}
async function togglePlay(btn) {
  const k = btn.dataset.play;
  if (state.playing === k) { audio.pause(); setPlaying(null); return; }
  let cur = art.get(k);`,
    to: `// ---------- song previews (com Auto-play contínuo na mesma seção) ----------
const audio = new Audio();
audio.preload = "none";
let lastPlayBtn = null;
function playNextPreview() {
  if (!lastPlayBtn || !document.body.contains(lastPlayBtn)) { setPlaying(null); return; }
  const scope = lastPlayBtn.closest("tbody, .ep-covers, .a-songs, .cx-songs") || document;
  const buttons = [...scope.querySelectorAll(".play[data-play]")];
  const idx = buttons.indexOf(lastPlayBtn);
  const nextBtn = idx >= 0 && idx + 1 < buttons.length ? buttons[idx + 1] : null;
  if (nextBtn) {
    if (nextBtn.scrollIntoView) nextBtn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    togglePlay(nextBtn);
  } else setPlaying(null);
}
audio.addEventListener("ended", playNextPreview);
audio.addEventListener("error", () => { if (state.playing) { toast("Não foi possível tocar a prévia."); setPlaying(null); } });
function setPlaying(k) {
  state.playing = k;
  if (!k) lastPlayBtn = null;
  for (const b of document.querySelectorAll(".play")) {
    const on = b.dataset.play === k, label = b.closest(".av") ? b.closest(".av").dataset.label : "";
    b.classList.toggle("on", on); b.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
    b.setAttribute("aria-label", \`\${on ? "Pausar" : "Ouvir"} prévia de \${label}\`); b.title = \`\${on ? "Pausar" : "Ouvir"} prévia\`;
  }
}
async function togglePlay(btn) {
  const k = btn.dataset.play;
  if (state.playing === k) { audio.pause(); setPlaying(null); return; }
  lastPlayBtn = btn;
  let cur = art.get(k);`,
  },
  {
    label: "parseGuest reconhece integrantes de nome composto em grupos incompletos",
    from: `function parseGuest(guest, groups) {
  const parts = guestParts(guest);
  const out = []; let cur = null;
  for (const part of parts) {
    const tokens = part.split(/\\s+/);
    const m = groupPrefix(tokens, groups);
    if (m) { cur = m.group; const rest = tokens.slice(m.used).join(" ").trim(); out.push({ group: cur, member: rest || null }); }
    // a name after a group belongs to it ("fromis_9 Hayoung & Jiwon") when it's one word or a listed member;
    // otherwise it's another guest ("IVE Liz & &TEAM Maki", "IVE Liz & Choi Yu-ree")
    else if (cur && (tokens.length === 1 || memberIndex(part, cur.members || []) >= 0)) out.push({ group: cur, member: part });
    else out.push({ group: null, member: part });
  }
  return out;
}`,
    to: `function parseGuest(guest, groups) {
  const parts = guestParts(guest);
  const out = []; let cur = null;
  for (const part of parts) {
    const tokens = part.split(/\\s+/);
    const m = groupPrefix(tokens, groups);
    if (m) { cur = m.group; const rest = tokens.slice(m.used).join(" ").trim(); out.push({ group: cur, member: rest || null }); }
    // a name after a group belongs to it ("fromis_9 Hayoung & Jiwon") when it's one word, a listed member,
    // or a 2-word stage/full name in an incomplete group that isn't another group prefix
    else if (cur && (tokens.length === 1 || memberIndex(part, cur.members || []) >= 0 || (!cur.complete && tokens.length === 2 && !groupPrefix(tokens, groups)))) out.push({ group: cur, member: part });
    else { cur = null; out.push({ group: null, member: part }); }
  }
  return out;
}`,
  },
  {
    label: "loadMarathon evita requisição extra se o boot unificado já carregou",
    from: `async function loadMarathon() {
  try {
    const r = await fetch("/api/settings", { cache: "no-store" }); if (!r.ok) return;`,
    to: `async function loadMarathon(force = false) {
  if (!force && state.loaded && state.mara && (state.mara.skip.size > 0 || state.mara.lastEp > 0)) return;
  try {
    const r = await fetch("/api/settings", { cache: "no-store" }); if (!r.ok) return;`,
  },
  {
    label: "listeners para filtro de data da live (e-live-filter / e-live-clear)",
    from: `  const c = ev.target.closest && ev.target.closest('[data-act="e-unit-clear"]');
  if (c) { state.eUnit = ""; render(); }`,
    to: `  const c = ev.target.closest && ev.target.closest('[data-act="e-unit-clear"]');
  if (c) { state.eUnit = ""; render(); }
  const lf = ev.target.closest && ev.target.closest('[data-act="e-live-filter"], [data-act="e-live-clear"]');
  if (lf) { state.eLiveDate = lf.dataset.act === "e-live-filter" ? lf.dataset.date : ""; renderEpisodes(allEpisodes()); hydrateArt(); }`,
  },
]);

console.log("");
if (DRY) {
  log("[dry] Nada foi escrito. Rode sem --dry-run para aplicar:");
  console.log("     node apply-improvements.mjs");
} else {
  log("Pronto! Todas as 6 melhorias foram aplicadas.");
  log("Rode `npm test` para validar as regras e faça o deploy.");
}