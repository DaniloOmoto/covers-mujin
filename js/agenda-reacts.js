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
      .finally(() => { agPosterBusy--; agPump(); clearTimeout(agPosterT); agPosterT = setTimeout(() => { const v = $("#v-agenda"); if (v && !v.hidden && !state.agEdit) { if (state.agContent) renderAgenda(); else agRefreshCards(); } }, 150); });
  }
}
// swap only the card grid, so a form being filled in is not lost
function agRefreshCards() { const g = $("#ag-cards"); if (!g) return; const a = agData(); g.outerHTML = agCardsHtml(a, agFiltered(a)); }
// how the cards are ordered (saved in this browser): by andamento, or by dates, name or progress
const AG_SORTS = [["status", "Andamento"], ["last", "Visto/jogado por último"], ["startNew", "Iniciado por último"], ["startOld", "Iniciado primeiro"], ["finished", "Terminado por último"], ["az", "Nome (A–Z)"], ["progress", "Mais avançado"]];
// and how they're shown: a page at a time, a box that scrolls, or all of them
const AG_VIEWS = [["pages", "Páginas"], ["scroll", "Lista com rolagem"], ["grid", "Todos"]];
const AG_PAGE = 12;
state.agSort = lsGet("mujin_ag_sort", "status"); state.agView = lsGet("mujin_ag_view", "pages"); state.agPage = 0;
const agLastOf = (c) => c.last || c.finished || c.dropped || c.started || "";
function agProgressPct(c) { const pc = agPct(c.progress); if (pc !== null) return pc; if (c.status === "done") return 100; const p = agPoster(c), total = c.total || (p && p.total) || 0, n = agNum(c.progress); return total > 1 && n ? Math.min(100, (n / total) * 100) : n ? 0.5 : 0; }
const agFiltered = (a) => {
  const order = { watching: 0, paused: 1, todo: 2, done: 3, dropped: 4 }, s = state.agSort;
  const byDate = (get, asc) => (x, y) => { const p = get(x), q = get(y); if (!p !== !q) return p ? -1 : 1; return asc ? p.localeCompare(q) : q.localeCompare(p); }; // no date: at the end
  const cmp = s === "last" ? byDate(agLastOf) : s === "startNew" ? byDate((c) => c.started || "") : s === "startOld" ? byDate((c) => c.started || "", true)
    : s === "finished" ? byDate((c) => c.finished || c.dropped || "") : s === "az" ? (x, y) => byName(x.name, y.name) : s === "progress" ? (x, y) => agProgressPct(y) - agProgressPct(x)
    : (x, y) => (state.agFilter === "all" ? order[x.status] - order[y.status] : 0);
  return a.contents.filter((c) => (state.agFilter === "all" || c.status === state.agFilter) && (!state.agType || c.type === state.agType))
    .slice().sort((x, y) => cmp(x, y) || byName(x.name, y.name));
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
  const pages = state.agView === "pages" ? Math.ceil(list.length / AG_PAGE) : 1, pg = Math.min(state.agPage || 0, pages - 1);
  const shown = state.agView === "pages" ? list.slice(pg * AG_PAGE, (pg + 1) * AG_PAGE) : list;
  const pager = pages > 1 ? `<nav class="ag-pager" aria-label="Páginas dos Reacts"><button class="icon-btn" type="button" data-ag="page" data-v="${pg - 1}" aria-label="Página anterior"${pg ? "" : " disabled"}>‹</button>${Array.from({ length: pages }, (_, k) => `<button type="button" class="ag-pg${k === pg ? " on" : ""}" data-ag="page" data-v="${k}" aria-label="Página ${k + 1}"${k === pg ? ' aria-current="page"' : ""}>${k + 1}</button>`).join("")}<button class="icon-btn" type="button" data-ag="page" data-v="${pg + 1}" aria-label="Próxima página"${pg < pages - 1 ? "" : " disabled"}>›</button><span class="hint">${pg * AG_PAGE + 1}–${Math.min(list.length, (pg + 1) * AG_PAGE)} de ${list.length}</span></nav>` : "";
  return `<div id="ag-cards" class="ag-cards-wrap${state.agView === "scroll" ? " is-scroll" : ""}"${state.agView === "scroll" ? ' tabindex="0" aria-label="Conteúdos da live e Reacts do Incentive (role para ver mais)"' : ""}><ul class="ag-cards">${shown.map((c) => {
    const p = agPoster(c), it = { cls: agTypeCls(c.type) }, n = agNum(c.progress), total = c.total || (p && p.total) || 0;
    const pc = agPct(c.progress), showTotal = pc === null && total > 1 && /ep|cap/i.test(c.progress || "ep");
    const pct = pc !== null ? pc : showTotal && n ? Math.min(100, Math.round((n / total) * 100)) : c.status === "done" ? 100 : 0;
    const bad = agBadImg, src = p && p.url && !bad.has(p.url) ? p.url : p && p.alt && !bad.has(p.alt) ? p.alt : "";
    const img = src
      ? `<img class="ag-img${src === (p && p.alt) ? " wide" : ""}" src="${esc(src)}"${src === p.url && p.alt && !bad.has(p.alt) ? ` data-alt="${esc(p.alt)}"` : ""} alt="" loading="lazy" referrerpolicy="no-referrer">`
      : "";
    const ph = `<span class="ag-ph" aria-hidden="true">${agIcon(it.cls)}<b>${esc(c.name)}</b></span>`;
    const poster = `${ph}${img}<span class="ag-badge">${esc(c.type)}</span><span class="ag-st st-${esc(c.status)}">${esc(c.status === "watching" ? (it.cls === "game" ? "Jogando" : "Vendo") : label[c.status] || "")}</span>`;
    const head = `<a class="ag-poster" href="#conteudo/${encodeURIComponent(c.id)}" title="Abrir a página de ${esc(c.name)}">${poster}</a>`;
    const prog = c.status === "done" ? "Finalizado" : c.status === "dropped" ? (c.progress && c.progress !== "-" ? `Parou em ${esc(c.progress)}` : "Dropado") : pc !== null ? `${pc}% <small>concluído</small>` : c.progress && c.progress !== "-" ? esc(c.progress) + (showTotal ? ` <small>de ${total}</small>` : "") : c.status === "todo" ? "Ainda não começou" : "—";
    return `<li class="ag-card k-${it.cls}" data-id="${esc(c.id)}">${head}
      <div class="ag-cbody"><a class="ag-ctitle" href="#conteudo/${encodeURIComponent(c.id)}">${esc(c.name)}</a>
        <div class="ag-cprog"><span>${prog}</span>${pct ? `<span class="ag-bar" role="img" aria-label="${pct}% visto"><i style="width:${pct}%"></i></span>` : ""}</div>
        ${agWhenHtml(c, it.cls)}
        ${state.canEdit ? `<div class="ag-cacts"><div class="ag-cact-row">${c.status === "watching" && pc !== null ? (pc < 100 ? `<button class="btn sm" type="button" data-ag="plus-pct" data-id="${esc(c.id)}" title="Avançar 5%">+5%</button>` : "") : c.status === "watching" && n ? `<button class="btn sm" type="button" data-ag="plus" data-id="${esc(c.id)}" title="Avançar um episódio">+1 ep.</button>` : ""}${c.status !== "done" ? `<button class="btn sm ghost ag-done-btn" type="button" data-ag="c-done" data-id="${esc(c.id)}" title="Marcar como finalizado"><span aria-hidden="true">✓</span> Finalizado</button>` : `<button class="btn sm ghost ag-done-btn" type="button" data-ag="c-reopen" data-id="${esc(c.id)}" title="Voltar para Vendo/jogando"><span aria-hidden="true">↺</span> Reabrir</button>`}</div><button class="btn sm ghost ag-edit-btn" type="button" data-ag="c-edit" data-id="${esc(c.id)}" aria-label="Editar ${esc(c.name)}"><span aria-hidden="true">✎</span> Editar</button></div>` : ""}
      </div></li>`;
  }).join("")}</ul>${pager}</div>`;
}
function agContentsHtml(a) {
  const types = [...new Set(a.contents.map((c) => c.type))].sort(byName);
  const count = (s) => a.contents.filter((c) => (s === "all" || c.status === s) && (!state.agType || c.type === state.agType)).length;
  const list = agFiltered(a);
  agWantPosters(list);
  return `<div class="panel-head"><div><h2>Conteúdos da live e Reacts do Incentive</h2><p class="hint">O que está sendo visto nas lives e onde parou</p></div><span class="spacer"></span><button class="btn sm ghost" type="button" data-ag="hist" aria-expanded="${!!state.agHist}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>Histórico</button>${state.canEdit ? `<button class="btn sm" type="button" data-ag="c-new">+ Adicionar</button>` : ""}<span class="pill">${a.contents.length}</span></div>
    ${state.agHist ? agHistoryHtml(a) : ""}
    <div class="ag-filters"><div class="seg ag-seg" role="group" aria-label="Andamento">${[...AG_STATUS, ["all", "Todos"]].map(([v, l]) => `<button type="button" data-ag="filter" data-v="${v}" aria-pressed="${state.agFilter === v}">${l} <small>${count(v)}</small></button>`).join("")}</div>
    <div class="chips ag-types">${["", ...types].map((t) => `<button class="u-chip${state.agType === t ? " on" : ""}" type="button" data-ag="type" data-v="${esc(t)}">${t ? esc(t) : "Todos os tipos"}</button>`).join("")}</div>
    <div class="ag-view-bar"><label class="ag-view-l">Ordenar <select data-ag-sort>${AG_SORTS.map(([v, l]) => `<option value="${v}"${state.agSort === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="ag-view-l">Exibir <select data-ag-view>${AG_VIEWS.map(([v, l]) => `<option value="${v}"${state.agView === v ? " selected" : ""}>${l}</option>`).join("")}</select></label></div></div>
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
      <label class="field"><span>Começou em <small>(opcional)</small></span><input type="date" id="agc-started" value="${esc(c.started || "")}"></label>
      <label class="field"><span>Terminou em <small>(se finalizado)</small></span><input type="date" id="agc-finished" value="${esc(c.finished || "")}"></label>
      ${c.id ? `<label class="field ag-f-ep"><span>Episódios vistos em ${AG_MONTHS[Number(agNow().date.slice(5, 7)) - 1]}/${agNow().date.slice(0, 4)} <small>(para corrigir o histórico)</small></span><input type="number" id="agc-seen" min="0" max="999" inputmode="numeric" value="${(c.seen || {})[agNow().date.slice(0, 7)] || 0}" data-was="${(c.seen || {})[agNow().date.slice(0, 7)] || 0}"></label>` : ""}
      <label class="field ag-cname"><span>Imagem <small>(link, opcional)</small></span><input type="url" id="agc-img" value="${esc(c.img || "")}" placeholder="Deixe vazio para buscar sozinho"></label>
    </div>
    <div class="form-foot"><span class="err" id="agc-err" role="alert"></span><div class="right">
      ${c.id ? `<button class="btn sm ghost danger" type="button" data-ag="c-del" data-id="${esc(c.id)}">${state.agDelArm === c.id ? "Toque de novo para excluir" : "Excluir"}</button>` : ""}
      <button class="btn sm" type="button" data-ag="c-cancel">Cancelar</button><button class="btn sm primary" type="submit">Salvar</button></div></div>
  </form>`;
}

// ---------- history: when each content started and ended, when it was last watched, episodes per month ----------
state.agHist = lsGet("mujin_ag_hist", "") === "1";
// Called on every save, comparing with what was there before. Contents from before this existed have no dates
// until something changes (or until the dates are typed in the form).
function agTrackHistory(prev, next) {
  const today = agNow().date, month = today.slice(0, 7), old = new Map(((prev && prev.contents) || []).map((c) => [c.id, c]));
  for (const c of (next && next.contents) || []) {
    const p = old.get(c.id);
    const pc = agPct(c.progress), ppc = p ? agPct(p.progress) : null;
    const n = pc === null ? agNum(c.progress) : 0, pn = p && ppc === null ? agNum(p.progress) : 0;
    const advanced = !!p && (pc !== null ? pc > (ppc || 0) : n > pn);
    if (advanced) c.last = today;
    // started: added as "watching", or moved out of "Não iniciado"
    if (!c.started && c.status !== "todo" && (p ? p.status === "todo" : c.status === "watching")) c.started = today;
    if (c.status === "done") { if (!c.finished && (!p || p.status !== "done")) { c.finished = today; c.last = c.last || today; } }
    else delete c.finished;
    // "Dropado": the day it was given up
    if (c.status === "dropped") { if (!c.dropped && (!p || p.status !== "dropped")) c.dropped = today; }
    else delete c.dropped;
    // episodes seen this month (series only; a first big number is an old progress being typed in, not watched now)
    const delta = n - pn;
    // this month's count typed by hand in the form: it wins over the automatic count
    if (c.seenSet !== undefined) {
      const seen = { ...(c.seen || {}) };
      if (c.seenSet > 0) seen[month] = c.seenSet; else delete seen[month];
      if (Object.keys(seen).length) c.seen = seen; else delete c.seen;
      if (!c.seenSet && c.last === today && !advanced) delete c.last;
      delete c.seenSet;
      continue;
    }
    if (p && pc === null && delta > 0 && (pn > 0 || delta <= 3) && delta <= 100) {
      c.seen = { ...(c.seen || {}), [month]: ((c.seen || {})[month] || 0) + delta };
      c.seenD = { ...(c.seenD || {}), [today]: ((c.seenD || {})[today] || 0) + delta }; // per day too, for the week filter
    }
    // the episode went back (a +1 ep. by mistake, or a typo fixed): take it off this month's count, never below zero
    else if (p && pc === null && delta < 0 && n > 0 && c.seen && c.seen[month]) {
      const left = Math.max(0, c.seen[month] + delta), seen = { ...c.seen };
      if (left) seen[month] = left; else delete seen[month];
      if (Object.keys(seen).length) c.seen = seen; else delete c.seen;
      if (c.seenD && c.seenD[today]) { // the same off today's count
        const d = { ...c.seenD }, l = Math.max(0, d[today] + delta);
        if (l) d[today] = l; else delete d[today];
        if (Object.keys(d).length) c.seenD = d; else delete c.seenD;
      }
      // nothing left counted today: "visto hoje" was only that mistake
      if (!left && c.last === today) delete c.last;
    }
  }
}
const agShortDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return d + "/" + m + (y !== agNow().date.slice(0, 4) ? "/" + y : ""); };
const agDaysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
function agAgo(iso) {
  const d = agDaysBetween(iso, agNow().date);
  return d <= 0 ? "hoje" : d === 1 ? "ontem" : d < 7 ? `há ${d} dias` : "em " + agShortDate(iso);
}
// one line on the card: "Visto por último ontem" / "Jogado por último em 28/10" / "Terminou em 30/10"
function agWhenHtml(c, cls) {
  const tip = [c.started && "Começou em " + fmtDate(c.started), c.finished && "terminou em " + fmtDate(c.finished)].filter(Boolean).join(", ");
  let txt = "";
  if (c.status === "done" && c.finished) txt = "Terminou em " + agShortDate(c.finished);
  else if (c.status === "dropped") txt = c.dropped ? "Dropado em " + agShortDate(c.dropped) : c.last ? `${cls === "game" ? "Jogado" : "Visto"} por último ${agAgo(c.last)}` : "";
  else if ((c.status === "watching" || c.status === "paused") && c.last) txt = `${cls === "game" ? "Jogado" : "Visto"} por último ${agAgo(c.last)}`;
  else if (c.status === "watching" && c.started) txt = "Começou " + agAgo(c.started);
  return txt ? `<small class="ag-when"${tip ? ` title="${esc(tip)}"` : ""}>${esc(txt)}</small>` : "";
}
const AG_MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// episodes counted in the history for one content (all months)
const agSeenTotal = (c) => Object.values(c.seen || {}).reduce((s, n) => s + n, 0);
// filters of the history (kept while the page is open): period "12m" | "2026" | "all", type, a month picked on the
// chart, the order of the lists and a name search
// period "week" | "month" | "12m" | "2026" | "all"; off: how many weeks/months back; pick: a month or day picked on the chart
const AGH_DEFAULT = { period: "12m", off: 0, type: "", pick: "", sort: "recent", q: "" };
state.agh = state.agh || { ...AGH_DEFAULT };
const aghMonthsOf = (c) => [...Object.keys(c.seen || {}), c.started, c.finished, c.last].filter(Boolean).map((d) => d.slice(0, 7));
const aghAddDays = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const AG_WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
// the columns of the chart for the period: days (week, month) or months (the rest)
function aghRange(a, f) {
  const today = agNow().date;
  if (f.period === "week") {
    const wd = new Date(Date.parse(today + "T12:00:00Z")).getUTCDay(), monday = aghAddDays(today, -((wd + 6) % 7) + 7 * f.off);
    const keys = Array.from({ length: 7 }, (_, i) => aghAddDays(monday, i));
    return { days: true, keys, label: `semana de ${agShortDate(keys[0])} a ${agShortDate(keys[6])}` };
  }
  if (f.period === "month") {
    const [y, m] = today.split("-").map(Number), first = new Date(Date.UTC(y, m - 1 + f.off, 1)), ym = first.toISOString().slice(0, 7);
    const n = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return { days: true, keys: Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`), label: AG_MONTH_NAMES[first.getUTCMonth()] + " de " + first.getUTCFullYear() };
  }
  return { days: false, keys: aghMonths(a, f.period), label: f.period === "12m" ? "últimos 12 meses" : f.period === "all" ? "todo o histórico" : f.period };
}
const AG_MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const aghPickLabel = (k) => k.length === 10 ? agShortDate(k) : AG_MONTHS[Number(k.slice(5)) - 1] + "/" + k.slice(0, 4);
// the months shown on the chart for the chosen period
function aghMonths(a, period) {
  const now = agNow().date.slice(0, 7), [y0, m0] = now.split("-").map(Number);
  const back = (n) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(y0, m0 - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
  if (/^\d{4}$/.test(period)) return Array.from({ length: 12 }, (_, i) => `${period}-${String(i + 1).padStart(2, "0")}`);
  if (period === "all") {
    const first = a.contents.flatMap(aghMonthsOf).sort()[0] || now;
    const [y1, m1] = first.split("-").map(Number), n = (y0 - y1) * 12 + (m0 - m1) + 1;
    return back(Math.min(36, Math.max(12, n)));
  }
  return back(12);
}
function aghLabel(f) {
  return [aghRange(agData(), f).label, f.type, f.pick && aghPickLabel(f.pick), f.q && `“${f.q}”`].filter(Boolean).join(" · ");
}
function agHistoryHtml(a, shot) {
  const f = state.agh, today = agNow().date, now = today.slice(0, 7);
  const range = aghRange(a, f), months = range.keys, inPeriod = new Set(f.pick ? [f.pick] : months);
  const counts = (c) => (range.days ? c.seenD : c.seen) || {};
  const inP = (d) => !!d && inPeriod.has(range.days ? d : d.slice(0, 7)); // a date inside the period
  const pool = a.contents.filter((c) => (!f.type || c.type === f.type) && (!f.q || normText(c.name).includes(normText(f.q))));
  const epsIn = (c) => [...inPeriod].reduce((n, k) => n + (counts(c)[k] || 0), 0);
  // ---- chart: episodes per month for the type chosen (the month picked stays highlighted)
  const cols = months.map((m) => {
    const parts = pool.filter((c) => counts(c)[m]).map((c) => ({ name: c.name, n: counts(c)[m] })).sort((x, y) => y.n - x.n);
    return { m, n: parts.reduce((s, x) => s + x.n, 0), parts };
  });
  const total = cols.reduce((s, c) => s + c.n, 0), max = Math.max(1, ...cols.map((c) => c.n)), peak = cols.reduce((b, c) => (c.n > b.n ? c : b), cols[0]);
  const mLabel = (m, i) => range.days
    ? (f.period === "week" ? AG_WD[new Date(Date.parse(m + "T12:00:00Z")).getUTCDay()] + " " + m.slice(8) : (i === 0 || (i + 1) % 5 === 0 ? String(Number(m.slice(8))) : ""))
    : AG_MONTHS[Number(m.slice(5)) - 1] + (m.slice(5) === "01" || i === 0 ? "/" + m.slice(2, 4) : "");
  const colName = (m) => range.days ? `${AG_WD[new Date(Date.parse(m + "T12:00:00Z")).getUTCDay()]}, ${agShortDate(m)}` : `${AG_MONTHS[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}`;
  const cur = range.days ? today : now;
  const chart = total
    ? `<div class="agh-chart${f.pick ? " picked" : ""}" style="grid-template-columns:repeat(${cols.length}, minmax(0, 1fr))" role="img" aria-label="Episódios vistos por mês: ${esc(cols.filter((c) => c.n).map((c, i) => `${mLabel(c.m, i)} ${c.n}`).join(", "))}">${cols.map((c, i) => {
        const tip = `<b>${colName(c.m)}: ${plural(c.n, "episódio", "episódios")}</b>${c.parts.slice(0, 6).map((x) => `<span>${esc(x.name)} <i>${x.n}</i></span>`).join("")}${c.parts.length > 6 ? `<span>+ ${c.parts.length - 6}</span>` : ""}${shot ? "" : `<span class="agh-tip-hint">Clique para ver só ${range.days ? "este dia" : "este mês"}</span>`}`;
        // the count over the bar: on every bar when they fit (and always in the image), else on the peak, today and the pick
        const label = c.n && (shot || cols.length <= 31 || c === peak || c.m === cur || c.m === f.pick) ? `<em>${c.n}</em>` : "";
        const tag = c.n && !shot ? "button" : "div";
        return `<${tag} class="agh-col${c.m === f.pick ? " on" : ""}${c.m > cur ? " future" : ""}${c.m === cur ? " now" : ""}"${tag === "button" ? ` type="button" data-agh="pick" data-v="${c.m}" aria-pressed="${c.m === f.pick}"` : ""}>${label}<span class="agh-bar${c.n ? "" : " zero"}" style="height:${c.n ? `max(3px, calc((100% - 34px) * ${(c.n / max).toFixed(3)}))` : 0}"></span><small${range.days && c.n && f.period !== "week" ? ' class="has-n"' : ""}>${range.days && f.period !== "week" && (shot || c.n) ? (c.n || i === 0 || i === cols.length - 1 ? String(Number(c.m.slice(8))) : "") : !range.days && cols.length > 18 && i % 2 ? "" : mLabel(c.m, i)}</small>${c.n ? `<div class="agh-tip" role="tooltip">${tip}</div>` : ""}</${tag}>`;
      }).join("")}</div>`
    : `<p class="hint">${!a.contents.some((c) => agSeenTotal(c)) ? "Ainda não há episódios contados. A partir de agora, cada avanço (+1 ep. ou o episódio editado) entra no mês em que foi visto."
        : range.days && !a.contents.some((c) => c.seenD) ? "A contagem por dia começou agora: episódios de antes só aparecem nos filtros de 12 meses, ano e tudo."
        : "Nenhum episódio contado com estes filtros."}</p>`;
  // ---- lists: in progress (with something in the period) and finished (in the period)
  const active = (c) => epsIn(c) > 0 || [c.started, c.last].some(inP);
  let going = pool.filter((c) => (c.status === "watching" || c.status === "paused") && (f.period === "12m" && !f.pick ? c.started || c.last || agSeenTotal(c) : active(c)));
  let done = pool.filter((c) => c.status === "done" && inP(c.finished));
  const recent = (c) => c.finished || c.last || c.started || "";
  const order = f.sort === "eps" ? (x, y) => epsIn(y) - epsIn(x) || agSeenTotal(y) - agSeenTotal(x) || byName(x.name, y.name)
    : f.sort === "az" ? (x, y) => byName(x.name, y.name)
    : (x, y) => recent(y).localeCompare(recent(x)) || agSeenTotal(y) - agSeenTotal(x);
  going = going.sort(order); done = done.sort(order);
  // ---- numbers of the period
  const seenIn = pool.filter((c) => epsIn(c) > 0);
  const durations = done.filter((c) => c.started).map((c) => Math.max(1, agDaysBetween(c.started, c.finished) + 1));
  const top = seenIn.slice().sort((x, y) => epsIn(y) - epsIn(x))[0];
  const tile = (big, small, title) => `<div class="agh-tile"${title ? ` title="${esc(title)}"` : ""}><b>${big}</b><small>${small}</small></div>`;
  const tiles = `<div class="agh-tiles">${tile(String(seenIn.reduce((n, c) => n + epsIn(c), 0)), "episódios vistos")}${tile(String(seenIn.length), seenIn.length === 1 ? "conteúdo assistido" : "conteúdos assistidos")}${tile(String(done.length), done.length === 1 ? "finalizado" : "finalizados")}${tile(durations.length ? plural(Math.round(durations.reduce((a, b) => a + b, 0) / durations.length), "dia", "dias") : "—", "em média até terminar")}${tile(top ? esc(top.name) : "—", top ? `o mais visto · ${plural(epsIn(top), "ep.", "eps.")}` : "o mais visto", top ? top.name : "")}</div>`;
  // the count on the right: episodes seen in the period (or the % of a game)
  const count = (c) => { const t = epsIn(c), pc = agPct(c.progress); return t ? `<span class="agh-n" title="${plural(agSeenTotal(c), "episódio contado", "episódios contados")} no total">${t}<small>${t === 1 ? "ep." : "eps."}</small></span>` : pc !== null && agIsGame(c.type) ? `<span class="agh-n">${pc}<small>%</small></span>` : ""; };
  // a colored bar for the type (same colors as the Reacts cards), the name, then the type and the progress below
  const row = (c, right) => `<li class="k-${agTypeCls(c.type)}"><b>${esc(c.name)}</b>${count(c)}<span class="agh-when"><span class="agh-type">${esc(c.type)}</span>${right ? " · " + right : ""}</span></li>`;
  const where = (c) => agPct(c.progress) === null && agNum(c.progress) ? "no " + esc(c.progress) + (c.total ? ` de ${c.total}` : "") : "";
  const span = (c) => c.started ? `${agShortDate(c.started)} → ${agShortDate(c.finished)} · ${plural(Math.max(1, agDaysBetween(c.started, c.finished) + 1), "dia", "dias")}` : `terminou em ${agShortDate(c.finished)}`;
  // ---- filters (not on the exported image, which says them in its title instead)
  const years = [...new Set(a.contents.flatMap(aghMonthsOf).map((m) => m.slice(0, 4)))].sort().reverse();
  const types = [...new Set(a.contents.filter((c) => aghMonthsOf(c).length).map((c) => c.type))].sort(byName);
  const pBtn = (v, l) => `<button type="button" data-agh="period" data-v="${v}" aria-pressed="${f.period === v}">${l}</button>`;
  const nav = range.days ? `<span class="agh-nav"><button class="icon-btn" type="button" data-agh="off" data-v="-1" aria-label="${f.period === "week" ? "Semana" : "Mês"} anterior" title="Anterior">‹</button><b>${esc(range.label)}</b><button class="icon-btn" type="button" data-agh="off" data-v="1" aria-label="Próxima ${f.period === "week" ? "semana" : "mês"}" title="Próximo"${f.off >= 0 ? " disabled" : ""}>›</button></span>` : "";
  const filters = shot ? "" : `<div class="agh-filters">
      <div class="seg" role="group" aria-label="Período">${pBtn("week", "Semana")}${pBtn("month", "Mês")}${pBtn("12m", "12 meses")}${years.map((y) => pBtn(y, y)).join("")}${pBtn("all", "Tudo")}</div>${nav}
      ${types.length > 1 ? `<div class="chips" role="group" aria-label="Tipo">${["", ...types].map((t) => `<button class="u-chip${f.type === t ? " on" : ""}" type="button" data-agh="type" data-v="${esc(t)}">${t ? esc(t) : "Todos os tipos"}</button>`).join("")}</div>` : ""}
      ${f.pick ? `<span class="agh-picked">Só ${aghPickLabel(f.pick)} · <button class="linkish" type="button" data-agh="pick" data-v="${f.pick}">mostrar o período</button></span>` : ""}
    </div>`;
  const listTools = shot ? "" : `<div class="agh-listtools"><input type="search" id="agh-q" placeholder="Buscar nas listas" aria-label="Buscar nas listas do histórico" value="${esc(f.q)}">
      <label>Ordenar <select id="agh-sort"><option value="recent"${f.sort === "recent" ? " selected" : ""}>Mais recentes</option><option value="eps"${f.sort === "eps" ? " selected" : ""}>Mais episódios</option><option value="az"${f.sort === "az" ? " selected" : ""}>A–Z</option></select></label>
      ${f.type || f.pick || f.q || f.period !== "12m" || f.sort !== "recent" ? `<button class="linkish" type="button" data-agh="clear">Limpar filtros</button>` : ""}</div>`;
  return `<section class="agh" aria-label="Histórico dos Reacts">
    <div class="agh-head"><b>Episódios vistos por ${range.days ? "dia" : "mês"}</b><span class="hint">${esc(aghLabel(f))}</span>${shot ? "" : `<button class="btn sm ghost agh-export" type="button" data-ag="hist-img"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>Exportar imagem</button>`}</div>
    ${filters}
    ${tiles}
    ${chart}
    ${listTools}
    <div class="agh-lists">
      <div><h3>Em andamento <small>${going.length || ""}</small></h3>${going.length ? `<ul>${going.map((c) => row(c, [where(c), c.started && "desde " + agShortDate(c.started), c.last && (agIsGame(c.type) ? "jogado " : "visto ") + agAgo(c.last)].filter(Boolean).join(" · "))).join("")}</ul>` : `<p class="hint">Nada em andamento com estes filtros.</p>`}</div>
      <div><h3>Finalizados <small>${done.length || ""}</small></h3>${done.length ? `<ul>${done.slice(0, shot ? 12 : 60).map((c) => row(c, span(c))).join("")}</ul>` : `<p class="hint">Nenhum finalizado com estes filtros.</p>`}</div>
    </div>
    ${shot ? "" : `<p class="hint">As datas começam a ser registradas agora. Conteúdos antigos ganham data quando o andamento muda, ou pelo formulário (Editar).</p>`}
  </section>`;
}
// filters: redraw only the history, so the rest of the page (and the search field) stays where it is
function aghRefresh(focusId) {
  const el = document.querySelector("#v-agenda .agh"); if (!el) return;
  el.outerHTML = agHistoryHtml(agData());
  if (focusId) { const f = document.getElementById(focusId); if (f) { f.focus(); if (f.setSelectionRange && f.value) f.setSelectionRange(f.value.length, f.value.length); } }
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-agh]"); if (!b) return;
  const f = state.agh, v = b.dataset.v || "";
  if (b.dataset.agh === "period") { f.period = v; f.off = 0; f.pick = ""; }
  else if (b.dataset.agh === "off") { f.off = Math.min(0, f.off + Number(v)); f.pick = ""; }
  else if (b.dataset.agh === "type") f.type = v;
  else if (b.dataset.agh === "pick") f.pick = f.pick === v ? "" : v;
  else if (b.dataset.agh === "clear") state.agh = { ...AGH_DEFAULT };
  aghRefresh();
});
document.addEventListener("change", (ev) => { if (ev.target.id === "agh-sort") { state.agh.sort = ev.target.value; aghRefresh("agh-sort"); } });
let aghQT = null;
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "agh-q") return;
  clearTimeout(aghQT); const v = ev.target.value;
  aghQT = setTimeout(() => { state.agh.q = v.trim(); aghRefresh("agh-q"); }, 220);
});
// the history as an image, in the dark look of the other cards (colors set on .agh-shot, see agenda.css)
function agMakeHistImage(a) {
  const now = agNow().date, f = now.slice(8, 10) + "-" + now.slice(5, 7) + "-" + now.slice(0, 4);
  const html = `<div class="agh-shot-head"><div><p>Central do Tohr</p><h1>Histórico dos conteúdos da live e Reacts</h1><p class="agh-shot-sub">${esc(aghLabel(state.agh))}</p></div><img src="/assets/img/tohr.jpg" alt="" width="52" height="52"></div>
    ${agHistoryHtml(a, true)}<p class="agh-shot-foot"><span>Atualizado em ${fmtDate(now)}</span><span>central-do-tohr.vercel.app/#agenda</span></p>`;
  return agShot("agh-shot", html, `Historico dos Reacts ${f}.png`, "#121418");
}
const agHistCaption = () => "📺 Histórico dos conteúdos da live e Reacts do Incentive do Tohr";

document.addEventListener("change", (ev) => {
  const t = ev.target; if (!t.matches) return;
  if (t.matches("[data-ag-sort]")) { state.agSort = t.value; lsSet("mujin_ag_sort", t.value); state.agPage = 0; renderAgenda(); const n = $("[data-ag-sort]"); if (n) n.focus(); }
  else if (t.matches("[data-ag-view]")) { state.agView = t.value; lsSet("mujin_ag_view", t.value); state.agPage = 0; renderAgenda(); const n = $("[data-ag-view]"); if (n) n.focus(); }
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-ag="page"]'); if (!b || b.disabled) return;
  state.agPage = Number(b.dataset.v); agRefreshCards();
  const w = $("#ag-cards"); if (w) { const r = w.getBoundingClientRect(); if (r.top < 0) w.scrollIntoView({ block: "start", behavior: "smooth" }); }
  const cur = $(".ag-pager .ag-pg.on"); if (cur) cur.focus();
});
