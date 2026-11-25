// ---------------------------------------------------------------- "Idols do Debut" (hidden: shown once "omoto" is typed)
// The editors adjust the game's idols: the five attributes and the photo. Saved on the server (/api/settings
// { debutIdol }), so every game in every browser uses them; "Voltar ao padrão" goes back to the game's own numbers
// and the automatic photo. Uses debut.js (dbIdol, dbAdj, dbAdjLoad, dbAdjKey, dbAdjusted, dbAv, DB_STATS, dbSeedGroups).
const dbe = { q: "", group: "", only: false, show: 48, pics: {}, busy: null, adding: false };
const DBE_KINDS = [["", "Pelo nome do grupo"], ["girl", "Girl group"], ["boy", "Boy group"], ["coed", "Grupo misto"]];

async function dbeOpen() {
  const el = $("#dbe-body"); if (!el) return;
  if (!dbSeedGroups || !dbAdj || !dbStatsSeed) { el.innerHTML = `<div class="empty"><p>Carregando os idols…</p></div>`; await dbPool(); }
  dbeRender();
}
// every idol of the game, with the game's own numbers (base) and the editors' version (now)
function dbeIdols() {
  const seen = new Map();
  for (const g of [...state.groups.values(), ...(dbSeedGroups || [])]) for (const m of g.members || []) {
    const name = String(m.name || "").trim(), k = dbAdjKey(name, g.name); if (!name || seen.has(k)) continue;
    const base = dbIdol(name, g.name); seen.set(k, { key: k, base, now: dbAdjusted(base), adj: (dbAdj || {})[k] || null });
  }
  for (const e of DB_EXTRA) { const k = dbAdjKey(e.name, e.group); if (!seen.has(k)) { const base = { ...dbIdol(e.name, e.group), solo: e.solo }; seen.set(k, { key: k, base, now: { ...dbAdjusted(base), solo: e.solo }, adj: (dbAdj || {})[k] || null }); } }
  for (const [k, o] of Object.entries(dbAdj || {})) if (o.add && !seen.has(k)) { const base = dbIdol(o.n, o.g); seen.set(k, { key: k, base, now: dbAdjusted(base), adj: o, added: true }); }
  return [...seen.values()].sort((a, b) => a.base.group.localeCompare(b.base.group) || a.base.name.localeCompare(b.base.name));
}
function dbeRender() {
  const el = $("#dbe-body"); if (!el || $("#v-dbedit").hidden) return;
  const all = dbeIdols(), q = normText(dbe.q), groups = [...new Set(all.map((x) => x.base.group))].sort((a, b) => a.localeCompare(b));
  const list = all.filter((x) => (!q || normText(x.base.name + " " + x.base.group).includes(q)) && (!dbe.group || x.base.group === dbe.group) && (!dbe.only || x.adj));
  const nAdj = all.filter((x) => x.adj).length, ro = !state.canEdit;
  el.innerHTML = `<section class="panel dbe-head">
      <p class="hint">Aqui você muda os atributos (1 a 99) e a foto de cada idol do Idol Draft. Vale para todas as partidas novas, em qualquer navegador. Sem ajuste, o jogo usa os números dele e a foto encontrada automaticamente (ou a do grupo).</p>
      ${ro ? `<p class="db-secret">🔒 Entre para editar (botão “Entrar para editar”) para salvar mudanças.</p>` : ""}
      <div class="dbe-filters">
        <label class="field"><span>Buscar idol ou grupo</span><input type="search" id="dbe-q" value="${esc(dbe.q)}" placeholder="Ex.: Yuqi, IVE…"></label>
        <label class="field"><span>Grupo</span><select id="dbe-group"><option value="">Todos (${groups.length})</option>${groups.map((g) => `<option${g === dbe.group ? " selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
        <label class="dbe-only"><input type="checkbox" id="dbe-only"${dbe.only ? " checked" : ""}> Só os ajustados e adicionados (${nAdj})</label>
        ${ro ? "" : `<button class="btn primary" type="button" data-dbe="adding">${dbe.adding ? "Fechar" : "＋ Adicionar idol"}</button>`}
      </div>
      ${dbe.adding && !ro ? dbeNewHtml(groups) : ""}
      <p class="hint">${plural(list.length, "idol", "idols")}${list.length !== all.length ? ` de ${all.length}` : ""} · ${plural(nAdj, "ajustado", "ajustados")}</p></section>
    <div class="dbe-grid">${list.slice(0, dbe.show).map((x) => dbeCard(x, ro)).join("") || `<div class="empty"><h3>Nenhum idol encontrado</h3></div>`}</div>
    ${list.length > dbe.show ? `<div class="db-acts"><button class="btn" type="button" data-dbe="more">Mostrar mais (${list.length - dbe.show})</button></div>` : ""}`;
  if (typeof hydrateArt === "function") hydrateArt();
}
// a new idol, by hand: name and group (a group of the game or a new one), the type, and the attributes (blank =
// the game makes them up from the name, like for everyone else) and the photo
function dbeNewHtml(groups) {
  return `<form class="dbe-new" data-dbe-new>
    <h3>Novo idol</h3>
    <div class="dbe-filters">
      <label class="field"><span>Nome</span><input type="text" name="n" maxlength="60" required placeholder="Ex.: Wonyoung"></label>
      <label class="field"><span>Grupo</span><input type="text" name="g" maxlength="60" required list="dbe-groups" placeholder="Um grupo do jogo ou um novo"><datalist id="dbe-groups">${groups.map((g) => `<option value="${esc(g)}">`).join("")}</datalist></label>
      <label class="field"><span>Tipo</span><select name="k">${DBE_KINDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>
    </div>
    <div class="dbe-stats">${DB_STATS.map(([k, l]) => `<label><span>${l}</span><input type="number" name="${k}" min="1" max="99" step="1" placeholder="auto"></label>`).join("")}</div>
    <div class="dbe-photo"><label class="field dbe-url"><span>Foto (endereço da imagem, https://…)</span><input type="text" inputmode="url" name="p" placeholder="Vazio = foto padrão do jogo"></label>${dbeUpHtml("")}</div>
    <p class="hint">Atributo em branco: o jogo inventa a partir do nome, como faz com os outros. “Pelo nome do grupo” usa a lista de girl e boy groups do jogo; um grupo que não está nela só entra nas partidas “Misto”.</p>
    <div class="db-acts"><button class="btn sm primary" type="submit"${dbe.busy === "new" ? " disabled" : ""}>Adicionar ao jogo</button></div>
  </form>`;
}
function dbeCard(x, ro) {
  const n = x.now, pics = dbe.pics[x.key], dis = ro ? " disabled" : "";
  const out = !!(x.adj && x.adj.x);
  return `<form class="panel dbe-card${x.adj ? " is-adj" : ""}${out ? " is-out" : ""}" data-dbe-form="${esc(x.key)}">
    <div class="dbe-top">${dbAv(n, true)}<div><b>${esc(n.name)}</b><small>${esc(n.group)} · geral ${n.ovr}${out ? ` · <span class="dbe-tag out">excluído do jogo</span>` : x.added ? ` · <span class="dbe-tag">adicionado</span>` : x.adj ? ` · <span class="dbe-tag">ajustado</span>` : ""}</small></div></div>
    <div class="dbe-stats">${DB_STATS.map(([k, l]) => `<label><span>${l}</span><input type="number" name="${k}" min="1" max="99" step="1" value="${n.s[k]}"${dis}>${x.base.s[k] !== n.s[k] ? `<small title="Número do jogo">jogo: ${x.base.s[k]}</small>` : ""}</label>`).join("")}</div>
    ${x.added ? `<label class="field dbe-url"><span>Tipo</span><select name="k"${dis}>${DBE_KINDS.map(([v, l]) => `<option value="${v}"${(x.adj.k || "") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
    <div class="dbe-photo"><label class="field dbe-url"><span>Foto (endereço da imagem, https://…)</span><input type="text" inputmode="url" name="p" value="${esc((x.adj && x.adj.p) || "")}" placeholder="Vazio = foto padrão do jogo"${dis}></label>${ro ? "" : dbeUpHtml(x.key)}</div>
    ${pics ? `<div class="dbe-pics">${pics.length ? pics.map((o) => `<button type="button" class="pick-opt${o.wiki ? " wiki" : ""}" data-dbe="usepic" data-url="${esc(o.url)}" title="${esc(o.label || "")}"><img src="${esc(o.url)}" alt="" loading="lazy">${o.wiki ? `<i>W</i>` : ""}</button>`).join("") : `<span class="hint">Nenhuma foto encontrada. Cole o endereço de uma imagem acima.</span>`}</div>` : ""}
    <div class="db-acts">${ro ? "" : `<button class="btn sm primary" type="submit"${dbe.busy === x.key ? " disabled" : ""}>Salvar</button>`}
      <button class="btn sm ghost" type="button" data-dbe="pics"${dis}>${pics === null ? "Buscando…" : "Buscar fotos"}</button>
      ${ro ? "" : out ? `<button class="btn sm ghost" type="button" data-dbe="reset">Voltar ao jogo</button>`
        : `${x.adj && !x.added ? `<button class="btn sm ghost" type="button" data-dbe="reset">Voltar ao padrão</button>` : ""}<button class="btn sm ghost danger" type="button" data-dbe="${x.added ? "reset" : "out"}">${dbe.delArm === x.key ? "Excluir mesmo?" : "Excluir do jogo"}</button>`}</div>
  </form>`;
}
// photos: an address, or one sent from the phone / computer (cut to 3:4 and shrunk to 360×480 by the browser, then kept
// in the site's Vercel Blob and served by /api/artwork?ph=)
const dbeOkPhoto = (p) => /^https:\/\/\S+$/i.test(p) || /^\/api\/artwork\?ph=debut\/[A-Za-z0-9._-]{1,140}$/.test(p);
const dbeUpHtml = (key) => `<label class="btn sm ghost dbe-up${dbe.upKey === key ? " busy" : ""}"><span class="material-symbols-outlined" aria-hidden="true">upload</span>${dbe.upKey === key ? "Enviando…" : "Enviar foto"}<input type="file" accept="image/*" hidden data-dbe-up></label>`;
function dbeShrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const W = 360, H = 480, iw = img.naturalWidth, ih = img.naturalHeight; if (!iw || !ih) return fail(new Error("img"));
      // the largest 3:4 crop, centred sideways and kept near the top (where the face usually is)
      const k = Math.min(iw / W, ih / H), sw = W * k, sh = H * k, sx = (iw - sw) / 2, sy = Math.min(ih - sh, (ih - sh) * 0.2);
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
      let out = c.toDataURL("image/webp", 0.82);
      if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", 0.85); // browsers without WebP encoding
      for (let q = 0.7; out.length > 270000 && q > 0.3; q -= 0.15) out = c.toDataURL("image/jpeg", q);
      ok(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("img")); };
    img.src = url;
  });
}
async function dbeUpload(input) {
  const f = input.closest("[data-dbe-form],[data-dbe-new]"), file = input.files && input.files[0]; if (!f || !file) return;
  if (!/^image\//.test(file.type)) { toast("Escolha um arquivo de imagem."); input.value = ""; return; }
  const key = f.dataset.dbeForm || "", keep = {}; // the card is redrawn while sending: what was typed comes back after
  for (const el of f.elements) if (el.name) keep[el.name] = el.value;
  dbe.upKey = key; if (key) dbeRender(); else input.closest(".dbe-up").classList.add("busy");
  let url = "";
  try {
    const data = await dbeShrink(file);
    url = (await api("/api/settings", { method: "PUT", body: JSON.stringify({ upload: { data, kind: "idol" } }) })).url || "";
  } catch (e) { toast(e && e.status ? errMsg(e) : "Não foi possível usar essa imagem."); }
  dbe.upKey = null; if (key) dbeRender();
  const g = key ? document.querySelector(`[data-dbe-form="${CSS.escape(key)}"]`) : f; if (!g) return;
  for (const el of g.elements) if (el.name && el.name in keep && el.type !== "file") el.value = keep[el.name];
  const b = g.querySelector(".dbe-up"); if (b) b.classList.remove("busy");
  if (url) { g.p.value = url; toast(key ? "Foto enviada. Clique em Salvar para usar." : "Foto enviada. Clique em Adicionar ao jogo."); }
}
document.addEventListener("change", (ev) => { if (ev.target.matches && ev.target.matches("[data-dbe-up]")) dbeUpload(ev.target); });
async function dbeSave(key, change, label) {
  dbe.busy = key; dbeRender();
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ debutIdol: { key, label, ...change } }) });
    dbAdj = j.debutIdols || {}; toast(change.x ? "Idol excluído do jogo. Ele não entra nas próximas partidas." : change.reset ? (change.del ? "Idol excluído do jogo." : "Idol voltou ao padrão do jogo.") : change.isNew ? "Idol adicionado ao jogo." : "Idol salvo. Vale para as próximas partidas.");
    if (change.isNew) dbe.adding = false;
  } catch (e) { toast(errMsg(e)); }
  dbe.busy = null; dbeRender();
}
document.addEventListener("submit", (ev) => {
  const nf = ev.target.closest && ev.target.closest("[data-dbe-new]");
  if (nf) {
    ev.preventDefault();
    const n = nf.n.value.trim(), g = nf.g.value.trim(), p = nf.p.value.trim();
    if (!n || !g) { toast("Preencha o nome e o grupo."); return; }
    if (n.includes("|") || g.includes("|")) { toast("O nome e o grupo não podem ter o caractere |."); return; }
    if (p && !dbeOkPhoto(p)) { toast("A foto precisa ser um endereço https:// ou uma foto enviada."); return; }
    const key = dbAdjKey(n, g);
    if (dbeIdols().some((i) => i.key === key)) { toast(`${n} (${g}) já está no jogo: procure na lista para editar.`); return; }
    const base = dbIdol(n, g), typed = DB_STATS.some(([k]) => nf[k].value !== ""), s = {};
    for (const [k] of DB_STATS) s[k] = nf[k].value === "" ? base.s[k] : Math.max(1, Math.min(99, Math.round(Number(nf[k].value)) || base.s[k]));
    dbe.q = n; dbe.group = ""; dbe.only = false;
    return dbeSave("new", { add: true, isNew: true, n, g, k: nf.k.value, ...(typed ? { s } : {}), ...(p ? { p } : {}) }, `${n} (${g})`);
  }
  const f = ev.target.closest && ev.target.closest("[data-dbe-form]"); if (!f) return;
  ev.preventDefault();
  const key = f.dataset.dbeForm, x = dbeIdols().find((i) => i.key === key); if (!x) return;
  const s = {}; for (const [k] of DB_STATS) s[k] = Math.max(1, Math.min(99, Math.round(Number(f[k].value) || x.base.s[k])));
  const p = f.p.value.trim();
  if (p && !dbeOkPhoto(p)) { toast("A foto precisa ser um endereço https:// ou uma foto enviada."); return; }
  const same = DB_STATS.every(([k]) => s[k] === x.base.s[k]);
  if (x.added) return dbeSave(key, { add: true, n: x.adj.n, g: x.adj.g, k: f.k.value, ...(same ? {} : { s }), ...(p ? { p } : {}) }, `${x.adj.n} (${x.adj.g})`);
  if (same && !p) return dbeSave(key, { reset: true }, `${x.base.name} (${x.base.group})`);
  dbeSave(key, { ...(same ? {} : { s }), ...(p ? { p } : {}) }, `${x.base.name} (${x.base.group})`);
});
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-dbe]"); if (!b) return;
  const act = b.dataset.dbe, f = b.closest("[data-dbe-form]"), key = f && f.dataset.dbeForm;
  if (act === "more") { dbe.show += 48; dbeRender(); }
  else if (act === "adding") { dbe.adding = !dbe.adding; dbeRender(); if (dbe.adding) { const i = $("[data-dbe-new] [name=n]"); if (i) i.focus(); } }
  else if (act === "reset") {
    const x = dbeIdols().find((i) => i.key === key);
    if (x && x.added && dbe.delArm !== key) { dbe.delArm = key; dbeRender(); return; }
    dbe.delArm = null; dbeSave(key, { reset: true, del: !!(x && x.added) }, x ? `${x.base.name} (${x.base.group})` : key);
  }
  else if (act === "out") { // a game idol out of the game: kept as a mark, so "Voltar ao jogo" brings it back
    const x = dbeIdols().find((i) => i.key === key); if (!x) return;
    if (dbe.delArm !== key) { dbe.delArm = key; dbeRender(); return; }
    dbe.delArm = null; dbeSave(key, { x: true, ...(x.adj && x.adj.s ? { s: x.adj.s } : {}), ...(x.adj && x.adj.p ? { p: x.adj.p } : {}) }, `${x.base.name} (${x.base.group})`);
  }
  else if (act === "usepic") { f.p.value = b.dataset.url; for (const o of f.querySelectorAll(".pick-opt")) o.classList.toggle("on", o === b); }
  else if (act === "pics") {
    const x = dbeIdols().find((i) => i.key === key); if (!x) return;
    dbe.pics[key] = null; dbeRender();
    // the automatic photos (Deezer) and Wikipedia's (free-licence images from Wikimedia Commons, which also go into
    // the share images); either may fail without the other
    const [auto, wiki] = await Promise.all([
      fetch("/api/artwork?" + artQuery({ type: "guest", name: x.base.group + " " + x.base.name }) + "&all=1").then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "erro"); return (j.options || []).slice(0, 8); }).catch(() => null),
      dbeWikiPics(x.base.name, x.base.group, x.base.solo).catch(() => null),
    ]);
    dbe.pics[key] = [...(wiki || []), ...(auto || [])].slice(0, 16);
    if (!auto && !wiki) toast("Não foi possível buscar fotos agora.");
    dbeRender();
  }
});
// Wikipedia (English and Korean): the lead image of the articles found for "name group", free licences only
async function dbeWikiPics(name, group, solo) {
  const q = solo ? `${name} singer` : `${name} ${group}`, out = [], seen = new Set();
  for (const lang of ["en", "ko"]) {
    const u = `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "search", gsrsearch: q, gsrlimit: "6", prop: "pageimages", piprop: "thumbnail", pithumbsize: "500", pilicense: "free" });
    const r = await fetch(u); if (!r.ok) continue;
    const pages = Object.values(((await r.json()).query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const pg of pages) { const src = pg.thumbnail && pg.thumbnail.source; if (src && !seen.has(src)) { seen.add(src); out.push({ url: src, label: `Wikipédia (${lang}): ${pg.title}`, wiki: true }); } }
    if (out.length >= 4) break;
  }
  return out;
}
document.addEventListener("input", (ev) => {
  if (ev.target.id === "dbe-q") { dbe.q = ev.target.value; dbe.show = 48; const pos = ev.target.selectionStart; dbeRender(); const i = $("#dbe-q"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "dbe-group") { dbe.group = ev.target.value; dbe.show = 48; dbeRender(); }
  else if (ev.target.id === "dbe-only") { dbe.only = ev.target.checked; dbe.show = 48; dbeRender(); }
});
