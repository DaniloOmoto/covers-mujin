// ---------------------------------------------------------------- Arquivo de agendas and scheduled weeks (Agenda)
// Arquivo: every week the agenda has shown (saved by the server each time the agenda is saved), newest first, with a
// search over the contents ("quando ele jogou tal jogo?"). Editors can bring back the weeks the backups still hold.
// Agendar: in "Editar semana", an editor can publish the week now or at a date and time (Brasília): the server keeps it
// apart and the first visit after that moment publishes it. Banners take a publication time of their own (agenda-special.js).
state.agArch = null; // { weeks: null (loading) | [...], q, open: Set of Mondays }
state.agSched = null; // the scheduled week (editors only): { at: "YYYY-MM-DDTHH:MM", week }

const agStampNow = () => { const n = agNow(); return n.date + "T" + n.time; };
const agFmtD = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const agFmtY = (iso) => agFmtD(iso) + "/" + iso.slice(2, 4);
const agFmtAt = (at) => `${agFmtD(at)} às ${hLabel(at.slice(11))}`;

async function agArchOpen() {
  state.agArch = { weeks: null, q: "", open: new Set() };
  renderAgenda(); window.scrollTo && window.scrollTo(0, 0);
  try {
    const r = await fetch(edUrl("/api/settings?archive=1"), { cache: "no-store" });
    const j = r.ok ? await r.json() : {};
    if (state.agArch) { state.agArch.weeks = j.weeks || []; if (state.agArch.weeks[0]) state.agArch.open.add(state.agArch.weeks[0][0].date); }
  } catch (e) { if (state.agArch) state.agArch.weeks = []; toast("Não foi possível abrir o arquivo agora."); }
  renderAgenda();
}
function agArchHtml() {
  const A = state.agArch;
  return `<section class="panel ag-arch">
    <div class="panel-head"><h2>Arquivo de agendas</h2><span class="spacer"></span><button class="btn sm" type="button" data-ag="arch-close">← Voltar à semana atual</button></div>
    ${A.weeks == null ? loadingHtml() : !A.weeks.length ? `<p class="hint">O arquivo começa a ser montado a partir de agora: cada semana salva na agenda fica guardada aqui.${state.canEdit ? " Dá para trazer as semanas que ainda estão nos backups:" : ""}</p>${agArchTools()}` : `
      <label class="ag-arch-search"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" id="ag-arch-q" placeholder="Buscar um jogo, anime, quadro…" value="${esc(A.q)}" aria-label="Buscar nas agendas antigas" autocomplete="off"></label>
      <div id="ag-arch-res">${agArchResHtml()}</div>
      ${agArchTools()}`}
  </section>`;
}
const agArchTools = () => (state.canEdit ? `<p class="ag-arch-tools"><button class="btn sm ghost" type="button" data-ag="arch-backups">Recuperar semanas dos backups</button><span class="hint">Os backups diários guardam a agenda dos últimos 30 dias.</span></p>` : "");
// a week in the archive: the days with a live, folded to their header unless open
function agArchWeekHtml(w) {
  const A = state.agArch, mon = w[0].date, open = A.open.has(mon), now = agNow().date;
  const lives = w.filter((d) => !d.off), cur = now >= mon && now <= w[6].date;
  return `<article class="ag-arch-week${open ? " open" : ""}">
    <button class="ag-arch-wh" type="button" data-ag="arch-week" data-v="${mon}" aria-expanded="${open}"><b>Semana de ${agFmtD(mon)} a ${agFmtY(w[6].date)}</b>${cur ? ' <em class="ag-arch-cur">esta semana</em>' : ""}<span>${lives.length ? plural(lives.length, "live", "lives") : "sem live"}</span><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
    ${open ? `<div class="ag-arch-days">${w.map((d, i) => d.off ? "" : `<div class="ag-arch-day"><span class="ag-arch-dn">${AG_DAYS[i].slice(0, 3)} ${agFmtD(d.date)}<small>${esc(durLabel(d))}</small></span>
      ${d.items.length ? `<ul>${d.items.map((t) => { const it = agItem(t); return `<li class="k-${it.cls}">${agIcon(it.cls)}<span>${it.label ? `<small>${esc(it.label)}</small>` : ""}${esc(it.name)}${it.ep ? ` <span class="ag-prog ag-plan">Ep. ${esc(it.ep)}</span>` : ""}</span></li>`; }).join("")}</ul>` : `<p class="ag-none">Conteúdos a definir</p>`}</div>`).join("")}</div>` : ""}
  </article>`;
}
// with a search: the lives where it showed up (newest first), how many and the first one; without: the weeks
function agArchResHtml() {
  const A = state.agArch, q = normText(A.q.trim());
  if (!q) return `<p class="hint">${plural(A.weeks.length, "semana guardada", "semanas guardadas")}, da mais nova para a mais antiga.</p>${A.weeks.map(agArchWeekHtml).join("")}`;
  const hits = [];
  for (const w of A.weeks) w.forEach((d, i) => { if (d.off) return; const its = d.items.filter((t) => normText(t).includes(q)); if (its.length) hits.push({ d, i, its }); });
  hits.sort((x, y) => y.d.date.localeCompare(x.d.date));
  if (!hits.length) return `<p class="ag-none">Nada com “${esc(A.q.trim())}” nas agendas guardadas.</p>`;
  const first = hits[hits.length - 1].d.date;
  return `<p class="ag-arch-sum"><b>${plural(hits.length, "live", "lives")}</b> com “${esc(A.q.trim())}” · a primeira em ${agFmtY(first)}${hits.length > 1 ? `, a última em ${agFmtY(hits[0].d.date)}` : ""}</p>
    <ul class="ag-arch-hits">${hits.map((h) => `<li><span class="ag-arch-dn">${AG_DAYS[h.i].slice(0, 3)} ${agFmtY(h.d.date)}<small>${esc(durLabel(h.d))}</small></span><span>${h.its.map((t) => { const it = agItem(t); return `<span class="ag-arch-hit k-${it.cls}">${agIcon(it.cls)}${it.label ? `<small>${esc(it.label)}</small> ` : ""}${esc(it.name)}${it.ep ? ` <span class="ag-prog ag-plan">Ep. ${esc(it.ep)}</span>` : ""}</span>`; }).join("")}</span></li>`).join("")}</ul>`;
}
async function agArchBackups(b) {
  b.disabled = true; const t = b.textContent; b.innerHTML = `<span class="ag-spin" aria-hidden="true"></span> Lendo os backups…`;
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ archive: { fromBackups: true } }) }); toast(j.added ? `${plural(j.added, "semana recuperada", "semanas recuperadas")} dos backups.` : "Nenhuma semana nova nos backups."); }
  catch (e) { toast("Não foi possível ler os backups: " + errMsg(e)); }
  b.disabled = false; b.textContent = t;
  agArchOpen();
}

// ---------- scheduled week (editors)
// the notice above the week, for editors, while a week waits for its time
function agSchedNotice() {
  const s = state.canEdit && state.agSched; if (!s) return "";
  return `<div class="notice ag-sched-note" role="status"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span><b>Semana de ${agFmtD(s.week[0].date)} a ${agFmtD(s.week[6].date)} agendada</b> · publica em ${agFmtAt(s.at)} (só quem edita vê este aviso)</span>
    <span class="ag-ask-btns"><button class="btn sm" type="button" data-ag="sched-edit">Ver e editar</button><button class="btn sm ghost danger" type="button" data-ag="sched-cancel">${state.agSchedArm ? "Toque de novo para cancelar" : "Cancelar agendamento"}</button></span></div>`;
}
// the "Publicar" choice at the bottom of "Editar semana"
function agPubHtml(e) {
  const s = e.sched || { on: false, date: "", time: "" };
  return `<fieldset class="ag-pub"><legend>Publicar</legend>
    <label class="check"><input type="radio" name="ag-pub" value="now" ${s.on ? "" : "checked"}>Agora</label>
    <label class="check"><input type="radio" name="ag-pub" value="later" ${s.on ? "checked" : ""}>Agendar para</label>
    <span class="ag-pub-when"${s.on ? "" : " hidden"}><input type="date" id="ag-pub-date" value="${esc(s.date)}" aria-label="Dia da publicação"><input type="time" id="ag-pub-time" value="${esc(s.time)}" aria-label="Hora da publicação"><small>horário de Brasília</small></span>
    ${state.agSched && !e.fromSched ? `<p class="hint">Já existe uma semana agendada (${agFmtAt(state.agSched.at)}). Agendar esta substitui aquela.</p>` : ""}
    ${e.fromSched ? `<p class="hint">Esta é a semana agendada. Escolher “Agora” publica já e cancela o agendamento.</p>` : ""}
  </fieldset>`;
}
function agReadPub() {
  const e = state.agEdit; if (!e || e.links) return;
  const r = document.querySelector('input[name="ag-pub"]:checked'); if (!r) return;
  e.sched = { on: r.value === "later", date: ($("#ag-pub-date") || {}).value || "", time: ($("#ag-pub-time") || {}).value || "" };
}
// "Salvar semana" with "Agendar para": keeps the week apart until then. true when it took care of the save.
async function agSaveSched(week) {
  const e = state.agEdit, s = e.sched;
  if (!s || !s.on) {
    if (e.fromSched) { try { await api("/api/settings", { method: "PUT", body: JSON.stringify({ agSched: null }) }); state.agSched = null; } catch (x) {} }
    return false;
  }
  if (!s.date || !s.time) { $("#ag-err").textContent = "Escolha o dia e a hora da publicação."; return true; }
  const at = s.date + "T" + s.time;
  if (at <= agStampNow()) { $("#ag-err").textContent = "Esse horário já passou. Escolha um horário futuro ou “Agora”."; return true; }
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ agSched: { at, week } }) });
    state.agSched = j.agSched; state.agEdit = null; renderAgenda();
    toast(`Semana agendada: publica em ${agFmtAt(at)}.`);
  } catch (x) { $("#ag-err").textContent = "Não foi possível agendar: " + errMsg(x); }
  return true;
}
async function agSchedCancel(b) {
  if (!state.agSchedArm) { state.agSchedArm = true; b.textContent = "Toque de novo para cancelar"; setTimeout(() => { state.agSchedArm = false; }, 4000); return; }
  state.agSchedArm = false;
  try { await api("/api/settings", { method: "PUT", body: JSON.stringify({ agSched: null }) }); state.agSched = null; toast("Agendamento cancelado."); }
  catch (e) { toast("Não foi possível cancelar: " + errMsg(e)); }
  renderAgenda();
}
// a scheduled week is published by the first visit after its time: an editor looking at the page reloads then
setInterval(() => {
  if (state.agSched && !state.agEdit && state.agSched.at <= agStampNow() && typeof loadAgenda === "function") loadAgenda();
}, 30000);

document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-ag]"); if (!b) return;
  const act = b.dataset.ag;
  if (act === "arch") agArchOpen();
  else if (act === "arch-close") { state.agArch = null; renderAgenda(); }
  else if (act === "arch-week") { const s = state.agArch.open, v = b.dataset.v; if (s.has(v)) s.delete(v); else s.add(v); $("#ag-arch-res").innerHTML = agArchResHtml(); }
  else if (act === "arch-backups") agArchBackups(b);
  else if (act === "sched-edit" && state.agSched) {
    const s = state.agSched; state.agEdit = { week: agClone(s.week), fromSched: true, sched: { on: true, date: s.at.slice(0, 10), time: s.at.slice(11) } };
    renderAgenda(); window.scrollTo && window.scrollTo(0, 0);
  }
  else if (act === "sched-cancel") agSchedCancel(b);
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "ag-arch-q" && state.agArch) { state.agArch.q = ev.target.value; $("#ag-arch-res").innerHTML = agArchResHtml(); }
});
document.addEventListener("change", (ev) => {
  if (ev.target.name === "ag-pub") {
    agReadPub(); const w = $(".ag-pub-when"); if (w) w.hidden = !state.agEdit.sched.on;
    const sb = $('[data-ag="save-week"]'); if (sb) sb.textContent = state.agEdit.sched.on ? "Agendar semana" : "Salvar semana";
    if (state.agEdit.sched.on && !state.agEdit.sched.date) { // a suggestion: the Sunday before the week, at noon
      const sug = addDays(state.agEdit.week[0].date, -1), at = sug + "T12:00";
      if (at > agStampNow()) { $("#ag-pub-date").value = sug; $("#ag-pub-time").value = "12:00"; agReadPub(); }
    }
  }
});
