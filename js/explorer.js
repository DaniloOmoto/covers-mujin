// ======================================================================
// Explorador musical: pick one guest, see a map of their connections,
// and open the episodes that prove each one.
// ======================================================================
function xData() {
  const names = bestNames(), units = new Map(), records = [], songInfo = new Map(), epById = new Map();
  for (const ep of allEpisodes()) {
    epById.set(ep.id, ep);
    const us = guestUnits(ep, "guest"); if (!us.length) continue;
    for (const u of us) { const cur = units.get(u.key) || { ...u, eps: new Set(), covers: 0 }; cur.eps.add(ep.id); units.set(u.key, cur); }
    for (const p of performances(ep)) {
      const mk = artistKey(p.main.artist), sk = songKey(p.song);
      if (sk) songInfo.set(mk + "|" + sk, { title: p.song, artist: names.get(mk) || p.main.artist });
      for (const u of us) {
        units.get(u.key).covers++;
        records.push({ unit: u.key, ep: ep.id, artist: mk, song: sk || null });
        for (const f of p.feats) records.push({ unit: u.key, ep: ep.id, artist: artistKey(f.artist), song: null });
      }
    }
  }
  return { names, units, records, songInfo, epById };
}
const xSong = (d, key) => d.songInfo.get(key) || { title: key.split("|")[1] || key, artist: d.names.get(key.split("|")[0]) || "" };
const xUnitName = (d, k) => (d.units.get(k) || { name: k }).name;
function xEpRow(d, epId, who, what) {
  const ep = d.epById.get(epId); if (!ep) return "";
  const when = R.validDate(ep.videoDate) ? fmtDate(ep.videoDate) : "";
  return `<li><a class="x-ep" href="#episodio/${esc(encodeURIComponent(ep.id))}">${esc(epLabel(ep))}</a><span>${who ? `<b>${esc(who)}</b> · ` : ""}${what}</span><span class="hint">${when}</span></li>`;
}

function renderExplorer(box) {
  const d = xData();
  xBuildIndex(d);
  const all = [...d.units.values()].sort((a, b) => byName(a.name, b.name));
  if (state.xUnit && !d.units.has(state.xUnit)) state.xUnit = "";
  const me = state.xUnit;
  // picker: guests grouped by band, solo guests at the end
  const byGroup = new Map();
  for (const u of all) { const g = u.group ? u.group.name : "Solistas e outros"; if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push(u); }
  const groupsSorted = [...byGroup.keys()].sort((a, b) => (a === "Solistas e outros") - (b === "Solistas e outros") || byName(a, b));
  let html = `<section class="panel x-head"><div class="panel-head"><h2>Explorador musical</h2>
      <label class="tt-sort">Integrante <select id="x-unit"><option value="">Escolha…</option>${groupsSorted.map((g) => `<optgroup label="${esc(g)}">${byGroup.get(g).map((u) => `<option value="${esc(u.key)}"${u.key === me ? " selected" : ""}>${esc(u.name)}</option>`).join("")}</optgroup>`).join("")}</select></label></div>
    <div class="x-search"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input type="search" id="x-search" placeholder="Buscar integrante, artista ou música" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="x-results" aria-autocomplete="list" value="${esc(state.xQ || "")}">
      <div class="x-results" id="x-results" role="listbox" hidden></div></div>
    ${xFindHtml(d)}
    <p class="hint">Escolha um integrante para ver quem cantou as mesmas músicas, os artistas originais que se repetem e os grupos com mais afinidade. Clique numa ligação para ver os episódios que comprovam.</p>`;
  if (!me) {
    // suggestions: the guests with the most connections
    const cnt = new Map();
    for (const p of R.unitPairs(d.records)) if (p.sameSong.length || p.artistOnly.length) { cnt.set(p.a, (cnt.get(p.a) || 0) + 1); cnt.set(p.b, (cnt.get(p.b) || 0) + 1); }
    const scored = all.map((u) => ({ u, n: cnt.get(u.key) || 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || byName(a.u.name, b.u.name)).slice(0, 10);
    html += scored.length ? `<div class="x-suggest"><span class="hint">Mais conectados:</span>${scored.map((x) => `<button class="u-chip x-pick" type="button" data-act="x-go" data-v="${esc(x.u.key)}">${esc(x.u.name)}<small>${x.n}</small></button>`).join("")}</div>` : "";
    box.innerHTML = html + `</section>`; return;
  }
  const meU = d.units.get(me);
  const groupOf = (k) => (d.units.get(k) && d.units.get(k).group ? d.units.get(k).group.id : null);
  const x = R.explore(d.records, me, groupOf);
  state.xData = { d, x, me };
  const sameSongs = x.guests, recurring = x.artists.filter((a) => a.guests > 0), only = x.artists.filter((a) => !a.guests), groups = x.groups;
  html += `<div class="x-me">${avatarHtml({ type: "guest", name: meU.name, label: meU.name })}<div><b>${esc(meU.name)}</b>${genShort(meU.gens)}<small>${plural(meU.eps.size, "episódio", "episódios")} · ${plural(meU.covers, "música", "músicas")}</small></div>
    <div class="x-stats"><span><b>${sameSongs.length}</b> com músicas iguais</span><span><b>${recurring.length}</b> artistas recorrentes</span><span><b>${groups.length}</b> grupos com afinidade</span></div></div></section>`;
  if (!sameSongs.length && !recurring.length && !groups.length) {
    box.innerHTML = html + `<div class="empty"><p>${esc(meU.name)} ainda não tem nenhuma música ou artista em comum com outros convidados.</p></div>`; return;
  }
  html += `<div class="x-body"><section class="panel x-map-panel"><div class="x-map" id="x-map"></div>
      <div class="graph-legend" aria-hidden="true"><span><i class="lg guest"></i>Mesmas músicas</span><span><i class="lg artist"></i>Artista recorrente</span><span><i class="lg grp"></i>Grupo com afinidade</span><span class="hint">Linha mais grossa = mais em comum. Clique para ver as provas.</span></div></section>
    <aside class="panel x-proof" id="x-proof" aria-live="polite"></aside></div>`;
  // lists (same content as the map, complete)
  const sel = state.xSel || "";
  const item = (kind, key, label, meta, extra = "") => `<li><button type="button" class="x-item${sel === kind + ":" + key ? " on" : ""}" data-act="x-rel" data-kind="${kind}" data-key="${esc(key)}"><span class="x-l">${label}</span><span class="hint">${meta}</span>${extra}</button></li>`;
  html += `<div class="x-lists">
    <section class="panel"><div class="panel-head"><h2>Cantaram as mesmas músicas</h2><span class="pill">${sameSongs.length}</span></div>
      ${sameSongs.length ? `<ul class="x-list">${sameSongs.map((g) => item("guest", g.unit, esc(xUnitName(d, g.unit)) + genShort((d.units.get(g.unit) || {}).gens), [g.apart ? plural(g.apart, "música", "músicas") : "", g.together ? `${g.together} junto${g.together > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · "), `<span class="x-sub">${g.songs.map((s) => esc(xSong(d, s.song).title)).join(", ")}</span>`)).join("")}</ul>` : `<p class="hint">Ninguém mais cantou as mesmas músicas.</p>`}</section>
    <section class="panel"><div class="panel-head"><h2>Artistas originais recorrentes</h2><span class="pill">${recurring.length}</span></div>
      ${recurring.length ? `<ul class="x-list">${recurring.map((a) => item("artist", a.artist, `${avatarHtml({ type: "artist", name: d.names.get(a.artist) || a.artist, label: d.names.get(a.artist) || a.artist })}${esc(d.names.get(a.artist) || a.artist)}`, `+${plural(a.guests, "convidado", "convidados")}`)).join("")}</ul>` : `<p class="hint">Nenhum artista de ${esc(meU.name)} foi cantado por outro convidado.</p>`}
      ${only.length ? `<p class="hint">Só ${esc(meU.name)} cantou: ${only.map((a) => artistLink(d.names.get(a.artist) || a.artist)).join(", ")}.</p>` : ""}</section>
    <section class="panel"><div class="panel-head"><h2>Grupos com mais afinidade</h2><span class="pill">${groups.length}</span></div>
      ${groups.length ? `<ul class="x-list">${groups.map((g) => { const grp = state.groups.get(g.group); return item("group", g.group, esc(grp ? grp.name : g.group) + (grp ? genBadge(grp) : ""), [g.songs.length ? plural(g.songs.length, "música", "músicas") : "", g.artists.length ? plural(g.artists.length, "artista", "artistas") : ""].filter(Boolean).join(" + "), `<span class="x-sub">${g.members.map((m) => esc(xUnitName(d, m.unit))).join(", ")}</span>`); }).join("")}</ul>` : `<p class="hint">Nenhum outro grupo tem músicas ou artistas em comum com ${esc(meU.name)}.</p>`}
      <p class="hint">Afinidade: cada música igual vale 2, cada artista em comum (com músicas diferentes) vale 1. Duetos no mesmo episódio não contam.</p></section>
  </div>`;
  box.innerHTML = html;
  drawExplorerMap(d, x, meU);
  showProof(sel);
}

// Map: the guest in the middle, linked to three bands — recurring artists on top, guests with the same songs
// on the left, groups with affinity on the right (on phones: artists on top, guests and groups in rows below).
function drawExplorerMap(d, x, meU) {
  const el = $("#x-map"); if (!el) return;
  const W = Math.max(300, el.clientWidth || 760), narrow = W < 600;
  const maxN = narrow ? 5 : 8;
  const sec = {
    guest: { items: x.guests.slice(0, maxN).map((g) => ({ key: g.unit, label: xUnitName(d, g.unit), w: g.apart * 2 + g.together, sub: plural(g.songs.length, "música", "músicas") })), more: Math.max(0, x.guests.length - maxN), title: "Mesmas músicas" },
    artist: { items: x.artists.filter((a) => a.guests).slice(0, maxN).map((a) => ({ key: a.artist, label: d.names.get(a.artist) || a.artist, w: a.guests, sub: "+" + plural(a.guests, "conv.", "conv.") })), more: Math.max(0, x.artists.filter((a) => a.guests).length - maxN), title: "Artistas recorrentes" },
    group: { items: x.groups.slice(0, maxN).map((g) => ({ key: g.group, label: (state.groups.get(g.group) || { name: g.group }).name, w: g.score, sub: plural(g.score, "ponto", "pontos") })), more: Math.max(0, x.groups.length - maxN), title: "Grupos com afinidade" },
  };
  const maxW = Math.max(1, ...Object.values(sec).flatMap((s) => s.items.map((i) => i.w)));
  // positions
  const pos = [], cut = (t, n) => (t.length > n ? t.slice(0, Math.max(1, n - 1)) + "…" : t);
  let H, cx, cy;
  const row = (kind, y, x0, x1, labelBelow) => {
    const s = sec[kind], n = s.items.length; if (!n) return;
    // each item gets an equal slot; the name is cut to fit its slot
    const slot = (x1 - x0) / n, chars = Math.max(5, Math.floor((slot - 6) / 7.6));
    s.items.forEach((it, i) => pos.push({ kind, it, x: x0 + slot * (i + 0.5), y, lx: 0, ly: labelBelow ? 26 : -20, anchor: "middle", label: cut(it.label, chars), subY: labelBelow ? 39 : -33 }));
  };
  const col = (kind, x, y0, y1, side) => {
    const s = sec[kind], n = s.items.length; if (!n) return;
    const step = n > 1 ? (y1 - y0) / (n - 1) : 0;
    s.items.forEach((it, i) => pos.push({ kind, it, x, y: n > 1 ? y0 + step * i : (y0 + y1) / 2, lx: side * 16, ly: 0, anchor: side < 0 ? "end" : "start", label: cut(it.label, 20), subY: 13 }));
  };
  if (narrow) {
    H = 470; cx = W / 2; cy = 200;
    row("artist", 72, 4, W - 4, false);
    row("guest", 300, 4, W - 4, true);
    row("group", 400, 4, W - 4, true);
  } else {
    const rows = Math.max(sec.guest.items.length, sec.group.items.length, 3);
    H = Math.max(420, 170 + rows * 46); cx = W / 2; cy = 120 + (H - 120) / 2;
    row("artist", 70, Math.max(140, W * 0.16), Math.min(W - 140, W * 0.84), false);
    col("guest", 150, 150, H - 40, -1);
    col("group", W - 150, 150, H - 40, 1);
  }
  const sel = state.xSel || "";
  let edges = "", nodes = "";
  pos.forEach((p, i) => {
    const id = p.kind + ":" + p.it.key, on = sel === id, dim = sel && !on ? " dim" : "";
    edges += `<line class="x-edge ${p.kind}${on ? " on" : ""}${dim}" x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke-width="${(1.2 + (p.it.w / maxW) * 5).toFixed(1)}"/>`;
    const r = p.kind === "artist" ? 13 : 11;
    let shape = p.kind === "group" ? `<rect x="-11" y="-11" width="22" height="22" rx="6"/>` : `<circle r="${r}"/>`;
    if (p.kind === "artist") {
      const cur = art.get(artKey({ type: "artist", name: p.it.label }));
      if (cur && cur.url) shape += `<clipPath id="xc-${i}"><circle r="${r - 1.5}"/></clipPath><image href="${esc(cur.url)}" x="${-r + 1.5}" y="${-r + 1.5}" width="${(r - 1.5) * 2}" height="${(r - 1.5) * 2}" clip-path="url(#xc-${i})" preserveAspectRatio="xMidYMid slice"/>`;
    }
    nodes += `<g class="x-node ${p.kind}${on ? " on" : ""}${dim}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" tabindex="0" role="button" data-act="x-rel" data-kind="${p.kind}" data-key="${esc(p.it.key)}" aria-label="${esc(p.it.label)}: ${esc(p.it.sub)}"><title>${esc(p.it.label)} · ${esc(p.it.sub)}</title>${shape}<text x="${p.lx}" y="${p.ly + 4}" text-anchor="${p.anchor}">${esc(p.label)}</text><text class="x-n" x="${p.lx}" y="${p.ly + p.subY - (p.ly ? p.ly : 0) + (p.ly ? 4 : 4)}" text-anchor="${p.anchor}">${esc(p.it.sub)}</text></g>`;
  });
  // band titles and "+N in the lists"
  const label = (txt, x0, y0, anchor) => `<text class="x-sector" x="${x0}" y="${y0}" text-anchor="${anchor}">${txt}</text>`;
  let deco = "";
  const moreTxt = (k) => (sec[k].more ? ` · +${sec[k].more} nas listas` : "");
  if (narrow) {
    deco += label(sec.artist.title + moreTxt("artist"), 8, 14, "start") + label(sec.guest.title + moreTxt("guest"), 8, 266, "start") + label(sec.group.title + moreTxt("group"), 8, 366, "start");
  } else {
    deco += label(sec.artist.title + moreTxt("artist"), W / 2, 14, "middle") + label(sec.guest.title + moreTxt("guest"), 16, 126, "start") + label(sec.group.title + moreTxt("group"), W - 16, 126, "end");
  }
  el.innerHTML = `<svg class="x-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="group" aria-label="Mapa de conexões de ${esc(meU.name)}">${deco}${edges}
    <g class="x-center" transform="translate(${cx},${cy})"><circle r="27"/><text y="4" text-anchor="middle">${esc(cut(meU.members && meU.members[0] ? meU.members[0] : meU.name, 10))}</text></g>${nodes}</svg>`;
}

// The panel with the episodes behind one connection.
function showProof(id) {
  const box = $("#x-proof"); if (!box) return;
  const st = state.xData; if (!st) return;
  const { d, x, me } = st, meName = xUnitName(d, me);
  if (!id) { box.innerHTML = `<h3>Provas</h3><p class="hint">Clique numa ligação do mapa ou num item das listas para ver os episódios que comprovam a relação.</p>`; return; }
  const [kind, ...rest] = id.split(":"), key = rest.join(":");
  let html = "";
  if (kind === "guest") {
    const g = x.guests.find((y) => y.unit === key); if (!g) return showProof("");
    const other = xUnitName(d, key);
    html = `<h3>${esc(meName)} e ${esc(other)}</h3><p class="hint">${plural(g.songs.length, "música em comum", "músicas em comum")}${g.together ? `, ${g.together} cantada${g.together > 1 ? "s" : ""} junto${g.together > 1 ? "s" : ""} no mesmo episódio` : ""}.</p>`;
    for (const s of g.songs) {
      const info = xSong(d, s.song);
      html += `<h4>♪ ${esc(info.title)} <span class="hint">· ${artistLink(info.artist)}</span>${s.apart ? "" : ` <span class="times">juntos</span>`}</h4><ul class="x-eps">${[...new Set([...s.mine, ...s.theirs])].map((e) => {
        const who = [s.mine.includes(e) ? meName : null, s.theirs.includes(e) ? other : null].filter(Boolean).join(" e ");
        return xEpRow(d, e, who, "cantou");
      }).join("")}</ul>`;
    }
    html += `<button class="btn sm" type="button" data-act="x-go" data-v="${esc(key)}">Explorar a partir de ${esc(other)} →</button>`;
  } else if (kind === "artist") {
    const a = x.artists.find((y) => y.artist === key); if (!a) return showProof("");
    const name = d.names.get(key) || key;
    const songTitle = (s) => (s ? esc(xSong(d, key + "|" + s).title) : "feat.");
    html = `<h3>${esc(name)}</h3><p class="hint">Cantado por ${esc(meName)} e por mais ${plural(a.guests, "convidado", "convidados")}.</p>
      <h4>${esc(meName)}</h4><ul class="x-eps">${a.mine.map((m) => xEpRow(d, m.ep, "", songTitle(m.song))).join("")}</ul>
      <h4>Outros convidados</h4><ul class="x-eps">${a.others.sort((p, q) => byName(xUnitName(d, p.unit), xUnitName(d, q.unit))).map((o) => xEpRow(d, o.ep, xUnitName(d, o.unit), songTitle(o.song))).join("")}</ul>
      <a class="btn sm" href="${esc(artistHref(name))}">Página de ${esc(name)} →</a>`;
  } else if (kind === "group") {
    const g = x.groups.find((y) => y.group === key); if (!g) return showProof("");
    const grp = state.groups.get(key);
    html = `<h3>${esc(meName)} e ${esc(grp ? grp.name : key)}</h3><p class="hint">${plural(g.score, "ponto", "pontos")} de afinidade: ${plural(g.songs.length, "música igual", "músicas iguais")} e ${plural(g.artists.length, "artista em comum", "artistas em comum")}.</p>`;
    for (const m of g.members) {
      const who = xUnitName(d, m.unit);
      html += `<h4>${esc(who)}</h4><ul class="x-eps">`;
      for (const s of m.songs) { const info = xSong(d, s.song); html += [...s.mine.map((e) => xEpRow(d, e, meName, `♪ ${esc(info.title)}`)), ...s.theirs.map((e) => xEpRow(d, e, who, `♪ ${esc(info.title)}`))].join(""); }
      for (const a of m.artists) { const nm = esc(d.names.get(a.artist) || a.artist); const t = (s) => (s ? esc(xSong(d, a.artist + "|" + s).title) : "feat."); html += [...a.mine.map((v) => xEpRow(d, v.ep, meName, `${nm} — ${t(v.song)}`)), ...a.theirs.map((v) => xEpRow(d, v.ep, who, `${nm} — ${t(v.song)}`))].join(""); }
      html += `</ul>`;
    }
    html += `<button class="btn sm" type="button" data-act="x-group" data-v="${esc(key)}">Ver ${esc(grp ? grp.name : "o grupo")} nas Conexões →</button>`;
  }
  box.innerHTML = html;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act;
  if (act === "x-rel") {
    const id = b.dataset.kind + ":" + b.dataset.key;
    state.xSel = state.xSel === id ? "" : id;
    for (const n of document.querySelectorAll(".x-node, .x-edge")) n.classList.remove("on", "dim");
    renderConnections(); hydrateArt();
    const p = $("#x-proof"); if (p && state.xSel && window.innerWidth < 860 && p.scrollIntoView) p.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (act === "x-go") { state.xUnit = b.dataset.v; state.xSel = ""; state.cView = "explore"; renderConnections(); hydrateArt(); const h = $(".x-head"); if (h && h.scrollIntoView) h.scrollIntoView({ behavior: "smooth", block: "start" }); }
  else if (act === "x-group") { state.cGroup = b.dataset.v; state.cUnit = ""; state.cView = "list"; lsSet("mujin_cxview", "list"); renderConnections(); hydrateArt(); }
});
document.addEventListener("keydown", (ev) => {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList && ev.target.classList.contains("x-node")) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "x-unit") { state.xUnit = ev.target.value; state.xSel = ""; renderConnections(); hydrateArt(); }
});
window.addEventListener("resize", () => {
  clearTimeout(window.__xT);
  window.__xT = setTimeout(() => {
    if (state.cView === "explore" && state.xData && !$("#v-conexoes").hidden) {
      const meU = state.xData.d.units.get(state.xData.me);
      if (meU) drawExplorerMap(state.xData.d, state.xData.x, meU);
    }
  }, 200);
});

// ---- search: guests open their map; artists and songs list who sang them
function xBuildIndex(d) {
  const artists = new Map(), songs = new Map();
  for (const r of d.records) {
    const a = artists.get(r.artist) || { key: r.artist, name: d.names.get(r.artist) || r.artist, units: new Set() };
    a.units.add(r.unit); artists.set(r.artist, a);
    if (r.song) { const k = r.artist + "|" + r.song, info = d.songInfo.get(k); const s = songs.get(k) || { key: k, title: info ? info.title : r.song, artist: a.name, units: new Set() }; s.units.add(r.unit); songs.set(k, s); }
  }
  state.xIndex = { d, guests: [...d.units.values()], artists: [...artists.values()], songs: [...songs.values()] };
}
function xSearch(q) {
  const ix = state.xIndex, t = normText(q).replace(/\s+/g, " ").trim(); if (!ix || !t) return [];
  const score = (s) => { const n = normText(s); return n === t ? 3 : n.startsWith(t) ? 2 : n.split(/[\s(]+/).some((w) => w.startsWith(t)) ? 1.5 : n.includes(t) ? 1 : 0; };
  const pick = (list, label, max) => list.map((x) => ({ x, s: score(label(x)) })).filter((y) => y.s).sort((a, b) => b.s - a.s || (b.x.units ? b.x.units.size : b.x.covers || 0) - (a.x.units ? a.x.units.size : a.x.covers || 0)).slice(0, max).map((y) => y.x);
  const sections = [
    pick(ix.guests, (g) => g.name, 7).map((g) => ({ type: "guest", key: g.key, label: g.name, s: score(g.name), sub: `${plural(g.eps.size, "episódio", "episódios")} · ${plural(g.covers, "música", "músicas")}` })),
    pick(ix.artists, (a) => a.name, 5).map((a) => ({ type: "artist", key: a.key, label: a.name, s: score(a.name), sub: `artista · cantado por ${plural(a.units.size, "convidado", "convidados")}` })),
    pick(ix.songs, (s) => s.title, 5).map((s) => ({ type: "song", key: s.key, label: s.title, s: score(s.title), sub: `música de ${s.artist} · ${plural(s.units.size, "convidado", "convidados")}` })),
  ];
  const best = (list) => (list.length ? list[0].s : 0);
  return sections.sort((a, b) => best(b) - best(a)).flat();
}
let xRes = [], xActive = -1;
function renderXResults() {
  const box = $("#x-results"), inp = $("#x-search"); if (!box || !inp) return;
  xRes = xSearch(inp.value);
  if (!inp.value.trim()) { box.hidden = true; inp.setAttribute("aria-expanded", "false"); return; }
  box.hidden = false; inp.setAttribute("aria-expanded", "true");
  if (xActive >= xRes.length) xActive = xRes.length - 1;
  const head = { guest: "Integrantes e convidados", artist: "Artistas", song: "Músicas" };
  let last = "";
  box.innerHTML = xRes.length ? xRes.map((r, i) => {
    const h = r.type !== last ? `<p class="x-res-h">${head[r.type]}</p>` : ""; last = r.type;
    return `${h}<div class="x-res${i === xActive ? " active" : ""}" role="option" id="xr-${i}" aria-selected="${i === xActive}" data-i="${i}"><span class="x-res-ic ${r.type}" aria-hidden="true">${r.type === "guest" ? "●" : r.type === "artist" ? "◉" : "♪"}</span><span><b>${esc(r.label)}</b><small>${esc(r.sub)}</small></span></div>`;
  }).join("") : `<p class="x-res-h">Nada encontrado para “${esc(inp.value)}”.</p>`;
  if (xActive >= 0) inp.setAttribute("aria-activedescendant", "xr-" + xActive); else inp.removeAttribute("aria-activedescendant");
}
function chooseXResult(i) {
  const r = xRes[i]; if (!r) return;
  state.xQ = "";
  if (r.type === "guest") { state.xUnit = r.key; state.xSel = ""; state.xFind = null; }
  else state.xFind = { type: r.type, key: r.key, label: r.label };
  renderConnections(); hydrateArt();
  const el = r.type === "guest" ? $(".x-me") : $(".x-find"); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
// "Who sang X": after searching an artist or a song
function xFindHtml(d) {
  const f = state.xFind; if (!f) return "";
  const ix = state.xIndex, item = f.type === "artist" ? ix.artists.find((a) => a.key === f.key) : ix.songs.find((s) => s.key === f.key);
  if (!item) return "";
  const guests = [...item.units].map((k) => d.units.get(k)).filter(Boolean).sort((a, b) => byName(a.name, b.name));
  return `<div class="x-find"><div class="x-find-h"><b>Quem cantou ${f.type === "song" ? `“${esc(item.title)}” <span class="hint">· ${esc(item.artist)}</span>` : esc(item.name)}</b>
      <span class="hint">${plural(guests.length, "convidado", "convidados")} · escolha um para ver o mapa</span>
      <button class="btn sm ghost" type="button" data-act="x-find-close" aria-label="Fechar">×</button></div>
    <div class="chips">${guests.map((u) => `<button class="u-chip x-pick${u.key === state.xUnit ? " on" : ""}" type="button" data-act="x-go" data-v="${esc(u.key)}">${esc(u.name)}${genShort(u.gens)}</button>`).join("")}</div>
    ${f.type === "artist" ? `<p class="hint"><a href="${esc(artistHref(item.name))}">Página de ${esc(item.name)} →</a></p>` : ""}</div>`;
}
document.addEventListener("input", (ev) => { if (ev.target.id === "x-search") { state.xQ = ev.target.value; xActive = -1; renderXResults(); } });
document.addEventListener("focusin", (ev) => { if (ev.target.id === "x-search" && ev.target.value) renderXResults(); });
document.addEventListener("keydown", (ev) => {
  if (ev.target.id !== "x-search") return;
  const n = xRes.length;
  if (ev.key === "ArrowDown" && n) { ev.preventDefault(); xActive = (xActive + 1) % n; renderXResults(); }
  else if (ev.key === "ArrowUp" && n) { ev.preventDefault(); xActive = xActive <= 0 ? n - 1 : xActive - 1; renderXResults(); }
  else if (ev.key === "Enter") { ev.preventDefault(); chooseXResult(xActive >= 0 ? xActive : 0); }
  else if (ev.key === "Escape") { const b = $("#x-results"); if (b) b.hidden = true; }
});
document.addEventListener("mousedown", (ev) => {
  const o = ev.target.closest && ev.target.closest(".x-res");
  if (o) { ev.preventDefault(); chooseXResult(Number(o.dataset.i)); return; }
  if (!(ev.target.closest && ev.target.closest(".x-search"))) { const b = $("#x-results"); if (b) b.hidden = true; }
});
document.addEventListener("click", (ev) => { const b = ev.target.closest && ev.target.closest('[data-act="x-find-close"]'); if (b) { state.xFind = null; renderConnections(); hydrateArt(); } });
