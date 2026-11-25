// ---------- UI wiring ----------
const APP_TITLE = document.title;
// Vercel Analytics: the first view is counted by the script itself; later tab changes are sent here
let vaLast = null;
function vaPageview(v) {
  const key = v === "artista" ? "/artista/" + (state.artistName || "") : v === "convidado" ? "/convidado/" + (state.guestKey || "") : "/" + v;
  if (vaLast === null) { vaLast = key; return; }
  if (key === vaLast) return;
  vaLast = key;
  const route = v === "artista" ? "/artista/[nome]" : v === "convidado" ? "/convidado/[nome]" : key;
  try { if (window.va) window.va("pageview", { route, path: key }); } catch (e) {}
}
function switchView(v) {
  vaPageview(v);
  if (typeof statHit === "function") setTimeout(() => statHit(v), 0); // the site's own visit counter (stats.js)
  // a share window belongs to the page it was opened on
  closeShareCard(); agImgClose(); closeReveal();
  const tabFor = v === "artista" ? "ranking" : v === "convidado" ? "episodios" : v;
  for (const t of document.querySelectorAll(".tab")) t.setAttribute("aria-selected", String(t.dataset.view === tabFor));
  for (const s of document.querySelectorAll(".view")) s.hidden = s.id !== "v-" + v;
  const crumb = $("#crumb"), tab = $("#t-" + v);
  navReveal(tab); if (crumb && tab) crumb.textContent = tab.textContent.replace(/\d+$/, "").trim();
  // the live calendar is its own area: no covers numbers or covers database notice there
  if (v === "palette" && !(typeof palOpen === "function" && palOpen())) v = "agenda"; // a secret: lilac mode or "palette" typed
  const live = v === "agenda" || v === "enquetes" || v === "debut" || v === "dbedit";
  document.body.dataset.area = live ? "live" : "covers";
  const root = $("#crumb-root"); if (root) root.textContent = v === "palette" ? "UAENA" : live ? "Live do Tohr" : "Lee Mujin Service";
  if (v !== "artista" && v !== "convidado") { document.title = v === "agenda" ? "Home e Agenda · Central do Tohr" : v === "enquetes" ? "Enquetes e pesquisas · Central do Tohr" : v === "debut" ? "Idol Draft · Central do Tohr" : v === "dbedit" ? "Idols do Debut · Central do Tohr" : v === "palette" ? "IU's Palette · Central do Tohr" : "Covers no Mujin · Central do Tohr"; try { if (location.hash !== "#" + v && !location.hash.startsWith("#" + v + "/") && !(v === "enquetes" && location.hash.startsWith("#formulario/")) && !(v === "agenda" && location.hash.startsWith("#conteudo/"))) history.replaceState(null, "", "#" + v); } catch (e) {} }
  if (v === "planilha" && state.canEdit && !state.backups) loadBackups();
  if (v === "planilha" && state.canEdit && typeof loadLog === "function") loadLog();
  if (v === "planilha" && state.canEdit && typeof loadStats === "function") loadStats();
  if (v === "artista") { renderArtist(); hydrateArt(); window.scrollTo && window.scrollTo(0, 0); }
  if (v === "conexoes") { renderConnections(); hydrateArt(); }
  if (v === "agenda" && typeof renderAgenda === "function") renderAgenda();
  if (v === "enquetes" && typeof loadPolls === "function") loadPolls();
  if (v === "debut" && typeof renderDebut === "function") { renderDebut(); dbResume(); }
  if (v === "dbedit" && typeof dbeOpen === "function") dbeOpen();
  if (v === "palette" && typeof loadPalette === "function") loadPalette();
  if (v === "convidado" && typeof renderGuest === "function") { renderGuest(); hydrateArt(); window.scrollTo && window.scrollTo(0, 0); }
  if (v === "planilha" && typeof renderReview === "function") renderReview();
}

document.addEventListener("click", (ev) => {
  const pb = ev.target.closest(".play"); if (pb) { togglePlay(pb); return; }
  const th = ev.target.closest("[data-theme-set]"); if (th) { setTheme(th.dataset.themeSet); return; }
  const tab = ev.target.closest(".tab"); if (tab) { if (tab.dataset.view === "enquetes" && state.polls) { state.polls.dir = null; state.polls.form = null; state.polls.one = null; }
    if (tab.dataset.view === "agenda") state.agContent = null; /* the tab always opens the list */ switchView(tab.dataset.view); return; }
  const seg = ev.target.closest(".seg button[data-k], .seg button[data-f]");
  if (seg) {
    if (seg.dataset.k) { state.kind = seg.dataset.k; state.rLimit = 40; }
    else state.filter = seg.dataset.f;
    for (const b of seg.parentElement.children) b.setAttribute("aria-pressed", String(b === seg));
    state.openKey = null; state.page = 1; render(); return;
  }
  const row = ev.target.closest(".rank-row, .pod");
  if (row) { state.openKey = state.openKey === row.dataset.key ? null : row.dataset.key; state.picker = null; render(); return; }
  const b = ev.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act, id = b.dataset.id;
  if (act === "login") { state.loginOpen = true; renderAuth(); const f = $("#login-pw"); if (f) f.focus(); return; }
  if (act === "login-cancel") { state.loginOpen = false; renderAuth(); return; }
  if (act === "logout") { setAuth(""); toast("Você saiu do modo de edição."); return; }
  if (act === "seed") { loadSeed(b); return; }
  if (act === "pick") { openPicker({ type: b.dataset.type, name: b.dataset.name, artist: b.dataset.artist }); return; }
  if (act === "pick-close") { state.picker = null; render(); return; }
  if (act === "pick-choose") { choosePic(Number(b.dataset.i)); return; }
  if (act === "backup-now") { backupNow(b); return; }
  if (act === "b-restore") { state.backups.confirm = id; renderBackups(); return; }
  if (act === "b-restore-no") { state.backups.confirm = null; renderBackups(); return; }
  if (act === "b-restore-yes") { restoreBackup(id); return; }
  if (act === "more") { state.rLimit = Infinity; render(); }
  else if (act === "list-mode") { state.listMode = b.dataset.v; try { localStorage.setItem("mujin_listmode", state.listMode); } catch (e) {} state.scrollCount = PER_PAGE; render(); }
  else if (act === "more-rows") showMoreRows();
  else if (act === "page") { state.page = Number(b.dataset.p) || 1; state.openKey = null; render(); $("#r-body").scrollIntoView && $("#r-body").scrollIntoView({ block: "start" }); }
  else if (act === "new") {
    if (state.editing && !confirm("Descartar o episódio que você está editando?")) return;
    openForm(null);
  }
  else if (act === "edit") {
    if (state.editing && state.editing.origId !== id && !confirm("Descartar as alterações do episódio que você está editando?")) return;
    openForm(state.eps.get(id));
  }
  else if (act === "cancel") closeForm();
  else if (act === "add-row") {
    const rows = $("#cover-rows");
    rows.insertAdjacentHTML("beforeend", coverRowHtml(blankRow()));
    renumberRows();
    rows.lastElementChild.querySelector(".c-artist").focus();
  }
  else if (act === "add-feat") {
    let after = b.closest(".cover-row");
    while (after.nextElementSibling && after.nextElementSibling.classList.contains("feat")) after = after.nextElementSibling;
    after.insertAdjacentHTML("afterend", coverRowHtml({ artist: "", song: "", intl: false, feat: true }));
    after.nextElementSibling.querySelector(".c-artist").focus();
  }
  else if (act === "rm-row") {
    const r = b.closest(".cover-row");
    const filled = [...r.querySelectorAll("input[type=text]")].some((i) => i.value.trim());
    if (filled && !b.dataset.armed) { // ask once before removing a filled row
      b.dataset.armed = "1"; b.classList.add("armed"); b.textContent = "Remover?"; b.setAttribute("aria-label", "Confirmar remoção");
      setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.classList.remove("armed"); b.textContent = "×"; } }, 3000);
      return;
    }
    if (!r.classList.contains("feat")) { // removing a song also removes its feats
      while (r.nextElementSibling && r.nextElementSibling.classList.contains("feat")) r.nextElementSibling.remove();
    }
    r.remove(); renumberRows();
  }
  else if (act === "del") { state.confirmDel = id; render(); }
  else if (act === "del-no") { state.confirmDel = null; render(); }
  else if (act === "del-yes") {
    const ep = state.eps.get(id); state.confirmDel = null;
    deleteEp(id).then(() => toast(`${ep ? epLabel(ep) : "Episódio"} excluído.`)).catch((e) => toast(errMsg(e)));
  }
  else if (act === "go-planilha") switchView("planilha");
  else if (act === "go-ranking") { state.importData = null; switchView("ranking"); render(); }
  else if (act === "import") runImport();
  else if (act === "import-cancel") { state.importData = null; $("#file").value = ""; renderImportPreview(); }
});
document.addEventListener("submit", (ev) => {
  if (ev.target.id === "ep-form") { ev.preventDefault(); saveForm(!!(ev.submitter && ev.submitter.dataset.next)); }
  if (ev.target.id === "login-form") { ev.preventDefault(); const v = $("#login-pw").value; if (v) doLogin(v); }
});
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.name === "imode" && state.importData) { state.importData.mode = t.value; renderImportPreview(); }
  if (t.id === "r-sort") { state.rSort = t.value; state.page = 1; state.openKey = null; render(); }
  if (t.id === "r-feat") { state.countFeat = t.checked; state.page = 1; render(); }
  if (t.classList && t.classList.contains("c-artist")) {
    const k = artistKey(t.value); const a = aggregateArtists().find((x) => x.key === k);
    if (a) { t.value = a.name; t.closest(".cover-row").querySelector(".c-intl").checked = a.intl; }
  }
  if (t.id === "file" && t.files && t.files[0]) readFile(t.files[0]);
  if (t.id === "e-sort") { state.eSort = t.value; render(); }
  if (t.id === "r-period") { state.period = t.value; state.openKey = null; state.page = 1; render(); }
});
document.addEventListener("keydown", (ev) => {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches && ev.target.matches(".rank-row, .pod")) { ev.preventDefault(); ev.target.click(); return; }
  const f = ev.target.closest && ev.target.closest("#ep-form");
  if (!f || ev.key !== "Enter" || ev.target.tagName !== "INPUT") return;
  ev.preventDefault();
  if (ev.ctrlKey || ev.metaKey) { saveForm(false); return; }
  const fields = [...f.querySelectorAll("input:not([type=checkbox])")];
  const n = fields[fields.indexOf(ev.target) + 1];
  if (n) n.focus();
});
let searchT;
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.classList && (t.classList.contains("c-artist") || t.classList.contains("c-song")) && t.value.trim()) {
    const row = t.closest(".cover-row"), rows = $("#cover-rows");
    if (row && rows && !row.classList.contains("feat") && !row.nextElementSibling) { rows.insertAdjacentHTML("beforeend", coverRowHtml(blankRow())); renumberRows(); }
  }
  if (t.id === "r-search") {
    clearTimeout(window.__rSearchT);
    window.__rSearchT = setTimeout(() => {
      state.rSearch = t.value; state.page = 1; state.openKey = null;
      renderRanking(aggregateArtists());
      hydrateArt();
    }, 200);
  }
  if (t.id === "e-search") {
    clearTimeout(window.__eSearchT);
    window.__eSearchT = setTimeout(() => {
      state.eSearch = t.value;
      renderEpisodes(allEpisodes());
      hydrateArt();
    }, 200);
  }
});
const drop = $("#drop");
["dragenter", "dragover"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) readFile(f); });
$("#x-btn").addEventListener("click", exportXlsx);

function routeFromLocation() {
  // Shared links like /artista/Crush come through /api/meta (for the preview cards) and land here.
  // Turn them into the hash routes the app uses everywhere, so the address goes back to "/" and
  // relative files, tabs and reloads keep working.
  const p = location.pathname.replace(/\/+$/, "");
  const m = p.match(/^\/(artista|episodio|musica|live|retrospectiva)\/(.+)$/);
  if (m) {
    let v = m[2]; try { v = decodeURIComponent(v); } catch (e) {}
    const hash = m[1] === "musica" || m[1] === "live" || m[1] === "retrospectiva" ? "ranking" : m[1] + "/" + encodeURIComponent(v);
    if (m[1] === "retrospectiva" && /^\d{4}$/.test(v)) setTimeout(() => openShareCard(shareTarget({ dataset: { share: "year", year: v } })), 0);
    if (m[1] === "musica") state.kind = "songs";
    try { history.replaceState(null, "", "/#" + hash); } catch (e) {}
  }
  routeFromHash();
}
function routeFromHash() {
  const h = (location.hash || "").slice(1);
  if (h.startsWith("episodio/")) {
    let id = h.slice(9); try { id = decodeURIComponent(id); } catch (e) {}
    state.eSearch = ""; const s = $("#e-search"); if (s) s.value = "";
    switchView("episodios"); render();
    const card = document.getElementById("epc-" + id);
    if (card) { card.scrollIntoView({ behavior: "smooth", block: "center" }); card.classList.add("flash"); setTimeout(() => card.classList.remove("flash"), 2200); }
    return;
  }
  if (h === "enquetes" || h.startsWith("enquetes/")) { // the polls page, or one folder of it
    let dir = h.slice(9); try { dir = decodeURIComponent(dir); } catch (e) {}
    const P = state.polls = state.polls || { list: [], folders: [], tab: lsGet("mujin_poll_tab", "open") }; P.dir = dir || null; P.form = null; P.one = null;
    if (!$("#v-enquetes").hidden) { renderPolls(); window.scrollTo && window.scrollTo(0, 0); } else switchView("enquetes");
    return;
  }
  if (h.startsWith("conteudo/")) { // a content of the live (Reacts): its page
    let id = h.slice(9); try { id = decodeURIComponent(id); } catch (e) {}
    agcOpen(id);
    if (!$("#v-agenda").hidden) { renderAgenda(); window.scrollTo && window.scrollTo(0, 0); } else switchView("agenda");
    return;
  }
  if (h.startsWith("formulario/")) { // a form: #formulario/<id> or #formulario/<id>/respostas
    let [id, sub] = h.slice(11).split("/"); try { id = decodeURIComponent(id); } catch (e) {}
    const P = state.polls = state.polls || { list: [], folders: [], tab: lsGet("mujin_poll_tab", "open") };
    P.form = id; P.formTab = sub === "respostas" ? "dash" : "answer"; P.dir = null; P.fdOne = 0; P.fdFilter = null; P.fdDrawer = null;
    if (typeof formLoad === "function") formLoad(id);
    if (!$("#v-enquetes").hidden) { renderPolls(); window.scrollTo && window.scrollTo(0, 0); } else switchView("enquetes");
    return;
  }
  if (h.startsWith("enquete/")) { // a shared poll: open the page and point at it
    let id = h.slice(8); try { id = decodeURIComponent(id); } catch (e) {}
    state.polls = { ...(state.polls || { list: [], folders: [], tab: lsGet("mujin_poll_tab", "open") }), focus: id, dir: null, q: "" };
    switchView("enquetes"); return;
  }
  if (h.startsWith("convidado/")) { try { state.guestKey = decodeURIComponent(h.slice(10)); } catch (e) { state.guestKey = h.slice(10); } switchView("convidado"); return; }
  if (h.startsWith("artista/")) { try { state.artistName = decodeURIComponent(h.slice(8)); } catch (e) { state.artistName = h.slice(8); } state.picker = null; switchView("artista"); return; }
  if (/^debut\/[A-Za-z0-9]{5}$/.test(h)) { if (typeof dbUnlock === "function") dbUnlock(); switchView("debut"); return; } // an invitation to an Idol Draft room (opens even outside the UAENA mode)
  if (h === "agenda" && state.agContent) { state.agContent = null; if (!$("#v-agenda").hidden) renderAgenda(); }
  if (["ranking", "episodios", "grupos", "conexoes", "agenda", "planilha", "palette", "debut", "dbedit"].includes(h) && (h !== "dbedit" || document.documentElement.hasAttribute("data-omoto")) && (h !== "debut" || document.documentElement.hasAttribute("data-iu"))) switchView(h);
  else if (!h) switchView("agenda"); // the site opens on the live calendar
}
// phone header: the tabs scroll sideways; a fade on the edge shows there is more, and the open tab is kept in view
const navEl = $(".nav");
function navFade() {
  if (!navEl) return;
  const over = navEl.scrollWidth > navEl.clientWidth + 2;
  navEl.classList.toggle("fade-r", over && navEl.scrollLeft + navEl.clientWidth < navEl.scrollWidth - 4);
  navEl.classList.toggle("fade-l", over && navEl.scrollLeft > 4);
}
function navReveal(tab) {
  if (!navEl || !tab || navEl.scrollWidth <= navEl.clientWidth + 2) return;
  const l = tab.offsetLeft - navEl.offsetLeft, r = l + tab.offsetWidth;
  if (l < navEl.scrollLeft + 24 || r > navEl.scrollLeft + navEl.clientWidth - 24) navEl.scrollTo({ left: Math.max(0, l - 24), behavior: "smooth" });
}
if (navEl) { navEl.addEventListener("scroll", navFade, { passive: true }); window.addEventListener("resize", navFade); setTimeout(navFade, 0); }
// phones: the ☰ button opens the side menu over the page; a tab, the ×, the shadow or Esc closes it
function navMenu(open) {
  const b = $("#nav-open"); document.body.classList.toggle("nav-open", open);
  if (b) { b.setAttribute("aria-expanded", String(open)); b.setAttribute("aria-label", open ? "Fechar o menu" : "Abrir o menu"); }
  if (open) { const t = $(".side .tab[aria-selected='true']") || $(".side .tab"); if (t) setTimeout(() => t.focus(), 60); }
  else if (b && document.activeElement && document.activeElement.closest && document.activeElement.closest(".side")) b.focus();
}
document.addEventListener("click", (ev) => {
  if (ev.target.closest && ev.target.closest("#nav-open")) return navMenu(!document.body.classList.contains("nav-open"));
  if (document.body.classList.contains("nav-open") && ev.target.closest && (ev.target.closest("[data-nav-close]") || ev.target.closest(".side .tab") || ev.target.closest(".side a"))) navMenu(false);
});
document.addEventListener("keydown", (ev) => {
  if (!document.body.classList.contains("nav-open")) return;
  if (ev.key === "Escape") { ev.preventDefault(); return navMenu(false); }
  if (ev.key === "Tab") { // the keyboard stays inside the open menu
    const els = [...document.querySelectorAll(".side button, .side a")].filter((e) => e.offsetParent); if (!els.length) return;
    if (ev.shiftKey && document.activeElement === els[0]) { ev.preventDefault(); els[els.length - 1].focus(); }
    else if (!ev.shiftKey && document.activeElement === els[els.length - 1]) { ev.preventDefault(); els[0].focus(); }
  }
});
window.matchMedia && matchMedia("(min-width: 861px)").addEventListener("change", (m) => { if (m.matches) navMenu(false); });
// the top bar shows where you are (the same text as the breadcrumb)
{ const c = $("#crumb"), t = $("#mtop-sec"); if (c && t && window.MutationObserver) { const sync = () => (t.textContent = c.textContent || "Central do Tohr"); new MutationObserver(sync).observe(c, { childList: true, characterData: true, subtree: true }); sync(); } }
window.addEventListener("hashchange", routeFromHash);
window.addEventListener("popstate", routeFromLocation);
routeFromLocation();
renderAuth();
render();
loadEpisodes();
favSync(); // opened already in the editor mode: bring its favorites
loadGroups();
loadAgenda();
checkLive();
try { if (window.Sentry) window.Sentry.setUser({ id: state.canEdit ? "editor" : "viewer" }); } catch (e) {}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !state.editing && !state.importing) { loadEpisodes(); if (!state.gEdit) loadGroups(); } });
