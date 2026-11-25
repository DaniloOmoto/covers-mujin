// ---------- PDF: a one-page sheet of the week, printed with the browser ("Salvar como PDF") ----------
function agPrintHtml(a) {
  const fmt = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  const sp = typeof spOn === "function"; // special events: their day stands out, with its tag
  const days = a.week.map((d, i) => `<div class="agp-day${d.off ? " off" : ""}${sp && spOn(d.date).some((e) => e.export) ? " agp-spday" : ""}">
      <div class="agp-dh"><b>${AG_DAYS[i]}</b><span>${fmt(d.date)}</span></div>${sp && spOn(d.date).some((e) => e.export) ? spDayChip(d.date, "agp-chip") : ""}
      <div class="agp-time">${esc(durLabel(d))}</div>
      ${d.off ? "" : `<ul>${d.items.map((x) => { const it = agItem(x); return `<li class="k-${it.cls}">${it.label ? `<small>${esc(it.label)}</small>` : ""}<span>${esc(it.name)}${it.ep ? ` <em>Ep. ${esc(it.ep)}</em>` : ""}</span></li>`; }).join("")}</ul>`}
    </div>`).join("");
  const watching = a.contents.filter((c) => c.status === "watching");
  const links = a.links.map((l) => `<span><b>${esc(l.label)}</b> ${esc(l.url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""))}</span>`).join("");
  return `<div class="agp-head"><div><h1>Calendário de lives da semana</h1><p>${fmt(a.week[0].date)} a ${fmt(a.week[6].date)} · horários de Brasília</p></div><img src="/assets/img/tohr.jpg" alt="" width="44" height="44"></div>
    ${typeof spPrintHtml === "function" ? spPrintHtml(a) : ""}
    <div class="agp-week">${days}</div>
    ${watching.length ? `<div class="agp-sec"><h2>Conteúdos da live e Reacts em andamento</h2><div class="agp-watch">${watching.map((c) => `<span><small>${esc(c.type)}</small> ${esc(c.name)}${c.progress && c.progress !== "-" ? ` <em>${esc(c.progress)}</em>` : ""}</span>`).join("")}</div></div>` : ""}
    ${links ? `<div class="agp-sec"><h2>Links da live e canais oficiais</h2><div class="agp-links">${links}</div></div>` : ""}`;
}
function agPrint(a) {
  let box = document.getElementById("ag-print");
  if (!box) { box = document.createElement("div"); box.id = "ag-print"; box.className = "agp-sheet"; document.body.appendChild(box); }
  box.innerHTML = agPrintHtml(a);
  const title = document.title, fmt = (iso) => iso.slice(8, 10) + "-" + iso.slice(5, 7);
  document.title = `Lives do Tohr ${fmt(a.week[0].date)} a ${fmt(a.week[6].date)}`; // suggested file name
  document.body.classList.add("ag-printing");
  const done = () => { document.body.classList.remove("ag-printing"); document.title = title; window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  const img = box.querySelector("img");
  let went = false;
  const go = () => { if (went) return; went = true; try { window.print(); } catch (e) { toast("Não foi possível abrir a impressão."); } setTimeout(() => { if (!window.matchMedia || !matchMedia("print").matches) done(); }, 1500); };
  if (img && !img.complete) { img.onload = img.onerror = () => setTimeout(go, 30); setTimeout(go, 800); } else setTimeout(go, 30);
}
// ---------- share the day or the week on X / Telegram ----------
const AG_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
function agLine(x) { const it = agItem(x); return (it.label && it.label !== "Publi" ? it.label + ": " : "") + it.name + (it.ep ? ` (ep. ${it.ep})` : ""); }
const AG_TW = "twitch.tv/tohr", AG_TW_URL = "https://www.twitch.tv/tohr";
// the day: "LIVE ON 🔴", the contents, the Twitch link
function agShareText(a, i, net) {
  const d = a.week[i], items = d.items.map(agLine), head = "LIVE ON 🔴";
  const body = (n) => [head, "", ...items.slice(0, n).map((s) => "• " + s), ...(n < items.length ? [`+ ${items.length - n} ${items.length - n === 1 ? "conteúdo" : "conteúdos"}`] : [])].join("\n");
  let n = items.length;
  if (net === "x") while (n > 0 && body(n).length + 2 + AG_TW.length > 280) n--; // X: 280 characters
  return net === "tg" ? body(n) : body(n) + "\n\n" + AG_TW; // Telegram puts the link itself
}
const agWeekCaption = (a) => { const f = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7); return `📅 Lives do Tohr da semana (${f(a.week[0].date)} a ${f(a.week[6].date)})`; };
let agShareFor = null;
function agShareMenu(btn, i, img) {
  let pop = document.getElementById("ag-share-pop");
  if (pop && !pop.hidden && agShareFor && agShareFor.btn === btn) { agShareClose(); return; }
  if (!pop) { pop = document.createElement("div"); pop.id = "ag-share-pop"; pop.className = "ag-share-pop"; pop.setAttribute("role", "menu"); document.body.appendChild(pop); }
  agShareFor = { btn, i, img };
  const a = agData(), what = i === null ? "a semana (imagem)" : AG_DAYS[i].toLowerCase();
  const icCopy = `<span class="ag-sh-ic sh-copy" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></span>`;
  const extra = i === null
    ? `<button type="button" role="menuitem" data-ag="share-to" data-v="copyimg">${icCopy}Copiar imagem</button>
       <button type="button" role="menuitem" data-ag="share-to" data-v="download"><span class="ag-sh-ic sh-copy" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></span>Baixar imagem</button>
       ${agCanShareFile(img && img.file) ? `<button type="button" role="menuitem" data-ag="share-to" data-v="native"><span class="ag-sh-ic sh-copy" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg></span>Mais opções…</button>` : ""}`
    : `<button type="button" role="menuitem" data-ag="share-to" data-v="copy">${icCopy}Copiar texto</button>`;
  pop.innerHTML = `<p>Compartilhar ${esc(what)}</p>
    <button type="button" role="menuitem" data-ag="share-to" data-v="x"><span class="ag-sh-ic sh-x" aria-hidden="true">𝕏</span>Postar no X</button>
    <button type="button" role="menuitem" data-ag="share-to" data-v="tg"><span class="ag-sh-ic sh-tg" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21.5 4.3 2.9 11.5c-1 .4-1 1.6.1 1.9l4.7 1.5 1.8 5.6c.3.8 1.3 1 1.9.4l2.6-2.5 4.9 3.6c.7.5 1.7.1 1.9-.8l3.2-15.4c.2-1.1-.9-2-1.9-1.5zM9.6 14.6l-.4 3.6-1.3-4.1 9.6-6.1z"/></svg></span>Enviar no Telegram</button>
    ${extra}${i === null ? `<small class="ag-sh-note">No X e no Telegram a imagem vai copiada: é só colar (Ctrl+V) no post.</small>` : ""}`;
  pop.hidden = false;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.top = Math.round(r.bottom + window.scrollY + 6) + "px";
  pop.style.left = Math.round(Math.max(8 + window.scrollX, Math.min(r.right + window.scrollX - w, window.scrollX + document.documentElement.clientWidth - w - 8))) + "px";
  btn.setAttribute("aria-expanded", "true");
  const first = pop.querySelector("button"); if (first) first.focus();
}
function agShareClose() {
  const pop = document.getElementById("ag-share-pop"); if (pop) pop.hidden = true;
  if (agShareFor && agShareFor.btn) { agShareFor.btn.setAttribute("aria-expanded", "false"); }
  agShareFor = null;
}
async function agShareTo(net) {
  if (!agShareFor) return;
  const a = agData(), { i, img, btn } = agShareFor; agShareClose();
  const openX = (text) => openShareWindow("https://x.com/intent/tweet?" + new URLSearchParams({ text }));
  const openTg = (text) => openShareWindow("https://t.me/share/url?" + new URLSearchParams({ url: AG_TW_URL, text }));
  if (i !== null) { // a day: text only
    if (net === "x") openX(agShareText(a, i, "x"));
    else if (net === "tg") openTg(agShareText(a, i, "tg"));
    else { try { await navigator.clipboard.writeText(agShareText(a, i, "copy")); toast("Texto copiado."); } catch (e) { toast("Não consegui copiar. Selecione e copie manualmente."); } }
  } else if (img) { // the week: the image
    const cap = agWeekCaption(a);
    if (net === "native") { try { await navigator.share({ files: [img.file], text: cap + "\n\n" + AG_TW }); } catch (e) {} }
    else if (net === "download") { agDownload(img); toast("Imagem salva."); }
    else if (net === "copyimg") toast((await copyImage(img.blob)) ? "Imagem copiada. Cole onde quiser (Ctrl+V)." : "Este navegador não deixa copiar imagens. Use Baixar imagem.");
    else await agPostImage(net, img);
  }
  if (btn && btn.focus && !shareBlocked()) btn.focus();
}
// X / Telegram with the week image, or the Reacts history (see postWithImage)
function agPostImage(net, img, kind) {
  // kind: "hist", nothing (the week) or { caption, url } (other pages that borrow this window, e.g. the polls)
  const cap = kind && kind.caption ? kind.caption : kind === "hist" ? agHistCaption() : agWeekCaption(agData());
  return postWithImage(net, img.blob, img.name, { xText: cap + "\n\n" + ((kind && kind.url) || AG_TW), tgText: cap, tgUrl: (kind && kind.url) || AG_TW_URL });
}
async function agShareWeek(btn) {
  if (btn.disabled) return;
  btn.disabled = true; toast("Gerando a imagem…");
  try {
    const img = await agMakeImage(agData()), a = agData();
    // phone: straight to the share sheet with the image; computer: menu (X, Telegram, copy, download)
    if (isTouch() && agCanShareFile(img.file)) {
      try { await navigator.share({ files: [img.file], text: agWeekCaption(a) + "\n\n" + AG_TW }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    agShareMenu(btn, null, img);
    const t0 = $("#toast"); if (t0) t0.hidden = true;
  } catch (e) { console.warn("agenda share", e); toast("Não foi possível gerar a imagem agora. Tente de novo."); }
  finally { btn.disabled = false; }
}
document.addEventListener("click", (ev) => {
  const pop = document.getElementById("ag-share-pop"); if (!pop || pop.hidden) return;
  if (ev.target.closest && (ev.target.closest("#ag-share-pop") || ev.target.closest('[data-ag="share"]'))) return;
  agShareClose();
}, true);
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && agShareFor) { const b = agShareFor.btn; agShareClose(); if (b) b.focus(); } });
window.addEventListener("resize", () => { if (agShareFor) agShareClose(); });

// ---------- image: the same sheet drawn into a PNG (html2canvas, loaded only when asked) ----------
let agH2c = null;
function agLoadH2c() {
  if (window.html2canvas) return Promise.resolve(window.html2canvas);
  if (!agH2c) agH2c = new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
    s.onload = () => (window.html2canvas ? ok(window.html2canvas) : fail(new Error("html2canvas"))); s.onerror = () => { agH2c = null; fail(new Error("html2canvas")); };
    document.head.appendChild(s);
  });
  return agH2c;
}
function agMakeImage(a) {
  const fmt = (iso) => iso.slice(8, 10) + "-" + iso.slice(5, 7);
  return agShot("agp-sheet agp-shot", agPrintHtml(a) + `<p class="agp-foot">central-do-tohr.vercel.app/#agenda</p>`, `Lives do Tohr ${fmt(a.week[0].date)} a ${fmt(a.week[6].date)}.png`, "#ffffff");
}
// draws some html, placed off screen, into a PNG (html2canvas)
const agImgLoad = (im) => new Promise((r) => { if (im.complete && im.naturalWidth) return r(true); im.onload = () => r(true); im.onerror = () => r(false); setTimeout(() => r(!!im.naturalWidth), 6000); });
async function agShotImg(im) {
  const u = im.currentSrc || im.src || "";
  if (!/^https?:/i.test(u) || u.startsWith(location.origin)) return;
  const t = new Image(); t.crossOrigin = "anonymous"; t.src = u;
  if (await agImgLoad(t)) { if (im.crossOrigin !== "anonymous") { im.crossOrigin = "anonymous"; im.src = u; await agImgLoad(im); } return; }
  im.removeAttribute("crossorigin"); im.src = "/api/artwork?img=" + encodeURIComponent(u);
  if (!(await agImgLoad(im))) im.remove(); // not even through the site: the initials under it stay
}
async function agShot(cls, html, name, bg) {
  let box;
  try {
    const h2c = await agLoadH2c();
    box = document.createElement("div"); box.className = cls;
    box.innerHTML = html;
    document.body.appendChild(box);
    await Promise.all([...box.querySelectorAll("img")].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 1500); }))));
    // photos from other sites: the browser only lets the canvas draw them when that site allows it; the others come
    // through this site (/api/artwork?img=)
    await Promise.all([...box.querySelectorAll("img")].map(agShotImg));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const w = box.offsetWidth, h = box.offsetHeight;
    // the copy sits off screen; in html2canvas' own clone, bring it back to the corner so it is drawn
    const first = "." + cls.split(" ").pop();
    const canvas = await h2c(box, { scale: 2, backgroundColor: bg, useCORS: true, logging: false, width: w, height: h, windowWidth: Math.max(1200, w), x: 0, y: 0, scrollX: 0, scrollY: 0,
      onclone: (doc) => { const c = doc.querySelector(first); if (c) { c.style.left = "0px"; c.style.top = "0px"; c.style.position = "absolute"; } } });
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("toBlob");
    return { blob, name, file: typeof File === "function" ? new File([blob], name, { type: "image/png" }) : null };
  } finally { if (box) box.remove(); }
}
const agCanShareFile = (file) => !!(file && navigator.canShare && navigator.share && (() => { try { return navigator.canShare({ files: [file] }); } catch (e) { return false; } })());
const agDownload = (img) => downloadBlob(img.blob, img.name);
// ---------- "Exportar imagem" on a computer: a small window with the image, already copied, and where to post it ----------
let agImgCur = null, agImgBack = null;
function agImgOpen(a, opener, kind) {
  agImgClose();
  agImgBack = opener || null;
  // kind: "hist", nothing (the week), or { make, title, alt, caption, url } for an image made elsewhere
  const custom = !!(kind && typeof kind === "object"), hist = kind === "hist", making = agAfterPaint(() => (custom ? kind.make() : hist ? agMakeHistImage(a) : agMakeImage(a)));
  // copy in this same click (see copyImage); if the browser refuses, the "Copiar imagem" button is there
  const copying = copyImage(making.then((img) => img.blob));
  const m = document.createElement("div");
  m.id = "ag-img-modal"; m.className = "sc-back";
  m.innerHTML = `<div class="sc-box ag-img-box" role="dialog" aria-modal="true" aria-labelledby="ag-img-title">
    <div class="a-card-head"><h2 id="ag-img-title">${esc(custom ? kind.title : hist ? "Histórico dos Reacts" : "Imagem da semana")}</h2><button class="icon-btn a-card-x" type="button" data-agi="close" aria-label="Fechar" title="Fechar (Esc)">×</button></div>
    <div class="a-card-img ag-img-prev busy"><p class="hint a-card-msg" data-agi-msg><span class="ag-spin" aria-hidden="true"></span>Gerando a imagem…</p></div>
    <p class="copy-status" data-agi-status role="status"></p>
    <div class="a-card-acts">
      <button class="btn sm primary" type="button" data-agi="x" disabled><span aria-hidden="true">𝕏</span> Postar no X</button>
      <button class="btn sm" type="button" data-agi="tg" disabled>Enviar no Telegram</button>
      <button class="btn sm" type="button" data-agi="copy" disabled>Copiar imagem</button>
      <button class="btn sm ghost" type="button" data-agi="download" disabled>Baixar imagem</button>
    </div>
  </div>`;
  document.body.appendChild(m);
  document.documentElement.classList.add("sc-open");
  m.querySelector('[data-agi="close"]').focus();
  const mine = { kind }; agImgCur = mine;
  making.then((img) => {
    if (agImgCur !== mine) return;
    mine.img = img;
    const url = URL.createObjectURL(img.blob); mine.url = url;
    m.querySelector(".ag-img-prev").classList.remove("busy");
    m.querySelector(".ag-img-prev").innerHTML = `<img src="${url}" alt="${esc(custom ? kind.alt : hist ? "Histórico dos conteúdos da live e Reacts" : "Calendário de lives da semana")}">`;
    for (const b of m.querySelectorAll("[data-agi]")) b.disabled = false;
    copying.then((ok) => { if (agImgCur === mine) agImgStatus(ok); });
  }, (e) => {
    console.warn("agenda image", e);
    if (agImgCur !== mine) return;
    m.querySelector("[data-agi-msg]").textContent = "Não foi possível gerar a imagem agora. Feche e tente de novo.";
  });
}
// the same window, a new image (another background, say): the current one stays, dimmed, with "Gerando a imagem…"
// on top, and the buttons wait, so a click always shows that something is happening. Resolves when it is done.
function agImgRedo(kind) {
  const m = document.getElementById("ag-img-modal"); if (!m || !agImgCur) { agImgOpen(null, agImgBack, kind); return Promise.resolve(); }
  const prev = m.querySelector(".ag-img-prev"), old = agImgCur;
  prev.classList.add("busy");
  let ov = prev.querySelector(".ag-img-wait");
  if (!ov) { ov = document.createElement("p"); ov.className = "ag-img-wait"; ov.setAttribute("role", "status"); prev.appendChild(ov); }
  ov.innerHTML = '<span class="ag-img-pill"><span class="ag-spin" aria-hidden="true"></span>Gerando a imagem…</span>';
  for (const b of m.querySelectorAll("[data-agi]")) if (b.dataset.agi !== "close") b.disabled = true;
  const st = m.querySelector("[data-agi-status]"); if (st) { st.classList.remove("ok"); st.textContent = ""; }
  const making = agAfterPaint(() => kind.make()), copying = copyImage(making.then((img) => img.blob));
  const mine = { kind }; agImgCur = mine;
  return making.then((img) => {
    if (agImgCur !== mine) return;
    if (old && old.url) URL.revokeObjectURL(old.url);
    mine.img = img; const url = URL.createObjectURL(img.blob); mine.url = url;
    prev.classList.remove("busy");
    prev.innerHTML = `<img src="${url}" alt="${esc(kind.alt || "")}">`;
    for (const b of m.querySelectorAll("[data-agi]")) b.disabled = false;
    copying.then((ok) => { if (agImgCur === mine) agImgStatus(ok); });
  }, (e) => {
    console.warn("image", e);
    if (agImgCur !== mine) return;
    prev.classList.remove("busy"); ov.textContent = "Não foi possível gerar a imagem agora. Tente de novo.";
    agImgCur = old; for (const b of m.querySelectorAll("[data-agi]")) b.disabled = false;
  });
}
// drawing the image (html2canvas) keeps the browser busy until it ends: start it only after the "Gerando a imagem…"
// state has been painted, or nobody would see it. The promise exists at once, so the copy can still start in the click.
const agAfterPaint = (fn) => new Promise((ok, fail) => requestAnimationFrame(() => setTimeout(() => { try { Promise.resolve(fn()).then(ok, fail); } catch (e) { fail(e); } }, 30)));
const agImgStatus = (copied) => copyStatus(document.querySelector("#ag-img-modal [data-agi-status]"), copied);
function agImgClose() {
  const m = document.getElementById("ag-img-modal");
  if (agImgCur && agImgCur.url) URL.revokeObjectURL(agImgCur.url);
  agImgCur = null;
  if (!m) return;
  m.remove(); document.documentElement.classList.remove("sc-open");
  if (agImgBack && document.body.contains(agImgBack)) agImgBack.focus();
  agImgBack = null;
}
document.addEventListener("click", async (ev) => {
  const m = document.getElementById("ag-img-modal"); if (!m) return;
  if (ev.target === m) { agImgClose(); return; } // click outside the box
  const b = ev.target.closest && ev.target.closest("#ag-img-modal [data-agi]"); if (!b) return;
  const act = b.dataset.agi, img = agImgCur && agImgCur.img;
  if (act === "close") { agImgClose(); return; }
  if (!img) return;
  if (act === "x" || act === "tg") agImgStatus(await agPostImage(act, img, agImgCur.kind));
  else if (act === "copy") { const ok = await copyImage(img.blob); agImgStatus(ok); toast(ok ? "Imagem copiada. Cole onde quiser (Ctrl+V)." : "Este navegador não deixa copiar imagens. Use Baixar imagem."); }
  else if (act === "download") { agDownload(img); toast("Imagem salva."); }
});
document.addEventListener("keydown", (ev) => {
  const m = document.getElementById("ag-img-modal"); if (!m) return;
  if (ev.key === "Escape") { ev.stopPropagation(); agImgClose(); return; }
  if (ev.key === "Tab") { // keep the focus inside the window
    const f = [...m.querySelectorAll("button:not(:disabled)")]; if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
  }
}, true);
async function agImage(a, kind) {
  toast("Gerando a imagem…");
  try {
    const img = kind === "hist" ? await agMakeHistImage(a) : await agMakeImage(a);
    // on the phone, open the share sheet (WhatsApp, Instagram, Salvar imagem); elsewhere, download
    if (isTouch() && agCanShareFile(img.file)) {
      try { await navigator.share({ files: [img.file], title: img.name.replace(/\.png$/, "") }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    agDownload(img); toast("Imagem salva.");
  } catch (e) {
    console.warn("agenda image", e);
    toast("Não foi possível gerar a imagem agora. Tente de novo.");
  }
}
