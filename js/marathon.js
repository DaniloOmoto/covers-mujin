// ---------------------------------------------------------------- marathon guide (Episódios)
// Recaps and specials that won't be watched are marked once (saved on the server) and don't count as missing.
state.mara = { skip: new Map(), lastEp: 0 };
async function loadMarathon(force = false) {
  if (!force && state.loaded && state.mara && (state.mara.skip.size > 0 || state.mara.lastEp > 0)) return;
  try {
    const r = await fetch(edUrl("/api/settings"), { cache: "no-store" }); if (!r.ok) return;
    const j = await r.json(), m = (j && j.marathon) || {};
    state.mara = { skip: new Map((m.skip || []).map((s) => [s.n, s.note || ""])), lastEp: m.lastEp || 0 };
    renderMarathon();
  } catch (e) {}
}
async function saveMarathon(msg) {
  const m = { skip: [...state.mara.skip].map(([n, note]) => (note ? { n, note } : { n })), ...(state.mara.lastEp ? { lastEp: state.mara.lastEp } : {}) };
  try { await api("/api/settings", { method: "PUT", body: JSON.stringify({ marathon: m }) }); if (msg) toast(msg); }
  catch (e) { toast(e.status === 401 ? "Entre com a senha para salvar." : "Não foi possível salvar: " + e.message); loadMarathon(); }
}
loadMarathon();
function marathonHtml() {
  const eps = allEpisodes(), have = new Map(), skip = state.mara.skip;
  for (const e of eps) { const n = R.epNumber(e); if (n != null) have.set(n, e); }
  if (!have.size) return "";
  const stored = Math.max(Number(lsGet("mujin_lastep", "")) || 0, state.mara.lastEp || 0);
  const total = Math.max(stored, ...have.keys());
  const missing = [], skipped = [];
  for (let n = 1; n <= total; n++) if (!have.has(n)) (skip.has(n) ? skipped : missing).push(n);
  const counted = total - skipped.length, seen = counted - missing.length, pct = counted ? Math.floor((seen / counted) * 100) : 100; // never "100%" while something is missing
  const blocks = []; for (let s = 1; s <= total; s += 50) blocks.push([s, Math.min(total, s + 49)]);
  // ranges of missing episodes, for a short summary
  const ranges = []; for (const n of missing) { const r = ranges[ranges.length - 1]; if (r && r[1] === n - 1) r[1] = n; else ranges.push([n, n]); }
  const open = state.maraOpen !== false;
  const skipTxt = skipped.length ? ` · ${plural(skipped.length, "recap/especial não conta", "recaps/especiais não contam")}` : "";
  return `<details class="panel mara"${open ? " open" : ""}><summary><b>Guia de maratona</b> <span class="hint">${seen} de ${counted} episódios vistos (${pct}%)${missing.length ? ` · faltam ${missing.length}` : " · tudo visto!"}${skipTxt}</span></summary>
    <div class="mara-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    ${missing.length ? `<p class="mara-next">Próximo a assistir: <button class="btn sm" type="button" data-act="mara-ep" data-n="${missing[0]}">Ep. ${missing[0]}</button>
      <span class="hint">Faltam: ${ranges.slice(0, 8).map(([a, b]) => (a === b ? `Ep. ${a}` : `Ep. ${a}–${b}`)).join(", ")}${ranges.length > 8 ? ` e mais ${ranges.length - 8} trechos` : ""}</span></p>` : ""}
    <div class="mara-grid" role="list" aria-label="Episódios de 1 a ${total}: vistos, que faltam e que não contam">${blocks.map(([a, b]) => `<div class="mara-row"><span class="mara-lbl">${a}–${b}</span><div class="mara-cells">${Array.from({ length: b - a + 1 }, (_, i) => {
      const n = a + i, e = have.get(n), sk = !e && skip.has(n);
      const t = e ? `Ep. ${n} · ${e.guest || "sem convidado"} · visto` : sk ? `Ep. ${n} · ${skip.get(n) || "recap/especial"} · não conta` : `Ep. ${n} · ainda não visto`;
      return `<button type="button" role="listitem" class="mc${e ? " on" : sk ? " skip" : ""}${n % 10 === 0 ? " ten" : ""}" data-act="mara-ep" data-n="${n}" title="${esc(t)}" aria-label="${esc(t)}"></button>`;
    }).join("")}</div></div>`).join("")}</div>
    <p class="mara-key hint"><span><i class="mc on"></i>visto</span><span><i class="mc"></i>falta</span><span><i class="mc skip"></i>recap/especial (não conta)</span>${skipped.length ? `<span>Não contam: ${skipped.map((n) => `Ep. ${n}${skip.get(n) ? ` (${esc(skip.get(n))})` : ""}`).join(", ")}</span>` : ""}</p>
    <p class="hint mara-foot">Clique num quadrado cheio para abrir o episódio${state.canEdit ? ". Num vazio, você escolhe entre cadastrar o episódio ou marcá-lo como recap/especial, que não será assistido e sai da conta" : ""}.
      <label class="mara-total">Episódios lançados até agora: <input type="number" id="mara-total" min="${Math.max(...have.keys())}" max="9999" value="${total}" inputmode="numeric"></label></p>
  </details>`;
}
function renderMarathon() {
  const box = $("#e-marathon"); if (!box) return;
  box.innerHTML = state.loaded ? marathonHtml() : "";
}
function maraMenu(btn, n) {
  let m = $("#guest-menu");
  if (!m) { m = document.createElement("div"); m.id = "guest-menu"; m.className = "g-menu"; m.setAttribute("role", "menu"); document.body.appendChild(m); }
  const sk = state.mara.skip.has(n);
  m.innerHTML = `<p class="g-menu-h">Ep. ${n}${sk ? ` · ${esc(state.mara.skip.get(n) || "recap/especial")}` : " · ainda não visto"}</p>`
    + (sk ? `<button type="button" role="menuitem" data-mara="unskip" data-n="${n}">Voltar a contar <small>passa a aparecer como “falta assistir”</small></button>`
      : `<button type="button" role="menuitem" data-mara="new" data-n="${n}">Cadastrar o Ep. ${n}</button>
         <button type="button" role="menuitem" data-mara="skip" data-n="${n}" data-note="Recap">Marcar como recap <small>não será assistido e não conta</small></button>
         <button type="button" role="menuitem" data-mara="skip" data-n="${n}" data-note="Especial">Marcar como especial sem covers</button>`);
  m.hidden = false;
  const r = btn.getBoundingClientRect(), w = Math.min(260, window.innerWidth - 16);
  m.style.width = w + "px";
  m.style.left = Math.max(8, Math.min(r.left - w / 2, window.innerWidth - w - 8)) + window.scrollX + "px";
  m.style.top = r.bottom + window.scrollY + 6 + "px";
  m.querySelector("button").focus();
}
document.addEventListener("click", (ev) => {
  const it = ev.target.closest && ev.target.closest("#guest-menu [data-mara]");
  if (it) {
    ev.stopImmediatePropagation(); closeGuestMenu();
    const n = Number(it.dataset.n), act = it.dataset.mara;
    if (act === "new") { openForm(null); setTimeout(() => { const f = $("#f-num"); if (f) { f.value = n; if (state.editing) state.editing.num = String(n); const g = $("#f-guest"); if (g) g.focus(); } }, 80); return; }
    if (act === "skip") state.mara.skip.set(n, it.dataset.note || "");
    else state.mara.skip.delete(n);
    renderMarathon();
    saveMarathon(act === "skip" ? `Ep. ${n} marcado como ${(it.dataset.note || "recap").toLowerCase()}: não conta mais como faltando.` : `Ep. ${n} volta a contar.`);
    return;
  }
  const b = ev.target.closest && ev.target.closest('[data-act="mara-ep"]'); if (!b) return;
  const n = Number(b.dataset.n), e = allEpisodes().find((x) => R.epNumber(x) === n);
  if (e) { location.hash = "episodio/" + encodeURIComponent(e.id); return; }
  if (!state.canEdit) { toast(state.mara.skip.has(n) ? `O Ep. ${n} é ${(state.mara.skip.get(n) || "recap").toLowerCase()} e não conta.` : `O Ep. ${n} ainda não foi cadastrado.`); return; }
  ev.stopImmediatePropagation(); maraMenu(b, n);
}, true);
document.addEventListener("change", (ev) => {
  if (ev.target.id !== "mara-total") return;
  const v = Number(ev.target.value); if (!(v > 0 && v < 10000)) return;
  lsSet("mujin_lastep", String(v));
  if (state.canEdit) { state.mara.lastEp = v; saveMarathon(); }
  setTimeout(renderMarathon, 0);
});
document.addEventListener("toggle", (ev) => { if (ev.target.classList && ev.target.classList.contains("mara")) state.maraOpen = ev.target.open; }, true);

// ---------------------------------------------------------------- group vs group ("gêmeos musicais")
function groupLevelData() {
  const names = bestNames(), records = [], info = new Map(), songInfo = new Map();
  for (const ep of allEpisodes()) {
    const us = guestUnits(ep, "group").filter((u) => u.group); if (!us.length) continue;
    const who = new Map(guestUnits(ep, "guest").filter((u) => u.group).map((u) => [u.group.id, u.name]));
    for (const p of performances(ep)) {
      const mk = artistKey(p.main.artist), sk = songKey(p.song);
      if (sk) songInfo.set(mk + "|" + sk, { title: p.song, artist: names.get(mk) || p.main.artist });
      for (const u of us) {
        const gi = info.get(u.group.id) || { g: u.group, eps: new Set(), artists: new Set(), songs: 0 };
        gi.eps.add(ep.id); gi.artists.add(mk); gi.songs++; info.set(u.group.id, gi);
        records.push({ unit: u.group.id, ep: ep.id, artist: mk, song: sk || null, who: who.get(u.group.id) || u.name });
        for (const f of p.feats) { records.push({ unit: u.group.id, ep: ep.id, artist: artistKey(f.artist), song: null }); gi.artists.add(artistKey(f.artist)); }
      }
    }
  }
  return { names, records, info, songInfo };
}
function twinsHtml() {
  const d = groupLevelData();
  const ids = [...d.info.keys()].filter((id) => d.info.get(id).songs >= 2).sort((a, b) => byName(d.info.get(a).g.name, d.info.get(b).g.name));
  if (ids.length < 2) return `<div class="empty"><p>É preciso ter pelo menos dois grupos cadastrados com covers para comparar.</p></div>`;
  const pairs = R.unitPairs(d.records).filter((p) => ids.includes(p.a) && ids.includes(p.b));
  const pct = (p) => Math.round(p.affinity * 100);
  const gname = (id) => d.info.get(id).g.name;
  if (!state.twinA || !ids.includes(state.twinA)) state.twinA = pairs[0] ? pairs[0].a : ids[0];
  if (!state.twinB || !ids.includes(state.twinB) || state.twinB === state.twinA) state.twinB = pairs[0] && pairs[0].a === state.twinA ? pairs[0].b : ids.find((x) => x !== state.twinA);
  const opt = (sel) => ids.map((id) => `<option value="${esc(id)}"${id === sel ? " selected" : ""}>${esc(gname(id))}</option>`).join("");
  let html = `<section class="panel"><div class="panel-head"><h2>Grupo × grupo</h2><span class="hint">quais grupos têm o repertório mais parecido no programa</span></div>
    <div class="tw-pick"><select id="tw-a" aria-label="Grupo A">${opt(state.twinA)}</select><span class="tw-vs">×</span><select id="tw-b" aria-label="Grupo B">${opt(state.twinB)}</select>
      <button class="btn sm ghost" type="button" data-act="tw-swap" title="Inverter">⇄</button></div>
    ${twinDetail(d, state.twinA, state.twinB, pairs)}</section>`;
  const top = pairs.filter((p) => p.sameSong.length + p.artistOnly.length >= 2).sort((x, y) => y.affinity - x.affinity || y.score - x.score).slice(0, 12);
  html += `<section class="panel"><div class="panel-head"><h2>Gêmeos musicais</h2><span class="hint">pares de grupos com mais em comum</span></div>
    ${top.length ? `<ol class="tw-top">${top.map((p) => `<li><button type="button" class="tw-row" data-act="tw-open" data-a="${esc(p.a)}" data-b="${esc(p.b)}">
      <span class="tw-names"><b>${esc(gname(p.a))}</b> ${genBadge(d.info.get(p.a).g)}<span class="hint">×</span><b>${esc(gname(p.b))}</b> ${genBadge(d.info.get(p.b).g)}</span>
      <span class="cx-bar" aria-hidden="true"><i style="width:${Math.min(100, pct(p) * 2)}%"></i></span>
      <span class="tw-n"><b>${pct(p)}%</b> <small>${p.sameSong.length + p.artistOnly.length} em comum${p.sameSong.length ? ` · ${p.sameSong.length} ♪ igua${p.sameSong.length === 1 ? "l" : "is"}` : ""}</small></span></button></li>`).join("")}</ol>`
      : `<p class="hint">Ainda não há grupos com pelo menos duas coisas em comum.</p>`}
    <p class="hint">Semelhança = músicas e artistas em comum (em episódios diferentes) ÷ todos os artistas que os dois grupos já cantaram. Cada grupo soma tudo o que os integrantes cantaram.</p></section>`;
  return html;
}
function twinDetail(d, a, b, pairs) {
  const p = pairs.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  const A = d.info.get(a), B = d.info.get(b);
  const onlyA = [...A.artists].filter((k) => !B.artists.has(k)), onlyB = [...B.artists].filter((k) => !A.artists.has(k));
  const sharedArt = p ? p.artistOnly : [];
  const proof = (key, isSong) => {
    const recs = d.records.filter((r) => (isSong ? r.artist + "|" + r.song === key : r.artist === key && r.song) && (r.unit === a || r.unit === b));
    return recs.map((r) => { const ep = state.eps.get(r.ep); return ep ? `<a class="x-ep" href="#episodio/${esc(encodeURIComponent(ep.id))}" title="${esc(ep.guest)}">${esc(r.who || "")} · ${esc(epLabel(ep))}${isSong ? "" : ` · ${esc((d.songInfo.get(r.artist + "|" + r.song) || {}).title || "")}`}</a>` : ""; }).join("");
  };
  const pc = p ? Math.round(p.affinity * 100) : 0;
  return `<div class="tw-sum"><div class="tw-big">${pc}%<small>de semelhança</small></div>
      <div class="tw-facts"><span><b>${p ? p.sameSong.length : 0}</b> ${p && p.sameSong.length === 1 ? "música igual" : "músicas iguais"}</span><span><b>${sharedArt.length}</b> artistas em comum (músicas diferentes)</span>
      <span><b>${onlyA.length}</b> artistas só de ${esc(A.g.name)}</span><span><b>${onlyB.length}</b> só de ${esc(B.g.name)}</span>${p && p.together.length ? `<span><b>${p.together.length}</b> cantadas juntas no mesmo episódio</span>` : ""}</div></div>
    ${p && p.sameSong.length ? `<h3 class="g-sim-h">♪ Mesmas músicas</h3><ul class="tw-list">${p.sameSong.map((k) => { const s = d.songInfo.get(k) || { title: k, artist: "" }; return `<li><b>${esc(s.title)}</b> <span class="hint">· ${artistLink(s.artist)}</span><span class="tw-proof">${proof(k, true)}</span></li>`; }).join("")}</ul>` : ""}
    ${sharedArt.length ? `<h3 class="g-sim-h">Mesmo artista, músicas diferentes</h3><ul class="tw-list">${sharedArt.map((k) => `<li>${miniArtist(d.names.get(k) || k)}<span class="tw-proof">${proof(k, false)}</span></li>`).join("")}</ul>` : ""}
    ${!p ? `<p class="hint">${esc(A.g.name)} e ${esc(B.g.name)} ainda não cantaram nenhuma música ou artista em comum (em episódios diferentes).</p>` : ""}`;
}
document.addEventListener("change", (ev) => {
  if (ev.target.id === "tw-a" || ev.target.id === "tw-b") { state[ev.target.id === "tw-a" ? "twinA" : "twinB"] = ev.target.value; renderConnections(); hydrateArt(); }
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="tw-open"], [data-act="tw-swap"]'); if (!b) return;
  if (b.dataset.act === "tw-swap") [state.twinA, state.twinB] = [state.twinB, state.twinA];
  else { state.twinA = b.dataset.a; state.twinB = b.dataset.b; }
  renderConnections(); hydrateArt();
  const t = $(".tw-pick"); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "center" });
});
