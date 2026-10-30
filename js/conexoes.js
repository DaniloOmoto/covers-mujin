// ======================================================================
// Timeline order, Conexões (groups, generations, graph), song search in the
// episode form, similar song titles, group photo. Rules live in rules.js.
// ======================================================================
const R = globalThis.MujinRules;
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
{ const t = Number(lsGet("mujin_song_sim", "")); if (t >= 0.7 && t <= 0.98) R.config.songSimilarity = t; }
// one badge for one or several generations ("3ª/4ª" for someone in groups of two generations)
const genShort = (g) => { const list = (Array.isArray(g) ? g : [g]).map(R.cleanGen).filter(Boolean); return list.length ? `<span class="gen-b" title="${list.map(R.genLabel).join(" e ")}">${list.map((n) => n + "ª").join("/")}</span>` : ""; };

// ---------------------------------------------------------------- artist timeline
const TL_SORTS = [["num-asc", "Nº do episódio (crescente)"], ["num-desc", "Nº do episódio (decrescente)"], ["date", "Data do vídeo"], ["seq", "Ordem em que assisti"]];
function timelineHtml(d, a) {
  if (!state.tlSort) state.tlSort = lsGet("mujin_tlsort", "num-asc");
  const mode = TL_SORTS.some(([v]) => v === state.tlSort) ? state.tlSort : "num-asc";
  const list = R.sortEpisodes(d.eps, mode);
  const hit = new Set(d.hits.map((e) => e.id));
  const label = (ep) => mode === "date" ? (R.validDate(ep.videoDate) ? fmtDate(ep.videoDate) : R.validDate(ep.liveDate) ? fmtDate(ep.liveDate) : "sem data") : epLabel(ep);
  // 5 labels spread along the axis, each one placed under its own cell
  const n = list.length, marks = n <= 1 ? [0] : [...new Set([0, Math.round((n - 1) * 0.25), Math.round((n - 1) * 0.5), Math.round((n - 1) * 0.75), n - 1])];
  const noNum = list.filter((e) => R.epNumber(e) == null).length;
  return `<section class="panel"><div class="panel-head"><h2>Linha do tempo</h2>
      <label class="tt-sort">Ordem <select id="tl-sort" aria-label="Ordem da linha do tempo">${TL_SORTS.map(([v, l]) => `<option value="${v}"${v === mode ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <p class="hint tl-note">${plural(d.hits.length, "episódio", "episódios")} de ${n} com ${esc(a.name)}. Passe o mouse sobre um tracinho para ver o episódio.${noNum && mode.startsWith("num") ? ` Episódios sem número ficam no fim.` : ""}</p>
    <div class="tl" role="list" aria-label="Linha do tempo de ${esc(a.name)}">${list.map((ep) => {
      const on = hit.has(ep.id);
      const gs = on ? R.uniqueGens(guestUnits(ep, "guest").flatMap((u) => (u.gens || []).map((g) => ({ gen: g })))) : [];
      const t = `${epLabel(ep)}${ep.guest ? " · " + ep.guest : ""}${gs.length ? " (" + gs.map((g) => g + "ª").join("/") + " geração)" : ""}${R.validDate(ep.videoDate) ? " · " + fmtDate(ep.videoDate) : ""}${on ? " · cantado" : ""}`;
      return `<span class="tl-c${on ? " on" + (a.intl ? " intl" : "") : ""}" role="listitem" title="${esc(t)}"${on ? ` aria-label="${esc(t)}"` : ' aria-hidden="true"'}></span>`;
    }).join("")}</div>
    ${genLineHtml(d)}<div class="tl-axis" aria-hidden="true">${marks.map((i) => `<span style="left:${n <= 1 ? 0 : (i / (n - 1)) * 100}%">${esc(label(list[i]))}</span>`).join("")}</div></section>`;
}

function genLineHtml(d) {
  const count = new Map();
  for (const u of d.units) for (const g of (u.gens && u.gens.length ? u.gens : [0])) count.set(g, (count.get(g) || 0) + 1);
  if (![...count.keys()].some((g) => g)) return "";
  return `<p class="hint tl-gens">Quem cantou, por geração: ${[...count.entries()].sort((a, b) => (a[0] || 99) - (b[0] || 99)).map(([g, n]) => `${g ? g + "ª" : "sem geração"} (${n})`).join(" · ")}</p>`;
}

// ---------------------------------------------------------------- Conexões: data
function cxData() {
  const names = bestNames();
  const units = new Map(), songs = new Map(), records = [];
  const gFilter = state.cGroup || "", genFilter = state.cGen || "";
  const passes = (u) => (!gFilter || (u.groups || []).some((g) => g.id === gFilter)) && (!genFilter || (genFilter === "none" ? !(u.gens || []).length : (u.gens || []).includes(Number(genFilter))));
  const allUnits = new Map();
  for (const ep of allEpisodes()) {
    const us = guestUnits(ep);
    for (const u of us) if (!allUnits.has(u.key)) allUnits.set(u.key, u);
    const inside = us.filter(passes); if (!inside.length) continue;
    for (const u of inside) {
      const cur = units.get(u.key) || { key: u.key, name: u.name, group: u.group, groups: u.groups, gens: u.gens, gen: u.gen, members: [], eps: new Set(), artists: new Map(), songs: 0 };
      cur.eps.add(ep); cur.members.push(...u.members); units.set(u.key, cur);
    }
    for (const p of performances(ep)) {
      const mk = artistKey(p.main.artist), sk = songKey(p.song);
      const id = sk + "|" + mk;
      let s = songs.get(id);
      if (!s) { s = { key: mk + "|" + sk, title: p.song || "(sem título)", artist: names.get(mk) || p.main.artist, uses: [], units: new Set() }; songs.set(id, s); }
      for (const u of inside) {
        s.uses.push({ u, ep }); s.units.add(u.key); units.get(u.key).songs++;
        records.push({ unit: u.key, ep: ep.id, artist: mk, song: sk || null });
        for (const f of p.feats) records.push({ unit: u.key, ep: ep.id, artist: artistKey(f.artist), song: null });
        for (const c of [p.main, ...p.feats]) { const ak = artistKey(c.artist); if (!ak) continue; const ua = units.get(u.key).artists; ua.set(ak, (ua.get(ak) || 0) + 1); }
      }
    }
  }
  // artists: how many different guests sang each one
  const artists = new Map();
  for (const r of records) {
    let a = artists.get(r.artist);
    if (!a) { a = { key: r.artist, name: names.get(r.artist) || r.artist, covers: 0, units: new Map() }; artists.set(r.artist, a); }
    a.covers++;
    const u = units.get(r.unit);
    const x = a.units.get(r.unit) || { u, n: 0, eps: [] }; x.n++; a.units.set(r.unit, x);
  }
  const songInfo = new Map([...songs.values()].map((s) => [s.key, s]));
  const pairs = R.unitPairs(records).map((p) => ({ ...p, A: units.get(p.a), B: units.get(p.b) }));
  return {
    units: [...units.values()].sort((x, y) => byName(x.name, y.name)), allUnits: [...allUnits.values()], records, names, songInfo,
    songs: [...songs.values()].filter((s) => s.units.size >= 2 && new Set(s.uses.map((x) => x.ep.id)).size >= 2).sort((x, y) => y.units.size - x.units.size || y.uses.length - x.uses.length || byName(x.title, y.title)),
    artists: [...artists.values()].sort((x, y) => y.units.size - x.units.size || y.covers - x.covers || byName(x.name, y.name)),
    pairs,
  };
}
const songLabel = (d, key) => { const s = d.songInfo.get(key); return s ? `${esc(s.title)} <span class="hint">· ${artistLink(s.artist)}</span>` : esc(key); };
const miniArtist = (name) => `<span class="mini-a">${avatarHtml({ type: "artist", name, label: name })}${artistLink(name)}</span>`;
function pairHtml(p, d, opts = {}) {
  const sameSong = p.sameSong.map((k) => `<li class="k-song"><span class="k-ic" title="Mesma música, em episódios diferentes">♪</span>${songLabel(d, k)}</li>`).join("");
  const artistOnly = p.artistOnly.map((k) => miniArtist(d.names.get(k) || k)).join("");
  const together = p.together.map((k) => { const s = d.songInfo.get(k); return s ? esc(s.title) : esc(k); }).join(", ");
  const gens = opts.showGen ? [p.A, p.B].map((u) => genShort(u && u.gens)) : ["", ""];
  return `<li><div class="cx-pair"><b>${esc(p.A ? p.A.name : p.a)}</b>${gens[0]}<span class="hint">e</span><b>${esc(p.B ? p.B.name : p.b)}</b>${gens[1]}
      ${p.sameSong.length ? `<span class="times song">${plural(p.sameSong.length, "mesma música", "mesmas músicas")}</span>` : ""}${p.artistOnly.length ? `<span class="times">${plural(p.artistOnly.length, "artista em comum", "artistas em comum")}</span>` : ""}</div>
    ${sameSong ? `<ul class="k-songs">${sameSong}</ul>` : ""}
    ${artistOnly ? `<div class="k-artists"><span class="hint">Mesmo artista, músicas diferentes:</span>${artistOnly}</div>` : ""}
    ${together ? `<p class="hint k-together">Cantaram juntos no mesmo episódio: ${together}</p>` : ""}</li>`;
}

// ---------------------------------------------------------------- Conexões: page
function renderConnections() {
  const body = $("#c-body"); if (!body) return;
  if (!state.loaded) { body.innerHTML = loadingHtml(); return; }
  const intro = $("#c-intro");
  if (intro) intro.textContent = state.unitMode === "group"
    ? "Cruza os convidados com os artistas que eles cantaram. Integrantes de um mesmo grupo cadastrado contam como o grupo (IVE Rei e IVE Liz viram IVE)."
    : "Cruza os convidados com os artistas que eles cantaram. Cada convidado conta separado, como foi ao programa: “IVE Liz & ILLIT Wonhee” são dois convidados.";
  const modeBox = $("#c-mode"); if (modeBox) modeBox.innerHTML = unitModeSeg();
  const groups = [...state.groups.values()].sort((a, b) => byName(a.name, b.name));
  if (state.cGroup && !state.groups.has(state.cGroup)) state.cGroup = "";
  const gens = [...new Set(groups.map((g) => gGen(g).gen).filter(Boolean))].sort();
  if (state.cGen && state.cGen !== "none" && !gens.includes(Number(state.cGen))) state.cGen = "";
  const d = cxData();
  if (state.cUnit && !d.units.some((u) => u.key === state.cUnit)) state.cUnit = "";
  const f = state.cUnit, view = ["graph", "explore", "twins"].includes(state.cView) ? state.cView : "list";
  // filters
  let html = `<div class="cx-filters">
    <div class="seg" role="group" aria-label="Visualização"><button type="button" data-act="cx-view" data-v="list" aria-pressed="${view === "list"}">Listas</button><button type="button" data-act="cx-view" data-v="graph" aria-pressed="${view === "graph"}">Grafo</button><button type="button" data-act="cx-view" data-v="explore" aria-pressed="${view === "explore"}">Explorador</button><button type="button" data-act="cx-view" data-v="twins" aria-pressed="${view === "twins"}">Grupo × grupo</button></div>
    ${view === "twins" ? "" : `<label class="tt-sort">Grupo <select id="c-group"><option value="">Todos</option>${groups.map((g) => `<option value="${esc(g.id)}"${g.id === state.cGroup ? " selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label>
    <label class="tt-sort">Geração <select id="c-gen"${gens.length ? "" : " disabled"}><option value="">Todas</option>${gens.map((g) => `<option value="${g}"${String(g) === state.cGen ? " selected" : ""}>${R.genLabel(g)}</option>`).join("")}${gens.length ? `<option value="none"${state.cGen === "none" ? " selected" : ""}>Sem geração (inclui solistas)</option>` : ""}</select></label>
    <label class="tt-sort">Convidado <select id="c-unit"><option value="">Todos</option>${d.units.map((u) => `<option value="${esc(u.key)}"${u.key === f ? " selected" : ""}>${esc(u.name)}</option>`).join("")}</select></label>
    ${state.cGroup || state.cGen || f ? `<button class="btn sm ghost" type="button" data-act="cx-clear">Limpar filtros</button>` : ""}`}
  </div>`;
  if (groups.length && view === "list") html += genReviewHtml(groups);
  if (view === "twins") { html += twinsHtml(); body.innerHTML = html; return; }
  if (!d.units.length) {
    html += `<div class="empty"><p>${state.cGroup || state.cGen ? "Nenhum convidado com covers registrados para esses filtros." : "Ainda não há convidados nos episódios."}</p></div>`;
    body.innerHTML = html; return;
  }
  if (view === "graph") {
  html += `<div id="cx-graph"></div>`;
  body.innerHTML = html;
  renderGraph(d).catch((e) => {
    console.error("graph", e);
    const c = $("#cx-graph");
    if (c) c.innerHTML = '<div class="empty"><p>Não foi possível montar o grafo agora. Recarregue a página.</p></div>';
  });
  return;
}
  if (view === "explore") {
  html += `<div id="cx-explore"></div>`;
  body.innerHTML = html;
  try { renderExplorer($("#cx-explore")); } catch (e) {
    console.error("explore", e);
    const c = $("#cx-explore");
    if (c) c.innerHTML = '<div class="empty"><p>Não foi possível montar o explorador. Recarregue a página.</p></div>';
  }
  return;
}

  if (state.cGroup) html += groupSimilarityHtml(state.groups.get(state.cGroup));
  const songs = f ? d.songs.filter((s) => s.units.has(f)) : d.songs;
  const artists = (f ? d.artists.filter((a) => a.units.has(f)) : d.artists).filter((a) => a.units.size >= 2);
  const showGen = gens.length > 0;
  let pairs = (f ? d.pairs.filter((p) => p.a === f || p.b === f) : d.pairs).filter((p) => p.score >= 2);
  const cross = state.cPairs || "all";
  // same generation = they share at least one; different = both classified and no generation in common
  if (showGen && cross !== "all") pairs = pairs.filter((p) => { const x = (p.A && p.A.gens) || [], y = (p.B && p.B.gens) || []; if (!x.length || !y.length) return false; const common = x.some((g) => y.includes(g)); return cross === "same" ? common : !common; });
  const more = state.cMore || {};
  const cut = (list, id, n = 10) => ({ shown: more[id] ? list : list.slice(0, n), btn: list.length > n ? `<button class="btn sm ghost" type="button" data-act="c-more" data-v="${id}">${more[id] ? "Mostrar menos" : `Mostrar todos (${list.length})`}</button>` : "" });
  if (f) {
    const u = d.units.find((x) => x.key === f);
    const fav = [...u.artists.entries()].sort((x, y) => y[1] - x[1])[0];
    html += `<div class="notice cx-focus"><b>${esc(u.name)}</b>${genShort(u.gens)} cantou ${plural(u.songs, "música", "músicas")} de ${plural(u.artists.size, "artista", "artistas")} em ${plural(u.eps.size, "episódio", "episódios")}${fav && fav[1] > 1 ? `. O mais cantado foi ${artistLink(d.names.get(fav[0]) || fav[0])} (${fav[1]}×)` : ""}.</div>`;
  } else if (!state.cGroup) {
    html += genStatsHtml(d) + `<dl class="g-summary">
      <div class="stat"><dt>Músicas repetidas por convidados diferentes</dt><dd>${d.songs.length}</dd></div>
      <div class="stat"><dt>Artista mais disputado</dt><dd class="dd-name">${d.artists[0] && d.artists[0].units.size > 1 ? artistLink(d.artists[0].name) + `<small> ${d.artists[0].units.size} convidados</small>` : "–"}</dd></div>
      <div class="stat"><dt>Gostos mais parecidos</dt><dd class="dd-name">${d.pairs[0] ? `${esc(d.pairs[0].A.name)} <small>e</small> ${esc(d.pairs[0].B.name)}` : "–"}</dd></div>
    </dl>`;
  }
  const maxU = artists.reduce((m, a) => Math.max(m, a.units.size), 1);
  const A = cut(artists, "artists");
  html += `<section class="panel"><div class="panel-head"><h2>Artistas que mais convidados escolheram</h2><span class="hint">quantos convidados diferentes cantaram cada artista</span></div>
    ${A.shown.length ? `<ol class="cx-list">${A.shown.map((a) => {
      const us = [...a.units.values()].sort((x, y) => y.n - x.n || byName(x.u.name, y.u.name));
      return `<li><div class="cx-row">${avatarHtml({ type: "artist", name: a.name, label: a.name })}<span class="cx-name">${artistLink(a.name)}</span><span class="cx-bar" aria-hidden="true"><i style="width:${(a.units.size / maxU) * 100}%"></i></span><b class="cx-n">${a.units.size}<small> conv.</small></b></div>
        <span class="chips">${us.slice(0, 10).map((x) => unitChip(x.u, null, x.n)).join("")}${us.length > 10 ? `<span class="u-chip more">+${us.length - 10}</span>` : ""}</span></li>`;
    }).join("")}</ol>${A.btn}` : `<p class="hint">Nenhum artista foi cantado por dois convidados diferentes com esses filtros.</p>`}</section>`;
  const S = cut(songs, "songs");
  html += `<section class="panel"><div class="panel-head"><h2>A mesma música, convidados diferentes</h2><span class="pill">${songs.length}</span></div>
    ${S.shown.length ? `<ul class="cx-songs">${S.shown.map((s) => `<li>${avatarHtml({ type: "song", name: s.title, artist: s.artist, label: s.title })}
      <div class="a-song"><b>${esc(s.title)} <span class="times">${s.units.size} convidados</span></b><small>${artistLink(s.artist)}</small>
      <span class="chips">${s.uses.map((x) => unitChip(x.u, x.ep)).join("")}</span></div></li>`).join("")}</ul>${S.btn}`
      : `<p class="hint">Nenhuma música foi cantada por dois convidados diferentes, em episódios diferentes, com esses filtros.</p>`}</section>`;
  const P = cut(pairs, "pairs");
  html += `<section class="panel"><div class="panel-head"><h2>Convidados com gosto parecido</h2>
      ${showGen ? `<div class="seg" role="group" aria-label="Gerações dos pares">${[["all", "Todos"], ["same", "Mesma geração"], ["cross", "Gerações diferentes"]].map(([v, l]) => `<button type="button" data-act="cx-pairs" data-v="${v}" aria-pressed="${cross === v}">${l}</button>`).join("")}</div>` : `<span class="hint">mesma música vale 2 pontos, mesmo artista vale 1</span>`}</div>
    <p class="hint">♪ marca a mesma música cantada em episódios diferentes. Mesmo artista com músicas diferentes aparece separado.</p>
    ${P.shown.length ? `<ul class="cx-pairs">${P.shown.map((p) => pairHtml(p, d, { showGen })).join("")}</ul>${P.btn}`
      : `<p class="hint">Nenhum par de convidados tem uma música ou dois artistas em comum com esses filtros.</p>`}</section>`;
  body.innerHTML = html;
}

// Guests and covers by generation (a guest of two generations counts in both).
function genStatsHtml(d) {
  const rows = new Map();
  for (const u of d.units) {
    const gens = u.gens && u.gens.length ? u.gens : [0];
    for (const g of gens) { const r = rows.get(g) || { g, guests: 0, covers: 0 }; r.guests++; r.covers += u.songs; rows.set(g, r); }
  }
  if (![...rows.keys()].some((g) => g)) return "";
  const list = [...rows.values()].sort((a, b) => (a.g || 99) - (b.g || 99)), max = Math.max(...list.map((r) => r.covers), 1);
  return `<section class="panel gen-stats"><div class="panel-head"><h2>Por geração</h2><span class="hint">convidados e músicas cantadas</span></div>
    <ul>${list.map((r) => `<li><span class="gs-l">${r.g ? R.genLabel(r.g) : "Sem geração"}</span><span class="cx-bar" aria-hidden="true"><i style="width:${(r.covers / max) * 100}%"></i></span><span class="gs-n">${plural(r.guests, "convidado", "convidados")} · ${plural(r.covers, "música", "músicas")}</span></li>`).join("")}</ul>
    <p class="hint">A geração vem do grupo do convidado. Solistas e grupos sem ano de estreia ficam em “Sem geração”.</p></section>`;
}

// Inside one group: what its members have in common (always member by member).
function groupSimilarityHtml(g) {
  if (!g) return "";
  const names = bestNames(), units = new Map(), records = [], songInfo = new Map();
  for (const ep of allEpisodes()) {
    const us = guestUnits(ep, "guest").filter((u) => (u.groups || []).some((x) => x.id === g.id) && u.members.length);
    if (!us.length) continue;
    for (const u of us) { const cur = units.get(u.key) || { ...u, eps: new Set(), n: 0 }; cur.eps.add(ep.id); units.set(u.key, cur); }
    for (const p of performances(ep)) {
      const mk = artistKey(p.main.artist), sk = songKey(p.song);
      songInfo.set(mk + "|" + sk, { title: p.song || "(sem título)", artist: names.get(mk) || p.main.artist });
      for (const u of us) {
        units.get(u.key).n++;
        records.push({ unit: u.key, ep: ep.id, artist: mk, song: sk || null });
        for (const ft of p.feats) records.push({ unit: u.key, ep: ep.id, artist: artistKey(ft.artist), song: null });
      }
    }
  }
  const sung = [...units.values()].sort((a, b) => byName(a.name, b.name));
  const missing = (g.members || []).filter((m) => !sung.some((u) => memberIndex(u.members[0] || "", [m]) === 0)).map((m) => m.name);
  const head = `<section class="panel g-sim"><div class="panel-head"><h2>Semelhanças entre os integrantes de ${esc(g.name)}</h2>${genBadge(g)}</div>`;
  if (sung.length < 2) {
    return head + `<p class="hint">${sung.length ? `Só ${esc(sung[0].name)} tem covers registrados` : "Nenhum integrante tem covers registrados"} até agora, então ainda não há o que comparar.${missing.length ? ` Sem covers: ${missing.map(esc).join(", ")}.` : ""}</p></section>`;
  }
  const pairs = R.unitPairs(records);
  const key = (a, b) => [a, b].sort().join("||");
  const byPair = new Map(pairs.map((p) => [key(p.a, p.b), p]));
  const d = { names, songInfo };
  // recurring artists inside the group
  const per = new Map();
  for (const r of records) { if (!per.has(r.artist)) per.set(r.artist, new Set()); per.get(r.artist).add(r.unit); }
  const recurring = [...per.entries()].filter(([, s]) => s.size >= 2).sort((x, y) => y[1].size - x[1].size).slice(0, 12);
  let html = head + `<p class="hint">${plural(sung.length, "integrante com covers", "integrantes com covers")}${missing.length ? ` · sem covers registrados: ${missing.map(esc).join(", ")}` : ""}. Cada célula mostra quantas músicas (♪) e artistas os dois têm em comum, em episódios diferentes.</p>`;
  if (sung.length <= 16) {
    const max = pairs.reduce((m, p) => Math.max(m, p.score), 1);
    const short = (u) => esc(u.members[0] || u.name);
    html += `<div class="table-scroll"><table class="aff"><thead><tr><th></th>${sung.map((u) => `<th scope="col"><span>${short(u)}</span></th>`).join("")}</tr></thead><tbody>
      ${sung.map((a) => `<tr><th scope="row">${short(a)}</th>${sung.map((b) => {
        if (a.key === b.key) return `<td class="self" aria-label="mesmo integrante"></td>`;
        const p = byPair.get(key(a.key, b.key));
        if (!p || (!p.sameSong.length && !p.artistOnly.length)) return `<td class="zero" title="${short(a)} e ${short(b)}: nada em comum${p && p.together.length ? " (cantaram juntos)" : ""}">${p && p.together.length ? "⋯" : ""}</td>`;
        const tip = `${short(a)} e ${short(b)}: ${p.sameSong.length} mesma(s) música(s), ${p.artistOnly.length} artista(s) em comum`;
        return `<td style="--k:${(p.score / max).toFixed(2)}" title="${tip}"><span>${p.sameSong.length ? `♪${p.sameSong.length}` : ""}${p.sameSong.length && p.artistOnly.length ? " " : ""}${p.artistOnly.length ? p.artistOnly.length : ""}</span></td>`;
      }).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="hint aff-legend">♪2 = duas músicas iguais · 3 = três artistas em comum · ⋯ = só cantaram juntos no mesmo episódio</p>`;
  }
  const P = pairs.filter((p) => p.sameSong.length || p.artistOnly.length || p.together.length);
  const ud = { ...d, names }; for (const p of P) { p.A = units.get(p.a); p.B = units.get(p.b); }
  html += P.length ? `<h3 class="g-sim-h">Pares com mais afinidade</h3><ul class="cx-pairs">${P.slice(0, state.cMore && state.cMore.gpairs ? 99 : 6).map((p) => pairHtml(p, ud)).join("")}</ul>${P.length > 6 ? `<button class="btn sm ghost" type="button" data-act="c-more" data-v="gpairs">${state.cMore && state.cMore.gpairs ? "Mostrar menos" : `Mostrar todos (${P.length})`}</button>` : ""}`
    : `<p class="hint">Os integrantes ainda não cantaram nenhum artista em comum.</p>`;
  if (recurring.length) html += `<h3 class="g-sim-h">Artistas recorrentes no grupo</h3><ul class="g-rec">${recurring.map(([ak, set]) => `<li>${miniArtist(names.get(ak) || ak)}<span class="chips">${[...set].map((k) => `<span class="u-chip">${esc((units.get(k).members[0]) || units.get(k).name)}</span>`).join("")}</span></li>`).join("")}</ul>`;
  return html + `</section>`;
}

// Generations: typed by the user, never guessed.
function genReviewHtml(groups) {
  const edit = state.canEdit;
  const rows = groups.map((g) => ({ g, x: gGen(g) }));
  const nAuto = rows.filter((r) => r.x.source === "auto").length, nMan = rows.filter((r) => r.x.source === "manual").length, nNone = rows.filter((r) => !r.x.gen).length;
  const noYear = groups.filter((g) => !R.cleanYear(g.debut));
  const ranges = R.config.generations.map((r) => `${r.gen}ª ${r.from}–${r.to || "hoje"}`).join(" · ");
  const prop = state.genProps;
  return `<details class="panel gen-ed"${state.genOpen ? " open" : ""}><summary><b>Gerações dos grupos</b> <span class="hint">${nAuto} calculadas · ${nMan} definidas à mão · ${nNone} sem classificação</span></summary>
    <p class="hint">A geração é calculada pelo <b>ano de estreia</b> de cada grupo: ${ranges}. Uma correção à mão nunca é trocada pelo cálculo e fica com a justificativa. Integrantes herdam a geração do grupo; quem está em mais de um grupo (mesmo id no Wikidata) fica com todas. Solistas ficam sem geração. O episódio do programa nunca é usado.</p>
    ${edit && noYear.length ? `<div class="gen-fetch"><button class="btn sm" type="button" data-act="gen-fetch"${state.genFetching ? " disabled" : ""}>${state.genFetching ? esc(state.genFetching) : `Buscar anos de estreia no Wikidata (${noYear.length} sem ano)`}</button><span class="hint">Nada é salvo antes de você aceitar.</span></div>` : ""}
    ${prop && (prop.found.length || prop.missing.length) ? `<div class="gen-props">${prop.found.length ? `<div class="panel-head"><b>Anos encontrados para revisar</b><button class="btn sm primary" type="button" data-act="gen-accept-all">Aceitar todos (${prop.found.length})</button></div>
      <ul>${prop.found.map((p, i) => `<li><span><b>${esc(p.name)}</b> → ${p.year} <span class="hint">(${R.genLabel(R.genFromYear(p.year))}) · <a href="https://www.wikidata.org/wiki/${esc(p.qid)}" target="_blank" rel="noopener">${esc(p.label)}</a>${p.desc ? ", " + esc(p.desc) : ""} · ${p.prop === "P571" ? "data de fundação" : "início das atividades"}</span></span>
        <span class="dup-acts"><button class="btn sm" type="button" data-act="gen-accept" data-i="${i}">Aceitar</button><button class="btn sm ghost" type="button" data-act="gen-skip" data-i="${i}">Ignorar</button></span></li>`).join("")}</ul>` : ""}
      ${prop.missing.length ? `<p class="hint">Sem ano no Wikidata: ${prop.missing.map(esc).join(", ")}. Preencha à mão na tabela.</p>` : ""}</div>` : ""}
    <div class="table-scroll"><table class="gen-table"><thead><tr><th>Grupo</th><th>Estreia</th><th>Origem do ano</th><th>Geração</th><th>Correção à mão</th></tr></thead><tbody>
    ${rows.map(({ g, x }) => `<tr><th scope="row">${esc(g.name)}</th>
      <td>${edit ? `<input type="number" min="1950" max="2100" inputmode="numeric" data-debut-group="${esc(g.id)}" value="${esc(g.debut || "")}" placeholder="—" aria-label="Ano de estreia de ${esc(g.name)}">` : esc(g.debut || "—")}</td>
      <td class="hint">${g.debut ? genSourceText(g) || "—" : "—"}</td>
      <td>${x.gen ? `${genBadge(g)} <span class="hint">${x.source === "manual" ? "à mão" + (x.auto && x.auto !== x.gen ? ` (calculada: ${x.auto}ª)` : "") : "calculada"}</span>` : `<span class="hint">não classificada</span>`}</td>
      <td>${edit ? `<select data-genman-group="${esc(g.id)}" aria-label="Correção da geração de ${esc(g.name)}"><option value="">—</option>${Array.from({ length: R.GEN_MAX }, (_, i) => i + 1).map((n) => `<option value="${n}"${R.cleanGen(g.genManual || g.gen) === n ? " selected" : ""}>${n}ª</option>`).join("")}</select>${x.source === "manual" ? `<input type="text" class="gen-why" maxlength="200" data-genreason-group="${esc(g.id)}" value="${esc(x.reason)}" placeholder="Justificativa" aria-label="Justificativa da correção de ${esc(g.name)}">` : ""}` : x.source === "manual" ? `<span class="hint">${esc(x.reason || "sem justificativa")}</span>` : ""}</td></tr>`).join("")}
    </tbody></table></div></details>`;
}
// Look up the debut years of the groups that have none. Results wait for review.
async function fetchDebutYears() {
  const todo = [...state.groups.values()].filter((g) => !R.cleanYear(g.debut));
  const found = [], missing = [];
  state.genOpen = true;
  for (let i = 0; i < todo.length; i++) {
    const g = todo[i];
    state.genFetching = `Buscando ${i + 1} de ${todo.length}…`; renderConnections();
    let hit = null;
    for (const n of [g.name, ...(g.aliases || [])].slice(0, 3)) {
      try { const c = (await wdFindGroups(n)).filter((x) => x.debut); hit = c.find((x) => x.korean) || null; } catch (e) { hit = null; }
      if (hit) break;
    }
    if (hit) found.push({ id: g.id, name: g.name, year: hit.debut.year, prop: hit.debut.prop, qid: hit.id, label: hit.label, desc: hit.description });
    else missing.push(g.name);
  }
  state.genFetching = ""; state.genProps = { found, missing }; renderConnections();
}
async function acceptDebut(p) {
  const g = state.groups.get(p.id); if (!g) return;
  await saveGroup(g.id, { ...g, debut: p.year, debutSource: `wikidata:${p.qid}:${p.prop}` });
}

// ---------------------------------------------------------------- graph (d3, loaded only when opened)
let d3Loading = null;
function loadD3() {
  if (window.d3 && window.d3.forceSimulation) return Promise.resolve(window.d3);
  if (!d3Loading) d3Loading = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js";
    s.onload = () => res(window.d3); s.onerror = () => { d3Loading = null; rej(new Error("d3")); };
    document.head.appendChild(s);
  });
  return d3Loading;
}
