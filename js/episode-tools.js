// ======================================================================
// Official titles, reordering rows, auto-covers filter, marathon guide,
// group vs group, clickable guests.
// ======================================================================

// ---------------------------------------------------------------- official titles (Deezer / iTunes) for new songs
const trackCache = new Map(); // "artist|q" -> { loading, tracks, error }
let trackTimer = 0, trackPending = "";
function officialTracks(artist, q) {
  const k = R.squash(artist) + "|" + R.norm(q);
  const hit = trackCache.get(k);
  if (hit) return hit;
  const st = { loading: true, tracks: [] };
  // only the last thing typed is fetched; a search that was waiting is dropped so it can run again later
  clearTimeout(trackTimer); if (trackPending) trackCache.delete(trackPending);
  trackCache.set(k, st); trackPending = k;
  trackTimer = setTimeout(async () => {
    trackPending = "";
    try {
      const r = await fetch("/api/artwork?" + new URLSearchParams({ tracks: "1", artist, q }));
      const j = await r.json().catch(() => ({}));
      if (r.status === 503) st.error = "O serviço de músicas pediu uma pausa. Tente de novo em instantes.";
      else if (!r.ok) st.error = "Não foi possível buscar o título oficial agora.";
      st.tracks = j.tracks || [];
      if (!st.error && !st.tracks.length) st.error = `Nenhuma faixa de ${artist} com “${q}” no Deezer/iTunes.`;
    } catch (e) { st.error = "Sem conexão para buscar o título oficial."; }
    st.loading = false;
    if (st.error && /pausa|conexão|agora/.test(st.error)) setTimeout(() => trackCache.delete(k), 15000); // try again later
    if (combo.input && R.norm(combo.input.value.trim()) === R.norm(q)) renderCombo();
  }, 380);
  return st;
}

// ---------------------------------------------------------------- reorder songs in the episode form
// A song moves together with its feat rows.
function rowBlock(row) { const b = [row]; let n = row.nextElementSibling; while (n && n.classList.contains("feat")) { b.push(n); n = n.nextElementSibling; } return b; }
function moveSong(row, dir) {
  if (!row || row.classList.contains("feat")) return;
  const block = rowBlock(row), box = row.parentElement;
  if (dir < 0) {
    let prev = row.previousElementSibling; while (prev && prev.classList.contains("feat")) prev = prev.previousElementSibling;
    if (!prev || !prev.classList.contains("cover-row")) return;
    for (const r of block) box.insertBefore(r, prev);
  } else {
    const last = block[block.length - 1], next = last.nextElementSibling;
    if (!next || !next.classList.contains("cover-row")) return;
    const after = rowBlock(next); const anchor = after[after.length - 1].nextElementSibling;
    for (const r of block) box.insertBefore(r, anchor);
  }
  renumberRows();
  const btn = row.querySelector(`[data-act="${dir < 0 ? "row-up" : "row-down"}"]`); if (btn) btn.focus();
  const n = [...box.querySelectorAll(".cover-row:not(.feat)")].indexOf(row) + 1;
  const live = $("#f-live-msg"); if (live) live.textContent = `Música movida para a posição ${n}.`;
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="row-up"], [data-act="row-down"]');
  if (b) moveSong(b.closest(".cover-row"), b.dataset.act === "row-up" ? -1 : 1);
});
document.addEventListener("keydown", (ev) => {
  if (!ev.altKey || (ev.key !== "ArrowUp" && ev.key !== "ArrowDown")) return;
  const row = ev.target.closest && ev.target.closest("#cover-rows .cover-row"); if (!row) return;
  ev.preventDefault();
  const main = row.classList.contains("feat") ? (() => { let p = row.previousElementSibling; while (p && p.classList.contains("feat")) p = p.previousElementSibling; return p; })() : row;
  moveSong(main, ev.key === "ArrowUp" ? -1 : 1);
  const f = ev.target; setTimeout(() => f.focus(), 0);
}, true);

// ---------------------------------------------------------------- auto-covers (the guest singing their own or their group's song)
const selfMemo = new WeakMap();
function selfNames(ep) {
  if (selfMemo.has(ep)) return selfMemo.get(ep);
  const out = new Set(), add = (x) => { const k = gsq(x); if (k && k.length >= 2) out.add(k); };
  for (const p of parseGuest(ep.guest, [...state.groups.values()])) {
    if (p.group) {
      [p.group.name, ...(p.group.aliases || [])].forEach(add);
      if (p.member) { add(p.member); const i = memberIndex(p.member, p.group.members || []); if (i >= 0) memberNames(p.group.members[i]).forEach((n) => out.add(n)); }
    } else if (p.member) add(p.member);
  }
  // groups that aren't registered: "Oh My Girl Seunghee" -> "Oh My Girl", "Seunghee"
  for (const part of guestParts(ep.guest)) {
    const w = part.split(/\s+/);
    for (let i = 1; i < w.length; i++) { add(w.slice(0, i).join(" ")); add(w.slice(i).join(" ")); }
    add(part);
  }
  selfMemo.set(ep, out);
  return out;
}
const isSelf = (ep, artist) => { const s = selfNames(ep), a = gsq(artist), b = gsq(String(artist || "").replace(/\(.*?\)/g, "")); return s.has(a) || s.has(b); };
// Episodes with every performance of the guest's own songs removed (main artist or a feat is the guest).
function withoutSelfCovers(eps) {
  return eps.map((ep) => {
    const keep = [];
    for (const p of performances(ep)) if (!isSelf(ep, p.main.artist) && !p.feats.some((f) => isSelf(ep, f.artist))) keep.push(p.main, ...p.feats);
    return keep.length === (ep.covers || []).length ? ep : { ...ep, covers: keep };
  });
}
try { state.noSelf = localStorage.getItem("mujin_noself") === "1"; } catch (e) {}
document.addEventListener("change", (ev) => {
  if (ev.target.id === "r-noself") { state.noSelf = ev.target.checked; lsSet("mujin_noself", state.noSelf ? "1" : "0"); state.page = 1; state.openKey = null; render(); }
});
