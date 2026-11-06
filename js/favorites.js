// ---------- favorite episodes (a star on each episode) ----------
// Visitors: saved in this browser. Editor mode (with the password): also saved on the server (/api/settings, "favs"),
// so they follow the password to any device; the browser keeps a copy for when the site opens without it.
const FAV_KEY = "mujin_fav_eps", FAV_SYNCED_KEY = "mujin_fav_synced"; // the second: the list as the server last had it
let favCache = null;
function favSet() {
  if (!favCache) { try { favCache = new Set(JSON.parse(lsGet(FAV_KEY, "[]"))); } catch (e) { favCache = new Set(); } }
  return favCache;
}
const isFav = (id) => favSet().has(id);
const favStore = (ids) => { favCache = new Set(ids); lsSet(FAV_KEY, JSON.stringify([...favCache])); };
function toggleFav(id) {
  const s = favSet(); if (s.has(id)) s.delete(id); else s.add(id);
  lsSet(FAV_KEY, JSON.stringify([...s]));
  if (state.canEdit) favPush(s.has(id) ? { add: [id] } : { remove: [id] });
  return s.has(id);
}
// send one change; the answer is the server's whole list (other devices' changes included)
async function favPush(change) {
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ favs: change }) });
    favStore(j.favs); lsSet(FAV_SYNCED_KEY, JSON.stringify(j.favs)); renderFavToggle();
  } catch (e) { if (e.status !== 401) toast("Não foi possível salvar o favorito no servidor agora. Ficou só neste navegador."); }
}
// on entering the editor mode (and when the site opens in it): take the server's list, and send the stars made in
// this browser that the server doesn't know yet. A star the server had but lost was taken out on another device:
// it isn't sent back.
let favSyncing = null;
function favSync() {
  if (!state.canEdit) return Promise.resolve();
  if (favSyncing) return favSyncing;
  favSyncing = (async () => {
    try {
      const j = await api("/api/settings?favs=1");
      const server = new Set(j.favs || []);
      let synced = null; try { const v = lsGet(FAV_SYNCED_KEY, ""); if (v) synced = new Set(JSON.parse(v)); } catch (e) {}
      const add = [...favSet()].filter((id) => !server.has(id) && !(synced && synced.has(id)));
      if (add.length) { await favPush({ add }); if (!synced) toast(`${plural(add.length, "favorito deste navegador foi salvo", "favoritos deste navegador foram salvos")} no modo editor.`); }
      else { favStore(server); lsSet(FAV_SYNCED_KEY, JSON.stringify([...server])); }
      renderFavToggle(); if (typeof render === "function") render();
    } catch (e) { /* offline or logged out: the browser's copy stays */ }
    finally { favSyncing = null; }
  })();
  return favSyncing;
}
// favorites of episodes that still exist (an episode deleted elsewhere doesn't count)
const favCount = () => [...favSet()].filter((id) => state.eps.has(id)).length;
function favStarHtml(e) {
  const on = isFav(e.id), where = state.canEdit ? " (salvo no modo editor)" : "";
  return `<button class="icon-btn ep-fav${on ? " on" : ""}" type="button" data-act="fav" data-id="${esc(e.id)}" aria-pressed="${on}" aria-label="${on ? "Tirar dos favoritos" : "Favoritar"} ${esc(epLabel(e))}" title="${on ? "Tirar dos favoritos" : "Favoritar"}${where}">`
    + `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg></button>`;
}
function renderFavToggle() {
  const b = $("#e-fav"); if (!b) return;
  const n = favCount();
  b.setAttribute("aria-pressed", String(!!state.eFav));
  b.querySelector("small").textContent = n ? String(n) : "";
}
state.eFav = lsGet("mujin_fav_only", "") === "1";
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="fav"], [data-act="fav-off"], #e-fav'); if (!b) return;
  if (b.id === "e-fav" || b.dataset.act === "fav-off") { state.eFav = !state.eFav; lsSet("mujin_fav_only", state.eFav ? "1" : ""); render(); return; }
  const on = toggleFav(b.dataset.id);
  b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  const label = on ? "Tirar dos favoritos" : "Favoritar"; b.title = label;
  b.setAttribute("aria-label", b.getAttribute("aria-label").replace(/^(Tirar dos favoritos|Favoritar)/, label));
  renderFavToggle();
  // in the "Favoritos" view, an episode taken out leaves the list
  if (state.eFav && !on) render();
  else toast(on ? "Episódio nos favoritos." : "Tirado dos favoritos.");
});
