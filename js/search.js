// ---------- global search (Ctrl+K / ⌘K, or "/"): anything on the site, from any tab ----------
// Sections and tools, the week's agenda, the live's contents (Reacts), special events, polls, cards and forms, groups
// and their members, the official links, the newest YouTube videos, artists, songs, guests and episodes; and a
// shortcut that searches every past week in the Arquivo de agendas.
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
const GS_KINDS = [["secret", "Para UAENA"], ["page", "Seções e ferramentas"], ["agenda", "Agenda da semana"], ["content", "Conteúdos da live e Reacts"], ["special", "Programação especial"],
  ["poll", "Enquetes e pesquisas"], ["video", "Vídeos novos"], ["link", "Links oficiais"], ["artist", "Artistas"], ["song", "Músicas"], ["guest", "Convidados"], ["episode", "Episódios"], ["group", "Grupos"], ["archive", "Arquivo"]];
// the sections, with the words people may use for them
const GS_PAGES = [
  ["agenda", "Home e Agenda", "Agenda da semana, vídeos e links", "home inicio agenda semana live horario calendario programacao"],
  ["enquetes", "Enquetes e pesquisas", "Votar e responder formulários", "enquete votacao votar pesquisa formulario form questionario"],
  ["ranking", "Ranking", "Artistas e músicas mais cantados no Lee Mujin", "ranking top mais cantados artistas musicas"],
  ["episodios", "Episódios", "Todos os episódios do Lee Mujin Service, guia de maratona e favoritos", "episodios lee mujin service maratona favoritos"],
  ["grupos", "Grupos", "Grupos de K-pop, integrantes e gerações", "grupos kpop integrantes geracao"],
  ["conexoes", "Conexões", "Quem canta quem, mapa e grafos", "conexoes grafo mapa quem canta quem comunidades explorador"],
  ["planilha", "Planilha", "Dados, revisão, backups e modificações", "planilha excel backup modificacoes revisao dados exportar"],
  ["arquivo", "Arquivo de agendas", "As semanas anteriores, com busca", "arquivo agendas antigas semanas anteriores historico lives"],
  ["formularios", "Formulários", "Pesquisas com várias perguntas", "formularios pesquisa questionario respostas"],
  ["debut", "Idol Draft", "O jogo: leilão de idols e a carreira de um grupo de K-pop", "jogo idol draft debut leilao idols grupo carreira kpop game"],
  ["historico", "Histórico dos conteúdos", "Episódios vistos e jogos por mês", "historico reacts conteudos vistos jogados grafico"],
];
// what changes all the time (agenda, polls, videos…): read fresh on every search
function gsLive() {
  const items = [], add = (it) => items.push({ n: 0, ...it, text: normText(it.text || it.label) });
  for (const [id, label, sub, words] of GS_PAGES) if ((id !== "historico" || state.agenda) && (id !== "debut" || document.documentElement.hasAttribute("data-iu"))) add({ kind: "page", id, label, sub, text: label + " " + words });
  if (document.documentElement.hasAttribute("data-iu") || document.documentElement.hasAttribute("data-pal")) add({ kind: "page", id: "palette", label: "IU's Palette", sub: "O talk show da IU e o Color Switch", text: "iu palette color switch" });
  if (typeof agData === "function" && state.agLoaded) {
    const a = agData();
    a.week.forEach((d, i) => d.items.forEach((t) => { const it = agItem(t); add({ kind: "agenda", day: i, date: d.date, label: it.name, sub: `${AG_DAYS[i]} ${d.date.slice(8)}/${d.date.slice(5, 7)}${it.label ? " · " + it.label : ""}${d.start ? " · " + durLabel(d) : ""}`, text: t }); }));
    const st = Object.fromEntries(AG_STATUS);
    for (const c of a.contents) add({ kind: "content", id: c.id, label: c.name, sub: [c.type, st[c.status], c.progress && c.progress !== "-" ? c.progress : ""].filter(Boolean).join(" · "), text: c.name + " " + c.type, n: c.status === "watching" ? 2 : 1 });
    for (const l of a.links) add({ kind: "link", url: l.url, label: l.label, sub: l.url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""), text: l.label + " " + l.url });
    for (const e of state.specials || []) add({ kind: "special", id: e.id, label: e.title, sub: "Programação especial · " + (typeof spDateLabel === "function" ? spDateLabel(e) : e.date), text: [e.title, e.desc, e.where, e.chip].join(" ") });
  }
  const P = state.polls;
  if (P) {
    for (const f of P.folders || []) add({ kind: "poll", go: "enquetes/" + encodeURIComponent(f.id), label: f.name, sub: "Card de enquetes" + (f.desc ? " · " + f.desc.slice(0, 60) : ""), text: f.name + " " + (f.desc || "") });
    for (const p of P.list || []) add({ kind: "poll", go: "enquete/" + encodeURIComponent(p.id), label: p.question, sub: (p.open ? "Enquete aberta" : "Enquete encerrada") + ((P.folders || []).find((f) => f.id === p.folder) ? " · " + P.folders.find((f) => f.id === p.folder).name : ""), text: p.question + " " + p.options.map((o) => o.text).join(" "), n: p.open ? 1 : 0 });
    for (const f of P.forms || []) add({ kind: "poll", go: "formulario/" + encodeURIComponent(f.id), label: f.title, sub: (f.open ? "Formulário aberto" : "Formulário encerrado") + " · " + plural(f.questions.length, "pergunta", "perguntas"), text: [f.title, f.desc, ...f.questions.map((q) => q.text)].join(" "), n: f.open ? 1 : 0 });
  }
  for (const v of (state.yt && state.yt.videos) || []) add({ kind: "video", id: v.id, label: v.title, sub: (v.channelLabel || v.channel) + (typeof ytAgo === "function" ? " · " + ytAgo(v.at) : ""), text: v.title + " " + (v.channelLabel || v.channel) });
  for (const g of state.groups.values()) {
    const members = (g.members || []).map((m) => [m.name, ...(m.aka || [])].join(" ")).join(" ");
    add({ kind: "group", name: g.name, label: g.name, sub: plural((g.members || []).length, "integrante", "integrantes") + ((g.aliases || []).length ? " · " + g.aliases.join(", ") : ""), text: [g.name, ...(g.aliases || []), members].join(" ") });
  }
  return items;
}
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
  const out = [], all = (state.loaded ? gsBuild() : []).concat(gsLive());
  for (const [kind] of GS_KINDS) {
    if (kind === "archive") continue;
    const hits = all.filter((it) => it.kind === kind).map((it) => ({ it, s: score(it) })).filter((h) => h.s >= 0)
      .sort((a, b) => a.s - b.s || b.it.n - a.it.n || (b.it.seq || 0) - (a.it.seq || 0) || byName(a.it.label, b.it.label));
    out.push(...hits.slice(0, kind === "episode" ? 6 : kind === "page" ? 3 : 5).map((h) => h.it));
  }
  // every past week of the agenda lives in the archive (on the server): a shortcut that searches there
  if (t.length >= 2) out.push({ kind: "archive", q: q.trim(), label: `Buscar “${q.trim()}” nas agendas antigas`, sub: "Arquivo de agendas: todas as semanas que já passaram" });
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
  page: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v16"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  content: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  special: '<path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
  poll: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  video: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9 5 3-5 3z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  group: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2A5 5 0 0 1 21.5 19"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
};
function gsOpen() {
  if ($("#gsearch")) { $("#gs-in").focus(); return; }
  gsBack = document.activeElement;
  const m = document.createElement("div");
  m.id = "gsearch"; m.className = "sc-back gs-back";
  m.innerHTML = `<div class="gs-box" role="dialog" aria-modal="true" aria-label="Buscar no site">
    <div class="gs-field"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="gs-in" type="search" autocomplete="off" spellcheck="false" placeholder="Buscar em todo o site: agenda, conteúdos, enquetes, artistas…" role="combobox" aria-expanded="true" aria-controls="gs-list" aria-autocomplete="list">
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
  gsItems = gsFind(q); gsSel = 0;
  if (!q.trim()) { list.innerHTML = `<p class="gs-empty">Digite para buscar em todas as abas. Use ↑ ↓ para escolher e Enter para abrir.</p>`; return; }
  if (!gsItems.length) { list.innerHTML = `<p class="gs-empty">Nada encontrado para “${esc(q)}”.${state.loaded ? "" : " Os episódios ainda estão carregando."}</p>`; return; }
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
  if (it.kind === "link" || it.kind === "video") { window.open(it.kind === "video" ? "https://www.youtube.com/watch?v=" + it.id : it.url, "_blank", "noopener"); return; }
  if (it.kind === "poll") return go(it.go);
  if (it.kind === "page") {
    if (it.id === "arquivo") { go("agenda"); state.agEdit = null; return agArchOpen(); }
    if (it.id === "formularios") { const P = pollState(); P.tab = "open"; P.form = null; P.dir = null; P.one = null; return go("enquetes"); }
    if (it.id === "historico") { state.agArch = null; state.agHist = true; go("agenda"); renderAgenda(); return gsShow(".ag-contents"); }
    return go(it.id);
  }
  if (it.kind === "archive") { go("agenda"); state.agEdit = null; agArchOpen(); if (state.agArch) state.agArch.q = it.q; renderAgenda(); return; }
  if (it.kind === "group") { state.gSearch = it.name; go("grupos"); const g = $("#g-search"); if (g) g.value = it.name; if (typeof renderGroups === "function") renderGroups(); return; }
  if (it.kind === "agenda" || it.kind === "content" || it.kind === "special") {
    state.agArch = null; state.agEdit = null;
    if (it.kind === "agenda") { const d = agData().week[it.day]; if (d && state.agPastOpen) state.agPastOpen.add(d.date); }
    if (it.kind === "content") { // the card's page, with every andamento and type showing
      state.agFilter = "all"; state.agType = "";
      const k = agFiltered(agData()).findIndex((c) => c.id === it.id); state.agPage = k >= 0 && typeof AG_PAGE !== "undefined" ? Math.floor(k / AG_PAGE) : 0;
    }
    if (it.kind === "content") return go("conteudo/" + encodeURIComponent(it.id)); // its own page
    go("agenda"); renderAgenda();
    if (it.kind === "agenda") return gsShow(`.ag-week .ag-day:nth-child(${it.day + 1})`);
    if (it.kind === "content") return gsShow(`.ag-card[data-id="${CSS.escape(it.id)}"]`);
    const t = $("[data-sp-track]"), el = document.querySelector(`[data-sp-id="${CSS.escape(it.id)}"]`);
    if (t && el && typeof spGo === "function") spGo(t, [...t.children].indexOf(el));
    return gsShow(`[data-sp-id="${CSS.escape(it.id)}"]`, ".sp-tools, .sp-wrap");
  }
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

// after a search: scroll to what was found and make it blink for a moment
function gsShow(sel, fallback) {
  setTimeout(() => {
    const el = document.querySelector(sel) || (fallback && document.querySelector(fallback)); if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("gs-flash"); void el.offsetWidth; el.classList.add("gs-flash"); setTimeout(() => el.classList.remove("gs-flash"), 2400);
  }, 80);
}
