// ---------------------------------------------------------------- "Modificações" (Planilha, with the password)
// Everything saved on the site, newest first, with the time (Brasília) and who did it: the name typed below is
// kept in this browser and sent with each save (header x-editor, see api() in core.js). Written by api/_log.js.
const LOG_AREAS = [["", "Tudo"], ["episodios", "Episódios"], ["artistas", "Artistas"], ["agenda", "Agenda e Reacts"], ["grupos", "Grupos"], ["enquetes", "Enquetes"], ["backups", "Backups"]];
const LOG_PAGE = 80;
state.log = null; // { entries, more, area, loading, error, q }
const editorName = () => lsGet("mujin_editor", "");
async function loadLog(more) {
  const cur = state.log || { entries: [], area: "", q: "" };
  state.log = { ...cur, loading: true, error: "" }; renderLog();
  try {
    const start = more ? cur.entries.length : 0;
    const j = await api(`/api/log?start=${start}&limit=${LOG_PAGE}${cur.area ? "&area=" + cur.area : ""}`);
    state.log = { ...cur, entries: (more ? cur.entries : []).concat(j.entries || []), more: !!j.more, loading: false };
  } catch (e) {
    state.log = { ...cur, loading: false, error: e.status === 401 ? "Entre com a senha para ver as modificações." : e.message };
  }
  renderLog();
}
const logTime = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const logDay = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
function logDayLabel(day) {
  const today = logDay(new Date().toISOString()), y = new Date(Date.parse(today + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  if (day === today) return "Hoje";
  if (day === y) return "Ontem";
  const d = new Date(Date.parse(day + "T12:00:00Z"));
  return ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][d.getUTCDay()] + ", " + fmtDate(day);
}
function renderLog() {
  const el = $("#log-panel"); if (!el) return;
  const L = state.log || { entries: [], area: "", q: "" };
  const q = normText(L.q || "");
  const list = (L.entries || []).filter((e) => !q || normText([e.title, e.who, ...(e.details || [])].join(" ")).includes(q));
  let html = "", day = "";
  for (const e of list) {
    const d = logDay(e.at);
    if (d !== day) { if (day) html += "</ol>"; day = d; html += `<h3 class="log-day">${esc(logDayLabel(d))}</h3><ol class="log-list">`; }
    const det = e.details || [], shown = det.slice(0, 4);
    html += `<li class="log-item a-${esc(e.area)}"><time datetime="${esc(e.at)}" title="${esc(new Date(e.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}">${esc(logTime(e.at))}</time>
      <div><p><span class="log-area">${esc((LOG_AREAS.find((a) => a[0] === e.area) || [, e.area])[1])}</span><b>${esc(e.title)}</b> <span class="log-action">${esc(e.action)}</span>${e.who ? ` <span class="log-who">por ${esc(e.who)}</span>` : ""}${e.canUndo ? (L.undoArm === e.id
        ? ` <span class="log-undo-ask"><button class="btn sm danger-solid" type="button" data-log="undo" data-id="${esc(e.id)}"${L.undoing ? " disabled" : ""}>${L.undoing ? "Desfazendo…" : "Confirmar: desfazer"}</button><button class="btn sm ghost" type="button" data-log="undo-no">Cancelar</button></span>`
        : ` <button class="log-undo" type="button" data-log="undo" data-id="${esc(e.id)}" title="Voltar como estava antes desta modificação">↶ Desfazer</button>`) : ""}</p>
      ${shown.length ? `<ul>${shown.map((x) => `<li class="${/^\+ /.test(x) ? "add" : /^− /.test(x) ? "rem" : ""}">${esc(x)}</li>`).join("")}</ul>${det.length > shown.length ? `<details><summary>mais ${det.length - shown.length}</summary><ul>${det.slice(4).map((x) => `<li class="${/^\+ /.test(x) ? "add" : /^− /.test(x) ? "rem" : ""}">${esc(x)}</li>`).join("")}</ul></details>` : ""}` : ""}</div></li>`;
  }
  if (day) html += "</ol>";
  const sc = el.querySelector(".log-scroll"), top = sc ? sc.scrollTop : 0; // keep the place when more are loaded
  el.innerHTML = `<div class="panel-head"><h2>Modificações</h2><button class="btn sm ghost" type="button" data-log="reload"${L.loading ? " disabled" : ""}>Atualizar</button></div>
    <p class="hint">Tudo o que foi salvo no site, do mais novo para o mais antigo, com o horário de Brasília. Ficam as 1.000 modificações mais recentes. Durante 30 dias dá para <b>desfazer</b> uma modificação, desde que aquilo não tenha sido alterado de novo depois (nesse caso, desfaça antes as mais recentes).</p>
    <div class="log-tools">
      <label class="field log-name"><span>Seu nome <small>(aparece nas suas modificações, só neste navegador)</small></span><input type="text" id="log-editor" maxlength="40" value="${esc(editorName())}" placeholder="Ex.: Danilo"></label>
      <div class="chips" role="group" aria-label="Área">${LOG_AREAS.map(([v, l]) => `<button class="u-chip${(L.area || "") === v ? " on" : ""}" type="button" data-log="area" data-v="${v}">${l}</button>`).join("")}</div>
      <input type="search" id="log-q" placeholder="Buscar nas modificações" aria-label="Buscar nas modificações" value="${esc(L.q || "")}">
    </div>
    ${L.error ? `<p class="err">${esc(L.error)}</p>` : ""}
    <div class="log-scroll" tabindex="0" aria-label="Lista de modificações">${html || (L.loading ? `<p class="hint">Carregando…</p>` : `<p class="hint">${q ? "Nada encontrado." : "Nenhuma modificação registrada ainda. A partir de agora, cada episódio, grupo, agenda, enquete ou backup salvo aparece aqui."}</p>`)}
    ${L.more ? `<button class="btn sm log-more" type="button" data-log="more"${L.loading ? " disabled" : ""}>Carregar mais</button>` : ""}</div>`;
  const sc2 = el.querySelector(".log-scroll"); if (sc2 && top) sc2.scrollTop = top;
  delete el.dataset.pn; // the head was redrawn: let panels.js put the minimize arrow back
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-log]"); if (!b) return;
  if (b.dataset.log === "reload") loadLog();
  else if (b.dataset.log === "more") loadLog(true);
  else if (b.dataset.log === "undo-no") { state.log.undoArm = null; renderLog(); }
  else if (b.dataset.log === "undo") logUndo(b.dataset.id);
  else if (b.dataset.log === "area") { state.log = { ...(state.log || { entries: [] }), area: b.dataset.v || "" }; loadLog(); }
});
document.addEventListener("change", (ev) => { if (ev.target.id === "log-editor") { lsSet("mujin_editor", ev.target.value.trim().slice(0, 40)); toast(ev.target.value.trim() ? "Nome salvo neste navegador." : "Nome apagado."); } });
let logQT = null;
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "log-q") return;
  clearTimeout(logQT); const v = ev.target.value;
  logQT = setTimeout(() => {
    state.log = { ...(state.log || { entries: [] }), q: v }; renderLog();
    const f = $("#log-q"); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
  }, 200);
});
// "Desfazer": first click asks, second does it; then the part of the site it touched is loaded again
async function logUndo(id) {
  const L = state.log; if (!L || L.undoing) return;
  if (L.undoArm !== id) { L.undoArm = id; renderLog(); return; }
  L.undoing = true; renderLog();
  try {
    const r = await api("/api/log?undo=" + encodeURIComponent(id), { method: "POST" });
    toast("Modificação desfeita.");
    if (r.area === "episodios") { await loadEpisodes(); if (typeof loadMarathon === "function") loadMarathon(true); }
    else if (r.area === "artistas") await loadEpisodes(true);
    else if (r.area === "grupos") await loadGroups(true);
    else if (r.area === "agenda") await loadAgenda();
    else if (r.area === "enquetes" && state.polls) await loadPolls();
    else if (r.area === "debut" && typeof dbAdjLoad === "function") { await dbAdjLoad(true); if (typeof dbeRender === "function") dbeRender(); }
  } catch (e) { toast(e.message || "Não foi possível desfazer agora."); }
  L.undoing = false; L.undoArm = null;
  await loadLog();
}
