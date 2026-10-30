// ---------------------------------------------------------------- clickable guests: menu with "episodes" and "summary"
const unitKeyOf = (g, i, name) => { const m = i >= 0 ? (g.members || [])[i] : null; return m && m.wd ? "wd:" + m.wd : gsq(g.id) + ":" + (i >= 0 ? "m" + i : gsq(name)); };
function guestLinksHtml(ep) {
  const us = guestUnits(ep, "guest");
  if (!us.length) return esc(ep.guest || "Sem convidado");
  return us.map((u) => `<button type="button" class="g-link" data-guest-key="${esc(u.key)}" data-guest-name="${esc(u.name)}" aria-haspopup="menu">${esc(u.name)}</button>`).join(`<span class="g-amp"> & </span>`);
}
function guestMenu(btn) {
  let m = $("#guest-menu");
  if (!m) { m = document.createElement("div"); m.id = "guest-menu"; m.className = "g-menu"; m.setAttribute("role", "menu"); document.body.appendChild(m); }
  const key = btn.dataset.guestKey, name = btn.dataset.guestName;
  const n = allEpisodes().filter((e) => guestUnits(e, "guest").some((u) => u.key === key)).length;
  m.innerHTML = `<p class="g-menu-h">${esc(name)}</p>
    <button type="button" role="menuitem" data-act="g-eps" data-key="${esc(key)}" data-name="${esc(name)}">Ver só os episódios de ${esc(name)} <small>${plural(n, "episódio", "episódios")}</small></button>
    ${typeof renderGuest === "function" ? `<button type="button" role="menuitem" data-act="g-page" data-key="${esc(key)}">Página de ${esc(name)}</button>` : ""}
    <button type="button" role="menuitem" data-act="x-go" data-v="${esc(key)}">Resumo em Conexões (Explorador)</button>`;
  m.hidden = false;
  const r = btn.getBoundingClientRect(), w = Math.min(280, window.innerWidth - 16);
  m.style.width = w + "px";
  m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + window.scrollX + "px";
  m.style.top = r.bottom + window.scrollY + 6 + "px";
  m.querySelector("button").focus();
}
const closeGuestMenu = () => { const m = $("#guest-menu"); if (m) m.hidden = true; };
document.addEventListener("click", (ev) => {
  const g = ev.target.closest && ev.target.closest("[data-guest-key]");
  if (g) { ev.preventDefault(); ev.stopPropagation(); guestMenu(g); return; }
  const it = ev.target.closest && ev.target.closest("#guest-menu [data-act]");
  if (it) {
    closeGuestMenu();
    if (it.dataset.act === "g-page") { location.hash = "convidado/" + encodeURIComponent(it.dataset.key); ev.stopPropagation(); return; }
    if (it.dataset.act === "g-eps") { state.eUnit = it.dataset.key; state.eUnitName = it.dataset.name; switchView("episodios"); render(); window.scrollTo && window.scrollTo(0, 0); }
    else { state.xUnit = it.dataset.v; state.xSel = ""; state.xFind = null; state.cView = "explore"; switchView("conexoes"); window.scrollTo && window.scrollTo(0, 0); }
    ev.stopPropagation(); return;
  }
  if (!(ev.target.closest && ev.target.closest("#guest-menu"))) closeGuestMenu();
  const c = ev.target.closest && ev.target.closest('[data-act="e-unit-clear"]');
  if (c) { state.eUnit = ""; render(); }
  const lf = ev.target.closest && ev.target.closest('[data-act="e-live-filter"], [data-act="e-live-clear"]');
  if (lf) { state.eLiveDate = lf.dataset.act === "e-live-filter" ? lf.dataset.date : ""; renderEpisodes(allEpisodes()); hydrateArt(); }
}, true);
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeGuestMenu(); });

// ---------------------------------------------------------------- join two songs by hand (artist page)
// For what spelling can't catch: two English translations of the same Korean title ("Adult" / "Grown Ups").
function songMergeHtml(artistName) {
  if (!state.canEdit) return "";
  const songs = artistSongs(artistName); if (songs.length < 2) return "";
  const opt = (sel) => songs.map((s, i) => `<option value="${esc(s.title)}"${i === sel ? " selected" : ""}>${esc(s.title)} (${s.count}×)</option>`).join("");
  return `<details class="s-merge"><summary>Juntar duas músicas que são a mesma</summary>
    <p class="hint">Para títulos diferentes da mesma música, como duas traduções do título coreano (“Adult” e “Grown Ups”). Os episódios da segunda passam a usar o título da primeira. Antes, é feito um backup.</p>
    <div class="s-merge-row"><label class="field">Manter o título<select id="sm-keep">${opt(0)}</select></label>
      <label class="field">Juntar esta música nele<select id="sm-drop">${opt(1)}</select></label>
      <button class="btn sm primary" type="button" data-act="s-merge" data-artist="${esc(artistName)}">Juntar</button></div>
  </details>`;
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="s-merge"]'); if (!b) return;
  const keep = $("#sm-keep").value, drop = $("#sm-drop").value, ak = artistKey(b.dataset.artist);
  if (!keep || !drop || songKey(keep) === songKey(drop)) { toast("Escolha duas músicas diferentes."); return; }
  b.disabled = true;
  try { const n = await mergeTitles(keep, [ak + "|" + songKey(keep), ak + "|" + songKey(drop)]); toast(`“${drop}” juntada em “${keep}” (${plural(n, "episódio alterado", "episódios alterados")}).`); }
  catch (e) { toast(errMsg(e)); }
  b.disabled = false; titleMemo = null; render();
});

// ---------------------------------------------------------------- artist card (image to share), from /api/og
const cardUrl = (a) => "/api/og?" + new URLSearchParams({ type: "artist", name: a.name, v: String(a.main + a.feat) }); // v: a new image when the count changes
const cardLink = (name) => location.origin + "/artista/" + encodeURIComponent(name);
function artistCardHtml(a) {
  if (state.cardFor !== a.name) return "";
  return `<section class="panel a-card" id="a-card" aria-label="Card de ${esc(a.name)}">
    <div class="a-card-head"><h2>Card para compartilhar</h2><button class="icon-btn a-card-x" type="button" data-act="card-toggle" data-name="${esc(a.name)}" aria-label="Fechar o card" title="Fechar (Esc)">×</button></div>
    <div class="a-card-img"><img src="${esc(cardUrl(a))}" alt="Card de ${esc(a.name)}: ${esc(plural(a.main + a.feat, "cover", "covers"))} no Lee Mujin Service" width="1200" height="630" data-card-img>
      <p class="hint a-card-msg" data-card-msg>Gerando o card…</p></div>
    <div class="a-card-acts">
      <button class="btn sm primary" type="button" data-act="card-download" data-name="${esc(a.name)}">Baixar imagem</button>
      <button class="btn sm" type="button" data-act="card-share" data-name="${esc(a.name)}">Compartilhar</button>
      <button class="btn sm ghost" type="button" data-act="card-link" data-name="${esc(a.name)}">Copiar link</button>
    </div>
    <p class="hint">O link ${esc(cardLink(a.name).replace(/^https?:\/\//, ""))} mostra este card como prévia no WhatsApp, Discord e X.</p>
  </section>`;
}
document.addEventListener("load", (ev) => {
  if (ev.target.matches && ev.target.matches("[data-card-img]")) { const m = ev.target.parentElement.querySelector("[data-card-msg]"); if (m) m.remove(); }
}, true);
document.addEventListener("error", (ev) => {
  if (ev.target.matches && ev.target.matches("[data-card-img]")) {
    const m = ev.target.parentElement.querySelector("[data-card-msg]"); ev.target.hidden = true;
    if (m) m.textContent = "Não foi possível gerar o card agora. Tente de novo em instantes.";
  }
}, true);
const slugOf = (s) => normText(s).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "card";
async function fetchCard(url, base) {
  const r = await fetch(url); if (!r.ok) throw new Error("card " + r.status);
  return new File([await r.blob()], `card-${slugOf(base)}.png`, { type: "image/png" });
}
async function cardFile(name) {
  const a = aggregateArtists().find((x) => x.name === name) || { name, main: 0, feat: 0 };
  return fetchCard(cardUrl(a), name);
}
// download, share (the image itself when the device can) or copy the link
async function deliverCard(act, file, title, link) {
  if (act === "share" && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title, text: link });
  else if (act === "share" && navigator.share) await navigator.share({ title, url: link });
  else if (act === "share") toast((await copyText(link)) ? "Este navegador não compartilha arquivos: o link foi copiado." : "Não foi possível compartilhar.");
  else {
    const url = URL.createObjectURL(file), el = document.createElement("a");
    el.href = url; el.download = file.name; document.body.appendChild(el); el.click(); el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok;
  }
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act^="card-"]'); if (!b) return;
  const name = b.dataset.name, act = b.dataset.act;
  if (act === "card-toggle") {
    if (!isTouch() && state.cardFor !== name) { const tg = shareTarget({ dataset: { share: "artist", name } }); if (tg) openShareCard(tg, b); return; }
    state.cardFor = state.cardFor === name ? null : name; renderArtist(); hydrateArt();
    const focus = state.cardFor ? $("#a-card") : $('.a-card-btn'); if (focus && focus.scrollIntoView) focus.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  if (act === "card-link") { toast((await copyText(cardLink(name))) ? "Link copiado. Ao colar, aparece o card como prévia." : "Não foi possível copiar o link."); return; }
  b.disabled = true;
  try { await deliverCard(act === "card-share" ? "share" : "download", await cardFile(name), `${name} · Covers no Mujin`, cardLink(name)); }
  catch (e) { if (e && e.name !== "AbortError") toast("Não foi possível gerar o card agora."); }
  b.disabled = false;
});
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && state.cardFor && $("#a-card")) { state.cardFor = null; renderArtist(); hydrateArt(); } });

// ---------------------------------------------------------------- "back to top" button for long pages (the ranking in Rolagem mode, long lists)
const toTop = document.createElement("button");
toTop.type = "button"; toTop.id = "to-top"; toTop.hidden = true;
toTop.setAttribute("aria-label", "Voltar ao topo da página"); toTop.title = "Voltar ao topo";
toTop.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg><span>Topo</span>';
document.body.appendChild(toTop);
let toTopRaf = 0;
const updateToTop = () => {
  toTopRaf = 0;
  // shown once the page has gone well past the first screen
  const show = window.scrollY > Math.max(700, window.innerHeight * 1.2);
  if (toTop.hidden === show) toTop.hidden = !show;
};
window.addEventListener("scroll", () => { if (!toTopRaf) toTopRaf = requestAnimationFrame(updateToTop); }, { passive: true });
window.addEventListener("resize", () => { if (!toTopRaf) toTopRaf = requestAnimationFrame(updateToTop); });
toTop.addEventListener("click", () => {
  const smooth = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  // keyboard and screen-reader users land at the start of the page too
  const h = document.querySelector(".view:not([hidden]) h1, .view:not([hidden]) h2");
  if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
});

// ---------------------------------------------------------------- share cards for episodes, songs and lives (a small window)
// years with episodes watched in a live, newest first (the "Retrospectiva" card)
const retroYears = () => [...new Set(allEpisodes().map((e) => (e.liveDate || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
function shareTarget(b) {
  const k = b.dataset.share;
  if (k === "episode") {
    const ep = state.eps.get(b.dataset.id); if (!ep) return null;
    return { title: `${epLabel(ep)}${ep.guest ? " · " + ep.guest : ""}`, img: "/api/og?" + new URLSearchParams({ type: "episode", id: ep.id, v: String((ep.covers || []).length) }), link: location.origin + "/episodio/" + encodeURIComponent(ep.id), base: epLabel(ep) + " " + (ep.guest || "") };
  }
  if (k === "song") {
    const key = artistKey(b.dataset.artist) + "|" + songKey(b.dataset.title);
    return { title: `${b.dataset.title} · ${b.dataset.artist}`, img: "/api/og?" + new URLSearchParams({ type: "song", key, v: b.dataset.n || "" }), link: location.origin + "/musica/" + encodeURIComponent(key), base: b.dataset.artist + " " + b.dataset.title };
  }
  if (k === "live") {
    const d = b.dataset.date, n = allEpisodes().filter((e) => e.liveDate === d).length;
    return { title: `Live de ${fmtDate(d)}`, img: "/api/og?" + new URLSearchParams({ type: "live", date: d, v: String(n) }), link: location.origin + "/live/" + d, base: "live " + d };
  }
  if (k === "year") {
    const y = String(b.dataset.year || ""), n = allEpisodes().filter((e) => (e.liveDate || "").startsWith(y + "-")).length;
    return { title: "Retrospectiva " + y, img: "/api/og?" + new URLSearchParams({ type: "year", year: y, v: String(n) }), link: location.origin + "/retrospectiva/" + y, base: "retrospectiva " + y, year: y };
  }
  if (k === "artist") {
    const a = aggregateArtists().find((x) => x.name === b.dataset.name) || { name: b.dataset.name, main: 0, feat: 0 };
    return { title: a.name, img: cardUrl(a), link: cardLink(a.name), base: a.name };
  }
  return null;
}
let shareCur = null, shareBack = null;
function openShareCard(target, opener) {
  closeShareCard();
  shareCur = target; shareBack = opener || null;
  // computer: the card is fetched and copied in this same click (see copyImage), ready to paste on X or Telegram
  const desk = !isTouch(), mine = target;
  let copying = null;
  if (desk) {
    target.making = fetchCard(target.img, target.base);
    copying = copyImage(target.making);
    target.making.catch(() => {});
  }
  const acts = desk
    ? `<button class="btn sm primary" type="button" data-sc="x" disabled><span aria-hidden="true">𝕏</span> Postar no X</button>
       <button class="btn sm" type="button" data-sc="tg" disabled>Enviar no Telegram</button>
       <button class="btn sm" type="button" data-sc="copy" disabled>Copiar imagem</button>
       <button class="btn sm" type="button" data-sc="download">Baixar imagem</button>
       <button class="btn sm ghost" type="button" data-sc="link">Copiar link</button>`
    : `<button class="btn sm primary" type="button" data-sc="download">Baixar imagem</button><button class="btn sm" type="button" data-sc="share">Compartilhar</button><button class="btn sm ghost" type="button" data-sc="link">Copiar link</button>`;
  const m = document.createElement("div");
  m.id = "share-modal"; m.className = "sc-back";
  m.innerHTML = `<div class="sc-box" role="dialog" aria-modal="true" aria-labelledby="sc-title">
    <div class="a-card-head"><h2 id="sc-title">Card: ${esc(target.title)}</h2><button class="icon-btn a-card-x" type="button" data-sc="close" aria-label="Fechar" title="Fechar (Esc)">×</button></div>
    <div class="a-card-img"><img ${desk ? "" : `src="${esc(target.img)}" `}alt="Card de ${esc(target.title)}" width="1200" height="630" data-card-img><p class="hint a-card-msg" data-card-msg>Gerando o card…</p></div>
    ${desk ? `<p class="copy-status" data-sc-status role="status"></p>` : ""}
    ${target.year && retroYears().length > 1 ? `<div class="seg sc-years" role="group" aria-label="Ano">${retroYears().map((y) => `<button type="button" data-sc="year" data-year="${y}" aria-pressed="${y === target.year}">${y}</button>`).join("")}</div>` : ""}
    <div class="a-card-acts">${acts}</div>
    <p class="hint">O link ${esc(target.link.replace(/^https?:\/\//, ""))} mostra este card como prévia no WhatsApp, Discord e X.</p>
  </div>`;
  document.body.appendChild(m);
  document.documentElement.classList.add("sc-open");
  m.querySelector('[data-sc="close"]').focus();
  if (desk) target.making.then((file) => {
    if (shareCur !== mine) return;
    mine.file = file; mine.url = URL.createObjectURL(file);
    m.querySelector("[data-card-img]").src = mine.url; // the preview is the same file that was copied
    for (const b of m.querySelectorAll("[data-sc]")) b.disabled = false;
    copying.then((ok) => { if (shareCur === mine) copyStatus(m.querySelector("[data-sc-status]"), ok); });
  }, () => {
    if (shareCur !== mine) return;
    const msg = m.querySelector("[data-card-msg]"); if (msg) msg.textContent = "Não foi possível gerar o card agora. Tente de novo em instantes.";
  });
}
function closeShareCard() {
  const m = $("#share-modal"); if (!m) return;
  if (shareCur && shareCur.url) URL.revokeObjectURL(shareCur.url);
  m.remove(); document.documentElement.classList.remove("sc-open");
  if (shareBack && document.body.contains(shareBack)) shareBack.focus();
  shareCur = null; shareBack = null;
}
document.addEventListener("click", async (ev) => {
  const open = ev.target.closest && ev.target.closest("[data-share]");
  if (open) { ev.preventDefault(); const tg = shareTarget(open); if (tg) openShareCard(tg, open); return; }
  const m = $("#share-modal"); if (!m) return;
  if (ev.target === m) { closeShareCard(); return; } // click outside the box
  const b = ev.target.closest && ev.target.closest("#share-modal [data-sc]"); if (!b || !shareCur) return;
  const act = b.dataset.sc, tg = shareCur;
  if (act === "close") { closeShareCard(); return; }
  if (act === "year") { const back = shareBack; openShareCard(shareTarget({ dataset: { share: "year", year: b.dataset.year } }), back); return; }
  if (act === "link") { toast((await copyText(tg.link)) ? "Link copiado. Ao colar, aparece o card como prévia." : "Não foi possível copiar o link."); return; }
  const status = m.querySelector("[data-sc-status]"), title = tg.title + " · Covers no Mujin";
  if ((act === "x" || act === "tg") && tg.file) { copyStatus(status, await postWithImage(act, tg.file, tg.file.name, { xText: title + "\n\n" + tg.link, tgText: title, tgUrl: tg.link })); return; }
  if (act === "copy" && tg.file) { const ok = await copyImage(tg.file); copyStatus(status, ok); toast(ok ? "Imagem copiada. Cole onde quiser (Ctrl+V)." : "Este navegador não deixa copiar imagens. Use Baixar imagem."); return; }
  b.disabled = true;
  try { await deliverCard(act, tg.file || await (tg.making || fetchCard(tg.img, tg.base)), title, tg.link); }
  catch (e) { if (e && e.name !== "AbortError") toast("Não foi possível gerar o card agora."); }
  b.disabled = false;
});
document.addEventListener("keydown", (ev) => {
  const m = $("#share-modal"); if (!m) return;
  if (ev.key === "Escape") { ev.stopPropagation(); closeShareCard(); return; }
  if (ev.key === "Tab") { // keep the focus inside the window
    const f = [...m.querySelectorAll("button")]; if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
  }
}, true);
