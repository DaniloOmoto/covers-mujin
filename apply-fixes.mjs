#!/usr/bin/env node
// Uso:  node apply-fixes.mjs [caminho-do-repo] [--dry-run]
// Aplica as correções da revisão de código.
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
  // validate every anchor first: nothing is written if any is missing
  for (const { label, from, to, global: g } of patches) {
    if (g) {
      const hasFrom = src.includes(from);
      const hasTo = src.includes(to);
      if (!hasFrom && hasTo) { log("  " + label + " — já aplicado"); continue; }
      if (!hasFrom) die("  " + label + " — âncora não encontrada em " + rel + ". Nada foi escrito.");
    } else {
      if (src.includes(to)) { log("  " + label + " — já aplicado"); continue; }
      if (!src.includes(from)) die("  " + label + " — âncora não encontrada em " + rel + ". Nada foi escrito.");
    }
  }
  // apply
  for (const { label, from, to, global: g } of patches) {
    if (g) {
      if (!src.includes(from)) continue;
      src = src.split(from).join(to);
    } else {
      if (!src.includes(from) || src.includes(to)) continue;
      src = src.replace(from, () => to);
    }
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
// 2) apply-improvements.mjs — a origem do bug acima (injeta `ep.vodUrl`)
//    Para quem rodar o script num repo limpo no futuro.
// ============================================================
patchFile("apply-improvements.mjs", [
  {
    label: "patch de vodUrl usa e.vodUrl (não ep.vodUrl)",
    from: 'typeof ep.vodUrl === "string"',
    to: 'typeof e.vodUrl === "string"',
  },
  {
    label: "patch de vodUrl: test(e.vodUrl.trim())",
    from: "test(ep.vodUrl.trim())",
    to: "test(e.vodUrl.trim())",
  },
  {
    label: "patch de vodUrl: { vodUrl: e.vodUrl… }",
    from: "vodUrl: ep.vodUrl.trim()",
    to: "vodUrl: e.vodUrl.trim()",
  },
]);

// ============================================================
// 3) api/meta.js — XSS via Host header no fallback
//    Valida o host e escapa "<" no URL injetado no <script>.
// ============================================================
patchFile("api/meta.js", [
  {
    label: "adiciona safeHost() depois de plural()",
    from: 'const plural = (n, one, many) => n + " " + (n === 1 ? one : many);',
    to: 'const plural = (n, one, many) => n + " " + (n === 1 ? one : many);\n\n// Só aceita "host[:porta]" — impede header malicioso de virar <script>\nfunction safeHost(h) { return /^[a-z0-9.\\-]+(:\\d+)?$/i.test(String(h || "")) ? String(h) : "localhost:3000"; }',
  },
  {
    label: "getShell/handler usam safeHost()",
    from: 'req.headers.host || "localhost:3000"',
    to: "safeHost(req.headers.host)",
    global: true,
  },
  {
    label: "buildFallback escapa < no URL",
    from: '</p><script>location.replace(" + JSON.stringify(url) + ")</script>',
    to: '</p><script>location.replace(" + JSON.stringify(url).replace(/</g, "\\\\u003c") + ")</script>',
  },
]);

// ============================================================
// 4) api/artwork.js — convidado sem foto no Deezer caía sem imagem
//    Agora cai para capas de álbum do iTunes (mesmo fallback do artista).
// ============================================================
patchFile("api/artwork.js", [
  {
    label: "candidates: convidado tenta iTunes quando Deezer não acha",
    from: 'if (type === "guest") return guestCandidates(name, exhaustive);',
    to: [
      'if (type === "guest") {',
      '    let guests = [];',
      '    try { guests = await guestCandidates(name, exhaustive); } catch (e) { if (!exhaustive) throw e; }',
      '    if (guests.length && !exhaustive) return guests;',
      '    let covers = [];',
      '    try { covers = await itunesCandidates("artist", name, "", exhaustive); } catch (e) { if (!guests.length) throw e; }',
      '    return [...guests, ...covers];',
      '  }',
    ].join("\n"),
  },
]);

// ============================================================
// 5) api/og.js — plural "vezes cantadas"
// ============================================================
patchFile("api/og.js", [
  {
    label: "og card: plural vezes cantadas",
    from: 'uses.length === 1 ? "vez cantada" : "vezes cantada"',
    to: 'uses.length === 1 ? "vez cantada" : "vezes cantadas"',
  },
]);

// ============================================================
// 6) index.html — várias correções (tudo junto, uma vez)
// ============================================================
patchFile("index.html", [

  // 6a. cellTruthy: intl/feat na planilha respeitam "Não"/"no"/"0"
  {
    label: "adiciona cellTruthy() depois de cleanCell()",
    from: 'function cleanCell(v) {\n  if (v == null) return "";\n  return String(v).replace(/\\s+/g, " ").trim();\n}',
    to: [
      'function cleanCell(v) {',
      '  if (v == null) return "";',
      '  return String(v).replace(/\\s+/g, " ").trim();',
      '}',
      '// "x"/"sim"/"yes"/"1"/"internacional" contam como verdadeiro;',
      '// "Não"/"no"/"0"/"-"/vazio contam como falso. Celula não reconhecida = verdadeiro,',
      '// para não perder dados de uma planilha antiga.',
      'function cellTruthy(v) {',
      '  const s = normText(cleanCell(v));',
      '  if (!s) return false;',
      '  return !["nao", "no", "n", "false", "falso", "0", "f", "-", "n/a", "na", "nenhum", "nenhuma", "✗"].includes(s);',
      '}',
    ].join("\n"),
  },
  {
    label: "parseWorkbook: intl usa cellTruthy",
    from: 'const intl = cleanCell(trow[col.intl]) !== "";',
    to: 'const intl = cellTruthy(trow[col.intl]);',
  },
  {
    label: "parseWorkbook: featCell usa cellTruthy",
    from: 'const featCell = col.feat >= 0 && cleanCell(trow[col.feat]) !== "";',
    to: 'const featCell = col.feat >= 0 && cellTruthy(trow[col.feat]);',
  },

  // 6b. nextToWatch: pulava recaps no fim da lista e devolvia número já usado
  {
    label: "nextToWatch não devolve número em skip",
    from: 'for (let n = 1; n <= max + 1; n++) if (!have.has(n) && !skip.has(n)) return n;\n  return max + 1;',
    to: 'let n = 1;\n  while ((have.has(n) || skip.has(n)) && n < 100000) n++;\n  return n;',
  },

  // 6c. Editar/Novo: confirma antes de descartar o formulário aberto
  {
    label: "handleAction: new/edit confirmam antes de descartar",
    from: '  else if (act === "new") openForm(null);\n  else if (act === "edit") { if (state.editing) { readForm(); } openForm(state.eps.get(id)); }',
    to: [
      '  else if (act === "new") {',
      '    if (state.editing && !confirm("Descartar o episódio que você está editando?")) return;',
      '    openForm(null);',
      '  }',
      '  else if (act === "edit") {',
      '    if (state.editing && state.editing.origId !== id && !confirm("Descartar as alterações do episódio que você está editando?")) return;',
      '    openForm(state.eps.get(id));',
      '  }',
    ].join("\n"),
  },

  // 6d. togglePlay: token de sessão evita que a prévia errada toque
  {
    label: "togglePlay: token de corrida",
    from: 'audio.preload = "none";\nlet lastPlayBtn = null;',
    to: 'audio.preload = "none";\nlet lastPlayBtn = null;\nlet playToken = 0;',
  },
  {
    label: "togglePlay: adquire token + guardas",
    from: '  lastPlayBtn = btn;\n  let cur = art.get(k);',
    to: '  lastPlayBtn = btn;\n  const token = ++playToken;\n  let cur = art.get(k);',
  },
  {
    label: "togglePlay: confere token antes de tocar",
    from: '    btn.classList.remove("busy");\n  }\n  if (!cur || !cur.preview) { toast("Não encontrei prévia desta música."); return; }\n  audio.pause(); audio.src = cur.preview;\n  try { await audio.play(); setPlaying(k); } catch (e) { toast("Não foi possível tocar a prévia."); }',
    to: '    btn.classList.remove("busy");\n  }\n  if (token !== playToken) return;\n  if (!cur || !cur.preview) { toast("Não encontrei prévia desta música."); return; }\n  audio.pause(); audio.src = cur.preview;\n  try { await audio.play(); if (token !== playToken) return; setPlaying(k); } catch (e) { if (token === playToken) toast("Não foi possível tocar a prévia."); }',
  },

  // 6e. openPicker: se o usuário trocar de picker durante o fetch, não sobrescreve
  {
    label: "openPicker: guarda contra troca durante o fetch",
    from: '    if (!r.ok) throw new Error(j.error || "erro");\n    state.picker = { k, a, options: j.options || [], url: j.url };\n  } catch (e) { state.picker = { k, a, error: e.message === "erro" ? "Não foi possível buscar imagens agora." : e.message }; }',
    to: [
      '    if (!r.ok) throw new Error(j.error || "erro");',
      '    if (!state.picker || state.picker.k !== k) return;',
      '    state.picker = { k, a, options: j.options || [], url: j.url };',
      '  } catch (e) {',
      '    if (!state.picker || state.picker.k !== k) return;',
      '    state.picker = { k, a, error: e.message === "erro" ? "Não foi possível buscar imagens agora." : e.message };',
      '  }',
    ].join("\n"),
  },

  // 6f. renderExplorer no resize: guarda quando o convidado sumiu
  {
    label: "resize do explorador: guarda convidado ausente",
    from: 'window.addEventListener("resize", () => { clearTimeout(window.__xT); window.__xT = setTimeout(() => { if (state.cView === "explore" && state.xData && !$("#v-conexoes").hidden) { drawExplorerMap(state.xData.d, state.xData.x, state.xData.d.units.get(state.xData.me)); } }, 200); });',
    to: [
      'window.addEventListener("resize", () => {',
      '  clearTimeout(window.__xT);',
      '  window.__xT = setTimeout(() => {',
      '    if (state.cView === "explore" && state.xData && !$("#v-conexoes").hidden) {',
      '      const meU = state.xData.d.units.get(state.xData.me);',
      '      if (meU) drawExplorerMap(state.xData.d, state.xData.x, meU);',
      '    }',
      '  }, 200);',
      '});',
    ].join("\n"),
  },

  // 6g. renderConnections: falha no grafo/explorador mostra mensagem
  {
    label: "renderConnections: try/catch no grafo",
    from: 'if (view === "graph") { html += `<div id="cx-graph"></div>`; body.innerHTML = html; renderGraph(d); return; }',
    to: [
      'if (view === "graph") {',
      '  html += `<div id="cx-graph"></div>`;',
      '  body.innerHTML = html;',
      '  renderGraph(d).catch((e) => {',
      '    console.error("graph", e);',
      '    const c = $("#cx-graph");',
      '    if (c) c.innerHTML = \'<div class="empty"><p>Não foi possível montar o grafo agora. Recarregue a página.</p></div>\';',
      '  });',
      '  return;',
      '}',
    ].join("\n"),
  },
  {
    label: "renderConnections: try/catch no explorador",
    from: 'if (view === "explore") { html += `<div id="cx-explore"></div>`; body.innerHTML = html; renderExplorer($("#cx-explore")); return; }',
    to: [
      'if (view === "explore") {',
      '  html += `<div id="cx-explore"></div>`;',
      '  body.innerHTML = html;',
      '  try { renderExplorer($("#cx-explore")); } catch (e) {',
      '    console.error("explore", e);',
      '    const c = $("#cx-explore");',
      '    if (c) c.innerHTML = \'<div class="empty"><p>Não foi possível montar o explorador. Recarregue a página.</p></div>\';',
      '  }',
      '  return;',
      '}',
    ].join("\n"),
  },

  // 6h. readFile: limite de tamanho (evita travar o navegador)
  {
    label: "readFile: limite de 20 MB",
    from: 'function readFile(file) {\n  const name = file.name.toLowerCase();\n  const isCsv = name.endsWith(".csv");\n  const reader = new FileReader();',
    to: [
      'function readFile(file) {',
      '  const name = file.name.toLowerCase();',
      '  const isCsv = name.endsWith(".csv");',
      '  if (file.size > 20 * 1024 * 1024) {',
      '    state.importData = { file: file.name, error: "O arquivo é muito grande (mais de 20 MB). Use um .xlsx ou .csv menor." };',
      '    renderImportPreview();',
      '    return;',
      '  }',
      '  const reader = new FileReader();',
    ].join("\n"),
  },

  // 6i. SPARQL com timeout (Wikidata pode demorar minutos)
  {
    label: "adiciona sparqlFetch() depois de WD_SPARQL",
    from: 'const WD_SPARQL = "https://query.wikidata.org/sparql";',
    to: [
      'const WD_SPARQL = "https://query.wikidata.org/sparql";',
      '// timeout: o SPARQL do Wikidata às vezes demora; sem AbortController a UI fica travada',
      'async function sparqlFetch(query, timeoutMs = 8000) {',
      '  const ctrl = new AbortController();',
      '  const timer = setTimeout(() => ctrl.abort(), timeoutMs);',
      '  try {',
      '    const r = await fetch(WD_SPARQL + "?format=json&query=" + encodeURIComponent(query), { headers: { Accept: "application/sparql-results+json" }, signal: ctrl.signal });',
      '    if (!r.ok) throw new Error("sparql " + r.status);',
      '    return await r.json();',
      '  } finally { clearTimeout(timer); }',
      '}',
    ].join("\n"),
  },
  {
    label: "wdFindGroups usa sparqlFetch",
    from: '  const r = await fetch(WD_SPARQL + "?format=json&query=" + encodeURIComponent(q), { headers: { Accept: "application/sparql-results+json" } });\n  if (!r.ok) throw new Error("sparql " + r.status);\n  const j = await r.json();',
    to: '  const j = await sparqlFetch(q);',
  },
  {
    label: "lookupMembers usa sparqlFetch",
    from: '  const r = await fetch(WD_SPARQL + "?format=json&query=" + encodeURIComponent(q), { headers: { Accept: "application/sparql-results+json" } }).then((x) => { if (!x.ok) throw new Error("sparql " + x.status); return x.json(); });',
    to: '  const r = await sparqlFetch(q);',
  },

]);

console.log("");
if (DRY) {
  log("[dry] Nada foi escrito. Rode sem --dry-run para aplicar:");
  console.log("     node apply-fixes.mjs");
} else {
  log("Pronto! Correções aplicadas.");
  log("Rode `npm test` para validar as regras e faça o deploy.");
}