// ---------------------------------------------------------------- episode form: songs of the artist
function artistSongs(artistName) {
  const ak = artistKey(artistName); if (!ak) return [];
  const m = new Map();
  for (const ep of allEpisodes()) for (const p of performances(ep)) {
    if (artistKey(p.main.artist) !== ak) continue;
    const sk = songKey(p.song); if (!sk) continue;
    const x = m.get(sk) || { spellings: new Map(), count: 0 };
    x.count++; x.spellings.set(p.song, (x.spellings.get(p.song) || 0) + 1); m.set(sk, x);
  }
  return [...m.values()].map((x) => ({ title: pickSpelling(x.spellings), count: x.count })).sort((a, b) => b.count - a.count || byName(a.title, b.title));
}
const combo = { input: null, items: [], active: -1, limit: 60 };
function comboEl() {
  let el = $("#song-combo");
  if (!el) { el = document.createElement("div"); el.id = "song-combo"; el.className = "combo"; el.setAttribute("role", "listbox"); el.hidden = true; document.body.appendChild(el); }
  return el;
}
function placeCombo() {
  const el = comboEl(), inp = combo.input; if (!inp || el.hidden) return;
  const r = inp.getBoundingClientRect();
  const w = Math.min(Math.max(r.width, 300), window.innerWidth - 16);
  el.style.width = w + "px";
  el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + window.scrollX + "px";
  el.style.top = r.bottom + window.scrollY + 4 + "px";
}
function openCombo(inp) {
  combo.input = inp; combo.active = -1; combo.limit = 60;
  inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list"); inp.setAttribute("aria-controls", "song-combo"); inp.setAttribute("aria-expanded", "true");
  comboEl().hidden = false; renderCombo(); placeCombo();
  // near the bottom of the screen (phones, with the keyboard open): bring the field up so the list fits
  const r = inp.getBoundingClientRect();
  if (r.bottom > window.innerHeight - 220 && inp.scrollIntoView) inp.scrollIntoView({ block: "center", behavior: "smooth" });
}
function closeCombo() {
  const el = $("#song-combo"); if (el) el.hidden = true;
  if (combo.input) { combo.input.setAttribute("aria-expanded", "false"); combo.input.removeAttribute("aria-activedescendant"); }
  combo.input = null; combo.items = []; combo.active = -1;
}
function renderCombo() {
  const el = comboEl(), inp = combo.input; if (!inp) return;
  const row = inp.closest(".cover-row"), artist = row ? $(".c-artist", row).value.trim() : "";
  const q = inp.value.trim(), nq = R.squash(q);
  const items = [];
  let head = "";
  if (!artist) head = `<p class="combo-msg">Escolha o artista primeiro para ver as músicas dele já cadastradas.</p>`;
  else {
    const all = artistSongs(artist);
    const exact = nq ? all.find((s) => R.squash(s.title) === nq) : null;
    const similar = q && !exact ? R.similarSongs(q, artist, all.map((s) => ({ title: s.title, artist, count: s.count }))).filter((h) => h.kind === "similar") : [];
    const match = nq ? all.filter((s) => R.squash(s.title).includes(nq) || R.norm(s.title).includes(R.norm(q))) : all;
    for (const h of similar) items.push({ type: "similar", title: h.title, count: h.count });
    for (const s of match) if (!similar.some((h) => h.title === s.title)) items.push({ type: "existing", title: s.title, count: s.count });
    // a song not sung on the show yet: offer the official title from Deezer / iTunes (no typos)
    if (q && !exact && nq.length >= 2 && typeof officialTracks === "function") {
      const ot = officialTracks(artist, q);
      if (ot.loading) items.push({ type: "loading", title: "" });
      else for (const t of ot.tracks || []) if (!items.some((x) => R.squash(x.title) === R.squash(t.title))) items.push({ type: "official", title: t.title, src: t.source, album: t.album });
      if (ot.error) items.push({ type: "loading", title: "", msg: ot.error });
    }
    if (q && !exact) items.push({ type: "new", title: q });
    head = all.length ? `<p class="combo-msg">${plural(all.length, "música", "músicas")} de ${esc(artist)} já cadastrada${all.length === 1 ? "" : "s"}${nq ? ` · ${match.length} com “${esc(q)}”` : ""}</p>`
      : `<p class="combo-msg">Nenhuma música de ${esc(artist)} cadastrada ainda. Digite o título para cadastrar a primeira.</p>`;
  }
  combo.items = items;
  if (combo.active >= items.length) combo.active = items.length - 1;
  const shown = items.slice(0, combo.limit);
  el.innerHTML = head + (shown.length ? `<ul>${shown.map((it, i) => `<li id="sc-${i}" role="option" class="opt ${it.type}${i === combo.active ? " active" : ""}" aria-selected="${i === combo.active}" data-i="${i}">${
    it.type === "new" ? `<span class="o-ic">+</span><span>Cadastrar título novo: <b>${esc(it.title)}</b><small>exatamente como digitado</small></span>`
    : it.type === "official" ? `<span class="o-ic off">♫</span><span><b>${esc(it.title)}</b><small>título oficial · ${esc(it.src)}${it.album ? " · " + esc(it.album) : ""}</small></span>`
    : it.type === "loading" ? `<span class="o-ic">…</span><span class="hint">${esc(it.msg || "Buscando o título oficial no Deezer/iTunes…")}</span>`
    : it.type === "similar" ? `<span class="o-ic warn">≈</span><span><b>${esc(it.title)}</b><small>Parecido com o que você digitou · já cadastrada ${it.count}×</small></span>`
    : `<span class="o-ic">✓</span><span>${esc(it.title)}<small>já cadastrada${it.count > 1 ? ` · ${it.count}×` : ""}</small></span>`}</li>`).join("")}</ul>` : "")
    + (items.length > shown.length ? `<button type="button" class="combo-more" data-combo-more>Mostrar mais ${items.length - shown.length}</button>` : "");
  if (combo.active >= 0) inp.setAttribute("aria-activedescendant", "sc-" + combo.active); else inp.removeAttribute("aria-activedescendant");
}
function chooseCombo(i) {
  const it = combo.items[i], inp = combo.input; if (!it || !inp || it.type === "loading") return;
  inp.value = it.title;
  inp.dispatchEvent(new Event("input", { bubbles: true }));
  closeCombo();
}
document.addEventListener("focusin", (ev) => {
  const t = ev.target;
  if (t.classList && t.classList.contains("c-song")) openCombo(t);
  else if (combo.input && !(t.closest && t.closest("#song-combo"))) closeCombo();
});
document.addEventListener("input", (ev) => {
  const t = ev.target; if (!combo.input) return;
  if (t === combo.input) { combo.active = -1; renderCombo(); }
  else if (t.classList && t.classList.contains("c-artist") && t.closest(".cover-row") === combo.input.closest(".cover-row")) renderCombo();
});
document.addEventListener("keydown", (ev) => {
  if (!combo.input || ev.target !== combo.input) return;
  const n = Math.min(combo.items.length, combo.limit);
  if (ev.key === "ArrowDown" && n) { ev.preventDefault(); combo.active = (combo.active + 1) % n; renderCombo(); }
  else if (ev.key === "ArrowUp" && n) { ev.preventDefault(); combo.active = combo.active <= 0 ? n - 1 : combo.active - 1; renderCombo(); }
  else if (ev.key === "Enter" && combo.active >= 0) { ev.preventDefault(); ev.stopPropagation(); chooseCombo(combo.active); }
  else if (ev.key === "Escape") { ev.stopPropagation(); closeCombo(); }
  else if (ev.key === "Tab") closeCombo();
}, true);
document.addEventListener("mousedown", (ev) => {
  const opt = ev.target.closest && ev.target.closest("#song-combo .opt");
  if (opt) { ev.preventDefault(); chooseCombo(Number(opt.dataset.i)); return; }
  if (ev.target.closest && ev.target.closest("[data-combo-more]")) { ev.preventDefault(); combo.limit += 60; renderCombo(); return; }
  if (combo.input && ev.target !== combo.input && !(ev.target.closest && ev.target.closest("#song-combo"))) closeCombo();
});
window.addEventListener("resize", placeCombo);
document.addEventListener("scroll", placeCombo, true);

// Before saving: titles that look like a typo of a song already registered for the same artist.
let sdIssues = [];
function songDupIssues() {
  const ed = state.editing; if (!ed) return [];
  const ok = ed.songOk || (ed.songOk = new Set());
  const own = ed.origId ? state.eps.get(ed.origId) : null;
  const out = [];
  [...document.querySelectorAll("#cover-rows .cover-row:not(.feat)")].forEach((row) => {
    const artist = $(".c-artist", row).value.trim(), title = $(".c-song", row).value.trim();
    if (!artist || !title) return;
    const k = R.squash(artist) + "|" + R.squash(title);
    if (ok.has(k)) return;
    // titles already in this same episode (when editing) don't count as "already registered"
    const songs = artistSongs(artist).filter((s) => !(own && (own.covers || []).some((c) => !c.feat && R.squash(c.song) === R.squash(s.title) && artistKey(c.artist) === artistKey(artist) && s.count === 1)));
    if (songs.some((s) => R.squash(s.title) === R.squash(title))) return; // already the same song
    const hits = R.similarSongs(title, artist, songs.map((s) => ({ title: s.title, artist, count: s.count }))).filter((h) => h.kind === "similar");
    if (hits.length) out.push({ row, artist, title, key: k, hit: hits[0] });
  });
  return out;
}
function showSongDupIssues() {
  let box = $("#f-dups");
  const foot = $("#ep-form .form-foot"); if (!foot) return;
  if (!box) { foot.insertAdjacentHTML("beforebegin", `<div class="notice warn f-dups" id="f-dups" role="alert"></div>`); box = $("#f-dups"); }
  if (!sdIssues.length) { box.innerHTML = `Tudo conferido. Clique em <b>Salvar episódio</b>.`; return; }
  box.innerHTML = `<p><b>Confira antes de salvar:</b> ${sdIssues.length === 1 ? "este título parece" : "estes títulos parecem"} com uma música já cadastrada do mesmo artista.</p>
    <ul>${sdIssues.map((x, i) => `<li><span>“${esc(x.title)}” (${esc(x.artist)}) parece com <b>“${esc(x.hit.title)}”</b>, já cadastrada ${x.hit.count}×.</span>
      <span class="f-dups-acts"><button class="btn sm" type="button" data-act="sd-use" data-i="${i}">Usar “${esc(x.hit.title)}”</button><button class="btn sm ghost" type="button" data-act="sd-keep" data-i="${i}">É outra música</button></span></li>`).join("")}</ul>`;
}
// Called by saveForm: true = OK to save now.
function checkSongTitles() {
  sdIssues = songDupIssues();
  if (!sdIssues.length) { const b = $("#f-dups"); if (b) b.remove(); return true; }
  showSongDupIssues();
  return false;
}

// ---------------------------------------------------------------- similar titles already registered (Planilha)
let titleMemo = null;
function titlePairs() {
  const m = new Map();
  for (const ep of allEpisodes()) for (const p of performances(ep)) {
    const ak = artistKey(p.main.artist), sk = songKey(p.song); if (!ak || !sk) continue;
    const k = ak + "|" + sk, x = m.get(k) || { artist: p.main.artist, ak, sk, spellings: new Map(), count: 0 };
    x.count++; x.spellings.set(p.song, (x.spellings.get(p.song) || 0) + 1); m.set(k, x);
  }
  const songs = [...m.values()].map((x) => ({ title: pickSpelling(x.spellings), artist: x.artist, ak: x.ak, sk: x.sk, count: x.count }));
  const sig = songs.map((s) => s.ak + s.sk + s.count).join() + R.config.songSimilarity;
  if (titleMemo && titleMemo.sig === sig) return titleMemo.list;
  const ign = dupIgnored();
  const list = R.similarTitlePairs(songs).filter((p) => !ign.has("s:" + pairKey(p.a.ak + "|" + p.a.sk, p.b.ak + "|" + p.b.sk)));
  titleMemo = { sig, list };
  return list;
}
function titlePairsHtml() {
  const list = titlePairs(), busy = state.dupBusy;
  const sens = [[0.8, "Alta (mais sugestões)"], [0.85, "Média (padrão)"], [0.9, "Baixa (só quase iguais)"]];
  return `<div class="panel-head dup-sub"><h2>Títulos parecidos do mesmo artista</h2>${list.length ? `<span class="pill">${list.length}</span>` : ""}
      <label class="tt-sort">Sensibilidade <select id="song-sim">${sens.map(([v, l]) => `<option value="${v}"${Math.abs(R.config.songSimilarity - v) < 0.001 ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <p class="hint">Só compara músicas do mesmo artista. Remix, ao vivo, acústico e outras versões nunca entram. Ao juntar, todos os episódios passam a usar o título escolhido.</p>
    ${list.length ? `<ul class="dup-list">${list.map((p) => {
      const keys = esc(p.a.ak + "|" + p.a.sk + "\n" + p.b.ak + "|" + p.b.sk);
      return `<li><div class="t-pair"><b>“${esc(p.a.title)}”</b> <span class="hint">${p.a.count}×</span><span class="dup-vs" aria-hidden="true">↔</span><b>“${esc(p.b.title)}”</b> <span class="hint">${p.b.count}×</span> <span class="hint">· ${artistLink(p.a.artist)} · ${Math.round(p.score * 100)}% parecidos</span></div>
        <div class="dup-acts"><span class="hint">Usar:</span>
          <button class="btn sm" type="button" data-act="title-merge" data-keep="${esc(p.a.title)}" data-keys="${keys}"${busy ? " disabled" : ""}>${esc(p.a.title)}</button>
          <button class="btn sm" type="button" data-act="title-merge" data-keep="${esc(p.b.title)}" data-keys="${keys}"${busy ? " disabled" : ""}>${esc(p.b.title)}</button>
          <button class="btn sm ghost" type="button" data-act="title-ignore" data-keys="${keys}">São músicas diferentes</button></div></li>`;
    }).join("")}</ul>` : `<p class="dup-ok">Nenhum título parecido encontrado.</p>`}`;
}
async function mergeTitles(keep, keys) {
  const want = new Set(keys), changed = [];
  for (const ep of allEpisodes()) {
    let hit = false, mainArtist = "";
    const covers = (ep.covers || []).map((c) => {
      if (!c.feat) mainArtist = c.artist;
      if (want.has(artistKey(mainArtist) + "|" + songKey(c.song)) && c.song !== keep) { hit = true; return { ...c, song: keep }; }
      return c;
    });
    if (hit) changed.push({ id: ep.id, ...sanitizeEp({ ...ep, covers }) });
  }
  if (!changed.length) return 0;
  if (Date.now() - lastMergeBackup > 10 * 60000) {
    try { await api("/api/backup", { method: "POST", body: JSON.stringify({ action: "run", reason: "antes-de-juntar" }) }); lastMergeBackup = Date.now(); state.backups = null; } catch (e) { /* no backups configured */ }
  }
  await api("/api/episodes", { method: "POST", body: JSON.stringify({ episodes: changed, replace: false }) });
  await loadEpisodes();
  return changed.length;
}

// ---------------------------------------------------------------- group photo inside "Editar grupo"
async function openFormPicker(form) {
  const box = $("#gf-pics", form), name = $("#gf-name", form).value.trim();
  if (!box) return;
  if (!name) { box.innerHTML = `<span class="err">Digite o nome do grupo primeiro.</span>`; return; }
  box.dataset.name = name;
  box.innerHTML = `<span class="hint">Buscando imagens de “${esc(name)}”…</span>`;
  try {
    const r = await fetch("/api/artwork?" + artQuery({ type: "artist", name }) + "&all=1");
    const j = await r.json(); if (!r.ok) throw new Error(j.error || "erro");
    box.options = j.options || [];
    box.innerHTML = `<p class="hint">Escolha a foto de ${esc(name)}${box.options.length ? "" : " (nenhuma encontrada)"}. Ela vale para o grupo e para o artista ${esc(name)} no ranking.</p>
      <div class="pick-grid">${box.options.map((o, i) => `<button type="button" class="pick-opt${o.url === j.url ? " on" : ""}" data-gact="photo-pick" data-i="${i}" title="${esc(o.label)}"><img src="${esc(o.url)}" alt="${esc(o.label)}" loading="lazy"></button>`).join("")}
      <button type="button" class="pick-opt none${j.url === null ? " on" : ""}" data-gact="photo-pick" data-i="-1">Sem imagem</button></div>`;
  } catch (e) { box.innerHTML = `<span class="err">Não foi possível buscar imagens agora.</span>`; }
}
async function chooseFormPic(btn) {
  const box = btn.closest("#gf-pics"), form = btn.closest(".g-form"); if (!box || !box.options) return;
  const i = Number(btn.dataset.i), name = box.dataset.name, url = i < 0 ? null : box.options[i].url;
  try {
    await api("/api/artwork", { method: "POST", body: JSON.stringify({ type: "artist", name, url, preview: null }) });
    const k = artKey({ type: "artist", name });
    rememberArt(k, { url, preview: null }); artSeen.add(k);
    const av = $(".gf-photo .av", form);
    if (av) av.outerHTML = avatarHtml({ type: "artist", name, label: name });
    paintArt(k);
    box.innerHTML = `<span class="hint">Imagem de ${esc(name)} atualizada.</span>`;
    toast("Imagem atualizada.");
  } catch (e) { toast(errMsg(e)); }
}
