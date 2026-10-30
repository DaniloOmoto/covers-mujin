// ======================================================================
// Guest page and data review panel.
// ======================================================================

// (the "Assistindo agora" mode was removed; clear a draft it may have left in this browser)
try { localStorage.removeItem("mujin_watch"); } catch (e) {}

// ---------------------------------------------------------------- new episode: next number, artists to tap, draft, "today"
// the next episode to watch, from the marathon guide (recaps marked there are skipped)
function nextToWatch() {
  const have = new Set(allEpisodes().map((e) => R.epNumber(e)).filter((n) => n != null));
  const skip = (state.mara && state.mara.skip) || new Map();
  const max = Math.max(0, ...have);
  let n = 1;
  while ((have.has(n) || skip.has(n)) && n < 100000) n++;
  return n;
}
const todayISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
// A new episode being typed is kept in this browser until it is saved or cancelled, so a reload loses nothing.
const DRAFT_KEY = "mujin_form_draft";
function loadFormDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); return d && Array.isArray(d.covers) && d.covers.some((c) => c.artist || c.song) ? d : null; } catch (e) { return null; } }
function clearFormDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }
let draftT = 0;
function saveFormDraft() {
  clearTimeout(draftT);
  draftT = setTimeout(() => {
    const ed = state.editing; if (!ed || ed.origId || !$("#ep-form")) return;
    readForm();
    const covers = ed.covers.filter((c) => c.artist.trim() || (!c.feat && String(c.song || "").trim())).map(({ orphan, ...c }) => c);
    if (!covers.length && !ed.guest.trim()) { clearFormDraft(); return; }
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ num: ed.num, guest: ed.guest, liveDate: ed.liveDate, videoDate: ed.videoDate, covers: covers.length ? [...covers, blankRow()] : [blankRow()] })); } catch (e) {}
  }, 400);
}
document.addEventListener("input", (ev) => { if (ev.target.closest && ev.target.closest("#ep-form")) saveFormDraft(); });
document.addEventListener("change", (ev) => { if (ev.target.closest && ev.target.closest("#ep-form")) saveFormDraft(); });
// artists to tap: what this guest's group already sang, then the most sung overall
function formChips(guest) {
  const out = [], seen = new Set();
  const add = (name) => { const k = artistKey(name); if (!k || seen.has(k)) return; seen.add(k); out.push(name); };
  const all = [...state.groups.values()];
  const groups = guest ? parseGuest(guest, all).map((p) => p.group).filter(Boolean) : [];
  if (groups.length) {
    const ids = new Set(groups.map((g) => g.id)), cnt = new Map(), names = bestNames();
    for (const ep of allEpisodes()) {
      if (!parseGuest(ep.guest, all).some((p) => p.group && ids.has(p.group.id))) continue;
      for (const p of performances(ep)) { const k = artistKey(p.main.artist); cnt.set(k, (cnt.get(k) || 0) + 1); }
    }
    [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([k]) => add(names.get(k) || k));
  }
  aggregateArtists().sort((a, b) => b.main + b.feat - (a.main + a.feat)).slice(0, 14).forEach((a) => add(a.name));
  return { list: out.slice(0, 14), from: [...new Set(groups.map((g) => g.name))].join(", ") };
}
const formChipsHtml = () => true; // marks that this page has the chips (the artifact version does not)
function renderFormChips() {
  const box = $("#f-chips"); if (!box) return;
  const g = $("#f-guest"), ch = formChips(g ? g.value.trim() : "");
  box.innerHTML = `<span class="hint">${ch.from ? `Já cantados por ${esc(ch.from)} e os mais cantados` : "Artistas mais cantados"} · toque para preencher:</span>
    ${ch.list.map((n) => `<button class="u-chip f-chip" type="button" data-act="f-chip" data-v="${esc(n)}">${esc(n)}</button>`).join("")}`;
}
let chipsT = 0, lastRow = null;
document.addEventListener("input", (ev) => { if (ev.target.id === "f-guest") { clearTimeout(chipsT); chipsT = setTimeout(renderFormChips, 300); } });
document.addEventListener("focusin", (ev) => { const r = ev.target.closest && ev.target.closest("#cover-rows .cover-row:not(.feat)"); if (r) lastRow = r; });
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="f-chip"], [data-act="f-today"], [data-act="f-draft-discard"]'); if (!b) return;
  if (b.dataset.act === "f-today") { const f = $("#f-live"); f.value = todayISO(); f.dispatchEvent(new Event("change", { bubbles: true })); return; }
  if (b.dataset.act === "f-draft-discard") { clearFormDraft(); closeForm(); openForm(null); return; }
  // the row being typed if its artist is empty, else the first empty one, else a new one
  const rows = [...document.querySelectorAll("#cover-rows .cover-row:not(.feat)")];
  const empty = (r) => !$(".c-artist", r).value.trim();
  let row = lastRow && document.body.contains(lastRow) && empty(lastRow) ? lastRow : rows.find(empty);
  if (!row) { const add = $('#ep-form [data-act="add-row"]'); if (add) add.click(); const all = document.querySelectorAll("#cover-rows .cover-row:not(.feat)"); row = all[all.length - 1]; }
  if (!row) return;
  const a = $(".c-artist", row); a.value = b.dataset.v;
  const known = aggregateArtists().find((x) => x.key === artistKey(b.dataset.v)); if (known) $(".c-intl", row).checked = !!known.intl;
  a.dispatchEvent(new Event("input", { bubbles: true }));
  const s = $(".c-song", row); if (s) s.focus();
});

// ---------------------------------------------------------------- guest page (#convidado/<key>)
function guestData(key) {
  const eps = [], units = new Map();
  for (const ep of allEpisodes()) for (const u of guestUnits(ep, "guest")) if (u.key === key) { eps.push(ep); units.set(u.key, u); }
  if (!eps.length) return null;
  const u = units.get(key), names = bestNames(), artists = new Map(), songs = [];
  for (const ep of eps) for (const p of performances(ep)) {
    const k = artistKey(p.main.artist); artists.set(k, (artists.get(k) || 0) + 1);
    songs.push({ ep, song: p.song, artist: p.main.artist, feats: p.feats.map((f) => f.artist), intl: !!p.main.intl });
    for (const f of p.feats) { const fk = artistKey(f.artist); artists.set(fk, (artists.get(fk) || 0) + 1); }
  }
  return { u, eps: R.sortEpisodes(eps, "num-asc"), names, artists, songs };
}
function guestSimilar(key) {
  // reuse the explorer's data: guests who sang the same songs / artists (in other episodes)
  const d = xData(); const pairs = R.unitPairs(d.records).filter((p) => (p.a === key || p.b === key) && p.score > 0);
  return pairs.map((p) => ({ other: p.a === key ? p.b : p.a, p })).sort((x, y) => y.p.score - x.p.score || y.p.affinity - x.p.affinity).slice(0, 8).map((x) => ({ ...x, u: d.units.get(x.other), d }));
}
function guestCommunity(key) {
  // the guests map (Conexões > Grafo > Mapa de comunidades > convidados), with every guest
  const d = xData();
  const g = R.coGraph(d.records, "unit");
  const node = g.unitOf.get(key) || key;
  const ids = [...g.nodes.keys()].sort((a, b) => g.nodes.get(b) - g.nodes.get(a));
  const comm = R.communities(ids, g.edges);
  const c = comm.get(node); if (c == null) return null;
  const members = ids.filter((id) => comm.get(id) === c);
  if (members.length < 2) return null;
  const label = (id) => (g.members.get(id) || [id]).map((x) => (d.units.get(x) || {}).name || x).join(" & ");
  const cnt = new Map(); const set = new Set(members);
  for (const r of d.records) if (set.has(g.unitOf.get(r.unit) || r.unit)) cnt.set(r.artist, (cnt.get(r.artist) || 0) + 1);
  const topArtists = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => d.names.get(k) || k);
  return { size: members.length, name: members.filter((m) => m !== node).slice(0, 3).map(label), topArtists, rank: c + 1 };
}
function renderGuest() {
  const body = $("#gp-body"); if (!body) return;
  if (!state.loaded) { body.innerHTML = loadingHtml(); return; }
  const key = state.guestKey || "", d = guestData(key);
  if (!d) { $("#crumb").textContent = "Convidado"; body.innerHTML = `<div class="empty"><h3>Convidado não encontrado</h3><p>Ele não aparece em nenhum episódio com esses dados.</p><a class="btn" href="#episodios">Ver os episódios</a></div>`; return; }
  const { u } = d;
  $("#crumb").textContent = u.name; document.title = u.name + " · Central do Tohr";
  const fav = [...d.artists.entries()].sort((a, b) => b[1] - a[1]);
  const intl = d.songs.filter((s) => s.intl).length;
  const sim = guestSimilar(key), com = guestCommunity(key);
  let html = `<div class="a-hero">${avatarHtml({ type: "guest", name: u.name, label: u.name })}
      <div class="a-title"><h1>${esc(u.name)}</h1><p>${(u.groups || []).map((g) => `<span class="u-chip">${esc(g.name)}</span>${genBadge(g)}`).join(" ")} <span class="hint">${plural(d.eps.length, "episódio", "episódios")}</span></p></div>
      <button class="btn sm a-card-btn" type="button" data-act="gp-explore" data-v="${esc(key)}">Abrir no Explorador</button></div>
    <dl class="a-stats">
      <div class="stat"><dt>Músicas cantadas</dt><dd>${d.songs.length}</dd></div>
      <div class="stat"><dt>Artistas diferentes</dt><dd>${d.artists.size}</dd></div>
      <div class="stat"><dt>Internacionais</dt><dd>${d.songs.length ? Math.round((intl / d.songs.length) * 100) + "%" : "–"}</dd></div>
      <div class="stat"><dt>Artista favorito</dt><dd class="small">${fav[0] && fav[0][1] > 1 ? `${esc(d.names.get(fav[0][0]) || fav[0][0])}<small> ${fav[0][1]}×</small>` : "<small>nenhum repetido</small>"}</dd></div>
    </dl>
    <div class="a-cols"><section class="panel"><div class="panel-head"><h2>O que cantou</h2><span class="pill">${d.songs.length}</span></div>
      ${d.eps.map((ep) => `<h3 class="gp-ep"><a href="#episodio/${esc(encodeURIComponent(ep.id))}">${esc(epLabel(ep))}</a> <span class="hint">${ep.guest !== u.name ? esc(ep.guest) + " · " : ""}${fmtDate(ep.videoDate || ep.liveDate)}</span></h3>
        <ul class="a-songs">${d.songs.filter((s) => s.ep === ep).map((s) => `<li>${avatarHtml({ type: "song", name: s.song, artist: s.artist, label: s.song })}<div class="a-song"><b>${esc(s.song || "(sem título)")}</b><small>${artistLink(s.artist)}${s.feats.length ? ` feat. ${s.feats.map(artistLink).join(", ")}` : ""}</small></div></li>`).join("")}</ul>`).join("")}
    </section>
    <section class="panel"><div class="panel-head"><h2>Com quem se parece</h2></div>
      ${sim.length ? `<ul class="gp-sim">${sim.map((x) => `<li><a href="#convidado/${esc(encodeURIComponent(x.other))}"><b>${esc((x.u || {}).name || x.other)}</b></a>
          <span class="hint">${x.p.sameSong.length ? `♪ ${x.p.sameSong.map((k) => esc((x.d.songInfo.get(k) || {}).title || "")).join(", ")}` : ""}${x.p.sameSong.length && x.p.artistOnly.length ? " · " : ""}${x.p.artistOnly.map((k) => esc(x.d.names.get(k) || k)).join(", ")}</span></li>`).join("")}</ul>
        <p class="hint">♪ = a mesma música, em outro episódio. Os outros nomes são artistas que os dois cantaram, com músicas diferentes.</p>` : `<p class="hint">Ainda ninguém cantou as mesmas músicas ou artistas que ${esc(u.name)} em outro episódio.</p>`}
      <h2 class="gp-h2">Comunidade no mapa</h2>
      ${com ? `<p>Está na ${com.rank}ª maior comunidade do mapa de convidados, com ${plural(com.size - 1, "outro convidado", "outros convidados")}${com.name.length ? `, como ${esc(com.name.join(", "))}` : ""}.</p>
        ${com.topArtists.length ? `<p class="hint">Essa comunidade canta muito ${esc(com.topArtists.join(", "))}.</p>` : ""}
        <p><button class="btn sm" type="button" data-act="gp-map">Ver no mapa de convidados →</button></p>` : `<p class="hint">Fora das comunidades maiores do mapa: o que cantou ainda tem pouco em comum com os outros convidados.</p>`}
      ${fav.length ? `<h2 class="gp-h2">Artistas que cantou</h2><p class="gp-arts">${fav.slice(0, 20).map(([k, n]) => `${artistLink(d.names.get(k) || k)}${n > 1 ? ` <span class="hint">${n}×</span>` : ""}`).join(" · ")}</p>` : ""}
    </section></div>`;
  body.innerHTML = html;
}
const guestHref = (key) => "#convidado/" + encodeURIComponent(key);
document.addEventListener("click", (ev) => {
  const x = ev.target.closest && ev.target.closest('[data-act="gp-explore"]');
  if (x) { state.xUnit = x.dataset.v; state.xSel = ""; state.xFind = null; state.cView = "explore"; switchView("conexoes"); window.scrollTo && window.scrollTo(0, 0); return; }
  const b = ev.target.closest && ev.target.closest('[data-act="gp-map"]'); if (!b) return;
  const o = graphOpts(); o.mode = "map"; o.mapSide = "unit"; o.mapTop = 0; state.graphSel = null; state.cView = "graph";
  switchView("conexoes");
  setTimeout(() => { const c = $("#graph-canvas"); const g = guestData(state.guestKey); if (c && c.graph && g) c.graph.find(g.u.name); }, 1600);
});

// ---------------------------------------------------------------- data review panel (Planilha)
function reviewItems() {
  const eps = allEpisodes(), out = [];
  const link = (ep) => `<a href="#episodio/${esc(encodeURIComponent(ep.id))}">${esc(epLabel(ep))}${ep.guest ? " · " + esc(ep.guest) : ""}</a>`;
  const add = (id, title, hint, list, more) => out.push({ id, title, hint, list, more });
  add("no-video", "Episódios sem data do vídeo", "A data do vídeo ordena a linha do tempo e o filtro por ano.", eps.filter((e) => !R.validDate(e.videoDate)).map(link));
  add("no-live", "Episódios sem data da live", "A data da live decide o “+/−” do ranking e o card da live.", eps.filter((e) => !R.validDate(e.liveDate)).map(link));
  add("no-num", "Episódios sem número", "Sem número, ficam no fim da ordem e fora do Guia de maratona.", eps.filter((e) => R.epNumber(e) == null).map(link));
  const byNum = new Map(); for (const e of eps) { const n = R.epNumber(e); if (n != null) byNum.set(n, [...(byNum.get(n) || []), e]); }
  add("dup-num", "Números repetidos", "Dois cadastros com o mesmo número de episódio.", [...byNum.values()].filter((l) => l.length > 1).map((l) => l.map(link).join(" e ")));
  add("no-guest", "Episódios sem convidado", "", eps.filter((e) => !String(e.guest || "").trim()).map(link));
  add("empty", "Episódios sem músicas", "", eps.filter((e) => !performances(e).length).map(link));
  add("no-title", "Músicas sem título", "", eps.flatMap((e) => performances(e).filter((p) => !String(p.song || "").trim()).map((p) => `${link(e)} · ${artistLink(p.main.artist)}`)));
  // same artist, a Korean title and a Latin one that is the translation shown in parentheses (눈의 꽃 (Snow Flower) / Snow Flower)
  const HANGUL = /[가-힯]/;
  const byArtist = new Map();
  for (const e of eps) for (const p of performances(e)) { const k = artistKey(p.main.artist), s = String(p.song || "").trim(); if (!s) continue; if (!byArtist.has(k)) byArtist.set(k, { name: p.main.artist, titles: new Map() }); const t = byArtist.get(k).titles; t.set(songKey(s), s); }
  const trans = [];
  for (const { name, titles } of byArtist.values()) {
    const list = [...titles.values()];
    for (const a of list) for (const b of list) {
      if (a >= b) continue;
      const inner = (s) => { const m = s.match(/\(([^)]+)\)/); return m ? songKey(m[1]) : ""; };
      const outer = (s) => songKey(s.replace(/\([^)]*\)/g, ""));
      const hit = (HANGUL.test(a) || HANGUL.test(b)) && ((inner(a) && (inner(a) === songKey(b) || inner(a) === outer(b))) || (inner(b) && (inner(b) === songKey(a) || inner(b) === outer(a))) || (outer(a) && outer(a) === outer(b)));
      if (hit && songKey(a) !== songKey(b)) trans.push(`${artistLink(name)}: “${esc(a)}” e “${esc(b)}” <a class="hint" href="${esc(artistHref(name))}">juntar na página do artista</a>`);
    }
  }
  add("trans", "Títulos que podem ser a mesma música", "Coreano de um lado e tradução do outro. Duas traduções diferentes (como “Adult” e “Grown Ups”) não dá para achar sozinho: use “Juntar duas músicas” na página do artista.", trans);
  if (typeof dupCandidates === "function") add("dup-art", "Nomes de artista parecidos", "", dupCandidates().map((p) => `${artistLink(p.x.name)} e ${artistLink(p.y.name)}`), `<a href="#planilha" data-act="go-dups">Revisar e juntar</a>`);
  if (typeof titlePairs === "function") add("dup-title", "Títulos parecidos do mesmo artista", "", titlePairs().map((p) => `${artistLink(p.a.artist)}: “${esc(p.a.title)}” e “${esc(p.b.title)}”`), `<a href="#planilha" data-act="go-dups">Revisar e juntar</a>`);
  const groups = [...state.groups.values()];
  add("no-debut", "Grupos sem ano de estreia", "Sem o ano, o grupo e seus integrantes ficam sem geração.", groups.filter((g) => !gGen(g).year && !(g.genManual || g.gen)).map((g) => esc(g.name)), `<a href="#grupos">Abrir Grupos</a>`);
  add("incomplete", "Grupos com lista de integrantes incompleta", "", groups.filter((g) => !g.complete).map((g) => esc(g.name)), `<a href="#grupos">Abrir Grupos</a>`);
  if (typeof groupStats === "function") {
    // guests that matched no group: the first word (or two: "The Boyz", "Red Velvet") shared by different
    // guests is probably a group. Korean surnames and articles alone are not.
    const SKIP = new Set("kim lee park choi jung jeong kang cho jo yoon yun jang lim im han oh seo shin kwon hwang ahn an song yoo yu hong jeon ko go moon yang son bae baek heo nam sim noh ha kwak sung cha joo woo min ryu na jin ji um byun chae won bang gong hyun the a dj mc".split(" "));
    const known = new Set(groups.flatMap((g) => [g.name, ...(g.aliases || [])]).map(gsq));
    const by1 = new Map();
    for (const e of groupStats().unmatched) for (const part of guestParts(e.guest)) {
      const w = part.split(/\s+/); if (w.length < 2) continue;
      if (!by1.has(w[0])) by1.set(w[0], new Map()); const m = by1.get(w[0]); if (!m.has(part)) m.set(part, new Set()); m.get(part).add(e.id);
    }
    const cands = [];
    for (const [w0, parts] of by1) {
      if (parts.size < 2) continue;
      // the words every one of these guests starts with, leaving at least the member's name out
      const list = [...parts.keys()], ws = list.map((p) => p.split(/\s+/));
      let n = 1; const maxN = Math.min(...ws.map((x) => x.length)) - 1;
      while (n < maxN && ws.every((x) => gsq(x[n]) === gsq(ws[0][n]))) n++;
      const name = ws[0].slice(0, n).join(" ");
      if ((name === w0 && SKIP.has(w0.toLowerCase())) || known.has(gsq(name))) continue;
      const eps = new Set([...parts.values()].flatMap((x) => [...x]));
      cands.push([name, eps.size, list.slice(0, 3)]);
    }
    add("no-group", "Possíveis grupos ainda não cadastrados", "Nomes que começam vários convidados sem grupo cadastrado. Cadastrar o grupo liga os integrantes e dá geração a eles.", cands.sort((a, b) => b[1] - a[1]).map(([n, c, ex]) => `<b>${esc(n)}</b> <span class="hint">${plural(c, "episódio", "episódios")} · ${esc(ex.join(", "))}</span>`), `<a href="#grupos">Abrir Grupos</a>`);
  }
  return out;
}
function reviewHtml() {
  const items = reviewItems(), open = state.reviewOpen || {};
  const total = items.reduce((s, x) => s + x.list.length, 0);
  return `<div class="panel-head"><h2>Revisão dos dados</h2>${total ? `<span class="pill">${total}</span>` : ""}</div>
    <p class="hint">Tudo o que pode estar faltando ou duplicado, num lugar só. Clique num item para ver a lista.</p>
    <ul class="rv-list">${items.map((x) => `<li class="${x.list.length ? "" : "ok"}">
      <button type="button" class="rv-head" data-act="rv-toggle" data-v="${x.id}" aria-expanded="${!!open[x.id] && !!x.list.length}"${x.list.length ? "" : " disabled"}>
        <span class="rv-n">${x.list.length || "✓"}</span><span class="rv-t"><b>${esc(x.title)}</b>${x.hint ? `<small>${esc(x.hint)}</small>` : ""}</span></button>
      ${open[x.id] && x.list.length ? `<div class="rv-body"><ul>${x.list.slice(0, 60).map((l) => `<li>${l}</li>`).join("")}</ul>${x.list.length > 60 ? `<p class="hint">e mais ${x.list.length - 60}</p>` : ""}${x.more ? `<p>${x.more}</p>` : ""}</div>` : ""}
    </li>`).join("")}</ul>`;
}
function renderReview() {
  const box = $("#review-panel"); if (!box) return;
  box.hidden = !state.loaded;
  if (state.loaded) box.innerHTML = reviewHtml();
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="rv-toggle"]'); if (!b) return;
  state.reviewOpen = state.reviewOpen || {}; state.reviewOpen[b.dataset.v] = !state.reviewOpen[b.dataset.v]; renderReview();
});
