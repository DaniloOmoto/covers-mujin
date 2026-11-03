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
        ${agWhenHtml(c, it.cls)}
        ${state.canEdit ? `<div class="ag-cacts"><div class="ag-cact-row">${c.status === "watching" && pc !== null ? (pc < 100 ? `<button class="btn sm" type="button" data-ag="plus-pct" data-id="${esc(c.id)}" title="Avançar 5%">+5%</button>` : "") : c.status === "watching" && n ? `<button class="btn sm" type="button" data-ag="plus" data-id="${esc(c.id)}" title="Avançar um episódio">+1 ep.</button>` : ""}${c.status !== "done" ? `<button class="btn sm ghost ag-done-btn" type="button" data-ag="c-done" data-id="${esc(c.id)}" title="Marcar como finalizado"><span aria-hidden="true">✓</span> Finalizado</button>` : `<button class="btn sm ghost ag-done-btn" type="button" data-ag="c-reopen" data-id="${esc(c.id)}" title="Voltar para Vendo/jogando"><span aria-hidden="true">↺</span> Reabrir</button>`}</div><button class="btn sm ghost ag-edit-btn" type="button" data-ag="c-edit" data-id="${esc(c.id)}" aria-label="Editar ${esc(c.name)}"><span aria-hidden="true">✎</span> Editar</button></div>` : ""}
      </div></li>`;
  }).join("")}</ul>`;
}
function agContentsHtml(a) {
  const types = [...new Set(a.contents.map((c) => c.type))].sort(byName);
  const count = (s) => a.contents.filter((c) => (s === "all" || c.status === s) && (!state.agType || c.type === state.agType)).length;
  const list = agFiltered(a);
  agWantPosters(list);
  return `<div class="panel-head"><div><h2>Reacts do Incentive</h2><p class="hint">O que está sendo visto nas lives e onde parou</p></div><span class="spacer"></span><button class="btn sm ghost" type="button" data-ag="hist" aria-expanded="${!!state.agHist}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>Histórico</button>${state.canEdit ? `<button class="btn sm" type="button" data-ag="c-new">+ Adicionar</button>` : ""}<span class="pill">${a.contents.length}</span></div>
    ${state.agHist ? agHistoryHtml(a) : ""}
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
    if (p && pc === null && delta > 0 && (pn > 0 || delta <= 3) && delta <= 100) c.seen = { ...(c.seen || {}), [month]: ((c.seen || {})[month] || 0) + delta };
    // the episode went back (a +1 ep. by mistake, or a typo fixed): take it off this month's count, never below zero
    else if (p && pc === null && delta < 0 && n > 0 && c.seen && c.seen[month]) {
      const left = Math.max(0, c.seen[month] + delta), seen = { ...c.seen };
      if (left) seen[month] = left; else delete seen[month];
      if (Object.keys(seen).length) c.seen = seen; else delete c.seen;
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
  else if ((c.status === "watching" || c.status === "paused") && c.last) txt = `${cls === "game" ? "Jogado" : "Visto"} por último ${agAgo(c.last)}`;
  else if (c.status === "watching" && c.started) txt = "Começou " + agAgo(c.started);
  return txt ? `<small class="ag-when"${tip ? ` title="${esc(tip)}"` : ""}>${esc(txt)}</small>` : "";
}
const AG_MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// episodes counted in the history for one content (all months)
const agSeenTotal = (c) => Object.values(c.seen || {}).reduce((s, n) => s + n, 0);
function agHistoryHtml(a, shot) {
  const now = agNow().date, [y0, m0] = now.split("-").map(Number);
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y0, m0 - 1 - (11 - i), 1)).toISOString().slice(0, 7));
  const cols = months.map((m) => {
    const parts = a.contents.filter((c) => c.seen && c.seen[m]).map((c) => ({ name: c.name, n: c.seen[m] })).sort((x, y) => y.n - x.n);
    return { m, n: parts.reduce((s, x) => s + x.n, 0), parts };
  });
  const total = cols.reduce((s, c) => s + c.n, 0), max = Math.max(1, ...cols.map((c) => c.n)), peak = cols.reduce((b, c) => (c.n > b.n ? c : b), cols[0]);
  const mLabel = (m) => AG_MONTHS[Number(m.slice(5)) - 1] + (m.slice(5) === "01" || m === months[0] ? "/" + m.slice(2, 4) : "");
  const chart = total
    ? `<div class="agh-chart" role="img" aria-label="Episódios vistos por mês nos últimos 12 meses: ${esc(cols.filter((c) => c.n).map((c) => `${mLabel(c.m)} ${c.n}`).join(", "))}">${cols.map((c) => {
        const tip = `<b>${AG_MONTHS[Number(c.m.slice(5)) - 1]}/${c.m.slice(0, 4)}: ${plural(c.n, "episódio", "episódios")}</b>${c.parts.slice(0, 6).map((x) => `<span>${esc(x.name)} <i>${x.n}</i></span>`).join("")}${c.parts.length > 6 ? `<span>+ ${c.parts.length - 6}</span>` : ""}`;
        const label = c.n && (c === peak || c.m === months[11]) ? `<em>${c.n}</em>` : "";
        return `<div class="agh-col"${c.n ? ' tabindex="0"' : ""}>${label}<span class="agh-bar${c.n ? "" : " zero"}" style="height:${c.n ? Math.max(3, Math.round((c.n / max) * 100)) : 0}%"></span><small>${mLabel(c.m)}</small>${c.n ? `<div class="agh-tip" role="tooltip">${tip}</div>` : ""}</div>`;
      }).join("")}</div>`
    : `<p class="hint">Ainda não há episódios contados. A partir de agora, cada avanço (+1 ep. ou o episódio editado) entra no mês em que foi visto.</p>`;
  const done = a.contents.filter((c) => c.status === "done" && c.finished).sort((x, y) => y.finished.localeCompare(x.finished));
  const going = a.contents.filter((c) => (c.status === "watching" || c.status === "paused") && (c.started || c.last || agSeenTotal(c)))
    .sort((x, y) => (y.last || y.started || "").localeCompare(x.last || x.started || "") || agSeenTotal(y) - agSeenTotal(x));
  // the count on the right: episodes seen in the history (or the % of a game)
  const count = (c) => { const t = agSeenTotal(c), pc = agPct(c.progress); return t ? `<span class="agh-n">${t}<small>${t === 1 ? "ep." : "eps."}</small></span>` : pc !== null && agIsGame(c.type) ? `<span class="agh-n">${pc}<small>%</small></span>` : ""; };
  const row = (c, right) => `<li><span class="agh-type">${esc(c.type)}</span><b>${esc(c.name)}</b>${count(c)}<span class="agh-when">${right}</span></li>`;
  const where = (c) => agPct(c.progress) === null && agNum(c.progress) ? "no " + esc(c.progress) : "";
  const span = (c) => c.started ? `${agShortDate(c.started)} → ${agShortDate(c.finished)} · ${plural(Math.max(1, agDaysBetween(c.started, c.finished) + 1), "dia", "dias")}` : `terminou em ${agShortDate(c.finished)}`;
  return `<section class="agh" aria-label="Histórico dos Reacts">
    <div class="agh-head"><b>Episódios vistos por mês</b><span class="hint">${total ? plural(total, "episódio", "episódios") + " nos últimos 12 meses" : ""}</span>${shot ? "" : `<button class="btn sm ghost agh-export" type="button" data-ag="hist-img"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>Exportar imagem</button>`}</div>
    ${chart}
    <div class="agh-lists">
      <div><h3>Em andamento</h3>${going.length ? `<ul>${going.map((c) => row(c, [where(c), c.started && "desde " + agShortDate(c.started), c.last && (agIsGame(c.type) ? "jogado " : "visto ") + agAgo(c.last)].filter(Boolean).join(" · "))).join("")}</ul>` : `<p class="hint">Nada com data ainda.</p>`}</div>
      <div><h3>Finalizados</h3>${done.length ? `<ul>${done.slice(0, 30).map((c) => row(c, span(c))).join("")}</ul>` : `<p class="hint">Nenhum finalizado com data ainda.</p>`}</div>
    </div>
    ${shot ? "" : `<p class="hint">As datas começam a ser registradas agora. Conteúdos antigos ganham data quando o andamento muda, ou pelo formulário (Editar).</p>`}
  </section>`;
}
// the history as an image, in the dark look of the other cards (colors set on .agh-shot, see agenda.css)
function agMakeHistImage(a) {
  const now = agNow().date, f = now.slice(8, 10) + "-" + now.slice(5, 7) + "-" + now.slice(0, 4);
  const html = `<div class="agh-shot-head"><div><p>Central do Tohr</p><h1>Histórico dos Reacts do Incentive</h1></div><img src="/assets/img/tohr.jpg" alt="" width="52" height="52"></div>
    ${agHistoryHtml(a, true)}<p class="agh-shot-foot"><span>Atualizado em ${fmtDate(now)}</span><span>central-do-tohr.vercel.app/#agenda</span></p>`;
  return agShot("agh-shot", html, `Historico dos Reacts ${f}.png`, "#121418");
}
const agHistCaption = () => "📺 Histórico dos Reacts do Incentive nas lives do Tohr";
