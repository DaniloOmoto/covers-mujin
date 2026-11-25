// ---------------------------------------------------------------- "Idols do Debut" (hidden: shown once "omoto" is typed)
// The editors adjust the game's idols: the five attributes and the photo. Saved on the server (/api/settings
// { debutIdol }), so every game in every browser uses them; "Voltar ao padrão" goes back to the game's own numbers
// and the automatic photo. Uses debut.js (dbIdol, dbAdj, dbAdjLoad, dbAdjKey, dbAdjusted, dbAv, DB_STATS, dbSeedGroups).
const dbe = { q: "", group: "", only: false, pics: {}, busy: null, adding: false, page: 1, sel: null, pos: "", kind: "", rar: "", sort: "ovr", st: "" };
const DBE_KINDS = [["", "Pelo nome do grupo"], ["girl", "Girl group"], ["boy", "Boy group"], ["coed", "Grupo misto"]];

async function dbeOpen() {
  const el = $("#dbe-body"); if (!el) return;
  if (!dbSeedGroups || !dbAdj || !dbStatsSeed) { el.innerHTML = `<div class="empty"><p>Carregando os idols…</p></div>`; await dbPool(); }
  dbeRender();
}
// every idol of the game, with the game's own numbers (base) and the editors' version (now)
function dbeIdols() {
  const seen = new Map();
  for (const g of [...state.groups.values(), ...(dbSeedGroups || [])]) for (const m of g.members || []) {
    const gn = dbGameGroup(g.name), name = dbGameName(m.name, gn), k = dbAdjKey(name, gn); if (!name || seen.has(k)) continue;
    const base = dbIdol(name, gn); seen.set(k, { key: k, base, now: dbAdjusted(base), adj: (dbAdj || {})[k] || null });
  }
  for (const e of DB_EXTRA) { const k = dbAdjKey(e.name, e.group); if (!seen.has(k)) { const base = { ...dbIdol(e.name, e.group), solo: e.solo }; seen.set(k, { key: k, base, now: { ...dbAdjusted(base), solo: e.solo }, adj: (dbAdj || {})[k] || null }); } }
  for (const [k, o] of Object.entries(dbAdj || {})) if (o.add && !seen.has(k)) { const base = dbIdol(o.n, o.g); seen.set(k, { key: k, base, now: dbAdjusted(base), adj: o, added: true }); }
  return [...seen.values()].sort((a, b) => a.base.group.localeCompare(b.base.group) || a.base.name.localeCompare(b.base.name));
}
// ---------- the page (the Stitch "Idols do Debut" screen): numbers, filters, the idols' cards and, on the side, the
// selected idol's sheet, where the editors change the attributes, the overall (all five attributes scale together)
// and the photo
const DBE_PAGE = 12;
const DBE_POS = [["", "Todos"], ["voc", "Main Vocal"], ["dan", "Main Dancer"], ["rap", "Main Rapper"], ["vis", "Visual"], ["stg", "Palco"]];
const DBE_KIND = [["", "Todos"], ["boy", "Boy groups"], ["girl", "Girl groups"], ["solo", "Solistas"]];
const DBE_RAR = [["", "Todos"], ["ssr", "SSR (90+)", 90, 99], ["srp", "SR+ (82–89)", 82, 89], ["sr", "SR (74–81)", 74, 81], ["r", "R (<74)", 0, 73]];
const DBE_ST = [["", "Todos"], ["on", "No jogo"], ["off", "Desativados"]];
const dbeIsOff = (x) => !!(x.adj && x.adj.x) || dbGroupOff(x.base.group);
const DBE_SORT = [["ovr", "Maior geral"], ["ovr-", "Menor geral"], ["name", "Nome"], ["group", "Grupo"]];
const DBE_RTAG = { lenda: ["SSR", "gold"], estrela: ["SR+", "pink"], destaque: ["SR", "vio"], promessa: ["R", "cyan"] };
// the overall the game shows for these attributes (stars, 82 or more, get +2 in everything)
const dbeShown = (s) => dbStarBoost({ s, ovr: dbOvr(s) }).ovr;
const dbeMain = (s) => DB_STATS.map(([k]) => k).sort((a, b) => s[b] - s[a])[0];
// the attributes for an overall: every attribute times the same factor, so the idol keeps their strong points
function dbeScaleTo(s, target) {
  // of the factors that reach it, the one closest to 1 (the smallest change; at the current overall, none)
  let best = s, bestD = Infinity, bestF = 1;
  for (let f = .4; f <= 2.2; f += .005) {
    const t = Object.fromEntries(DB_STATS.map(([k]) => [k, Math.max(1, Math.min(99, Math.round(s[k] * f)))])), d = Math.abs(dbeShown(t) - target);
    if (d < bestD || (d === bestD && Math.abs(f - 1) < Math.abs(bestF - 1))) { best = t; bestD = d; bestF = f; }
  }
  return best;
}
const dbeKindOf = (x) => (x.base.solo ? "solo" : (x.added && x.adj.k) || dbGroupKind(x.base.group));
function dbeList(all) {
  const q = normText(dbe.q), rar = DBE_RAR.find((r) => r[0] === dbe.rar);
  const list = all.filter((x) => (!q || normText(x.base.name + " " + x.base.group).includes(q)) && (!dbe.group || x.base.group === dbe.group) && (!dbe.only || x.adj)
    && (!dbe.st || (dbe.st === "off") === dbeIsOff(x)) && (!dbe.pos || dbeMain(x.now.s) === dbe.pos) && (!dbe.kind || dbeKindOf(x) === dbe.kind) && (!rar || !rar[2] && rar[0] === "" || (x.shown >= rar[2] && x.shown <= rar[3])));
  const by = dbe.sort || "ovr";
  return list.sort((a, b) => by === "ovr" ? b.shown - a.shown || a.base.name.localeCompare(b.base.name) : by === "ovr-" ? a.shown - b.shown || a.base.name.localeCompare(b.base.name)
    : by === "name" ? a.base.name.localeCompare(b.base.name) : a.base.group.localeCompare(b.base.group) || b.shown - a.shown);
}
function dbeRender() {
  const el = $("#dbe-body"); if (!el || $("#v-dbedit").hidden) return;
  const all = dbeIdols(); for (const x of all) x.shown = dbeShown(x.now.s);
  const groups = [...new Set(all.map((x) => x.base.group))].sort((a, b) => a.localeCompare(b));
  const list = dbeList(all), ro = !state.canEdit, inGame = all.filter((x) => !dbeIsOff(x));
  const offGroups = [...dbOffGroups].map((n) => (all.find((x) => normText(x.base.group).replace(/\s+/g, " ") === n) || { base: { group: n } }).base.group);
  const nAdj = all.filter((x) => x.adj).length, avg = inGame.length ? inGame.reduce((a, x) => a + x.shown, 0) / inGame.length : 0;
  const pages = Math.max(1, Math.ceil(list.length / DBE_PAGE)); dbe.page = Math.min(Math.max(1, dbe.page || 1), pages);
  const shown = list.slice((dbe.page - 1) * DBE_PAGE, dbe.page * DBE_PAGE);
  if (!list.some((x) => x.key === dbe.sel)) dbe.sel = shown[0] ? shown[0].key : null;
  const sel = all.find((x) => x.key === dbe.sel);
  const chips = (name, opts, cur) => opts.map(([v, l]) => `<button type="button" class="dbx-chip${(cur || "") === v ? " on" : ""}" data-dbe="f" data-f="${name}" data-v="${v}">${esc(l)}</button>`).join("");
  const kpi = (ic, c, v, l) => `<div class="dbx-kpi"><span class="dbx-kpi-ic ${c}">${msym(ic)}</span><div><b>${v}</b><small>${l}</small></div></div>`;
  el.innerHTML = `<div class="dbx">
    <header class="dbx-head"><div><p class="dbx-kick"><span>Idol Draft · banco de idols</span><i></i> Live do Tohr</p><h1>Idols do Idol Draft</h1>
        <p>Atributos, fotos e raridade de cada idol do jogo. O que muda aqui vale para todas as partidas novas, em qualquer navegador.</p></div>
      <div class="dbx-head-a"><button class="dbx-btn" type="button" data-dbe="csv">${msym("download")} Exportar tabela (CSV)</button>${ro ? "" : `<label class="dbx-btn">${msym("upload_file")} Importar CSV<input type="file" accept=".csv,text/csv,.txt" hidden data-dbe-csv></label>`}${ro ? "" : `<button class="dbx-btn pri" type="button" data-dbe="adding">${msym(dbe.adding ? "close" : "person_add")} ${dbe.adding ? "Fechar" : "Adicionar idol"}</button>`}</div></header>
    ${ro ? `<p class="dbx-lock">${msym("lock")} Entre para editar (botão “Entrar para editar”) para salvar mudanças.</p>` : ""}
    <div class="dbx-kpis">${kpi("badge", "pink", inGame.length, "Idols no jogo")}${kpi("groups", "vio", new Set(inGame.map((x) => x.base.group)).size, "Grupos representados")}${kpi("monitoring", "cyan", fmtN(avg, 1), "Média geral (no jogo)")}${kpi("tune", "gold", nAdj, "Ajustados, adicionados ou desativados")}</div>
    ${dbe.imp && !ro ? dbeImpHtml() : ""}
    ${dbe.adding && !ro ? `<section class="dbx-panel">${dbeNewHtml(groups)}</section>` : ""}
    <section class="dbx-panel dbx-filters">
      <div class="dbx-frow"><label class="dbx-search">${msym("search")}<input type="search" id="dbe-q" value="${esc(dbe.q)}" placeholder="Buscar por nome do idol ou grupo… (ex.: Chen, Karina, EXO)" aria-label="Buscar idol ou grupo"></label>
        <select id="dbe-group" aria-label="Grupo"><option value="">Todos os grupos (${groups.length})</option>${groups.map((g) => `<option${g === dbe.group ? " selected" : ""}>${esc(g)}</option>`).join("")}</select>
        <label class="dbx-sort">${msym("sort")}<select id="dbe-sort" aria-label="Ordenar">${DBE_SORT.map(([v, l]) => `<option value="${v}"${(dbe.sort || "ovr") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
      <div class="dbx-frow"><span class="dbx-flab">Posição:</span>${chips("pos", DBE_POS, dbe.pos)}</div>
      <div class="dbx-frow dbx-frow2"><div><span class="dbx-flab">Gênero:</span>${chips("kind", DBE_KIND, dbe.kind)}</div><div><span class="dbx-flab">Raridade:</span>${chips("rar", DBE_RAR, dbe.rar)}</div>
        <label class="dbx-only"><input type="checkbox" id="dbe-only"${dbe.only ? " checked" : ""}> Só ajustados (${nAdj})</label></div>
      <div class="dbx-frow"><span class="dbx-flab">Situação:</span>${chips("st", DBE_ST, dbe.st)}${dbe.group && !ro ? `<button class="dbx-btn sm${dbGroupOff(dbe.group) ? " pri" : ""}" type="button" data-dbe="goff" data-g="${esc(dbe.group)}" data-v="${dbGroupOff(dbe.group) ? "" : "1"}">${msym(dbGroupOff(dbe.group) ? "toggle_on" : "toggle_off")} ${dbGroupOff(dbe.group) ? `Ativar o grupo ${esc(dbe.group)}` : `Desativar o grupo ${esc(dbe.group)} inteiro`}</button>` : ""}</div>
      ${offGroups.length ? `<div class="dbx-frow dbx-offg"><span class="dbx-flab">Grupos desativados:</span>${offGroups.map((g) => `<span class="dbx-offchip">${esc(g)}${ro ? "" : `<button type="button" data-dbe="goff" data-g="${esc(g)}" data-v="" title="Ativar ${esc(g)} no jogo" aria-label="Ativar ${esc(g)} no jogo">${msym("toggle_on")}</button>`}</span>`).join("")}</div>` : ""}</section>
    <div class="dbx-main"><div class="dbx-col">
      <div class="dbx-grid">${shown.map((x) => dbeCard(x)).join("") || `<div class="dbx-empty">${msym("search_off")}<h3>Nenhum idol encontrado</h3><p>Mude a busca ou os filtros.</p></div>`}</div>
      <nav class="dbx-pager" aria-label="Páginas"><span>Exibindo <b>${shown.length}</b> de <b>${list.length}</b> idols${list.length !== all.length ? ` (${all.length} no total)` : ""}</span>
        <span class="dbx-pages">${pages > 1 ? `<button type="button" data-dbe="page" data-v="${dbe.page - 1}"${dbe.page <= 1 ? " disabled" : ""} aria-label="Página anterior">${msym("chevron_left")}</button>${dbePageNums(dbe.page, pages).map((p) => p === "…" ? `<i>…</i>` : `<button type="button" data-dbe="page" data-v="${p}"${p === dbe.page ? ` class="on" aria-current="page"` : ""}>${p}</button>`).join("")}<button type="button" data-dbe="page" data-v="${dbe.page + 1}"${dbe.page >= pages ? " disabled" : ""} aria-label="Próxima página">${msym("chevron_right")}</button>` : ""}</span></nav></div>
      <aside class="dbx-side" id="dbe-sheet">${sel ? dbeSheet(sel, ro) : `<div class="dbx-panel dbx-empty">${msym("badge")}<p>Escolha um idol para ver a ficha.</p></div>`}</aside></div></div>`;
  if (typeof hydrateArt === "function") hydrateArt();
}
const dbePageNums = (p, n) => { if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1); const s = new Set([1, n, p - 1, p, p + 1].filter((x) => x >= 1 && x <= n)); const a = [...s].sort((x, y) => x - y), out = []; a.forEach((x, i) => { if (i && x - a[i - 1] > 1) out.push("…"); out.push(x); }); return out; };
const dbePhoto = (n) => (n.photo ? `<img src="${esc(n.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="dbx-ph-av">${dbAv(n, true)}</span>`);
// one idol's card: photo, rarity, overall, the five attributes as bars and the strong point
function dbeCard(x) {
  const n = x.now, tr = dbTier(x.shown), rt = DBE_RTAG[tr[0]], main = dbeMain(n.s), out = dbeIsOff(x), gOff = dbGroupOff(x.base.group);
  return `<button type="button" class="dbx-card r-${rt[1]}${x.key === dbe.sel ? " on" : ""}${out ? " out" : ""}" data-dbe="sel" data-key="${esc(x.key)}" aria-pressed="${x.key === dbe.sel}">
    <span class="dbx-ph">${dbePhoto(n)}<span class="dbx-rar ${rt[1]}">${rt[0]}</span>${gOff ? `<span class="dbx-flag out">Grupo desativado</span>` : out ? `<span class="dbx-flag out">Desativado</span>` : x.added ? `<span class="dbx-flag">Adicionado</span>` : x.adj ? `<span class="dbx-flag">Ajustado</span>` : ""}
      <span class="dbx-ph-t"><b>${esc(n.name)}</b><small>${esc(n.group)} · ${esc(tr[1])}</small></span><span class="dbx-ovr">${x.shown}</span></span>
    <span class="dbx-bars">${DB_STATS.map(([k]) => `<span class="dbx-bar${k === main ? " top" : ""}"><em>${DBN_SHORT[k]}</em><i><u style="width:${n.s[k]}%"></u></i><b>${n.s[k]}</b></span>`).join("")}</span>
    <span class="dbx-foot">Ponto forte: <b>${esc(dbName(DB_STATS, main))} ${n.s[main]}</b></span></button>`;
}
const DBN_SHORT = { voc: "VOC", dan: "DAN", rap: "RAP", vis: "VIS", stg: "PAL" };
// the selected idol's sheet: big photo, overall, radar, and (editors) the form
function dbeSheet(x, ro) {
  const n = x.now, pics = dbe.pics[x.key], dis = ro ? " disabled" : "", out = !!(x.adj && x.adj.x), gOff = dbGroupOff(x.base.group), tr = dbTier(x.shown), rt = DBE_RTAG[tr[0]];
  const total = DB_STATS.reduce((a, [k]) => a + n.s[k], 0), main = dbeMain(n.s);
  return `<form class="dbx-panel dbx-sheet${out ? " is-out" : ""}" data-dbe-form="${esc(x.key)}">
    <div class="dbx-sh-h"><h2>${msym("badge")} Ficha técnica</h2><span class="dbx-rar ${rt[1]}">${rt[0]}</span></div>
    <div class="dbx-sh-id"><span class="dbx-sh-ph">${dbePhoto(n)}</span><div><h3>${esc(n.name)} <small>${esc(n.group)}</small></h3><p>${esc(tr[1])} · ${esc(dbName(DB_STATS, main))}${gOff ? ` · <span class="dbe-tag out">grupo desativado</span>` : ""}${out ? ` · <span class="dbe-tag out">desativado no jogo</span>` : x.added ? ` · <span class="dbe-tag">adicionado</span>` : x.adj ? ` · <span class="dbe-tag">ajustado</span>` : ""}</p>
      <div class="dbx-sh-ovr"><b data-dbe-shown>${x.shown}</b><span>Geral<br>no jogo</span></div></div></div>
    <div class="dbx-sh-radar"><div class="dbx-sh-rt"><span>Equilíbrio de atributos</span><span>Total: <b data-dbe-total>${total}</b> pts</span></div><div data-dbe-radar>${dbRadar(n.s, 220, "Atributos de " + n.name)}</div></div>
    <div class="dbx-ovrbox"><label for="dbe-ovr-${esc(x.key)}">${msym("tune")} Geral no jogo</label><div class="dbx-ovrrow"><input type="range" id="dbe-ovr-${esc(x.key)}" min="40" max="99" step="1" value="${x.shown}" data-dbe-ovr${dis}><input type="number" min="40" max="99" step="1" value="${x.shown}" data-dbe-ovrn aria-label="Geral no jogo"${dis}></div>
      <p>Mexer no geral muda os cinco atributos na mesma proporção, mantendo os pontos fortes. Estrelas (82 ou mais) ganham +2 em tudo no jogo.</p></div>
    <div class="dbe-stats dbx-stats">${DB_STATS.map(([k, l]) => `<label><span>${l}</span><input type="number" name="${k}" min="1" max="99" step="1" value="${n.s[k]}"${dis}>${x.base.s[k] !== n.s[k] ? `<small title="Número do jogo">jogo: ${x.base.s[k]}</small>` : ""}</label>`).join("")}</div>
    ${x.added ? `<label class="field dbe-url"><span>Tipo</span><select name="k"${dis}>${DBE_KINDS.map(([v, l]) => `<option value="${v}"${(x.adj.k || "") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
    <div class="dbe-photo"><label class="field dbe-url"><span>Foto (endereço da imagem, https://…)</span><input type="text" inputmode="url" name="p" value="${esc((x.adj && x.adj.p) || "")}" placeholder="Vazio = foto padrão do jogo"${dis}></label>${ro ? "" : dbeUpHtml(x.key)}</div>
    ${pics ? `<div class="dbe-pics">${pics.length ? pics.map((o) => `<button type="button" class="pick-opt${o.wiki ? " wiki" : ""}" data-dbe="usepic" data-url="${esc(o.url)}" title="${esc(o.label || "")}"><img src="${esc(o.url)}" alt="" loading="lazy">${o.wiki ? `<i>W</i>` : ""}</button>`).join("") : `<span class="hint">Nenhuma foto encontrada. Cole o endereço de uma imagem acima.</span>`}</div>` : ""}
    <div class="dbx-sh-a">${ro ? "" : `<button class="dbx-btn pri" type="submit"${dbe.busy === x.key ? " disabled" : ""}>${msym("save")} Salvar</button>`}
      <button class="dbx-btn" type="button" data-dbe="pics"${dis}>${msym("image_search")} ${pics === null ? "Buscando…" : "Buscar fotos"}</button>
      ${ro ? "" : `${x.adj && !x.added && (x.adj.s || x.adj.p) ? `<button class="dbx-btn" type="button" data-dbe="reset">${msym("restart_alt")} Voltar ao padrão</button>` : ""}${out ? `<button class="dbx-btn pri" type="button" data-dbe="on">${msym("toggle_on")} Ativar no jogo</button>` : `<button class="dbx-btn" type="button" data-dbe="out" title="Sai das próximas partidas, mas continua na lista com os números e a foto">${msym("toggle_off")} Desativar no jogo</button>`}${x.added ? `<button class="dbx-btn danger" type="button" data-dbe="reset">${msym("delete")} ${dbe.delArm === x.key ? "Apagar mesmo?" : "Apagar idol"}</button>` : ""}`}</div>
    ${ro ? "" : `<div class="dbx-grp">${msym("groups")}<span>Grupo <b>${esc(x.base.group)}</b>: ${gOff ? "desativado no jogo" : "ativo no jogo"}</span><button class="dbx-btn sm${gOff ? " pri" : ""}" type="button" data-dbe="goff" data-g="${esc(x.base.group)}" data-v="${gOff ? "" : "1"}">${gOff ? "Ativar grupo" : "Desativar grupo inteiro"}</button></div>`}
  </form>`;
}
// the sheet follows what is typed: the overall, the total and the radar
function dbeLive(f, fromOvr) {
  const s = Object.fromEntries(DB_STATS.map(([k]) => [k, Math.max(1, Math.min(99, Math.round(Number(f[k].value)) || 1))])), sh = dbeShown(s);
  const set = (sel, v) => { const e = f.querySelector(sel); if (e) e.textContent = v; };
  set("[data-dbe-shown]", sh); set("[data-dbe-total]", DB_STATS.reduce((a, [k]) => a + s[k], 0));
  const r = f.querySelector("[data-dbe-radar]"); if (r) r.innerHTML = dbRadar(s, 220, "");
  if (!fromOvr) { const a = f.querySelector("[data-dbe-ovr]"), b = f.querySelector("[data-dbe-ovrn]"); if (a) a.value = sh; if (b) b.value = sh; }
}
document.addEventListener("input", (ev) => {
  const t = ev.target, f = t.closest && t.closest("[data-dbe-form]"); if (!f) return;
  if (t.matches("[data-dbe-ovr], [data-dbe-ovrn]")) {
    // scaled from the attributes as they were when the slider was first moved, so going back and forth doesn't drift
    if (!f.dataset.from) f.dataset.from = JSON.stringify(Object.fromEntries(DB_STATS.map(([k]) => [k, Number(f[k].value) || 1])));
    const target = Math.max(40, Math.min(99, Math.round(Number(t.value)) || 40)), s = dbeScaleTo(JSON.parse(f.dataset.from), target);
    for (const [k] of DB_STATS) f[k].value = s[k];
    const other = f.querySelector(t.matches("[data-dbe-ovr]") ? "[data-dbe-ovrn]" : "[data-dbe-ovr]"); if (other) other.value = target;
    dbeLive(f, true);
  } else if (DB_STATS.some(([k]) => t.name === k)) { delete f.dataset.from; dbeLive(f); }
});

// a new idol, by hand: name and group (a group of the game or a new one), the type, and the attributes (blank =
// the game makes them up from the name, like for everyone else) and the photo
function dbeNewHtml(groups) {
  return `<form class="dbe-new" data-dbe-new>
    <h3>Novo idol</h3>
    <div class="dbe-filters">
      <label class="field"><span>Nome</span><input type="text" name="n" maxlength="60" required placeholder="Ex.: Wonyoung"></label>
      <label class="field"><span>Grupo</span><input type="text" name="g" maxlength="60" required list="dbe-groups" placeholder="Um grupo do jogo ou um novo"><datalist id="dbe-groups">${groups.map((g) => `<option value="${esc(g)}">`).join("")}</datalist></label>
      <label class="field"><span>Tipo</span><select name="k">${DBE_KINDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>
    </div>
    <div class="dbe-stats">${DB_STATS.map(([k, l]) => `<label><span>${l}</span><input type="number" name="${k}" min="1" max="99" step="1" placeholder="auto"></label>`).join("")}</div>
    <div class="dbe-photo"><label class="field dbe-url"><span>Foto (endereço da imagem, https://…)</span><input type="text" inputmode="url" name="p" placeholder="Vazio = foto padrão do jogo"></label>${dbeUpHtml("")}</div>
    <p class="hint">Atributo em branco: o jogo inventa a partir do nome, como faz com os outros. “Pelo nome do grupo” usa a lista de girl e boy groups do jogo; um grupo que não está nela só entra nas partidas “Misto”.</p>
    <div class="db-acts"><button class="btn sm primary" type="submit"${dbe.busy === "new" ? " disabled" : ""}>Adicionar ao jogo</button></div>
  </form>`;
}
// photos: an address, or one sent from the phone / computer (cut to 3:4 and shrunk to 360×480 by the browser, then kept
// in the site's Vercel Blob and served by /api/artwork?ph=)
const dbeOkPhoto = (p) => /^https:\/\/\S+$/i.test(p) || /^\/api\/artwork\?ph=debut\/[A-Za-z0-9._-]{1,140}$/.test(p);
const dbeUpHtml = (key) => `<label class="btn sm ghost dbe-up${dbe.upKey === key ? " busy" : ""}"><span class="material-symbols-outlined" aria-hidden="true">upload</span>${dbe.upKey === key ? "Enviando…" : "Enviar foto"}<input type="file" accept="image/*" hidden data-dbe-up></label>`;
function dbeShrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const W = 360, H = 480, iw = img.naturalWidth, ih = img.naturalHeight; if (!iw || !ih) return fail(new Error("img"));
      // the largest 3:4 crop, centred sideways and kept near the top (where the face usually is)
      const k = Math.min(iw / W, ih / H), sw = W * k, sh = H * k, sx = (iw - sw) / 2, sy = Math.min(ih - sh, (ih - sh) * 0.2);
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
      let out = c.toDataURL("image/webp", 0.82);
      if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", 0.85); // browsers without WebP encoding
      for (let q = 0.7; out.length > 270000 && q > 0.3; q -= 0.15) out = c.toDataURL("image/jpeg", q);
      ok(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("img")); };
    img.src = url;
  });
}
async function dbeUpload(input) {
  const f = input.closest("[data-dbe-form],[data-dbe-new]"), file = input.files && input.files[0]; if (!f || !file) return;
  if (!/^image\//.test(file.type)) { toast("Escolha um arquivo de imagem."); input.value = ""; return; }
  const key = f.dataset.dbeForm || "", keep = {}; // the card is redrawn while sending: what was typed comes back after
  for (const el of f.elements) if (el.name) keep[el.name] = el.value;
  dbe.upKey = key; if (key) dbeRender(); else input.closest(".dbe-up").classList.add("busy");
  let url = "";
  try {
    const data = await dbeShrink(file);
    url = (await api("/api/settings", { method: "PUT", body: JSON.stringify({ upload: { data, kind: "idol" } }) })).url || "";
  } catch (e) { toast(e && e.status ? errMsg(e) : "Não foi possível usar essa imagem."); }
  dbe.upKey = null; if (key) dbeRender();
  const g = key ? document.querySelector(`[data-dbe-form="${CSS.escape(key)}"]`) : f; if (!g) return;
  for (const el of g.elements) if (el.name && el.name in keep && el.type !== "file") el.value = keep[el.name];
  const b = g.querySelector(".dbe-up"); if (b) b.classList.remove("busy");
  if (url) { g.p.value = url; toast(key ? "Foto enviada. Clique em Salvar para usar." : "Foto enviada. Clique em Adicionar ao jogo."); }
}
document.addEventListener("change", (ev) => { if (ev.target.matches && ev.target.matches("[data-dbe-up]")) dbeUpload(ev.target); });
async function dbeSave(key, change, label, msg) {
  dbe.busy = key; dbeRender();
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ debutIdol: { key, label, ...change } }) });
    dbAdj = j.debutIdols || {}; toast(msg ? msg : change.x ? "Idol desativado." : change.reset ? (change.del ? "Idol excluído do jogo." : "Idol voltou ao padrão do jogo.") : change.isNew ? "Idol adicionado ao jogo." : "Idol salvo. Vale para as próximas partidas.");
    if (change.isNew) dbe.adding = false;
  } catch (e) { toast(errMsg(e)); }
  dbe.busy = null; dbeRender();
}
document.addEventListener("submit", (ev) => {
  const nf = ev.target.closest && ev.target.closest("[data-dbe-new]");
  if (nf) {
    ev.preventDefault();
    const n = nf.n.value.trim(), g = nf.g.value.trim(), p = nf.p.value.trim();
    if (!n || !g) { toast("Preencha o nome e o grupo."); return; }
    if (n.includes("|") || g.includes("|")) { toast("O nome e o grupo não podem ter o caractere |."); return; }
    if (p && !dbeOkPhoto(p)) { toast("A foto precisa ser um endereço https:// ou uma foto enviada."); return; }
    const key = dbAdjKey(n, g);
    if (dbeIdols().some((i) => i.key === key)) { toast(`${n} (${g}) já está no jogo: procure na lista para editar.`); return; }
    const base = dbIdol(n, g), typed = DB_STATS.some(([k]) => nf[k].value !== ""), s = {};
    for (const [k] of DB_STATS) s[k] = nf[k].value === "" ? base.s[k] : Math.max(1, Math.min(99, Math.round(Number(nf[k].value)) || base.s[k]));
    dbe.q = n; dbe.group = ""; dbe.only = false;
    return dbeSave("new", { add: true, isNew: true, n, g, k: nf.k.value, ...(typed ? { s } : {}), ...(p ? { p } : {}) }, `${n} (${g})`);
  }
  const f = ev.target.closest && ev.target.closest("[data-dbe-form]"); if (!f) return;
  ev.preventDefault();
  const key = f.dataset.dbeForm, x = dbeIdols().find((i) => i.key === key); if (!x) return;
  const s = {}; for (const [k] of DB_STATS) s[k] = Math.max(1, Math.min(99, Math.round(Number(f[k].value) || x.base.s[k])));
  const p = f.p.value.trim();
  if (p && !dbeOkPhoto(p)) { toast("A foto precisa ser um endereço https:// ou uma foto enviada."); return; }
  const same = DB_STATS.every(([k]) => s[k] === x.base.s[k]);
  if (x.added) return dbeSave(key, { add: true, n: x.adj.n, g: x.adj.g, k: f.k.value, ...(same ? {} : { s }), ...(p ? { p } : {}) }, `${x.adj.n} (${x.adj.g})`);
  if (same && !p) return dbeSave(key, { reset: true }, `${x.base.name} (${x.base.group})`);
  dbeSave(key, { ...(same ? {} : { s }), ...(p ? { p } : {}) }, `${x.base.name} (${x.base.group})`);
});
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-dbe]"); if (!b) return;
  const act = b.dataset.dbe, f = b.closest("[data-dbe-form]"), key = f && f.dataset.dbeForm;
  if (act === "sel") {
    dbe.sel = b.dataset.key; dbe.delArm = null; dbeRender();
    // phones: the sheet is under the list
    const sh = $("#dbe-sheet"); if (sh && matchMedia("(max-width: 1100px)").matches) sh.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  else if (act === "f") { dbe[b.dataset.f] = b.dataset.v; dbe.page = 1; dbeRender(); }
  else if (act === "page") { dbe.page = Number(b.dataset.v) || 1; dbeRender(); const g = $(".dbx-filters"); if (g) g.scrollIntoView({ behavior: "smooth", block: "start" }); }
  else if (act === "csv") dbeCsv();
  else if (act === "impno") { dbe.imp = null; dbeRender(); }
  else if (act === "impgo") dbeImpApply();
  else if (act === "adding") { dbe.adding = !dbe.adding; dbeRender(); if (dbe.adding) { const i = $("[data-dbe-new] [name=n]"); if (i) i.focus(); } }
  else if (act === "reset") {
    const x = dbeIdols().find((i) => i.key === key);
    if (x && x.added && dbe.delArm !== key) { dbe.delArm = key; dbeRender(); return; }
    dbe.delArm = null; dbeSave(key, { reset: true, del: !!(x && x.added) }, x ? `${x.base.name} (${x.base.group})` : key);
  }
  else if (act === "out" || act === "on") { // switched off (or back on): it keeps its numbers and photo, and stays in the list
    const x = dbeIdols().find((i) => i.key === key); if (!x) return;
    const o = { ...(x.adj || {}) }; delete o.x; dbe.delArm = null;
    if (act === "out") return dbeSave(key, { ...o, x: true }, `${x.base.name} (${x.base.group})`, "Idol desativado: fica fora das próximas partidas, mas continua na lista.");
    dbeSave(key, Object.keys(o).length ? o : { reset: true }, `${x.base.name} (${x.base.group})`, "Idol ativado: volta às próximas partidas.");
  }
  else if (act === "goff") { // a whole group off (or back on)
    const g = b.dataset.g, off = b.dataset.v === "1"; b.disabled = true;
    try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ debutGroupOff: { group: g, off } }) }); dbOffGroups = new Set(j.debutOff || []); toast(off ? `${g} desativado: o grupo inteiro fica fora das próximas partidas.` : `${g} ativado: volta às próximas partidas.`); }
    catch (e) { toast(errMsg(e)); }
    dbeRender();
  }
  else if (act === "usepic") { f.p.value = b.dataset.url; for (const o of f.querySelectorAll(".pick-opt")) o.classList.toggle("on", o === b); }
  else if (act === "pics") {
    const x = dbeIdols().find((i) => i.key === key); if (!x) return;
    dbe.pics[key] = null; dbeRender();
    // the automatic photos (Deezer) and Wikipedia's (free-licence images from Wikimedia Commons, which also go into
    // the share images); either may fail without the other
    const [auto, wiki] = await Promise.all([
      fetch("/api/artwork?" + artQuery({ type: "guest", name: x.base.group + " " + x.base.name }) + "&all=1").then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "erro"); return (j.options || []).slice(0, 8); }).catch(() => null),
      dbeWikiPics(x.base.name, x.base.group, x.base.solo).catch(() => null),
    ]);
    dbe.pics[key] = [...(wiki || []), ...(auto || [])].slice(0, 16);
    if (!auto && !wiki) toast("Não foi possível buscar fotos agora.");
    dbeRender();
  }
});
// Wikipedia (English and Korean): the lead image of the articles found for "name group", free licences only
async function dbeWikiPics(name, group, solo) {
  const q = solo ? `${name} singer` : `${name} ${group}`, out = [], seen = new Set();
  for (const lang of ["en", "ko"]) {
    const u = `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "search", gsrsearch: q, gsrlimit: "6", prop: "pageimages", piprop: "thumbnail", pithumbsize: "500", pilicense: "free" });
    const r = await fetch(u); if (!r.ok) continue;
    const pages = Object.values(((await r.json()).query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const pg of pages) { const src = pg.thumbnail && pg.thumbnail.source; if (src && !seen.has(src)) { seen.add(src); out.push({ url: src, label: `Wikipédia (${lang}): ${pg.title}`, wiki: true }); } }
    if (out.length >= 4) break;
  }
  return out;
}
document.addEventListener("input", (ev) => {
  if (ev.target.id === "dbe-q") { dbe.q = ev.target.value; dbe.page = 1; const pos = ev.target.selectionStart; dbeRender(); const i = $("#dbe-q"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "dbe-group") { dbe.group = ev.target.value; dbe.page = 1; dbeRender(); }
  else if (ev.target.id === "dbe-sort") { dbe.sort = ev.target.value; dbe.page = 1; dbeRender(); }
  else if (ev.target.id === "dbe-only") { dbe.only = ev.target.checked; dbe.page = 1; dbeRender(); }
});

// the table of every idol, as the game uses them (CSV, opens in Excel / Google Sheets)
function dbeCsv() {
  const all = dbeIdols(), q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [["Idol", "Grupo", ...DB_STATS.map(([, l]) => l), "Geral no jogo", "Raridade", "Situação"]];
  for (const x of all.sort((a, b) => a.base.group.localeCompare(b.base.group) || a.base.name.localeCompare(b.base.name))) {
    const sh = dbeShown(x.now.s), rt = DBE_RTAG[dbTier(sh)[0]][0];
    rows.push([x.now.name, x.now.group, ...DB_STATS.map(([k]) => x.now.s[k]), sh, rt, dbGroupOff(x.base.group) ? "grupo desativado" : x.adj && x.adj.x ? "desativado" : x.added ? "adicionado" : x.adj ? "ajustado" : ""]);
  }
  const blob = new Blob(["\ufeff" + rows.map((r) => r.map(q).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, "idols-idol-draft.csv"); toast("Tabela exportada.");
}

// ---------- importing a CSV to fix the numbers: the same columns as the export (Idol, Grupo, Vocal, Dança, Rap,
// Visual, Palco, Geral no jogo; ";" or "," between them). A row whose attributes changed sets them; a row where only
// "Geral no jogo" changed scales the five attributes to it. Shown first, saved only on "Aplicar".
function dbeParseCsv(text) {
  text = text.replace(/^\ufeff/, "");
  const first = text.split(/\r?\n/)[0] || "", sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : (first.match(/\t/) ? "\t" : ",");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
function dbeImport(text) {
  const rows = dbeParseCsv(text); if (rows.length < 2) return { err: "O arquivo não tem linhas de idols." };
  const h = rows[0].map((x) => normText(x).replace(/[^a-z]/g, "")), col = (...names) => h.findIndex((x) => names.some((n) => x.startsWith(n)));
  const ci = { name: col("idol", "nome", "name"), group: col("grupo", "group"), voc: col("vocal", "voc"), dan: col("danca", "dan", "dance"), rap: col("rap"), vis: col("visual", "vis"), stg: col("palco", "pal", "stage", "stg"), ovr: col("geral", "ovr", "overall") };
  if (ci.name < 0 || ci.group < 0) return { err: "Não achei as colunas Idol e Grupo na primeira linha." };
  const all = dbeIdols(), byKey = new Map(all.map((x) => [x.key, x])), changes = [], missing = [], bad = [];
  for (const r of rows.slice(1)) {
    const n = String(r[ci.name] || "").trim(), g0 = String(r[ci.group] || "").trim(); if (!n || !g0) continue;
    const g = dbGameGroup(g0), x = byKey.get(dbAdjKey(dbGameName(n, g), g)); if (!x) { missing.push(`${n} (${g0})`); continue; }
    const cur = x.now.s, s = {}; let typed = false, ok = true;
    for (const [k] of DB_STATS) { const v = ci[k] >= 0 ? String(r[ci[k]] || "").trim() : ""; if (!v) { s[k] = cur[k]; continue; } const num = Math.round(Number(v.replace(",", "."))); if (!Number.isFinite(num) || num < 1 || num > 99) ok = false; else { s[k] = num; typed = true; } }
    if (!ok) { bad.push(`${n} (${g0})`); continue; }
    let next = s;
    const same = DB_STATS.every(([k]) => s[k] === cur[k]), ovr = ci.ovr >= 0 ? Math.round(Number(String(r[ci.ovr] || "").replace(",", "."))) : NaN;
    if (same && Number.isFinite(ovr) && ovr >= 40 && ovr <= 99 && ovr !== dbeShown(cur)) next = dbeScaleTo(cur, ovr);
    else if (same || !typed) continue;
    if (DB_STATS.every(([k]) => next[k] === cur[k])) continue;
    changes.push({ x, s: next });
  }
  return { changes, missing, bad };
}
const dbeImpHtml = () => {
  const I = dbe.imp; if (I.err) return `<section class="dbx-panel dbx-imp"><h3>${msym("error")} Importar CSV</h3><p>${esc(I.err)}</p><div class="dbx-sh-a"><button class="dbx-btn" type="button" data-dbe="impno">Fechar</button></div></section>`;
  const L = { voc: "VOC", dan: "DAN", rap: "RAP", vis: "VIS", stg: "PAL" };
  return `<section class="dbx-panel dbx-imp"><h3>${msym("upload_file")} Importar CSV: ${esc(I.file)}</h3>
    <p>${I.changes.length ? `<b>${plural(I.changes.length, "idol muda", "idols mudam")}</b>. Confira e clique em Aplicar.` : "Nenhum número diferente do que já está no jogo."}${I.missing.length ? ` ${plural(I.missing.length, "linha não encontrada", "linhas não encontradas")} no jogo.` : ""}${I.bad.length ? ` ${plural(I.bad.length, "linha com número inválido", "linhas com número inválido")} (fora de 1 a 99).` : ""}</p>
    ${I.changes.length ? `<ul class="dbx-imp-l">${I.changes.slice(0, 200).map(({ x, s }) => `<li><b>${esc(x.now.name)}</b> <small>${esc(x.now.group)}</small> <span>${DB_STATS.filter(([k]) => s[k] !== x.now.s[k]).map(([k]) => `${L[k]} ${x.now.s[k]}→<em>${s[k]}</em>`).join(" · ")}</span> <i>geral ${dbeShown(x.now.s)}→${dbeShown(s)}</i></li>`).join("")}</ul>` : ""}
    ${I.missing.length ? `<details><summary>Não encontrados (${I.missing.length})</summary><p class="hint">${esc(I.missing.slice(0, 80).join(", "))}${I.missing.length > 80 ? "…" : ""}</p></details>` : ""}
    ${I.bad.length ? `<details><summary>Com número inválido (${I.bad.length})</summary><p class="hint">${esc(I.bad.join(", "))}</p></details>` : ""}
    <div class="dbx-sh-a">${I.changes.length ? `<button class="dbx-btn pri" type="button" data-dbe="impgo"${dbe.busy === "imp" ? " disabled" : ""}>${msym("check")} Aplicar ${I.changes.length}</button>` : ""}<button class="dbx-btn" type="button" data-dbe="impno">Cancelar</button></div></section>`;
};
document.addEventListener("change", async (ev) => {
  const t = ev.target; if (!t.matches || !t.matches("[data-dbe-csv]")) return;
  const file = t.files && t.files[0]; t.value = ""; if (!file) return;
  if (file.size > 2e6) { toast("Arquivo grande demais (até 2 MB)."); return; }
  dbe.imp = { file: file.name, ...dbeImport(await file.text()) }; dbeRender();
  const p = $(".dbx-imp"); if (p) p.scrollIntoView({ behavior: "smooth", block: "start" });
});
async function dbeImpApply() {
  const I = dbe.imp; if (!I || !I.changes.length) return;
  dbe.busy = "imp"; dbeRender();
  // each idol keeps what else it had (photo, added by hand, out of the game); back to the game's numbers = no adjustment
  const list = I.changes.map(({ x, s }) => {
    const sameBase = DB_STATS.every(([k]) => s[k] === x.base.s[k]), o = { ...(x.adj || {}) }; delete o.s;
    if (sameBase && !Object.keys(o).length) return { key: x.key, reset: true, label: `${x.now.name} (${x.now.group})` };
    return { key: x.key, ...o, ...(sameBase ? {} : { s }), label: `${x.now.name} (${x.now.group})` };
  });
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ debutBatch: list }) }); dbAdj = j.debutIdols || {}; toast(`${plural(j.applied || list.length, "idol atualizado", "idols atualizados")}. Vale para as próximas partidas.`); dbe.imp = null; }
  catch (e) { toast(errMsg(e)); }
  dbe.busy = null; dbeRender();
}
