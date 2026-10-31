// ---------- global search (Ctrl+K / ⌘K, or "/"): artists, songs, guests and episodes from any tab ----------
let gsIndex = null, gsIndexFor = null, gsSel = 0, gsItems = [], gsBack = null;
// built once per data version (episodes or groups change -> rebuilt on the next open)
function gsBuild() {
  const ver = state.eps.size + ":" + state.groups.size + ":" + [...state.eps.values()].reduce((s, e) => s + (e.seq || 0) + (e.covers || []).length, 0);
  if (gsIndex && gsIndexFor === ver) return gsIndex;
  const items = [];
  for (const a of aggregateArtists()) items.push({ kind: "artist", label: a.name, sub: plural(a.main + a.feat, "cover", "covers"), n: a.main + a.feat, text: normText(a.name) });
  for (const s of aggregateSongs()) items.push({ kind: "song", label: s.title, sub: s.artist + " · " + plural(s.count, "vez", "vezes"), n: s.count, key: s.key, text: normText(s.title + " " + s.artist) });
  const guests = new Map();
  for (const e of allEpisodes()) {
    for (const u of guestUnits(e, "guest")) { const g = guests.get(u.key) || { key: u.key, name: u.name, n: 0 }; g.n++; guests.set(u.key, g); }
    items.push({ kind: "episode", label: epLabel(e) + (e.guest ? " · " + e.guest : ""), sub: [e.liveDate && "Live " + fmtDate(e.liveDate), plural((e.covers || []).length, "música", "músicas")].filter(Boolean).join(" · "), n: 0, id: e.id, seq: e.seq || 0,
      text: normText([epLabel(e), e.num, e.guest].join(" ")) });
  }
  for (const g of guests.values()) items.push({ kind: "guest", label: g.name, sub: plural(g.n, "episódio", "episódios"), n: g.n, key: g.key, text: normText(g.name) });
  gsIndex = items; gsIndexFor = ver;
  return items;
}
const GS_KINDS = [["secret", "Para UAENA"], ["artist", "Artistas"], ["song", "Músicas"], ["guest", "Convidados"], ["episode", "Episódios"]];
// best matches first: whole name, then start of the name, then start of a word, then anywhere; bigger counts break ties
function gsFind(q) {
  const t = normText(typeof iuAlias === "function" ? iuAlias(q) : q).trim(); if (!t) return [];
  const score = (it) => {
    const x = it.text;
    if (x === t) return 0;
    if (x.startsWith(t)) return 1;
    if (x.includes(" " + t)) return 2;
    if (x.includes(t)) return 3;
    // every word typed appears somewhere ("iu ending" finds "Ending Scene · IU")
    return t.split(/\s+/).every((w) => x.includes(w)) ? 4 : -1;
  };
  const out = [];
  for (const [kind] of GS_KINDS) {
    const hits = gsBuild().filter((it) => it.kind === kind).map((it) => ({ it, s: score(it) })).filter((h) => h.s >= 0)
      .sort((a, b) => a.s - b.s || b.it.n - a.it.n || (b.it.seq || 0) - (a.it.seq || 0) || byName(a.it.label, b.it.label));
    out.push(...hits.slice(0, kind === "episode" ? 6 : 5).map((h) => h.it));
  }
  const secret = typeof iuSecretItem === "function" && iuSecretItem(q); // see easter-iu.js
  if (secret) out.unshift(secret);
  return out;
}
const GS_ICON = {
  artist: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  song: '<path d="M4 6h10M4 12h10M4 18h6M17 16V4l4 2"/><circle cx="15" cy="17" r="2.5"/>',
  guest: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  episode: '<rect x="3" y="5" width="18" height="13" rx="2"/><path d="m10 9 5 2.5-5 2.5z"/>',
  secret: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
};
function gsOpen() {
  if ($("#gsearch")) { $("#gs-in").focus(); return; }
  gsBack = document.activeElement;
  const m = document.createElement("div");
  m.id = "gsearch"; m.className = "sc-back gs-back";
  m.innerHTML = `<div class="gs-box" role="dialog" aria-modal="true" aria-label="Buscar no site">
    <div class="gs-field"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="gs-in" type="search" autocomplete="off" spellcheck="false" placeholder="Artista, música, convidado ou episódio" role="combobox" aria-expanded="true" aria-controls="gs-list" aria-autocomplete="list">
      <kbd>Esc</kbd></div>
    <div id="gs-list" class="gs-list" role="listbox" aria-label="Resultados"></div>
  </div>`;
  document.body.appendChild(m);
  document.documentElement.classList.add("sc-open");
  gsRender("");
  $("#gs-in").focus();
}
function gsClose() {
  const m = $("#gsearch"); if (!m) return;
  m.remove(); document.documentElement.classList.remove("sc-open");
  if (gsBack && document.body.contains(gsBack) && gsBack.focus) gsBack.focus();
  gsBack = null;
}
function gsRender(q) {
  const list = $("#gs-list"); if (!list) return;
  if (!state.loaded) { list.innerHTML = `<p class="gs-empty">Carregando os episódios…</p>`; gsItems = []; return; }
  gsItems = gsFind(q); gsSel = 0;
  if (!q.trim()) { list.innerHTML = `<p class="gs-empty">Digite para buscar em todas as abas. Use ↑ ↓ para escolher e Enter para abrir.</p>`; return; }
  if (!gsItems.length) { list.innerHTML = `<p class="gs-empty">Nada encontrado para “${esc(q)}”.</p>`; return; }
  let html = "", i = 0;
  for (const [kind, title] of GS_KINDS) {
    const part = gsItems.filter((it) => it.kind === kind); if (!part.length) continue;
    html += `<p class="gs-group">${title}</p>` + part.map((it) => `<div class="gs-item" role="option" id="gs-o${i}" data-i="${i++}" aria-selected="false"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${GS_ICON[kind]}</svg><span><b>${esc(it.label)}</b><small>${esc(it.sub)}</small></span></div>`).join("");
  }
  // keep the on-screen order and the keyboard order the same
  gsItems = GS_KINDS.flatMap(([k]) => gsItems.filter((it) => it.kind === k));
  list.innerHTML = html; gsMove(0);
}
function gsMove(i) {
  if (!gsItems.length) return;
  gsSel = (i + gsItems.length) % gsItems.length;
  for (const el of document.querySelectorAll("#gs-list .gs-item")) el.setAttribute("aria-selected", String(Number(el.dataset.i) === gsSel));
  const cur = $("#gs-o" + gsSel); if (cur) { cur.scrollIntoView({ block: "nearest" }); $("#gs-in").setAttribute("aria-activedescendant", cur.id); }
}
function gsGo(it) {
  gsClose();
  if (it.kind === "secret") { it.open(); return; }
  // same address as now: no "hashchange", so route by hand
  const go = (h) => { if (location.hash === "#" + h) routeFromHash(); else location.hash = h; };
  if (it.kind === "artist") go("artista/" + encodeURIComponent(it.label));
  else if (it.kind === "guest") go("convidado/" + encodeURIComponent(it.key));
  else if (it.kind === "episode") go("episodio/" + encodeURIComponent(it.id));
  else if (it.kind === "song") {
    // the song's row in the ranking, open, with the search filled in
    state.kind = "songs"; state.rSearch = it.label; state.page = 1; state.openKey = "s:" + it.key; state.rLimit = 40;
    for (const b of document.querySelectorAll(".seg button[data-k]")) b.setAttribute("aria-pressed", String(b.dataset.k === "songs"));
    const s = $("#r-search"); if (s) s.value = it.label;
    switchView("ranking"); render(); hydrateArt();
    setTimeout(() => { const row = document.querySelector(`.rank-row[data-key="${CSS.escape("s:" + it.key)}"]`); if (row) row.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60);
  }
}
document.addEventListener("keydown", (ev) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "") || (ev.target && ev.target.isContentEditable);
  if ((ev.key === "k" || ev.key === "K") && (ev.ctrlKey || ev.metaKey) && !ev.altKey) { ev.preventDefault(); if ($("#gsearch")) gsClose(); else gsOpen(); return; }
  if (ev.key === "/" && !typing && !$("#gsearch") && !document.querySelector(".sc-back")) { ev.preventDefault(); gsOpen(); return; }
  if (!$("#gsearch")) return;
  if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); gsClose(); }
  else if (ev.key === "ArrowDown") { ev.preventDefault(); gsMove(gsSel + 1); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); gsMove(gsSel - 1); }
  else if (ev.key === "Enter" && gsItems[gsSel]) { ev.preventDefault(); gsGo(gsItems[gsSel]); }
  else if (ev.key === "Tab") ev.preventDefault(); // the window has one field: keep the focus there
}, true);
document.addEventListener("input", (ev) => { if (ev.target.id === "gs-in") gsRender(ev.target.value); });
document.addEventListener("click", (ev) => {
  if (ev.target.closest && ev.target.closest("#gs-open")) { gsOpen(); return; }
  const m = $("#gsearch"); if (!m) return;
  if (ev.target === m) { gsClose(); return; }
  const o = ev.target.closest && ev.target.closest("#gs-list .gs-item");
  if (o) gsGo(gsItems[Number(o.dataset.i)]);
});
document.addEventListener("mousemove", (ev) => {
  const o = ev.target.closest && ev.target.closest("#gs-list .gs-item");
  if (o && Number(o.dataset.i) !== gsSel) gsMove(Number(o.dataset.i));
});
