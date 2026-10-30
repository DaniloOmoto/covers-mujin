// ---------- Reacts do Incentive: poster cards ----------
state.agPosters = state.agPosters || {};
const agBadImg = new Set();
const agPKey = (c) => normText(c.type) + "|" + normText(c.name);
function agPoster(c) { return c.img ? { url: c.img, alt: "", total: 0, link: "" } : state.agPosters[agPKey(c)] || null; }
const agNum = (s) => { const m = String(s || "").match(/(\d+)(?!.*\d)/); return m ? Number(m[1]) : 0; };
let agPosterQueue = [], agPosterBusy = 0, agPosterT;
function agWantPosters(list) {
  for (const c of list) {
    const k = agPKey(c);
    if (c.img || k in state.agPosters) continue;
    state.agPosters[k] = undefined; agPosterQueue.push(c);
  }
  agPump();
}
function agPump() {
  while (agPosterBusy < 4 && agPosterQueue.length) {
    const c = agPosterQueue.shift(), k = agPKey(c); agPosterBusy++;
    fetch("/api/artwork?" + new URLSearchParams({ poster: "1", kind: c.type, name: c.name }))
      .then((r) => (r.ok ? r.json() : r.status === 503 ? Promise.reject(new Error("rate")) : { url: null }))
      .then((j) => { state.agPosters[k] = j && j.url ? j : null; })
      .catch(() => { delete state.agPosters[k]; }) // try again next time the tab is opened
      .finally(() => { agPosterBusy--; agPump(); clearTimeout(agPosterT); agPosterT = setTimeout(() => { const v = $("#v-agenda"); if (v && !v.hidden && !state.agEdit) agRefreshCards(); }, 150); });
  }
}
// swap only the card grid, so a form being filled in is not lost
function agRefreshCards() { const g = $("#ag-cards"); if (!g) return; const a = agData(); g.outerHTML = agCardsHtml(a, agFiltered(a)); }
const agFiltered = (a) => {
  const order = { watching: 0, paused: 1, todo: 2, done: 3 };
  return a.contents.filter((c) => (state.agFilter === "all" || c.status === state.agFilter) && (!state.agType || c.type === state.agType))
    .slice().sort((x, y) => (state.agFilter === "all" ? order[x.status] - order[y.status] : 0));
};
function agTypeCls(type) {
  const t = normText(type);
  return /anime/.test(t) ? "anime" : /drama|dorama|serie/.test(t) ? "drama" : /filme|movie/.test(t) ? "movie" : /jogo|game/.test(t) ? "game" : /reality/.test(t) ? "reality" : /outro/.test(t) ? "other" : "show";
}
// "45%" -> 45; anything else -> null
const agPct = (s) => { const m = String(s || "").match(/^\s*(\d{1,3})(?:[.,]\d+)?\s*%\s*$/); return m ? Math.min(100, Number(m[1])) : null; };
const agIsGame = (type) => agTypeCls(type) === "game";
function agCardsHtml(a, list) {
  const label = Object.fromEntries(AG_STATUS);
  if (!list.length) return `<p class="hint" id="ag-cards">Nada aqui.</p>`;
  return `<ul class="ag-cards" id="ag-cards">${list.map((c) => {
    const p = agPoster(c), it = { cls: agTypeCls(c.type) }, n = agNum(c.progress), total = c.total || (p && p.total) || 0;
    const pc = agPct(c.progress), showTotal = pc === null && total > 1 && /ep|cap/i.test(c.progress || "ep");
    const pct = pc !== null ? pc : showTotal && n ? Math.min(100, Math.round((n / total) * 100)) : c.status === "done" ? 100 : 0;
    const bad = agBadImg, src = p && p.url && !bad.has(p.url) ? p.url : p && p.alt && !bad.has(p.alt) ? p.alt : "";
    const img = src
      ? `<img class="ag-img${src === (p && p.alt) ? " wide" : ""}" src="${esc(src)}"${src === p.url && p.alt && !bad.has(p.alt) ? ` data-alt="${esc(p.alt)}"` : ""} alt="" loading="lazy" referrerpolicy="no-referrer">`
      : "";
    const ph = `<span class="ag-ph" aria-hidden="true">${agIcon(it.cls)}<b>${esc(c.name)}</b></span>`;
    const poster = `${ph}${img}<span class="ag-badge">${esc(c.type)}</span><span class="ag-st st-${c.status}">${esc(c.status === "watching" ? (it.cls === "game" ? "Jogando" : "Vendo") : label[c.status] || "")}</span>`;
    const head = p && p.link ? `<a class="ag-poster" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer" title="Abrir ficha de ${esc(c.name)}">${poster}</a>` : `<div class="ag-poster">${poster}</div>`;
    const prog = c.status === "done" ? "Finalizado" : pc !== null ? `${pc}% <small>concluído</small>` : c.progress && c.progress !== "-" ? esc(c.progress) + (showTotal ? ` <small>de ${total}</small>` : "") : c.status === "todo" ? "Ainda não começou" : "—";
    return `<li class="ag-card k-${it.cls}" data-id="${esc(c.id)}">${head}
      <div class="ag-cbody"><b class="ag-ctitle">${esc(c.name)}</b>
        <div class="ag-cprog"><span>${prog}</span>${pct ? `<span class="ag-bar" role="img" aria-label="${pct}% visto"><i style="width:${pct}%"></i></span>` : ""}</div>
        ${state.canEdit ? `<div class="ag-cacts"><div class="ag-cact-row">${c.status === "watching" && pc !== null ? (pc < 100 ? `<button class="btn sm" type="button" data-ag="plus-pct" data-id="${esc(c.id)}" title="Avançar 5%">+5%</button>` : "") : c.status === "watching" && n ? `<button class="btn sm" type="button" data-ag="plus" data-id="${esc(c.id)}" title="Avançar um episódio">+1 ep.</button>` : ""}${c.status !== "done" ? `<button class="btn sm ghost ag-done-btn" type="button" data-ag="c-done" data-id="${esc(c.id)}" title="Marcar como finalizado"><span aria-hidden="true">✓</span> Finalizado</button>` : `<button class="btn sm ghost ag-done-btn" type="button" data-ag="c-reopen" data-id="${esc(c.id)}" title="Voltar para Vendo/jogando"><span aria-hidden="true">↺</span> Reabrir</button>`}</div><button class="btn sm ghost ag-edit-btn" type="button" data-ag="c-edit" data-id="${esc(c.id)}" aria-label="Editar ${esc(c.name)}"><span aria-hidden="true">✎</span> Editar</button></div>` : ""}
      </div></li>`;
  }).join("")}</ul>`;
}
function agContentsHtml(a) {
  const types = [...new Set(a.contents.map((c) => c.type))].sort(byName);
  const count = (s) => a.contents.filter((c) => (s === "all" || c.status === s) && (!state.agType || c.type === state.agType)).length;
  const list = agFiltered(a);
  agWantPosters(list);
  return `<div class="panel-head"><div><h2>Reacts do Incentive</h2><p class="hint">O que está sendo visto nas lives e onde parou</p></div><span class="spacer"></span>${state.canEdit ? `<button class="btn sm" type="button" data-ag="c-new">+ Adicionar</button>` : ""}<span class="pill">${a.contents.length}</span></div>
    <div class="ag-filters"><div class="seg ag-seg" role="group" aria-label="Andamento">${[...AG_STATUS, ["all", "Todos"]].map(([v, l]) => `<button type="button" data-ag="filter" data-v="${v}" aria-pressed="${state.agFilter === v}">${l} <small>${count(v)}</small></button>`).join("")}</div>
    <div class="chips ag-types">${["", ...types].map((t) => `<button class="u-chip${state.agType === t ? " on" : ""}" type="button" data-ag="type" data-v="${esc(t)}">${t ? esc(t) : "Todos os tipos"}</button>`).join("")}</div></div>
    ${state.agCEdit ? agContentFormHtml(a) : ""}
    ${agCardsHtml(a, list)}`;
}
// poster that doesn't load: try the wide image, then fall back to the placeholder
document.addEventListener("error", (ev) => {
  const im = ev.target; if (!im || !im.classList || !im.classList.contains("ag-img")) return;
  agBadImg.add(im.getAttribute("src")); // don't ask for a broken image again on the next refresh
  if (im.dataset.alt && !agBadImg.has(im.dataset.alt)) { const alt = im.dataset.alt; delete im.dataset.alt; im.src = alt; im.classList.add("wide"); return; }
  im.remove();
}, true);
function agContentFormHtml(a) {
  const c = state.agCEdit === "new" ? { id: "", type: state.agType || "Anime", name: "", status: "watching", progress: "" } : a.contents.find((x) => x.id === state.agCEdit);
  if (!c) return "";
  // fixed list, plus any older type already in use so editing it doesn't change it
  const base = ["Anime", "K-drama", "Série", "Reality", "Filme", "Jogo", "Outro"];
  const types = [...base, ...[...new Set(a.contents.map((x) => x.type))].filter((x) => !base.some((b) => normText(b) === normText(x)))];
  return `<form class="ag-cform${agIsGame(c.type) ? " is-game" : ""}" id="ag-cform">
    <h3>${c.id ? "Editar conteúdo" : "Novo conteúdo"}</h3>
    <div class="ag-cgrid">
      <label class="field">Tipo<select id="agc-type" required>${types.map((t) => `<option value="${esc(t)}"${normText(t) === normText(c.type) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label class="field ag-cname">Nome<input type="text" id="agc-name" value="${esc(c.name)}" required placeholder="Hunter x Hunter (2011)"></label>
      <label class="field">Andamento<select id="agc-status">${AG_STATUS.map(([v, l]) => `<option value="${v}"${c.status === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="field ag-f-ep">Último ep./cap. visto<input type="text" id="agc-prog" value="${esc(agPct(c.progress) === null ? c.progress : "")}" placeholder="Ep. 12"></label>
      <label class="field ag-f-pct"><span>Progresso <small>(% do jogo)</small></span><span class="ag-pct-in"><input type="number" id="agc-pct" min="0" max="100" step="1" inputmode="numeric" value="${agPct(c.progress) ?? ""}" placeholder="0"><span>%</span></span></label>
      <label class="field ag-f-total"><span>Total de episódios <small>(opcional)</small></span><input type="number" id="agc-total" min="1" max="9999" inputmode="numeric" value="${c.total || ""}" placeholder="${(agPoster(c) || {}).total || "automático"}"></label>
      <label class="field ag-cname"><span>Imagem <small>(link, opcional)</small></span><input type="url" id="agc-img" value="${esc(c.img || "")}" placeholder="Deixe vazio para buscar sozinho"></label>
    </div>
    <div class="form-foot"><span class="err" id="agc-err" role="alert"></span><div class="right">
      ${c.id ? `<button class="btn sm ghost danger" type="button" data-ag="c-del" data-id="${esc(c.id)}">${state.agDelArm === c.id ? "Toque de novo para excluir" : "Excluir"}</button>` : ""}
      <button class="btn sm" type="button" data-ag="c-cancel">Cancelar</button><button class="btn sm primary" type="submit">Salvar</button></div></div>
  </form>`;
}
