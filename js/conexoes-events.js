// ---------------------------------------------------------------- events
document.addEventListener("click", async (ev) => {
  const z = ev.target.closest && ev.target.closest("[data-zoom]");
  if (z) { const c = $("#graph-canvas"); if (c && c.graph) ({ in: c.graph.zoomIn, out: c.graph.zoomOut, fit: c.graph.fit })[z.dataset.zoom](); return; }
  const gp = ev.target.closest && ev.target.closest('[data-gact="photo"]');
  if (gp) { openFormPicker(gp.closest(".g-form")); return; }
  const pp = ev.target.closest && ev.target.closest('[data-gact="photo-pick"]');
  if (pp) { chooseFormPic(pp); return; }
  const b = ev.target.closest && ev.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act;
  const redraw = () => { renderConnections(); hydrateArt(); };
  if (act === "gen-fetch") { fetchDebutYears(); }
  else if (act === "gen-accept" || act === "gen-skip") {
    const p = state.genProps && state.genProps.found[Number(b.dataset.i)]; if (!p) return;
    if (act === "gen-accept") { try { await acceptDebut(p); toast(`${p.name}: estreia ${p.year}, ${R.genLabel(R.genFromYear(p.year))}.`); } catch (e) { toast(errMsg(e)); return; } }
    state.genProps.found.splice(Number(b.dataset.i), 1); redraw();
  }
  else if (act === "gen-accept-all") {
    const list = (state.genProps && state.genProps.found) || []; b.disabled = true;
    let n = 0; for (const p of [...list]) { try { await acceptDebut(p); n++; list.splice(list.indexOf(p), 1); } catch (e) { toast(errMsg(e)); break; } }
    toast(`${plural(n, "ano de estreia salvo", "anos de estreia salvos")}.`); redraw();
  }
  else if (act === "cx-view") { state.cView = b.dataset.v; lsSet("mujin_cxview", state.cView); redraw(); }
  else if (act === "cx-clear") { state.cGroup = ""; state.cGen = ""; state.cUnit = ""; state.cMore = {}; state.graphSel = null; redraw(); }
  else if (act === "cx-pairs") { state.cPairs = b.dataset.v; redraw(); }
  else if (act === "cx-focus") { state.cUnit = b.dataset.v; state.cView = "list"; state.cMore = {}; redraw(); }
  else if (act === "c-more") { state.cMore = { ...(state.cMore || {}), [b.dataset.v]: !(state.cMore || {})[b.dataset.v] }; redraw(); }
  else if (act === "sd-use" || act === "sd-keep") {
    const x = sdIssues[Number(b.dataset.i)]; if (!x) return;
    if (act === "sd-use") { $(".c-song", x.row).value = x.hit.title; }
    else { const ed = state.editing; if (ed) (ed.songOk || (ed.songOk = new Set())).add(x.key); }
    sdIssues.splice(Number(b.dataset.i), 1); showSongDupIssues();
    if (!sdIssues.length) { const e = $("#f-err"); if (e) e.textContent = ""; }
  }
  else if (act === "title-merge") {
    state.dupBusy = true; renderDups();
    try { const n = await mergeTitles(b.dataset.keep, b.dataset.keys.split("\n")); toast(`Título “${b.dataset.keep}” usado em ${plural(n, "episódio", "episódios")}.`); }
    catch (e) { toast(errMsg(e)); }
    state.dupBusy = false; titleMemo = null; renderDups();
  }
  else if (act === "title-ignore") { const [x, y] = b.dataset.keys.split("\n"); const s = dupIgnored(); s.add("s:" + pairKey(x, y)); setDupIgnored(s); titleMemo = null; render(); }
});
document.addEventListener("change", async (ev) => {
  const t = ev.target, redraw = () => { renderConnections(); hydrateArt(); };
  if (t.id === "c-unit") { state.cUnit = t.value; state.cMore = {}; state.graphSel = null; redraw(); }
  else if (t.id === "c-group") { state.cGroup = t.value; state.cUnit = ""; state.cMore = {}; state.graphSel = null; redraw(); }
  else if (t.id === "c-gen") { state.cGen = t.value; state.cUnit = ""; state.cMore = {}; state.graphSel = null; redraw(); }
  else if (t.id === "tl-sort") { state.tlSort = t.value; lsSet("mujin_tlsort", t.value); renderArtist(); hydrateArt(); }
  else if (t.id === "song-sim") { R.config.songSimilarity = Number(t.value); lsSet("mujin_song_sim", t.value); titleMemo = null; renderDups(); }
  // generation review table: debut year, manual correction and its reason
  else if (t.dataset && (t.dataset.debutGroup || t.dataset.genmanGroup || t.dataset.genreasonGroup)) {
    const id = t.dataset.debutGroup || t.dataset.genmanGroup || t.dataset.genreasonGroup, g = state.groups.get(id); if (!g) return;
    const { gen: _legacy, genManual: _m, genReason: _r, debut: _d, debutSource: _s, ...rest } = g;
    const cur = gGen(g);
    let next = { ...rest };
    let debut = R.cleanYear(g.debut), src = g.debutSource || "", man = R.cleanGen(g.genManual || g.gen), why = cur.source === "manual" ? cur.reason : "";
    if (t.dataset.debutGroup) {
      if (t.value && !R.cleanYear(t.value)) { toast("O ano de estreia precisa estar entre 1950 e 2100."); t.value = g.debut || ""; return; }
      debut = R.cleanYear(t.value); src = debut ? "manual" : "";
    } else if (t.dataset.genmanGroup) { man = R.cleanGen(t.value); if (!man) why = ""; }
    else why = t.value.trim();
    if (debut) next = { ...next, debut, debutSource: src || "manual" };
    if (man) next = { ...next, genManual: man, genReason: why };
    try {
      await saveGroup(g.id, next); state.genOpen = true;
      const x = gGen(state.groups.get(g.id));
      toast(`${g.name}: ${x.gen ? R.genLabel(x.gen) + (x.source === "manual" ? " (à mão)" : " (calculada)") : "sem classificação"}.`);
      redraw();
      if (t.dataset.genmanGroup && man) { const r = document.querySelector(`[data-genreason-group="${CSS.escape(g.id)}"]`); if (r && !r.value) r.focus(); }
    } catch (e) { toast(errMsg(e)); }
  }
});
document.addEventListener("toggle", (ev) => { if (ev.target.classList && ev.target.classList.contains("gen-ed")) state.genOpen = ev.target.open; }, true);
state.cView = lsGet("mujin_cxview", "list");
