// ---------------------------------------------------------------- the Agenda page in blocks (order chosen by editors)
// The page is made of blocks (the live notice, the links, the YouTube videos, the special events, the week, the
// Reacts). With the password, "Organizar página" lists them: ↑ ↓ (or drag) to change the order and "Mostrar" to hide
// one from visitors (the week always shows). The page changes as you go; nothing is saved before "Salvar".
// Saved in /api/settings (agLayout), with undo in Modificações.
const AG_BLOCKS = [
  ["status", "Aviso da live", "Ao vivo agora / Próxima live, com o sino e Assistir na Twitch"],
  ["links", "Links da live e canais oficiais", "Twitch, YouTube, redes sociais…"],
  ["videos", "Vídeos novos nos canais", "O banner do YouTube (liga e desliga em Configurar)"],
  ["specials", "Programação especial", "Os banners de eventos (MAMA, lançamentos…)"],
  ["week", "Semana", "Os dias com os horários e conteúdos (sempre aparece)"],
  ["reacts", "Conteúdos da live e Reacts do Incentive", "Os cards dos conteúdos"],
];
state.agLayout = null;   // { order, hidden } from the server
state.agArrange = null;  // the draft while organizing: { order, hidden }
const agLayoutNow = () => {
  const L = state.agArrange || state.agLayout || {}, ids = AG_BLOCKS.map((b) => b[0]);
  const order = (L.order || []).filter((x) => ids.includes(x)).concat(ids.filter((x) => !(L.order || []).includes(x)));
  return { order, hidden: (L.hidden || []).filter((x) => x !== "week") };
};
// the page: the blocks in order; hidden ones are left out for visitors, and shown faded (with a note) to editors
function agLayoutHtml(blocks) {
  const L = agLayoutNow(), arranging = !!state.agArrange;
  const out = L.order.map((id) => {
    const html = blocks[id] || ""; if (!html.trim() && !arranging) return "";
    const off = L.hidden.includes(id), name = (AG_BLOCKS.find((b) => b[0] === id) || [])[1];
    if (off && !state.canEdit) return "";
    if (!off && !arranging) return html;
    return `<div class="ag-blk${off ? " is-off" : ""}${arranging ? " is-arr" : ""}" data-blk="${id}">${arranging ? `<span class="ag-blk-tag">${esc(name)}${off ? " · escondido" : ""}</span>` : `<span class="ag-blk-tag">Escondido de quem visita · ${esc(name)}</span>`}${html || `<p class="hint ag-blk-empty">Nada para mostrar agora neste bloco.</p>`}</div>`;
  }).join("");
  const slot = $("#ag-arr-slot"); // "Organizar página" sits in the page header, above "Agenda, vídeos e links do Tohr"
  if (slot) slot.innerHTML = state.canEdit && !state.agArrange ? `<button class="btn sm ghost" type="button" data-agl="open"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg> Organizar página</button>` : "";
  return (state.canEdit && state.agArrange ? agArrangeHtml() : "") + out;
}
function agArrangeHtml() {
  const L = agLayoutNow();
  return `<section class="panel ag-arr" aria-label="Organizar a página da Agenda">
    <div class="panel-head"><h2>Organizar página</h2><span class="hint">A página abaixo já mostra como fica. Arraste ou use ↑ ↓.</span></div>
    <ol class="ag-arr-list">${L.order.map((id, i) => { const b = AG_BLOCKS.find((x) => x[0] === id), off = L.hidden.includes(id);
      return `<li class="ag-arr-row${off ? " is-off" : ""}" draggable="true" data-id="${id}">
        <span class="ag-arr-grip" aria-hidden="true">⋮⋮</span><span class="ag-arr-n">${i + 1}</span>
        <span class="ag-arr-txt"><b>${esc(b[1])}</b><small>${esc(b[2])}</small></span>
        ${id === "week" ? `<span class="hint ag-arr-always">sempre visível</span>` : `<label class="check ag-arr-show"><input type="checkbox" data-agl="show" data-id="${id}"${off ? "" : " checked"}> Mostrar</label>`}
        <button class="icon-btn" type="button" data-agl="up" data-id="${id}" aria-label="Subir ${esc(b[1])}"${i ? "" : " disabled"}>↑</button><button class="icon-btn" type="button" data-agl="down" data-id="${id}" aria-label="Descer ${esc(b[1])}"${i < L.order.length - 1 ? "" : " disabled"}>↓</button></li>`; }).join("")}</ol>
    <div class="poll-form-act"><button class="btn sm primary" type="button" data-agl="save">Salvar</button><button class="btn sm ghost" type="button" data-agl="cancel">Cancelar</button><span class="spacer"></span><button class="btn sm ghost" type="button" data-agl="reset">Voltar ao padrão</button></div>
  </section>`;
}
function agArrMove(id, to) {
  const L = state.agArrange, i = L.order.indexOf(id); if (i < 0 || to < 0 || to >= L.order.length || to === i) return;
  L.order.splice(i, 1); L.order.splice(to, 0, id); renderAgenda();
  const r = document.querySelector(`.ag-arr-row[data-id="${id}"] [data-agl="${to < i ? "up" : "down"}"]`); if (r && !r.disabled) r.focus();
}
async function agArrSave(btn) {
  btn.disabled = true;
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ agLayout: state.agArrange }) });
    state.agLayout = j.agLayout; state.agArrange = null; toast("Página da Agenda organizada.");
  } catch (e) { toast(errMsg(e)); btn.disabled = false; return; }
  renderAgenda();
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-agl]"); if (!b) return;
  const act = b.dataset.agl;
  if (act === "open") { const L = agLayoutNow(); state.agArrange = { order: [...L.order], hidden: [...L.hidden] }; renderAgenda(); window.scrollTo && window.scrollTo(0, 0); }
  else if (act === "cancel") { state.agArrange = null; renderAgenda(); }
  else if (act === "reset") { state.agArrange = { order: AG_BLOCKS.map((x) => x[0]), hidden: [] }; renderAgenda(); }
  else if (act === "save") agArrSave(b);
  else if (act === "up" || act === "down") { const i = state.agArrange.order.indexOf(b.dataset.id); agArrMove(b.dataset.id, act === "up" ? i - 1 : i + 1); }
});
document.addEventListener("change", (ev) => {
  const i = ev.target; if (!i.matches || !i.matches('[data-agl="show"]') || !state.agArrange) return;
  const H = new Set(state.agArrange.hidden); if (i.checked) H.delete(i.dataset.id); else H.add(i.dataset.id);
  state.agArrange.hidden = [...H]; renderAgenda();
});
// drag a row of the list to its new place
let agDrag = null;
document.addEventListener("dragstart", (ev) => { const r = ev.target.closest && ev.target.closest(".ag-arr-row"); if (!r) return; agDrag = r.dataset.id; r.classList.add("is-drag"); try { ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", agDrag); } catch (e) {} });
document.addEventListener("dragover", (ev) => { const r = agDrag && ev.target.closest && ev.target.closest(".ag-arr-row"); if (!r) return; ev.preventDefault(); document.querySelectorAll(".ag-arr-row.is-over").forEach((x) => x !== r && x.classList.remove("is-over")); r.classList.add("is-over"); });
document.addEventListener("drop", (ev) => { const r = agDrag && ev.target.closest && ev.target.closest(".ag-arr-row"); if (!r) return; ev.preventDefault(); const id = agDrag; agDrag = null; agArrMove(id, state.agArrange.order.indexOf(r.dataset.id)); });
document.addEventListener("dragend", () => { agDrag = null; document.querySelectorAll(".ag-arr-row.is-drag, .ag-arr-row.is-over").forEach((x) => x.classList.remove("is-drag", "is-over")); });
