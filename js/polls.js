// ---------------------------------------------------------------- "Enquetes" (Live do Tohr)
// Anyone votes once per poll (an id kept in this browser; the server also limits votes per network, see api/polls.js).
// With the password: create, edit, close/reopen and delete. Results show after voting or when the poll ends.
state.polls = null; // { list, loading, error, editing: id | "new" | null, delArm: id }
const POLL_VOTER_KEY = "mujin_voter", POLL_VOTES_KEY = "mujin_votes";
function pollVoter() {
  let v = lsGet(POLL_VOTER_KEY, "");
  if (!/^[a-z0-9-]{16,64}$/i.test(v)) {
    const a = new Uint8Array(12); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 256));
    v = "v-" + Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
    lsSet(POLL_VOTER_KEY, v);
  }
  return v;
}
const myVotes = () => { try { return JSON.parse(lsGet(POLL_VOTES_KEY, "{}")) || {}; } catch (e) { return {}; } };
const setMyVote = (id, opt) => { const m = myVotes(); m[id] = opt; lsSet(POLL_VOTES_KEY, JSON.stringify(m)); };

async function loadPolls() {
  state.polls = { ...(state.polls || { list: [] }), loading: true, error: "" }; renderPolls();
  try {
    const j = await api("/api/polls");
    state.polls = { ...state.polls, list: j.polls || [], loading: false };
  } catch (e) { state.polls = { ...state.polls, loading: false, error: "Não foi possível carregar as enquetes agora." }; }
  renderPolls();
}
const pollPut = (p) => { const L = state.polls.list, i = L.findIndex((x) => x.id === p.id); if (i >= 0) L[i] = p; else L.unshift(p); };
const pollWhen = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
// <input type="datetime-local"> works in the browser's time: convert both ways
const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

function pollFormHtml(p) {
  const opts = p ? p.options.map((o) => o.text).join("\n") : "";
  return `<form class="poll-form" data-poll-form="${p ? esc(p.id) : ""}">
    <label class="field"><span>Pergunta</span><input type="text" name="q" maxlength="200" required value="${p ? esc(p.question) : ""}" placeholder="Ex.: Qual anime vemos depois?"></label>
    <label class="field"><span>Opções <small>(uma por linha, de 2 a 10)</small></span><textarea name="o" rows="5" required placeholder="Naruto&#10;Frieren&#10;One Piece">${esc(opts)}</textarea></label>
    ${p ? `<p class="hint">Mudar o texto de uma opção mantém os votos dela; apagar a linha apaga a opção.</p>` : ""}
    <label class="field"><span>Encerra em <small>(opcional)</small></span><input type="datetime-local" name="c" value="${p ? esc(toLocalInput(p.closesAt)) : ""}"></label>
    <div class="poll-form-act"><button class="btn sm primary" type="submit">${p ? "Salvar" : "Criar enquete"}</button><button class="btn sm ghost" type="button" data-poll="cancel">Cancelar</button></div>
  </form>`;
}

function pollCardHtml(p, mine) {
  const P = state.polls, voted = mine[p.id];
  if (P.editing === p.id) return `<article class="panel poll-card">${pollFormHtml(p)}</article>`;
  const status = !p.open ? `<span class="poll-st closed">Encerrada</span>` : p.closesAt ? `<span class="poll-st">Até ${esc(pollWhen(p.closesAt))}</span>` : `<span class="poll-st open">Aberta</span>`;
  const max = Math.max(0, ...p.options.map((o) => o.votes));
  const body = p.open && !voted
    ? `<div class="poll-opts">${p.options.map((o) => `<button class="poll-opt" type="button" data-poll="vote" data-id="${esc(p.id)}" data-o="${esc(o.id)}">${esc(o.text)}</button>`).join("")}</div>
       ${state.canEdit ? `<details class="poll-peek"><summary>Ver parcial (${plural(p.total, "voto", "votos")})</summary>${pollResHtml(p, voted, max)}</details>` : ""}`
    : pollResHtml(p, voted, max);
  const tools = state.canEdit ? `<div class="poll-tools">
      <button class="btn sm ghost" type="button" data-poll="edit" data-id="${esc(p.id)}">Editar</button>
      <button class="btn sm ghost" type="button" data-poll="toggle" data-id="${esc(p.id)}">${p.closed ? "Reabrir" : "Encerrar"}</button>
      <button class="btn sm ghost danger" type="button" data-poll="del" data-id="${esc(p.id)}">${P.delArm === p.id ? "Confirmar exclusão" : "Excluir"}</button></div>` : "";
  return `<article class="panel poll-card${p.open ? "" : " is-closed"}" id="poll-${esc(p.id)}">
    <div class="poll-head"><h2>${esc(p.question)}</h2>${status}</div>
    ${body}
    <p class="poll-foot hint">${plural(p.total, "voto", "votos")}${voted ? " · você já votou" : p.open ? " · um voto por pessoa" : ""}</p>
    ${tools}</article>`;
}
function pollResHtml(p, voted, max) {
  return `<ol class="poll-res">${p.options.map((o) => {
    const pct = p.total ? Math.round((o.votes / p.total) * 100) : 0;
    return `<li class="${o.id === voted ? "mine" : ""}${o.votes && o.votes === max ? " top" : ""}"><div class="poll-bar" style="--w:${pct}%"></div>
      <span class="poll-txt">${esc(o.text)}${o.id === voted ? ` <small>seu voto</small>` : ""}</span><span class="poll-num"><b>${pct}%</b> <small>${o.votes}</small></span></li>`;
  }).join("")}</ol>`;
}

function renderPolls() {
  const el = $("#poll-body"); if (!el) return;
  const P = state.polls || { list: [] }, mine = myVotes();
  const open = P.list.filter((p) => p.open), closed = P.list.filter((p) => !p.open);
  el.innerHTML = `${state.canEdit ? (P.editing === "new" ? `<article class="panel poll-card">${pollFormHtml(null)}</article>` : `<div class="poll-new"><button class="btn sm primary" type="button" data-poll="new">+ Nova enquete</button></div>`) : ""}
    ${P.error ? `<p class="err">${esc(P.error)}</p>` : ""}
    ${!P.list.length ? `<p class="hint">${P.loading ? "Carregando…" : "Nenhuma enquete por enquanto."}</p>` : ""}
    ${open.length ? `<div class="poll-grid">${open.map((p) => pollCardHtml(p, mine)).join("")}</div>` : ""}
    ${closed.length ? `<h2 class="poll-sec">Encerradas</h2><div class="poll-grid">${closed.map((p) => pollCardHtml(p, mine)).join("")}</div>` : ""}`;
}

async function pollVote(id, opt, btn) {
  for (const b of document.querySelectorAll(`[data-poll="vote"][data-id="${CSS.escape(id)}"]`)) b.disabled = true;
  if (btn) btn.classList.add("busy");
  let r, j = null;
  try { r = await fetch("/api/polls?id=" + encodeURIComponent(id), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vote: opt, voter: pollVoter() }) }); j = await r.json(); }
  catch (e) { toast("Sem conexão. Tente votar de novo."); renderPolls(); return; }
  if (j && j.poll) pollPut(j.poll);
  if (r.ok) { setMyVote(id, opt); toast("Voto registrado!"); }
  else {
    if (r.status === 409) setMyVote(id, myVotes()[id] || "?");
    if (r.status === 404) state.polls.list = state.polls.list.filter((p) => p.id !== id);
    toast((j && j.error) || "Não foi possível votar agora.");
  }
  renderPolls();
}
async function pollSave(form) {
  const id = form.dataset.pollForm || "enq-" + Date.now().toString(36);
  const prev = state.polls.list.find((p) => p.id === id);
  const lines = form.o.value.split("\n").map((s) => s.trim()).filter(Boolean);
  // keep each option's id when its line is still there (same position or same text), so the votes stay
  const options = lines.map((text, i) => {
    if (!prev) return text;
    const same = prev.options.find((o) => o.text === text) || prev.options[i];
    return same ? { id: same.id, text } : text;
  });
  const ids = new Set();
  for (const o of options) if (typeof o === "object") { if (ids.has(o.id)) delete o.id; else ids.add(o.id); }
  if (!form.q.value.trim() || lines.length < 2) { toast("Escreva a pergunta e pelo menos duas opções."); return; }
  if (lines.length > 10) { toast("No máximo 10 opções."); return; }
  const closesAt = form.c.value ? new Date(form.c.value).toISOString() : "";
  try {
    const j = await api("/api/polls?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ poll: { question: form.q.value, options, closesAt, closed: prev ? !!prev.closed : false } }) });
    pollPut(j.poll); state.polls.editing = null; toast(prev ? "Enquete salva." : "Enquete criada.");
  } catch (e) { toast(errMsg(e)); }
  renderPolls();
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-poll]"); if (!b || !state.polls) return;
  const P = state.polls, act = b.dataset.poll, id = b.dataset.id, p = id && P.list.find((x) => x.id === id);
  if (act !== "del") P.delArm = null;
  if (act === "vote") return pollVote(id, b.dataset.o, b);
  if (act === "new") { P.editing = "new"; renderPolls(); const q = $("#poll-body input[name=q]"); if (q) q.focus(); return; }
  if (act === "edit") { P.editing = id; return renderPolls(); }
  if (act === "cancel") { P.editing = null; return renderPolls(); }
  if (act === "toggle" && p) {
    try { const j = await api("/api/polls?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ poll: { ...p, closed: !p.closed } }) }); pollPut(j.poll); toast(p.closed ? "Enquete reaberta." : "Enquete encerrada."); }
    catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
  if (act === "del" && p) {
    if (P.delArm !== id) { P.delArm = id; return renderPolls(); }
    try { await api("/api/polls?id=" + encodeURIComponent(id), { method: "DELETE" }); P.list = P.list.filter((x) => x.id !== id); P.delArm = null; toast("Enquete excluída."); }
    catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
});
document.addEventListener("submit", (ev) => {
  const f = ev.target.closest && ev.target.closest("[data-poll-form]"); if (!f) return;
  ev.preventDefault(); pollSave(f);
});
