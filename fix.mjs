#!/usr/bin/env node
// Uso:  node apply-fixes-2.mjs [caminho-do-repo] [--dry-run]
// Part 2 das correções:
//   1. api/_lib.js      — cleanEpisode usava `ep.vodUrl` (ReferenceError) → `e.vodUrl`
//   2. api/episodes.js  — RECONSTRÓI o handler (arquivo em produção era cópia de _lib.js)
//   3. index.html       — debounce separado + renderizadores direcionados em r/e-search
// 100% idempotente. Em api/episodes.js, NÃO sobrescreve um arquivo que já tem handler.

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
  // Validate all anchors before writing anything
  for (const { label, from, to } of patches) {
    if (src.includes(to)) { log("  " + label + " — já aplicado"); continue; }
    if (!src.includes(from)) die("  " + label + " — âncora não encontrada em " + rel + ". Nada foi escrito.");
  }
  let changed = 0;
  for (const { label, from, to } of patches) {
    if (src.includes(to) || !src.includes(from)) continue;
    src = src.replace(from, () => to);
    changed++;
    log("  " + label + " — ok");
  }
  if (DRY) { log("[dry] " + rel + ": " + changed + " patch(es) seriam aplicados"); return; }
  if (changed) { writeFileSync(p, src); log(rel + ": " + changed + " patch(es) aplicado(s)"); }
  else log(rel + ": nada a fazer");
}

// ============================================================
// 1) api/_lib.js — cleanEpisode usava `ep.vodUrl` (ReferenceError)
//    A função recebe `e`, não `ep`. Toda gravação quebrava.
// ============================================================
patchFile("api/_lib.js", [
  {
    label: "cleanEpisode: typeof ep.vodUrl → e.vodUrl",
    from: 'typeof ep.vodUrl === "string"',
    to: 'typeof e.vodUrl === "string"',
  },
  {
    label: "cleanEpisode: test(ep.vodUrl.trim()) → e.vodUrl",
    from: "test(ep.vodUrl.trim())",
    to: "test(e.vodUrl.trim())",
  },
  {
    label: "cleanEpisode: { vodUrl: ep.vodUrl… } → e.vodUrl",
    from: "vodUrl: ep.vodUrl.trim()",
    to: "vodUrl: e.vodUrl.trim()",
  },
]);

// ============================================================
// 2) api/episodes.js — RECONSTRÓI o handler.
//    Detecta o arquivo corrompido (sem `export default`) e escreve o correto.
//    Se já houver um handler, avisa e NÃO sobrescreve.
// ============================================================
{
  const p = join(root, "api/episodes.js");
  if (!existsSync(p)) {
    log("api/episodes.js não existe — nada a reconstruir (será criado do zero).");
  }
  const current = existsSync(p) ? readFileSync(p, "utf8") : "";
  if (current.includes("export default async function handler")) {
    log("api/episodes.js — já tem handler, nada a fazer");
  } else {
    const RECON = `// GET    /api/episodes                   -> { episodes, storage }
// GET    /api/episodes?boot=1            -> { episodes, groups, marathon, storage }
// PUT    /api/episodes?id=ep-1  { episode, oldId? } -> { episode }   (password)
// DELETE /api/episodes?id=ep-1                                     (password)
// POST   /api/episodes  { episodes, replace }                      (password)
import { redis, send, checkAuth, readBody, cleanEpisode, validId, EP_KEY, GROUP_KEY, SETTINGS_KEY, cleanMarathon, storageKind, requireDb } from "./_lib.js";
import { captureError } from "./_sentry.js";

const parse = (v) => { if (v == null) return null; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return null; } };

export default async function handler(req, res) {
  const db = redis();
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
    }
    if (!checkAuth(req, res)) return;
    if (!requireDb(res)) return;
    if (req.method === "PUT") {
      if (!validId(id)) return send(res, 400, { error: "Episódio inválido." });
      const body = (await readBody(req)) || {};
      const ep = cleanEpisode({ ...(body.episode || {}), id });
      if (!ep) return send(res, 400, { error: "Episódio inválido." });
      const oldId = typeof body.oldId === "string" && body.oldId !== id && validId(body.oldId) ? body.oldId : "";
      if (oldId) await db.hdel(EP_KEY, oldId);
      await db.hset(EP_KEY, { [id]: JSON.stringify(ep) });
      return send(res, 200, { episode: ep });
    }
    if (req.method === "DELETE") {
      if (!validId(id)) return send(res, 400, { error: "Episódio inválido." });
      await db.hdel(EP_KEY, id);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST") {
      const body = (await readBody(req)) || {};
      const list = Array.isArray(body.episodes) ? body.episodes.map(cleanEpisode) : null;
      if (!list || !list.length || list.length > 2000 || list.some((e) => !e)) return send(res, 400, { error: "Lista de episódios inválida." });
      if (body.replace) await db.del(EP_KEY);
      for (let i = 0; i < list.length; i += 200) {
        await db.hset(EP_KEY, Object.fromEntries(list.slice(i, i + 200).map((e) => [e.id, JSON.stringify(e)])));
      }
      return send(res, 200, { written: list.length });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    await captureError(err);
    console.error(err);
    return send(res, 500, { error: "Erro ao acessar o banco de dados." });
  }
}
`;
    if (DRY) log("[dry] escreveria api/episodes.js (handler reconstruído, " + RECON.split("\n").length + " linhas)");
    else { writeFileSync(p, RECON); log("api/episodes.js — handler reconstruído (" + (current ? "sobrescrito" : "criado") + ")"); }
  }
}

// ============================================================
// 3) apply-improvements.mjs — corrige a origem do bug (injeta ep.vodUrl)
// ============================================================
if (existsSync(join(root, "apply-improvements.mjs"))) {
  patchFile("apply-improvements.mjs", [
    { label: "patch de vodUrl: typeof ep.vodUrl → e.vodUrl", from: 'typeof ep.vodUrl === "string"', to: 'typeof e.vodUrl === "string"' },
    { label: "patch de vodUrl: test(ep.vodUrl.trim())", from: "test(ep.vodUrl.trim())", to: "test(e.vodUrl.trim())" },
    { label: "patch de vodUrl: { vodUrl: ep.vodUrl… }", from: "vodUrl: ep.vodUrl.trim()", to: "vodUrl: e.vodUrl.trim()" },
  ]);
}

// ============================================================
// 4) index.html — debounce separado + renderizadores direcionados
// ============================================================
patchFile("index.html", [
  {
    label: "r-search e e-search com timers separados e renderers direcionados",
    from: `  if (t.id === "r-search" || t.id === "e-search") {
    clearTimeout(searchT);
    searchT = setTimeout(() => { if (t.id === "r-search") { state.rSearch = t.value; state.page = 1; } else state.eSearch = t.value; render(); }, 120);
  }`,
    to: `  if (t.id === "r-search") {
    clearTimeout(window.__rSearchT);
    window.__rSearchT = setTimeout(() => {
      state.rSearch = t.value; state.page = 1; state.openKey = null;
      renderRanking(aggregateArtists());
      hydrateArt();
    }, 200);
  }
  if (t.id === "e-search") {
    clearTimeout(window.__eSearchT);
    window.__eSearchT = setTimeout(() => {
      state.eSearch = t.value;
      renderEpisodes(allEpisodes());
      hydrateArt();
    }, 200);
  }`,
  },
]);

console.log("");
if (DRY) {
  log("[dry] Nada foi escrito. Rode sem --dry-run para aplicar:");
  console.log("     node apply-fixes-2.mjs");
} else {
  log("Pronto! Correções aplicadas.");
  console.log("");
  log("⚠️  api/episodes.js foi RECONSTRUÍDO. Antes do deploy:");
  console.log("     git diff api/episodes.js        # confira se nada custom foi perdido");
  console.log("     npx vercel dev                  # teste PUT/POST/DELETE local");
  log("Depois: npm test && git commit && git push");
}