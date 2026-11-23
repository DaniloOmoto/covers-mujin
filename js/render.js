// ---------- render ----------
function render() {
  const eps = allEpisodes();
  const artists = aggregateArtists();
  const perfs = eps.flatMap(performances);
  const intlPerfs = perfs.filter((p) => p.main.intl).length;
  if (state.loaded) {
    $("#s-eps").textContent = nf.format(eps.length);
    $("#s-artists").textContent = nf.format(artists.length);
    $("#s-covers").textContent = nf.format(perfs.length);
    $("#s-intl").textContent = perfs.length ? Math.round((intlPerfs / perfs.length) * 100) + "%" : "–";
  }
  $("#t-ep-count").textContent = state.loaded ? eps.length : "";
  $("#e-count").textContent = state.loaded ? plural(eps.length, "episódio", "episódios") : "";
  $("#artist-list").innerHTML = artists.map((a) => `<option value="${esc(a.name)}">`).join("");
  renderRanking(artists);
  renderEpisodes(eps);
  if (typeof renderMarathon === "function") renderMarathon();
  renderImportPreview();
  renderGroups();
  renderDups();
  if (!$("#v-artista").hidden) renderArtist();
  if (typeof renderGuest === "function" && !$("#v-convidado").hidden) renderGuest();
  if (typeof renderReview === "function" && !$("#v-planilha").hidden) renderReview();
  if (!$("#v-conexoes").hidden) renderConnections();
  if ($("#v-agenda") && !$("#v-agenda").hidden && typeof renderAgenda === "function") renderAgenda();
  hydrateArt();
}

function emptyState() {
  if (!state.loaded) return `<div class="empty"><p>Carregando os episódios…</p></div>`;
  if (state.loadError) return `<div class="empty"><p>Os episódios não puderam ser carregados.</p></div>`;
  if (!state.canEdit) return `<div class="empty"><h3>Nenhum episódio cadastrado ainda</h3><p>Entre com a senha para cadastrar episódios ou importar a planilha.</p></div>`;
  return `<div class="empty"><h3>Nenhum episódio cadastrado ainda</h3>
    <p>Carregue os episódios que você já tinha contado, cadastre à mão ou importe uma planilha.</p>
    <div class="toolbar" style="justify-content:center">
      <button class="btn primary" type="button" data-act="seed">Carregar os episódios já contados</button>
      <button class="btn" type="button" data-act="new">+ Novo episódio</button>
      <button class="btn" type="button" data-act="go-planilha">Importar planilha</button>
    </div></div>`;
}

function rankRows(list, valueOf) {
  // competition ranking: ties share the position (1, 2, 2, 4)
  let prev = null, pos = 0;
  return list.map((x, i) => { const v = valueOf(x); if (v !== prev) { pos = i + 1; prev = v; } return { x, pos, v }; });
}
function videoYears() {
  return [...new Set(allEpisodes().map((e) => (e.videoDate || "").slice(0, 4)).filter(Boolean))].sort();
}
function periodEpisodes() {
  const eps = allEpisodes();
  const list = state.period === "all" ? eps : eps.filter((e) => (e.videoDate || "").startsWith(state.period));
  return state.noSelf && typeof withoutSelfCovers === "function" ? withoutSelfCovers(list) : list;
}
// The most recent live: every episode watched on the latest live date (or the last one entered).
function lastLive(eps) {
  const dates = eps.map((e) => e.liveDate).filter(Boolean).sort();
  if (dates.length) { const d = dates[dates.length - 1]; return { label: "da live de " + fmtDate(d), date: d, ids: new Set(eps.filter((e) => e.liveDate === d).map((e) => e.id)) }; }
  const last = eps.reduce((m, e) => (!m || (e.seq || 0) > (m.seq || 0) ? e : m), null);
  return last ? { label: "do último episódio", ids: new Set([last.id]) } : null;
}
// Ranked rows for the current tab, origin filter and period.
function buildRanking(eps) {
  const origin = (intl) => state.filter === "all" || (state.filter === "intl" ? intl : !intl);
  if (state.kind === "artists") {
    const val = (a) => (state.countFeat ? a.main + a.feat : a.main);
    const list = aggregateArtists(eps).filter((a) => origin(a.intl) && val(a) > 0).sort((x, y) => val(y) - val(x) || byName(x.name, y.name));
    return rankRows(list, val).map((r) => ({ ...r, key: "a:" + r.x.key, name: r.x.name, intl: r.x.intl }));
  }
  const list = aggregateSongs(eps).filter((s) => origin(s.intl)).sort((x, y) => y.count - x.count || byName(x.title, y.title));
  return rankRows(list, (s) => s.count).map((r) => ({ ...r, key: "s:" + r.x.key, name: r.x.title, intl: r.x.intl }));
}
function artOf(r) {
  return state.kind === "artists" ? { type: "artist", name: r.x.name, label: r.x.name } : { type: "song", name: r.x.title, artist: r.x.artist, label: r.x.title };
}
function whoHtml(s) { return esc(s.artist) + (s.feats.length ? ` <span class="ft-word">feat.</span> ${s.feats.map(esc).join(", ")}` : ""); }
function moveHtml(r) {
  if (r.move === undefined) return "";
  if (r.move === "new") return `<span class="mv new" title="Entrou no ranking">novo</span>`;
  if (r.move > 0) return `<span class="mv up" title="Subiu ${r.move}">▲${r.move}</span>`;
  if (r.move < 0) return `<span class="mv down" title="Caiu ${-r.move}">▼${-r.move}</span>`;
  return `<span class="mv same" title="Mesma posição">=</span>`;
}
function nameHtml(r) {
  const chip = r.intl ? ' <span class="chip">INTL</span>' : "";
  if (state.kind === "artists") return `${esc(r.name)}${chip}`;
  return `${esc(r.name)}${chip}<span class="sub">${whoHtml(r.x)}</span>`;
}
function countNote(r) {
  return state.kind === "artists" && state.countFeat && r.x.feat ? `<small class="feat-n" title="Inclui ${r.x.feat} como feat">${r.x.feat} em feat</small>` : "";
}
const PER_PAGE = 20;
function originChip(intl) { return intl ? `<span class="chip">INTL</span>` : `<span class="chip kr">KR</span>`; }
function rankRowHtml(r, max) {
  const open = state.openKey === r.key, artists = state.kind === "artists";
  const sub = artists ? plural(r.x.epIds.size, "episódio", "episódios") : whoHtml(r.x);
  return `<tr class="rank-row${open ? " open" : ""}${r.pos <= 3 ? " top" : ""}" tabindex="0" data-key="${esc(r.key)}" aria-expanded="${open}">
    <td class="c-pos"><span class="pos">${r.pos}</span></td>
    <td class="c-name"><div class="who">${avatarHtml(artOf(r))}<div class="who-text"><b>${esc(r.name)}</b><small>${sub}</small></div></div></td>
    <td class="c-origin">${originChip(r.intl)}</td>
    ${artists ? `<td class="c-main num">${r.x.main}</td><td class="c-feat num">${r.x.feat || "–"}</td>` : ""}
    <td class="c-count"><span class="count-cell"><span class="mini-bar" aria-hidden="true"><i class="${r.intl ? "intl" : ""}" style="width:${(r.v / max) * 100}%"></i></span><b>${r.v}</b></span></td>
    <td class="c-move">${moveHtml(r) || '<span class="mv same">–</span>'}</td>
    <td class="c-exp"><svg class="exp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></td>
  </tr>`;
}
function pagerHtml(page, pages, total, from, to) {
  if (pages <= 1) return `<div class="pager"><span class="info">${total} ${total === 1 ? "item" : "itens"}</span></div>`;
  const nums = [];
  for (let p = 1; p <= pages; p++) if (p <= 3 || p > pages - 3 || Math.abs(p - page) <= 1) nums.push(p); else if (nums[nums.length - 1] !== "…") nums.push("…");
  return `<div class="pager">
    <button class="btn sm" type="button" data-act="page" data-p="${page - 1}" ${page <= 1 ? "disabled" : ""}>← Anterior</button>
    <div class="pages">${nums.map((p) => p === "…" ? `<span class="dots">…</span>` : `<button type="button" data-act="page" data-p="${p}" ${p === page ? 'aria-current="page"' : ""}>${p}</button>`).join("")}</div>
    <span class="info">${from}–${to} de ${total}</span>
    <button class="btn sm" type="button" data-act="page" data-p="${page + 1}" ${page >= pages ? "disabled" : ""}>Próxima →</button>
  </div>`;
}
function gapHtml(r, rows) {
  const above = rows.filter((o) => o.v > r.v).pop();
  if (above) {
    const d = above.v - r.v;
    return `<p class="gap">Falta${d === 1 ? "" : "m"} <b>${d}</b> para alcançar ${esc(above.name)} (${above.pos}º).</p>`;
  }
  const next = rows.find((o) => o.v < r.v);
  const tied = rows.filter((o) => o.v === r.v && o.key !== r.key);
  if (tied.length) return `<p class="gap">Empatado em ${r.pos}º com ${tied.slice(0, 3).map((o) => esc(o.name)).join(", ")}${tied.length > 3 ? " e outros" : ""}.</p>`;
  return next ? `<p class="gap">Lidera com <b>${r.v - next.v}</b> de vantagem sobre ${esc(next.name)}.</p>` : "";
}
function detailHtml(r, rows) {
  let html = `<div class="rank-detail">`;
  html += gapHtml(r, rows);
  if (state.kind === "artists") {
    const a = r.x;
    const items = state.countFeat ? a.items : a.items.filter((it) => !it.feat);
    html += `<ul>${items.map((it) => `<li><span class="ep">${esc(epLabel(it.ep))}</span><span>${esc(it.song || "(sem título)")}${it.feat ? ' <span class="chip ft">FEAT</span>' : ""}</span><span class="hint">· ${esc(it.ep.guest)}</span></li>`).join("")}</ul>`;
    html += `<p class="hint" style="margin:8px 0 0">${plural(a.main, "cover como artista principal", "covers como artista principal")}${a.feat ? ` e ${plural(a.feat, "participação", "participações")} em feat` : ""}, em ${plural(a.epIds.size, "episódio", "episódios")}.</p>`;
    if (a.spellings.size > 1) html += `<p class="alias">Grafias somadas: ${[...a.spellings.keys()].map(esc).join(", ")}</p>`;
    html += `<p class="to-page"><a class="btn sm" href="${esc(artistHref(a.name))}">Abrir a página de ${esc(a.name)} →</a></p>`;
    html += pickerHtml({ type: "artist", name: a.name });
  } else {
    const s = r.x;
    html += `<ul>${s.items.map((it) => `<li><span class="ep">${esc(epLabel(it.ep))}</span><span>${esc(it.ep.guest || "Sem convidado")}</span><span class="hint">· ${fmtDate(it.ep.videoDate)}</span></li>`).join("")}</ul>`;
    if (s.titles.size > 1) html += `<p class="alias">Grafias somadas: ${[...s.titles.keys()].map(esc).join(", ")}</p>`;
    html += `<p class="to-page"><a class="btn sm" href="${esc(artistHref(s.artist))}">Abrir a página de ${esc(s.artist)} →</a>${typeof openShareCard === "function" ? ` <button class="btn sm ghost" type="button" data-share="song" data-artist="${esc(s.artist)}" data-title="${esc(s.title)}" data-n="${s.count}">Gerar card</button>` : ""} <span class="song-links"><a href="https://open.spotify.com/search/${encodeURIComponent(s.artist + " " + s.title)}" target="_blank" rel="noopener noreferrer">Spotify</a><a href="https://music.apple.com/search?term=${encodeURIComponent(s.artist + " " + s.title)}" target="_blank" rel="noopener noreferrer">Apple Music</a></span></p>`;
    html += pickerHtml({ type: "song", name: s.title, artist: s.artist });
  }
  return html + `</div>`;
}

function renderRanking(artists) {
  const body = $("#r-body");
  const artistsKind = state.kind === "artists";
  $("#feat-toggle").hidden = !artistsKind;
  const noSelf = $("#r-noself"); if (noSelf) noSelf.checked = !!state.noSelf;
  $("#r-search").placeholder = artistsKind ? "Buscar artista" : "Buscar música ou artista";
  $("#r-title").textContent = artistsKind ? "Ranking de artistas" : "Ranking de músicas";
  // period options follow the data
  const sel = $("#r-period"), years = videoYears();
  if (state.period !== "all" && !years.includes(state.period)) state.period = "all";
  const opts = `<option value="all">Todos os episódios</option>` + years.map((y) => `<option value="${y}">Vídeos de ${y}</option>`).join("");
  if (sel.dataset.opts !== opts) { sel.innerHTML = opts; sel.dataset.opts = opts; }
  sel.value = state.period;
  if (!artists.length) { $("#r-count").textContent = ""; body.innerHTML = emptyState(); return; }

  const eps = periodEpisodes();
  let rows = buildRanking(eps);
  const live = lastLive(eps);
  if (live && live.ids.size < eps.length) {
    const before = new Map(buildRanking(eps.filter((e) => !live.ids.has(e.id))).map((r) => [r.key, r.pos]));
    rows = rows.map((r) => ({ ...r, move: before.has(r.key) ? before.get(r.key) - r.pos : "new" }));
  }
  const all = rows;
  const q = normText(state.rSearch).replace(/\s+/g, " ");
  if (q) rows = rows.filter((r) => artistsKind
    ? r.x.key.includes(q) || [...r.x.spellings.keys(), ...(r.x.aliases || [])].some((s) => artistKey0(s).includes(q))
    : normText([r.x.title, r.x.artist, ...r.x.feats, ...r.x.titles.keys()].join(" ")).includes(q));
  $("#r-count").textContent = `${rows.length} ${artistsKind ? (rows.length === 1 ? "artista" : "artistas") : (rows.length === 1 ? "música" : "músicas")}`;
  if (!rows.length) { body.innerHTML = `<div class="empty"><p>Nada encontrado.</p></div>`; return; }
  // display order (the Nº column always keeps the position by number of covers)
  const sortOpts = artistsKind
    ? [["count", "Mais covers"], ["alpha", "Nome (A–Z)"], ["alpha-desc", "Nome (Z–A)"], ["eps", "Mais episódios"], ["recent", "Cantado mais recentemente"], ["rise", "Maior subida"]]
    : [["count", "Mais covers"], ["alpha", "Música (A–Z)"], ["alpha-desc", "Música (Z–A)"], ["artist", "Artista (A–Z)"], ["recent", "Cantada mais recentemente"], ["rise", "Maior subida"]];
  if (!sortOpts.some(([v]) => v === state.rSort)) state.rSort = "count";
  const lastSeqOf = (r) => r.x.items.reduce((m, it) => Math.max(m, it.ep.seq || 0), -1);
  const mvOf = (r) => (r.move === "new" ? 999 : typeof r.move === "number" ? r.move : -999);
  const sorters = {
    alpha: (a, b) => byName(a.name, b.name),
    "alpha-desc": (a, b) => byName(b.name, a.name),
    artist: (a, b) => byName(a.x.artist || "", b.x.artist || "") || byName(a.name, b.name),
    eps: (a, b) => b.x.epIds.size - a.x.epIds.size || a.pos - b.pos,
    recent: (a, b) => lastSeqOf(b) - lastSeqOf(a) || a.pos - b.pos,
    rise: (a, b) => mvOf(b) - mvOf(a) || a.pos - b.pos,
  };
  if (sorters[state.rSort]) rows = [...rows].sort(sorters[state.rSort]);

  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  state.page = Math.min(Math.max(1, state.page || 1), pages);
  // "scroll" mode grows the list as you reach the end; reset it when the list itself changes
  const listKey = [state.kind, state.filter, state.period, state.countFeat, state.noSelf, q, state.rSort].join("|");
  if (state.listKey !== listKey) { state.listKey = listKey; state.scrollCount = PER_PAGE; }
  const scrolling = state.listMode === "scroll";
  const start = scrolling ? 0 : (state.page - 1) * PER_PAGE;
  const shown = scrolling ? rows.slice(0, Math.max(PER_PAGE, state.scrollCount || PER_PAGE)) : rows.slice(start, start + PER_PAGE);
  const max = rows.reduce((m, r) => Math.max(m, r.v), 1);
  const cols = artistsKind ? 8 : 6;
  const modeSeg = `<div class="seg list-mode" role="group" aria-label="Exibir lista"><button type="button" data-act="list-mode" data-v="pages" aria-pressed="${!scrolling}">Páginas</button><button type="button" data-act="list-mode" data-v="scroll" aria-pressed="${scrolling}">Rolagem</button></div>`;
  const dups = state.canEdit ? (artistsKind ? dupCandidates().length : titlePairs().length) : 0;
  let html = dups ? `<p class="notice dup-note">${dups === 1 ? "1 par de" : dups + " pares de"} ${artistsKind ? "nomes de artistas" : "títulos de músicas"} parece${dups === 1 ? "" : "m"} ser ${artistsKind ? "do mesmo artista" : "a mesma música"} e pode${dups === 1 ? "" : "m"} estar dividindo covers. <a href="#planilha" data-act="go-dups">Revisar</a></p>` : "";
  html += `<div class="table-tools">
    <p class="mv-note">${live && rows[0] && rows[0].move !== undefined ? `+/− mostra a variação de posição desde a entrada ${esc(live.label)}.` : ""}${live && live.date && typeof openShareCard === "function" ? ` <button class="linkish mv-card" type="button" data-share="live" data-date="${esc(live.date)}">Card da live</button>` : ""}${typeof retroYears === "function" && retroYears().length ? ` <button class="linkish mv-card" type="button" data-share="year" data-year="${retroYears()[0]}">Retrospectiva ${retroYears()[0]}</button>` : ""}</p>
    <div class="tt-right">
      <label class="tt-sort">Ordenar <select id="r-sort" aria-label="Ordenar ranking">${sortOpts.map(([v, l]) => `<option value="${v}"${state.rSort === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <span class="tt-label">Exibir</span>${modeSeg}
    </div>
  </div>`;
  html += `<div class="table-card"><div class="table-scroll"><table class="rank-table">
    <thead><tr><th class="c-pos">Nº</th><th class="c-name">${artistsKind ? "Artista" : "Música"}</th><th class="c-origin">Origem</th>
    ${artistsKind ? `<th class="c-main">Principal</th><th class="c-feat">Feat</th>` : ""}<th class="c-count">Covers</th><th class="c-move">+/−</th><th class="c-exp"><span class="sr-only">Detalhes</span></th></tr></thead><tbody>`;
  for (const r of shown) {
    html += rankRowHtml(r, max);
    if (state.openKey === r.key) html += `<tr class="detail-row"><td colspan="${cols}">${detailHtml(r, all)}</td></tr>`;
  }
  const footer = scrolling
    ? `<div class="pager"><span class="info">1–${shown.length} de ${rows.length}</span>${shown.length < rows.length ? `<button class="btn sm" type="button" data-act="more-rows">Mostrar mais</button><div class="scroll-sentinel" aria-hidden="true"></div>` : `<span class="info">Fim da lista</span>`}</div>`
    : pagerHtml(state.page, pages, rows.length, start + 1, start + shown.length);
  html += `</tbody></table></div>${footer}</div>`;
  body.innerHTML = html;
  watchSentinel();
}
let sentinelObs = null;
function watchSentinel() {
  if (sentinelObs) sentinelObs.disconnect();
  const el = document.querySelector("#r-body .scroll-sentinel");
  if (!el || !("IntersectionObserver" in window)) return;
  sentinelObs = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { sentinelObs.disconnect(); showMoreRows(); }
  }, { rootMargin: "400px" });
  sentinelObs.observe(el);
}
function showMoreRows() { state.scrollCount = (state.scrollCount || PER_PAGE) + PER_PAGE; render(); }

function renderEpisodes(eps) {
  const body = $("#e-body");
  renderForm();
  if (!eps.length) { body.innerHTML = state.editing ? "" : emptyState(); return; }
  const q = normText(state.eSearch);
  let list = eps;
  const unitOn = state.eUnit && typeof guestUnits === "function";
  if (unitOn) list = list.filter((e) => guestUnits(e, "guest").some((u) => u.key === state.eUnit));
  const liveOn = state.eLiveDate;
  if (liveOn) list = list.filter((e) => e.liveDate === liveOn);
  const favOn = state.eFav && typeof isFav === "function";
  if (favOn) list = list.filter((e) => isFav(e.id));
  if (typeof renderFavToggle === "function") renderFavToggle();
  if (typeof renderCompactToggle === "function") renderCompactToggle();
  const chip = (unitOn ? `<div class="notice e-unit">Mostrando só os episódios de <b>${esc(state.eUnitName || "")}</b> (${plural(list.length, "episódio", "episódios")}). <button class="btn sm" type="button" data-act="e-unit-clear">Mostrar todos</button></div>` : "")
    + (liveOn ? `<div class="notice e-unit">Episódios da live de <b>${fmtDate(liveOn)}</b> (${plural(list.length, "episódio", "episódios")}). ${typeof openShareCard === "function" ? `<button class="btn sm primary" type="button" data-share="live" data-date="${esc(liveOn)}">▣ Card desta live</button>` : ""} <button class="btn sm" type="button" data-act="e-live-clear">Mostrar todos</button></div>` : "");
  if (q) list = list.filter((e) => normText([epLabel(e), e.num, e.guest, ...(e.covers || []).flatMap((c) => [c.artist, c.song])].join(" ")).includes(q));
  const [k, dir] = state.eSort.split("-");
  const s = dir === "asc" ? 1 : -1;
  list = [...list].sort((a, b) => {
    if (k === "guest") return byName(a.guest || "", b.guest || "") * s || (a.num ?? 0) - (b.num ?? 0);
    const va = k === "num" ? (a.num ?? -1) : (a.seq || 0), vb = k === "num" ? (b.num ?? -1) : (b.seq || 0);
    return (va - vb) * s;
  });
  if (!list.length) { body.innerHTML = chip + `<div class="empty"><p>${favOn && !q ? "Nenhum favorito ainda. Toque na estrela de um episódio para guardar aqui." : "Nenhum episódio encontrado."}</p>${favOn ? `<button class="btn sm" type="button" id="e-fav-off" data-act="fav-off">Mostrar todos</button>` : ""}</div>`; return; }
  body.innerHTML = chip + list.map((e) => {
    if (state.editing && state.editing.origId === e.id) return "";
    const perfs = performances(e);
    const n = perfs.length;
    const del = state.confirmDel === e.id
      ? `<div class="confirm">Excluir ${esc(epLabel(e))} e suas ${plural(n, "música", "músicas")}? <button class="btn sm danger solid" type="button" data-act="del-yes" data-id="${esc(e.id)}">Excluir</button><button class="btn sm" type="button" data-act="del-no">Cancelar</button></div>`
      : "";
    const liveHtml = e.liveDate
      ? `<button type="button" class="linkish" data-act="e-live-filter" data-date="${esc(e.liveDate)}" title="Filtrar episódios e ver o card da live de ${fmtDate(e.liveDate)}">Live ${fmtDate(e.liveDate)}</button>`
      : `<span>Live —</span>`;
    const closed = typeof epClosed === "function" && epClosed(e.id) && state.confirmDel !== e.id;
    return `<article class="ep-card${closed ? " ep-closed" : ""}" id="epc-${esc(e.id)}">
      <div class="ep-head">
        <div class="ep-who">${e.guest ? avatarHtml({ type: "guest", name: e.guest, label: e.guest }) : ""}<div class="ep-title"><span class="epn">${esc(epLabel(e))}</span><h3>${typeof guestLinksHtml === "function" ? guestLinksHtml(e) : esc(e.guest || "Sem convidado")}</h3>
          <div class="ep-meta">${liveHtml}<span>Vídeo ${fmtDate(e.videoDate)}</span><span>${plural(n, "música", "músicas")}</span>${e.vodUrl ? `<a class="ep-watch" href="${esc(e.vodUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Assistir ao react do ${esc(epLabel(e))}">▶ React</a>` : ""}${e.num != null ? `<a class="ep-watch" href="https://www.youtube.com/results?search_query=${encodeURIComponent("리무진서비스 EP." + e.num)}" target="_blank" rel="noopener noreferrer" aria-label="Procurar o ${esc(epLabel(e))} no YouTube">▶ YouTube</a>` : ""}${typeof openShareCard === "function" && n ? `<button class="ep-watch ep-card-btn" type="button" data-share="episode" data-id="${esc(e.id)}" aria-label="Card do ${esc(epLabel(e))} para compartilhar">▣ Card</button>` : ""}${typeof openReveal === "function" && n ? `<button class="ep-watch ep-card-btn" type="button" data-reveal="${esc(e.id)}" aria-label="Como ficou o ranking depois do ${esc(epLabel(e))}">▶ Ranking</button>` : ""}</div></div></div>
        ${typeof favStarHtml === "function" ? favStarHtml(e) : ""}${typeof epToggleHtml === "function" ? epToggleHtml(e) : ""}<div class="ep-actions needs-edit"><button class="btn sm" type="button" data-act="edit" data-id="${esc(e.id)}">Editar</button><button class="btn sm ghost" type="button" data-act="del" data-id="${esc(e.id)}">Excluir</button></div>
      </div>${del}
      <ul class="ep-covers">${perfs.map((p) => `<li><span class="song">${p.song ? spotifyLink(p.song, p.main.artist) : "(sem título)"} ${p.main.intl ? '<span class="chip">INTL</span>' : ""}</span><span class="who">${artistLink(p.main.artist)}${p.feats.length ? ` <span class="ft-word">feat.</span> ${p.feats.map((f) => artistLink(f.artist)).join(", ")}` : ""}</span></li>`).join("")}</ul>
    </article>`;
  }).join("");
}
