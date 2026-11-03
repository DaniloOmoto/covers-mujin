// ---------------------------------------------------------------- ranking reveal ("▶ Ranking" on each episode)
// A full-screen view for the live: the artist ranking just before an episode, then the rows move to where they
// ended up after it (same counting as the Ranking tab's default: covers with feats, ties share the position).
const RV_TOP = 10, RV_ROW = 58;
function rvRanks(eps) {
  const list = aggregateArtists(eps).map((a) => ({ key: a.key, name: a.name, n: a.main + a.feat })).filter((a) => a.n > 0)
    .sort((x, y) => y.n - x.n || byName(x.name, y.name));
  const map = new Map();
  rankRows(list, (a) => a.n).forEach((r) => map.set(r.x.key, { ...r.x, pos: r.pos }));
  return { list: list.map((a) => map.get(a.key)), map };
}
function rvData(ep) {
  // before = every episode watched before this one; after = the same plus this one
  const all = allEpisodes(), seq = ep.seq || 0;
  const before = rvRanks(all.filter((e) => (e.seq || 0) < seq && e.id !== ep.id));
  const after = rvRanks(all.filter((e) => (e.seq || 0) < seq || e.id === ep.id));
  const sung = new Set((ep.covers || []).map((c) => artistKey(c.artist)).filter(Boolean));
  // the top 10 after the episode, plus the episode's artists that stayed below it
  const keys = after.list.slice(0, RV_TOP).map((a) => a.key);
  for (const k of [...sung].sort((x, y) => after.map.get(x).pos - after.map.get(y).pos)) if (!keys.includes(k)) keys.push(k);
  const rows = keys.map((k) => ({ key: k, name: after.map.get(k).name, b: before.map.get(k) || null, a: after.map.get(k), sung: sung.has(k) }));
  return { rows, sung };
}
let rvTimer = null;
function openReveal(ep, opener) {
  closeReveal();
  const { rows } = rvData(ep);
  const m = document.createElement("div");
  m.id = "reveal"; m.className = "rk-back"; m._back = opener || null; m._ep = ep;
  m.innerHTML = `<div class="rk-box" role="dialog" aria-modal="true" aria-labelledby="rk-title">
    <div class="rk-head"><div><p class="rk-kicker">Como ficou o ranking</p><h2 id="rk-title">${esc(epLabel(ep))}${ep.guest ? " · " + esc(ep.guest) : ""}</h2></div>
      <div class="rk-acts"><button class="btn sm" type="button" data-rv="again">▶ De novo</button><button class="icon-btn a-card-x" type="button" data-rv="close" aria-label="Fechar" title="Fechar (Esc)">×</button></div></div>
    <ol class="rk-list" style="height:${rows.length * RV_ROW}px" aria-live="polite">${rows.map((r) => `<li class="rk-row${r.sung ? " sung" : ""}" data-k="${esc(r.key)}">
      <span class="rk-pos"></span>${avatarHtml({ type: "artist", name: r.name, label: r.name })}<b class="rk-name">${esc(r.name)}</b><span class="rk-move"></span><span class="rk-n"></span></li>`).join("")}</ol>
    <p class="hint rk-note">Destacados: artistas cantados neste episódio. Contagem com feats, como no Ranking.</p>
  </div>`;
  document.body.appendChild(m);
  document.documentElement.classList.add("sc-open");
  hydrateArt();
  m.querySelector('[data-rv="close"]').focus();
  rvPlay(m, rows);
}
// step 1: everyone where they were before the episode; step 2: where they are after it
function rvPlay(m, rows) {
  clearTimeout(rvTimer);
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const beforeOrder = [...rows].sort((x, y) => (x.b ? x.b.pos : 1e9) - (y.b ? y.b.pos : 1e9) || byName(x.name, y.name));
  const els = new Map([...m.querySelectorAll(".rk-row")].map((li) => [li.dataset.k, li]));
  m.classList.remove("after");
  beforeOrder.forEach((r, i) => {
    const li = els.get(r.key);
    li.classList.toggle("fresh", !r.b);
    li.style.transform = `translateY(${i * RV_ROW}px)`;
    li.querySelector(".rk-pos").textContent = r.b ? r.b.pos + "º" : "—";
    li.querySelector(".rk-n").textContent = r.b ? r.b.n : 0;
    li.querySelector(".rk-move").textContent = "";
  });
  const step2 = () => {
    m.classList.add("after");
    rows.forEach((r, i) => {
      const li = els.get(r.key);
      li.classList.remove("fresh");
      li.style.transform = `translateY(${i * RV_ROW}px)`;
      li.querySelector(".rk-pos").textContent = r.a.pos + "º";
      li.querySelector(".rk-n").textContent = r.a.n;
      const mv = li.querySelector(".rk-move"), up = r.b ? r.b.pos - r.a.pos : null;
      mv.className = "rk-move " + (up === null ? "new" : up > 0 ? "up" : up < 0 ? "down" : "same");
      mv.textContent = up === null ? "novo" : up > 0 ? "▲" + up : up < 0 ? "▼" + -up : "=";
    });
  };
  if (calm) step2(); else rvTimer = setTimeout(step2, 1300);
}
function closeReveal() {
  clearTimeout(rvTimer);
  const m = $("#reveal"); if (!m) return;
  const back = m._back; m.remove(); document.documentElement.classList.remove("sc-open");
  if (back && document.body.contains(back)) back.focus();
}
document.addEventListener("click", (ev) => {
  const open = ev.target.closest && ev.target.closest("[data-reveal]");
  if (open) { const ep = state.eps.get(open.dataset.reveal); if (ep) openReveal(ep, open); return; }
  const m = $("#reveal"); if (!m) return;
  if (ev.target === m) { closeReveal(); return; }
  const b = ev.target.closest && ev.target.closest("#reveal [data-rv]"); if (!b) return;
  if (b.dataset.rv === "close") closeReveal();
  else if (b.dataset.rv === "again") rvPlay(m, rvData(m._ep).rows);
});
document.addEventListener("keydown", (ev) => {
  if (!$("#reveal")) return;
  if (ev.key === "Escape") { ev.stopPropagation(); closeReveal(); }
  else if (ev.key === "Tab") { ev.preventDefault(); const f = [...document.querySelectorAll("#reveal [data-rv]")]; const i = f.indexOf(document.activeElement); f[(i + (ev.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
}, true);
