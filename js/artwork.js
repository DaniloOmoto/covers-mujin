// ---------- artwork (iTunes, via /api/artwork) ----------
const art = new Map(); // key -> { url, state: "ok" | "none" | "loading" | "wait", preview, t, local }
const artKey = (a) => a.type + "|" + artistKey(a.name) + (a.type === "song" ? "|" + artistKey(a.artist) : "");
// Images already found are kept in this browser, so they show at once on the next visit.
// They are still confirmed with the server (one request for many) in case one was changed with "Trocar imagem".
const ART_LS = "mujin_art_v1", ART_DAY = 86400000, ART_MAX = 2500;
(function loadArtCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(ART_LS) || "{}"), now = Date.now();
    for (const [k, v] of Object.entries(raw || {})) {
      if (!v || now - (v.t || 0) > (v.u ? 45 : 3) * ART_DAY) continue;
      art.set(k, { state: v.u ? "ok" : "none", url: v.u || null, preview: v.p || null, t: v.t, local: true });
    }
  } catch (e) { /* storage blocked or corrupted: start empty */ }
})();
let artSaveTimer = 0;
function saveArtCache() {
  try {
    const done = [...art.entries()].filter(([, v]) => v.state === "ok" || v.state === "none")
      .sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, ART_MAX);
    const out = {};
    for (const [k, v] of done) out[k] = v.url ? (v.preview ? { u: v.url, p: v.preview, t: v.t } : { u: v.url, t: v.t }) : { t: v.t };
    localStorage.setItem(ART_LS, JSON.stringify(out));
  } catch (e) { /* full or blocked: images are fetched again next time */ }
}
// Store a resolved image; repaint only when something changed.
function rememberArt(k, v) {
  const old = art.get(k);
  const cur = { state: v.url ? "ok" : "none", url: v.url || null, preview: v.preview || null, t: Date.now() };
  art.set(k, cur);
  clearTimeout(artSaveTimer); artSaveTimer = setTimeout(saveArtCache, 600);
  if (!old || old.url !== cur.url || (old.preview || null) !== cur.preview || old.state === "wait" || old.state === "loading") paintArt(k);
}
const artQuery = (a) => "type=" + a.type + "&name=" + encodeURIComponent(a.name) + (a.type === "song" ? "&artist=" + encodeURIComponent(a.artist) : "");
function initials(s) { const w = String(s || "?").replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean); return ((w[0] || "?")[0] + (w[1] ? w[1][0] : "")).toUpperCase(); }
function hue(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 360; return h; }
const ICON_PLAY = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`;
const ICON_PAUSE = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>`;
function playBtnHtml(k, label) {
  const on = state.playing === k;
  return `<button type="button" class="play${on ? " on" : ""}" data-play="${esc(k)}" aria-label="${on ? "Pausar" : "Ouvir"} prévia de ${esc(label)}" title="${on ? "Pausar" : "Ouvir"} prévia">${on ? ICON_PAUSE : ICON_PLAY}</button>`;
}
function avatarHtml(a) {
  if (!a) return "";
  const k = artKey(a), cur = art.get(k);
  const img = cur && cur.url ? `<img src="${esc(cur.url)}" alt="" loading="lazy">` : "";
  const known = cur && (cur.state === "ok" || cur.state === "none");
  const play = a.type === "song" && !(known && !cur.preview) ? playBtnHtml(k, a.label) : "";
  return `<span class="av${a.type === "song" ? " sq" : ""}${a.type === "guest" ? " guest" : ""}" data-art="${esc(k)}" data-type="${a.type}" data-name="${esc(a.name)}" data-artist="${esc(a.artist || "")}" data-label="${esc(a.label)}" style="--h:${hue(a.label)}"><b aria-hidden="true">${esc(initials(a.label))}</b>${img}${play}</span>`;
}
let artQueue = [], artActive = 0, artPausedUntil = 0;
const artSeen = new Set();         // keys already asked to the server during this visit
let artBatch = new Map(), artBatchTimer = 0;
// Only look images up for avatars that are on screen (or about to be).
const artObserver = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { artObserver.unobserve(en.target); queueArt(en.target); }
}, { rootMargin: "300px" }) : null;
function queueArt(el) {
  const k = el.dataset.art; if (artSeen.has(k)) return;
  artSeen.add(k);
  if (!art.has(k)) art.set(k, { state: "wait" });
  artBatch.set(k, { k, type: el.dataset.type, name: el.dataset.name, artist: el.dataset.artist });
  clearTimeout(artBatchTimer); artBatchTimer = setTimeout(flushArtBatch, 40);
}
// First ask the server for everything it already saved, in one request per 100 avatars.
// Only what it doesn't have yet goes to the slow one-by-one search (Deezer / iTunes).
async function flushArtBatch() {
  const jobs = [...artBatch.values()]; artBatch = new Map();
  for (let i = 0; i < jobs.length; i += 100) {
    const part = jobs.slice(i, i + 100);
    let results = null;
    try {
      const r = await fetch("/api/artwork", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: part.map(({ type, name, artist }) => ({ type, name, artist })) }) });
      if (r.ok) results = (await r.json()).results;
    } catch (e) { /* offline or older server: fall back to one by one */ }
    part.forEach((job, n) => {
      const hit = results && results[n];
      if (hit) return rememberArt(job.k, hit);
      const cur = art.get(job.k);
      if (cur && cur.local) return; // keep what this browser already had
      artQueue.push(job);
    });
  }
  pumpArt();
}
function hydrateArt() {
  for (const el of document.querySelectorAll(".av[data-art]")) {
    if (artSeen.has(el.dataset.art)) continue;
    if (artObserver) artObserver.observe(el); else queueArt(el);
  }
}
function pumpArt() {
  while (artActive < 2 && artQueue.length && Date.now() >= artPausedUntil) {
    const job = artQueue.shift(); artActive++;
    art.set(job.k, { state: "loading" });
    fetch("/api/artwork?" + artQuery(job)).then(async (r) => {
      if (r.status === 503) { artPausedUntil = Date.now() + 20000; artQueue.push(job); art.set(job.k, { state: "wait" }); return; }
      if (!r.ok) { art.set(job.k, { state: "none" }); paintArt(job.k); return; } // server error: try again next visit
      rememberArt(job.k, await r.json());
    }).catch(() => art.set(job.k, { state: "none" })).finally(() => { artActive--; setTimeout(pumpArt, artPausedUntil > Date.now() ? artPausedUntil - Date.now() + 50 : 0); });
  }
}
function paintArt(k) {
  const cur = art.get(k);
  for (const el of document.querySelectorAll(`.av[data-art="${CSS.escape(k)}"]`)) {
    const old = el.querySelector("img"); if (old) old.remove();
    if (cur && cur.url) { const img = document.createElement("img"); img.src = cur.url; img.alt = ""; img.loading = "lazy"; img.onerror = () => img.remove(); el.insertBefore(img, el.querySelector(".play")); }
    const btn = el.querySelector(".play");
    if (btn && cur && cur.state !== "wait" && cur.state !== "loading" && !cur.preview && state.playing !== k) btn.remove();
  }
}

// ---------- song previews (com Auto-play contínuo na mesma seção) ----------
const audio = new Audio();
audio.preload = "none";
let lastPlayBtn = null;
let playToken = 0;
function playNextPreview() {
  if (!lastPlayBtn || !document.body.contains(lastPlayBtn)) { setPlaying(null); return; }
  const scope = lastPlayBtn.closest("tbody, .ep-covers, .a-songs, .cx-songs") || document;
  const buttons = [...scope.querySelectorAll(".play[data-play]")];
  const idx = buttons.indexOf(lastPlayBtn);
  const nextBtn = idx >= 0 && idx + 1 < buttons.length ? buttons[idx + 1] : null;
  if (nextBtn) {
    if (nextBtn.scrollIntoView) nextBtn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    togglePlay(nextBtn);
  } else setPlaying(null);
}
audio.addEventListener("ended", playNextPreview);
audio.addEventListener("error", () => { if (state.playing) { toast("Não foi possível tocar a prévia."); setPlaying(null); } });
function setPlaying(k) {
  state.playing = k;
  if (!k) lastPlayBtn = null;
  for (const b of document.querySelectorAll(".play")) {
    const on = b.dataset.play === k, label = b.closest(".av") ? b.closest(".av").dataset.label : "";
    b.classList.toggle("on", on); b.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
    b.setAttribute("aria-label", `${on ? "Pausar" : "Ouvir"} prévia de ${label}`); b.title = `${on ? "Pausar" : "Ouvir"} prévia`;
  }
}
async function togglePlay(btn) {
  const k = btn.dataset.play;
  if (state.playing === k) { audio.pause(); setPlaying(null); return; }
  lastPlayBtn = btn;
  const token = ++playToken;
  let cur = art.get(k);
  if (!cur || cur.state === "wait" || cur.state === "loading") {
    const d = btn.closest(".av").dataset;
    btn.classList.add("busy");
    try {
      const r = await fetch("/api/artwork?" + artQuery({ type: d.type, name: d.name, artist: d.artist }));
      const j = r.ok ? await r.json() : {};
      if (r.ok) { rememberArt(k, j); artSeen.add(k); cur = art.get(k); } else cur = null;
    } catch (e) { cur = null; }
    btn.classList.remove("busy");
  }
  if (token !== playToken) return;
  if (!cur || !cur.preview) { toast("Não encontrei prévia desta música."); return; }
  audio.pause(); audio.src = cur.preview;
  try { await audio.play(); if (token !== playToken) return; setPlaying(k); } catch (e) { if (token === playToken) toast("Não foi possível tocar a prévia."); }
}

function pickerHtml(a) {
  const k = artKey(a); const p = state.picker && state.picker.k === k ? state.picker : null;
  if (!state.canEdit) return "";
  if (!p) return `<div class="pick"><button class="btn sm ghost" type="button" data-act="pick" data-type="${a.type}" data-name="${esc(a.name)}" data-artist="${esc(a.artist || "")}">Trocar imagem</button></div>`;
  if (p.loading) return `<div class="pick"><span class="hint">Buscando imagens…</span></div>`;
  if (p.error) return `<div class="pick"><span class="err">${esc(p.error)}</span> <button class="btn sm ghost" type="button" data-act="pick-close">Fechar</button></div>`;
  return `<div class="pick"><p class="hint" style="margin:0 0 8px">Escolha a imagem${p.options.length ? "" : " (nenhuma encontrada)"}:</p><div class="pick-grid">
    ${p.options.map((o, i) => `<button type="button" class="pick-opt${o.url === p.url ? " on" : ""}" data-act="pick-choose" data-i="${i}" title="${esc(o.label)}"><img src="${esc(o.url)}" alt="${esc(o.label)}" loading="lazy"></button>`).join("")}
    <button type="button" class="pick-opt none${p.url === null ? " on" : ""}" data-act="pick-choose" data-i="-1">Sem imagem</button></div>
    <div style="margin-top:8px"><button class="btn sm ghost" type="button" data-act="pick-close">Fechar</button></div></div>`;
}
async function openPicker(a) {
  const k = artKey(a);
  state.picker = { k, a, loading: true }; render();
  try {
    const r = await fetch("/api/artwork?" + artQuery(a) + "&all=1");
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "erro");
    if (!state.picker || state.picker.k !== k) return;
    state.picker = { k, a, options: j.options || [], url: j.url };
  } catch (e) {
    if (!state.picker || state.picker.k !== k) return;
    state.picker = { k, a, error: e.message === "erro" ? "Não foi possível buscar imagens agora." : e.message };
  }
  render();
}
async function choosePic(i) {
  const p = state.picker; if (!p || !p.options) return;
  const url = i < 0 ? null : p.options[i].url;
  const preview = i < 0 ? (art.get(p.k) || {}).preview || null : p.options[i].preview || null;
  try {
    const res = await api("/api/artwork", { method: "POST", body: JSON.stringify({ type: p.a.type, name: p.a.name, artist: p.a.artist || "", url, preview }) });
    rememberArt(p.k, { url, preview: res.preview || null }); artSeen.add(p.k);
    state.picker = null; render(); paintArt(p.k); toast("Imagem atualizada.");
  } catch (e) { toast(errMsg(e)); }
}
