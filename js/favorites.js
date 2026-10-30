// ---------- favorite episodes (a star on each episode; saved in this browser only) ----------
const FAV_KEY = "mujin_fav_eps";
let favCache = null;
function favSet() {
  if (!favCache) { try { favCache = new Set(JSON.parse(lsGet(FAV_KEY, "[]"))); } catch (e) { favCache = new Set(); } }
  return favCache;
}
const isFav = (id) => favSet().has(id);
function toggleFav(id) {
  const s = favSet(); if (s.has(id)) s.delete(id); else s.add(id);
  lsSet(FAV_KEY, JSON.stringify([...s]));
  return s.has(id);
}
// favorites of episodes that still exist (an episode deleted elsewhere doesn't count)
const favCount = () => [...favSet()].filter((id) => state.eps.has(id)).length;
function favStarHtml(e) {
  const on = isFav(e.id);
  return `<button class="icon-btn ep-fav${on ? " on" : ""}" type="button" data-act="fav" data-id="${esc(e.id)}" aria-pressed="${on}" aria-label="${on ? "Tirar dos favoritos" : "Favoritar"} ${esc(epLabel(e))}" title="${on ? "Tirar dos favoritos" : "Favoritar"}">`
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
