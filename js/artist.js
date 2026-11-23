// ======================================================================
// Artist page, "Conexões" (who sings whom) and duplicate-name detector
// ======================================================================

// Who sang: each guest as they went to the show ("IVE Liz & ILLIT Wonhee" -> IVE Liz, ILLIT Wonhee),
// or, in "group" mode, the registered group ("IVE Rei" -> IVE).
try { state.unitMode = localStorage.getItem("mujin_unitmode") === "group" ? "group" : "guest"; } catch (e) { state.unitMode = "guest"; }
// Generations come from the guest's groups (debut year or manual correction), never from the episode.
function guestUnits(ep, mode) {
  const MR = globalThis.MujinRules;
  const groups = [...state.groups.values()], out = new Map(), byGroup = (mode || state.unitMode) === "group";
  for (const p of parseGuest(ep.guest, groups)) {
    let name = p.group ? p.group.name : p.member, k = gsq(name), inGroups = p.group ? [p.group] : [];
    if (!byGroup && p.group && p.member) {
      // the same member written two ways ("Heesung" / "Heeseung") is still one guest
      const i = memberIndex(p.member, p.group.members || []);
      const m = i >= 0 ? p.group.members[i] : null;
      name = p.group.name + " " + p.member;
      // one person in several groups (same Wikidata id) is one guest, with all their groups and generations
      if (m && m.wd) { k = "wd:" + m.wd; inGroups = MR.personGens(p.group.id, m, groups).map((x) => state.groups.get(x.group)).filter(Boolean); }
      else k = gsq(p.group.id) + ":" + (i >= 0 ? "m" + i : gsq(p.member));
    }
    if (!k) continue;
    const gens = MR.uniqueGens(inGroups.map((g) => MR.groupGen(g)));
    const u = out.get(k) || { key: k, name, group: p.group || null, groups: inGroups, gens, gen: gens[0] || null, members: [] };
    if (p.group && p.member) u.members.push(p.member);
    out.set(k, u);
  }
  return [...out.values()];
}
const artistHref = (name) => "#artista/" + encodeURIComponent(name);
const artistLink = (name) => `<a class="a-link" href="${esc(artistHref(name))}">${esc(name)}</a>`;
const bestNames = () => new Map(aggregateArtists().map((a) => [a.key, a.name]));
function unitChip(u, ep, n) {
  const who = state.unitMode === "group" && u.members && u.members.length ? `${u.name}: ${[...new Set(u.members)].join(", ")}` : u.name;
  const title = ep ? `${epLabel(ep)} · ${ep.guest}` : who;
  return `<span class="u-chip" title="${esc(title)}">${esc(u.name)}${n > 1 ? `<small>×${n}</small>` : ""}${ep ? `<small>${esc(epLabel(ep))}</small>` : ""}</span>`;
}
const unitModeSeg = () => `<div class="seg unit-mode" role="group" aria-label="Contar por"><button type="button" data-act="unit-mode" data-v="guest" aria-pressed="${state.unitMode !== "group"}">Por convidado</button><button type="button" data-act="unit-mode" data-v="group" aria-pressed="${state.unitMode === "group"}">Por grupo</button></div>`;
const loadingHtml = () => `<div class="empty"><p>Carregando os episódios…</p></div>`;

// ---------------------------------------------------------------- artist page
function artistData(name) {
  const k = artistKey(name);
  const all = aggregateArtists();
  const a = all.find((x) => x.key === k);
  if (!a) return null;
  const total = (x) => x.main + x.feat;
  const ranked = rankRows([...all].sort((x, y) => total(y) - total(x) || byName(x.name, y.name)), total);
  const pos = (ranked.find((r) => r.x.key === k) || {}).pos;
  const eps = allEpisodes().sort((x, y) => (x.seq || 0) - (y.seq || 0));
  const songs = new Map(), units = new Map(), hits = [];
  for (const ep of eps) {
    let inEp = false;
    for (const p of performances(ep)) {
      const isMain = artistKey(p.main.artist) === k, isFeat = !isMain && p.feats.some((f) => artistKey(f.artist) === k);
      if (!isMain && !isFeat) continue;
      inEp = true;
      const sk = songKey(p.song) + "|" + artistKey(p.main.artist);
      let s = songs.get(sk);
      if (!s) { s = { title: p.song || "(sem título)", mainArtist: p.main.artist, feat: isFeat, feats: p.feats.map((f) => f.artist), uses: [] }; songs.set(sk, s); }
      const us = guestUnits(ep);
      s.uses.push({ ep, units: us });
      for (const u of us) {
        const cur = units.get(u.key) || { ...u, members: [], eps: [], n: 0 };
        cur.n++; if (!cur.eps.includes(ep)) cur.eps.push(ep); cur.members.push(...u.members);
        units.set(u.key, cur);
      }
    }
    if (inEp) hits.push(ep);
  }
  return { a, pos, eps, hits, songs: [...songs.values()].sort((x, y) => y.uses.length - x.uses.length || byName(x.title, y.title)), units: [...units.values()].sort((x, y) => y.n - x.n || byName(x.name, y.name)) };
}
function renderArtist() {
  const body = $("#a-body"); if (!body) return;
  if (!state.loaded) { body.innerHTML = loadingHtml(); return; }
  const d = artistData(state.artistName || "");
  if (!d) {
    $("#crumb").textContent = state.artistName || "Artista";
    body.innerHTML = `<div class="empty"><h3>Artista não encontrado</h3><p>“${esc(state.artistName || "")}” não aparece em nenhum episódio.</p><a class="btn" href="#ranking">Ver o ranking</a></div>`;
    return;
  }
  const { a } = d;
  const asGroup = [...state.groups.values()].find((g) => [g.name, ...(g.aliases || [])].some((n) => gsq(n) === gsq(a.name)));
  const gx = asGroup ? gGen(asGroup) : null;
  $("#crumb").textContent = a.name;
  document.title = a.name + " · Central do Tohr";
  const byDate = MujinRules.sortEpisodes(d.hits, "date");
  const first = byDate[0], last = byDate[byDate.length - 1];
  const epWhen = (ep) => `${esc(epLabel(ep))}<small>${ep.guest ? esc(ep.guest) + " · " : ""}${fmtDate(ep.videoDate || ep.liveDate)}</small>`;
  let html = `<div class="a-hero">
    ${avatarHtml({ type: "artist", name: a.name, label: a.name })}
    <div class="a-title"><h1>${esc(a.name)}</h1>
      <p>${originChip(a.intl)}${asGroup ? genBadge(asGroup) : ""} <span class="hint">${gx && gx.year ? `estreia em ${gx.year} · ` : ""}${d.pos ? `${d.pos}º no ranking de artistas` : ""}${(() => { const o = [...a.spellings.keys()].filter((s) => s !== a.name && !(a.aliases || []).includes(s)); return o.length ? ` · também escrito ${o.map(esc).join(", ")}` : ""; })()}</span></p>${artistAliasHtml(a)}</div>
    ${typeof artistCardHtml === "function" ? `<button class="btn sm a-card-btn" type="button" data-act="card-toggle" data-name="${esc(a.name)}" aria-expanded="${state.cardFor === a.name}">${state.cardFor === a.name ? "Fechar card" : "Gerar card"}</button>` : ""}
  </div>${typeof artistCardHtml === "function" ? artistCardHtml(a) : ""}${pickerHtml({ type: "artist", name: a.name })}`;
  html += `<dl class="a-stats">
    <div class="stat"><dt>Covers</dt><dd>${a.main + a.feat}${a.feat ? `<small> ${a.main} principal · ${a.feat} feat</small>` : ""}</dd></div>
    <div class="stat"><dt>Episódios</dt><dd>${a.epIds.size}<small> de ${d.eps.length}</small></dd></div>
    <div class="stat"><dt>Músicas diferentes</dt><dd>${d.songs.length}</dd></div>
    <div class="stat"><dt>Convidados diferentes</dt><dd>${d.units.length}</dd></div>
    <div class="stat when"><dt>Primeira vez</dt><dd>${epWhen(first)}</dd></div>
    <div class="stat when"><dt>Última vez</dt><dd>${epWhen(last)}</dd></div>
  </dl>`;
  // timeline: one cell per episode; the label and the cell come from the same sorted list, so they never drift apart
  html += timelineHtml(d, a);
  // songs
  html += `<div class="a-cols"><section class="panel"><div class="panel-head"><h2>Músicas cantadas</h2><span class="pill">${d.songs.length}</span></div>
    <ul class="a-songs">${d.songs.map((s) => `<li>
      ${avatarHtml({ type: "song", name: s.title, artist: s.mainArtist, label: s.title })}
      <div class="a-song"><b>${esc(s.title)}${s.uses.length > 1 ? ` <span class="times">${s.uses.length}×</span>` : ""}</b>
        <small>${s.feat ? `feat. na música de ${artistLink(s.mainArtist)}` : s.feats.length ? `feat. ${s.feats.map(artistLink).join(", ")}` : ""}</small>
        <span class="chips">${s.uses.map((x) => x.units.length ? x.units.map((u) => unitChip(u, x.ep)).join("") : `<span class="u-chip">${esc(epLabel(x.ep))}</span>`).join("")}</span>
    <span class="song-links"><a href="https://open.spotify.com/search/${encodeURIComponent(s.mainArtist + " " + s.title)}" target="_blank" rel="noopener noreferrer">Spotify</a><a href="https://music.apple.com/search?term=${encodeURIComponent(s.mainArtist + " " + s.title)}" target="_blank" rel="noopener noreferrer">Apple Music</a></span></div>
    </li>`).join("")}</ul>${typeof songMergeHtml === "function" ? songMergeHtml(a.name) : ""}</section>`;
  // guests
  html += `<section class="panel"><div class="panel-head"><h2>Quem cantou</h2>${unitModeSeg()}</div>
    ${d.units.length ? `<ul class="a-units">${d.units.map((u) => `<li><span class="u-name" title="${esc(u.members.length ? [...new Set(u.members)].join(", ") : "")}">${esc(u.name)}${genShort(u.gens)}</span><span class="hint">${state.unitMode === "group" && u.group && u.members.length ? esc([...new Set(u.members)].join(", ")) : ""}</span><b>${u.n}×</b></li>`).join("")}</ul>` : `<p class="hint">Sem convidados cadastrados nesses episódios.</p>`}
    <p class="hint">${state.unitMode === "group" ? "Integrantes de um mesmo grupo cadastrado contam juntos (IVE Rei e IVE Liz contam como IVE)." : "Cada convidado conta separado, como foi ao programa."}</p></section></div>`;
  body.innerHTML = html;
}

// ---------------------------------------------------------------- duplicate names
function levCap(a, b, cap) { // edit distance, or cap + 1 when larger
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}
const DUP_LS = "mujin_dup_ignore";
function dupIgnored() { try { return new Set(JSON.parse(localStorage.getItem(DUP_LS) || "[]")); } catch (e) { return new Set(); } }
function setDupIgnored(set) { try { localStorage.setItem(DUP_LS, JSON.stringify([...set])); } catch (e) {} dupMemo = null; }
const pairKey = (a, b) => [a, b].sort().join("||");
let dupMemo = null;
function dupCandidates() {
  const artists = aggregateArtists();
  const sig = artists.map((a) => a.key + ":" + (a.main + a.feat)).join("\n") + "#" + [...state.groups.values()].map((g) => g.name + (g.aliases || []).join()).join();
  if (dupMemo && dupMemo.sig === sig) return dupMemo.list;
  const gIdx = new Map();
  for (const g of state.groups.values()) for (const n of [g.name, ...(g.aliases || [])]) { const s = gsq(n); if (s) gIdx.set(s, g); }
  const rows = artists.map((a) => {
    const toks = normText(a.name.replace(/\(.*?\)|\[.*?\]/g, " ")).split(/[\s-]+/).map(gsq).filter(Boolean);
    const rot = toks.length >= 2 ? [toks.slice(1).join("") + toks[0], toks[toks.length - 1] + toks.slice(0, -1).join("")] : [];
    return { a, sq: gsq(a.name), bare: toks.join(""), rot };
  });
  const ignored = dupIgnored(), list = [];
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const x = rows[i], y = rows[j];
    if (!x.sq || !y.sq) continue;
    let reason = null;
    if (x.sq === y.sq) reason = "Só muda espaço, maiúscula ou pontuação";
    else if (x.bare && x.bare === y.bare) reason = "Um deles tem um complemento entre parênteses";
    else if (x.rot.includes(y.bare) || y.rot.includes(x.bare)) reason = "Nome na ordem inversa";
    else if (gIdx.has(x.sq) && gIdx.get(x.sq) === gIdx.get(y.sq)) reason = `Nomes do mesmo grupo (${gIdx.get(x.sq).name})`;
    else {
      const L = Math.min(x.sq.length, y.sq.length), cap = L >= 9 ? 2 : L >= 5 ? 1 : 0;
      const dist = cap && !/\d/.test(x.sq + y.sq) ? levCap(x.sq, y.sq, cap) : 99;
      if (dist <= cap) reason = dist === 1 ? "Diferença de uma letra" : "Diferença de duas letras";
    }
    if (reason && !ignored.has(pairKey(x.a.key, y.a.key))) list.push({ x: x.a, y: y.a, reason });
  }
  const tot = (a) => a.main + a.feat;
  list.sort((p, q) => tot(q.x) + tot(q.y) - tot(p.x) - tot(p.y));
  dupMemo = { sig, list };
  return list;
}
function renderDups() {
  const box = $("#dup-panel"); if (!box) return;
  if (!state.loaded || !state.canEdit) { box.innerHTML = ""; return; }
  const list = dupCandidates(), ign = dupIgnored().size;
  const side = (a) => `<div class="dup-side">${avatarHtml({ type: "artist", name: a.name, label: a.name })}<div class="who-text"><b>${artistLink(a.name)}</b><small>${plural(a.main + a.feat, "cover", "covers")} · ${plural(a.epIds.size, "episódio", "episódios")}</small></div></div>`;
  const busy = state.dupBusy;
  box.innerHTML = `<div class="panel-head"><h2>Nomes de artistas parecidos</h2>${list.length ? `<span class="pill">${list.length}</span>` : ""}</div>
    <p class="hint">Artistas que provavelmente são o mesmo, escritos de formas diferentes. Cada grafia conta separado no ranking. Ao juntar, todos os episódios passam a usar o nome escolhido. Antes, o app faz um backup (se o Blob estiver conectado).</p>
    ${list.length ? `<ul class="dup-list">${list.map((p) => {
      const keys = esc(p.x.key + "\n" + p.y.key);
      return `<li><div class="dup-pair">${side(p.x)}<span class="dup-vs" aria-hidden="true">↔</span>${side(p.y)}</div>
        <p class="hint dup-why">${esc(p.reason)}</p>
        <div class="dup-acts"><span class="hint">Juntar como:</span>
          <button class="btn sm" type="button" data-act="dup-merge" data-keep="${esc(p.x.name)}" data-keys="${keys}"${busy ? " disabled" : ""}>${esc(p.x.name)}</button>
          <button class="btn sm" type="button" data-act="dup-merge" data-keep="${esc(p.y.name)}" data-keys="${keys}"${busy ? " disabled" : ""}>${esc(p.y.name)}</button>
          <button class="btn sm ghost" type="button" data-act="dup-ignore" data-keys="${keys}">Não são o mesmo</button></div></li>`;
    }).join("")}</ul>` : `<p class="dup-ok">Nenhum nome parecido encontrado.</p>`}
    ${ign ? `<p class="hint">${plural(ign, "par marcado", "pares marcados")} como diferentes neste navegador. <button class="btn sm ghost" type="button" data-act="dup-reset">Mostrar de novo</button></p>` : ""}
    ${titlePairsHtml()}`;
}
let lastMergeBackup = 0;
async function mergeArtists(keep, keys) {
  const ks = new Set(keys), changed = [];
  for (const ep of allEpisodes()) {
    let hit = false;
    const covers = (ep.covers || []).map((c) => { if (ks.has(artistKey(c.artist)) && c.artist !== keep) { hit = true; return { ...c, artist: keep }; } return c; });
    if (hit) changed.push({ id: ep.id, ...sanitizeEp({ ...ep, covers }) });
  }
  if (!changed.length) return 0;
  if (Date.now() - lastMergeBackup > 10 * 60000) { // one safety copy per session of merges, not one per click
    try { await api("/api/backup", { method: "POST", body: JSON.stringify({ action: "run", reason: "antes-de-juntar" }) }); lastMergeBackup = Date.now(); state.backups = null; } catch (e) { /* backups not configured: merge anyway */ }
  }
  await api("/api/episodes", { method: "POST", body: JSON.stringify({ episodes: changed, replace: false }) });
  await loadEpisodes();
  return changed.length;
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act;
  if (act === "dup-merge") {
    state.dupBusy = true; renderDups();
    try { const n = await mergeArtists(b.dataset.keep, b.dataset.keys.split("\n")); toast(`Nomes juntados como “${b.dataset.keep}” em ${plural(n, "episódio", "episódios")}.`); }
    catch (e) { toast(errMsg(e)); }
    state.dupBusy = false; renderDups();
  } else if (act === "dup-ignore") {
    const [x, y] = b.dataset.keys.split("\n"); const s = dupIgnored(); s.add(pairKey(x, y)); setDupIgnored(s); render();
  } else if (act === "dup-reset") { setDupIgnored(new Set()); titleMemo = null; render(); }
  else if (act === "go-dups") { ev.preventDefault(); switchView("planilha"); const p = $("#dup-panel"); if (p && p.scrollIntoView) p.scrollIntoView({ block: "start" }); }
  else if (act === "unit-mode") {
    state.unitMode = b.dataset.v === "group" ? "group" : "guest"; state.cUnit = ""; state.cMore = {}; state.graphSel = null;
    try { localStorage.setItem("mujin_unitmode", state.unitMode); } catch (e) {}
    if (!$("#v-artista").hidden) renderArtist(); else renderConnections();
    hydrateArt();
  }
});

// ---------- other names of an artist (alias): shown to everyone, edited with the password
function artistAliasHtml(a) {
  const list = a.aliases || [];
  if (state.canEdit && state.aliasEdit === a.name) return `<form class="a-alias-form" data-alias-for="${esc(a.name)}">
    <label class="field">Outros nomes de ${esc(a.name)}, separados por vírgula<input type="text" name="aliases" value="${esc(list.join(", "))}" placeholder="아이유, Lee Ji-eun" autocomplete="off"></label>
    <p class="hint">Escritos assim nos episódios, contam como ${esc(a.name)} no ranking, na página e nas conexões. Nada nos episódios muda.</p>
    <div class="form-foot"><span class="err" role="alert"></span><div class="right"><button class="btn sm" type="button" data-act="alias-cancel">Cancelar</button><button class="btn sm primary" type="submit">Salvar</button></div></div></form>`;
  if (!list.length && !state.canEdit) return "";
  return `<p class="a-alias">${list.length ? `<span>Outros nomes:</span> ${list.map((n) => `<span class="a-alias-chip">${esc(n)}</span>`).join("")}` : ""}${state.canEdit ? `<button class="btn sm ghost" type="button" data-act="alias-edit" data-name="${esc(a.name)}">${list.length ? "Editar" : "+ Outro nome (alias)"}</button>` : ""}</p>`;
}
async function saveArtistAliases(f) {
  const name = f.dataset.aliasFor, aliases = f.aliases.value.split(",").map((x) => x.trim()).filter(Boolean);
  const btn = f.querySelector("[type=submit]"); btn.disabled = true;
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ artistAlias: { name, aliases } }) });
    setArtistAliases(j.artistAliases); state.aliasEdit = null; render();
    toast(aliases.length ? `Outros nomes de ${name} salvos.` : `${name} ficou sem outros nomes.`);
  } catch (e) { f.querySelector(".err").textContent = errMsg(e); btn.disabled = false; }
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "alias-edit") { state.aliasEdit = b.dataset.name; render(); const i = $(".a-alias-form input"); if (i) i.focus(); }
  else if (b.dataset.act === "alias-cancel") { state.aliasEdit = null; render(); }
});
document.addEventListener("submit", (ev) => { const f = ev.target.closest && ev.target.closest("[data-alias-for]"); if (f) { ev.preventDefault(); saveArtistAliases(f); } });
// the episode form: an artist typed by one of its other names counts as the main one; say so
document.addEventListener("change", (ev) => {
  const i = ev.target; if (!i.matches || !i.matches(".c-artist")) return;
  const v = i.value.trim(), k = artistKey(v), main = v && k !== artistKey0(v) && state.aliasNames.get(k);
  i.classList.toggle("is-alias", !!main); i.title = main ? `Outro nome de ${main.name}: conta junto no ranking` : "";
  if (main) toast(`“${v}” é outro nome de ${main.name}: conta junto no ranking.`);
});
