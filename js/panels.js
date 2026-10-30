// ---------- collapsible boxes: every .panel with a title gets a button to minimize / expand it ----------
// Works for boxes drawn at any time (they are re-rendered often), and remembers the choice in this browser.
const PANEL_KEY = "mujin_collapsed";
let panelSet = null;
function panelCollapsed() {
  if (!panelSet) { try { panelSet = new Set(JSON.parse(lsGet(PANEL_KEY, "[]"))); } catch (e) { panelSet = new Set(); } }
  return panelSet;
}
// same box = same view + the start of its title (titles with a name in them, like "Semelhanças entre os integrantes de IVE", share one key)
function panelKey(panel, h2) {
  const view = panel.closest(".view");
  return (view ? view.id : "") + ":" + normText(h2.textContent).replace(/\d+/g, "").trim().split(/\s+/).slice(0, 4).join(" ");
}
const PANEL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
function enhancePanels(root) {
  for (const head of (root || document).querySelectorAll(".panel > .panel-head")) {
    const panel = head.parentElement;
    if (panel.dataset.pn || panel.classList.contains("ag-edit") || panel.querySelector("form")) continue; // editors stay open
    const h2 = head.querySelector("h2"); if (!h2) continue;
    const key = panelKey(panel, h2), closed = panelCollapsed().has(key);
    panel.dataset.pn = key;
    panel.classList.toggle("pn-closed", closed);
    const b = document.createElement("button");
    b.type = "button"; b.className = "icon-btn pn-toggle"; b.innerHTML = PANEL_ICON;
    b.setAttribute("aria-expanded", String(!closed));
    b.setAttribute("aria-label", (closed ? "Expandir " : "Minimizar ") + h2.textContent.trim());
    b.title = closed ? "Expandir" : "Minimizar";
    head.appendChild(b);
  }
}
function togglePanel(b) {
  const panel = b.closest(".panel"), key = panel.dataset.pn, s = panelCollapsed();
  const closed = !panel.classList.contains("pn-closed");
  panel.classList.toggle("pn-closed", closed);
  if (closed) s.add(key); else s.delete(key);
  lsSet(PANEL_KEY, JSON.stringify([...s]));
  b.setAttribute("aria-expanded", String(!closed)); b.title = closed ? "Expandir" : "Minimizar";
  b.setAttribute("aria-label", b.getAttribute("aria-label").replace(/^(Expandir|Minimizar)/, closed ? "Expandir" : "Minimizar"));
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest(".panel-head > .pn-toggle");
  if (b) { togglePanel(b); return; }
  // a click on the title of a minimized box opens it too
  const h = ev.target.closest && ev.target.closest(".panel.pn-closed > .panel-head");
  if (h && !ev.target.closest("button, a, input, select, label")) { const t = h.querySelector(".pn-toggle"); if (t) togglePanel(t); }
});
// boxes are drawn with innerHTML all the time: add the buttons right after, before the next paint
let panelQueued = false;
new MutationObserver(() => {
  if (panelQueued) return; panelQueued = true;
  queueMicrotask(() => { panelQueued = false; enhancePanels(); });
}).observe(document.body, { childList: true, subtree: true });

// ---------- episode cards: minimize the song list of one card, or all of them ("Compacto") ----------
state.eCompact = lsGet("mujin_ep_compact", "") === "1";
const epFlip = new Set(); // cards opened (in compact mode) or closed (otherwise) one by one, until the page is reloaded
const epClosed = (id) => state.eCompact !== epFlip.has(id);
function epToggleHtml(e) {
  const closed = epClosed(e.id);
  return `<button class="icon-btn pn-toggle ep-toggle" type="button" data-act="ep-toggle" data-id="${esc(e.id)}" aria-expanded="${!closed}" aria-label="${closed ? "Mostrar" : "Esconder"} as músicas do ${esc(epLabel(e))}" title="${closed ? "Mostrar músicas" : "Esconder músicas"}">${PANEL_ICON}</button>`;
}
function renderCompactToggle() { const b = $("#e-compact"); if (b) b.setAttribute("aria-pressed", String(state.eCompact)); }
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="ep-toggle"], #e-compact'); if (!b) return;
  if (b.id === "e-compact") { state.eCompact = !state.eCompact; epFlip.clear(); lsSet("mujin_ep_compact", state.eCompact ? "1" : ""); render(); return; }
  const id = b.dataset.id; if (epFlip.has(id)) epFlip.delete(id); else epFlip.add(id);
  const card = b.closest(".ep-card"), closed = epClosed(id);
  if (card) card.classList.toggle("ep-closed", closed);
  b.setAttribute("aria-expanded", String(!closed)); b.title = closed ? "Mostrar músicas" : "Esconder músicas";
  b.setAttribute("aria-label", b.getAttribute("aria-label").replace(/^(Mostrar|Esconder)/, closed ? "Mostrar" : "Esconder"));
});

