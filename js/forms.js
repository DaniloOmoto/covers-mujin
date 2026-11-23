// ---------------------------------------------------------------- Formulários (Enquetes tab)
// A third tab next to Em aberto / Encerradas. Each form has its own page (#formulario/<id>) with two tabs: Responder
// and Respostas, the dashboard (every answer for editors; a summary of the choices for everyone when the form allows).
// Built with the password: questions of six kinds (short text, long text, one choice, several choices, scale, number).
// Answers: once per browser (the same id as the polls), changeable while open if the form allows; api/polls.js?form=.
const FORM_TYPES = [["single", "Uma escolha (opções)"], ["multi", "Várias escolhas (opções)"], ["select", "Lista suspensa (opções)"], ["short", "Resposta curta"], ["long", "Parágrafo"], ["scale", "Escala (1 a 5 ou 1 a 10)"], ["number", "Número"]];
const FORM_OTHER = "__other:"; // "Outro: …", the person's own text in a choice
const fChoice = (t) => t === "single" || t === "select" || t === "multi";
// the text of one answer to a choice ("Outro: …" for the person's own)
const fOptText = (q, v) => (String(v).startsWith(FORM_OTHER) ? "Outro: " + String(v).slice(FORM_OTHER.length) : (q.options.find((o) => o.id === v) || {}).text || "?");
const FORM_ANS_KEY = "mujin_form_ans";
const formMine = () => { try { return JSON.parse(lsGet(FORM_ANS_KEY, "{}")) || {}; } catch (e) { return {}; } };
const formSetMine = (id, a) => { const m = formMine(); m[id] = a; lsSet(FORM_ANS_KEY, JSON.stringify(m)); };
const formIco = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>';
const fmtN = (n, d = 1) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: d }).format(n);
const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);

// ---------- address and data
function formGo(id, tab) {
  const P = pollState();
  P.form = id || null; P.formTab = tab === "dash" ? "dash" : "answer"; P.dir = null; P.fdq = {}; P.fdMore = {}; P.fdView = {}; P.fdOne = 0; P.formEdit = null; P.formAgain = null;
  const target = id ? "#formulario/" + encodeURIComponent(id) + (P.formTab === "dash" ? "/respostas" : "") : "#enquetes";
  if (!id) P.tab = "forms";
  if (location.hash !== target) { try { history.pushState(null, "", target); } catch (e) {} }
  if (id) formLoad(id);
  renderPolls(); window.scrollTo && window.scrollTo(0, 0);
}
async function formLoad(id) {
  const P = pollState(); P.formData = P.formData || {};
  try { P.formData[id] = await api("/api/polls?form=" + encodeURIComponent(id)); }
  catch (e) { P.formData[id] = { error: e.status === 404 ? "Esse formulário não existe mais." : "Não foi possível abrir o formulário agora." }; }
  if (P.form === id) renderPolls();
}
const formPut = (f) => { const L = state.polls.forms, i = L.findIndex((x) => x.id === f.id); if (i >= 0) L[i] = f; else L.unshift(f); };

// ---------- the list (tab "Formulários")
function formsTabHtml() {
  const P = state.polls, mine = formMine(), list = P.forms || [];
  const card = (f) => `<article class="panel poll-card form-card${f.open ? "" : " is-closed"}">
    <button class="form-card-main" type="button" data-form="open" data-id="${esc(f.id)}">
      <span class="form-card-ic">${formIco}</span>
      <span><b>${esc(f.title)}</b>${f.desc ? `<small>${esc(f.desc.split("\n")[0].slice(0, 140))}</small>` : ""}
      <span class="form-card-meta">${plural(f.questions.length, "pergunta", "perguntas")} · ${plural(f.count, "resposta", "respostas")}${f.open ? (f.closesAt ? " · " + pollLeft(f) : "") : " · encerrado"}${mine[f.id] ? ' · <em class="form-done">você respondeu</em>' : ""}</span></span>${pollIco.arrow}</button>
    ${state.canEdit || f.results === "public" ? `<button class="btn sm ghost form-card-dash" type="button" data-form="dash" data-id="${esc(f.id)}">Respostas</button>` : ""}
  </article>`;
  const open = list.filter((f) => f.open), closed = list.filter((f) => !f.open);
  return `${state.canEdit && P.formEdit === "new" ? `<article class="panel poll-card is-editing poll-new-card"><h2 class="poll-form-title">Novo formulário</h2>${formBuilderHtml()}</article>` : ""}
    ${open.length ? `<div class="poll-grid form-grid">${open.map(card).join("")}</div>` : ""}
    ${closed.length ? `<h2 class="poll-sec">Encerrados <small>${closed.length}</small></h2><div class="poll-grid form-grid">${closed.map(card).join("")}</div>` : ""}
    ${!list.length ? pollEmpty(state.canEdit ? "Crie um formulário com perguntas abertas, de escolha, escala ou número. As respostas aparecem num painel." : "Quando houver um formulário para responder, ele aparece aqui.", "Nenhum formulário ainda.") : ""}`;
}

// ---------- the builder (with the password)
function formDraftFrom(f) {
  return f ? { id: f.id, title: f.title, desc: f.desc || "", results: f.results, edit: f.edit !== false, closesAt: f.closesAt || "", closed: !!f.closed,
    questions: f.questions.map((q) => ({ ...q, options: (q.options || []).map((o) => ({ ...o })) })) }
    : { title: "", desc: "", results: "editors", edit: true, closesAt: "", questions: [{ type: "single", text: "", required: false, options: [{ text: "" }, { text: "" }] }] };
}
function formBuilderHtml() {
  const d = state.polls.fDraft;
  const qHtml = (q, i) => `<fieldset class="fb-q" data-i="${i}">
    <legend>Pergunta ${i + 1}</legend>
    <div class="fb-q-top"><input type="text" class="fb-text" value="${esc(q.text)}" placeholder="Escreva a pergunta" aria-label="Pergunta ${i + 1}" maxlength="200">
      <select class="fb-type" aria-label="Tipo da pergunta ${i + 1}">${FORM_TYPES.map(([v, l]) => `<option value="${v}"${q.type === v ? " selected" : ""}>${l}</option>`).join("")}</select></div>
    <input type="text" class="fb-help" value="${esc(q.help || "")}" placeholder="Explicação (opcional)" aria-label="Explicação da pergunta ${i + 1}" maxlength="200">
    ${fChoice(q.type) ? `<div class="fb-opts" role="group" aria-label="Opções de resposta da pergunta ${i + 1}"><span class="fb-opts-lbl">Opções de resposta</span>
      <ol class="fb-opt-list">${(q.options || []).map((o, k) => `<li class="fb-opt" data-oid="${esc(o.id || "")}"><span class="fb-opt-mark ${q.type === "multi" ? "sq" : q.type === "select" ? "num" : ""}" aria-hidden="true">${q.type === "select" ? k + 1 : ""}</span><input type="text" class="fb-opt-t" value="${esc(o.text)}" placeholder="Opção ${k + 1}" maxlength="100" aria-label="Opção ${k + 1}">
        <button class="icon-btn" type="button" data-form="o-up" data-i="${i}" data-k="${k}" aria-label="Subir opção ${k + 1}"${k ? "" : " disabled"}>↑</button><button class="icon-btn" type="button" data-form="o-down" data-i="${i}" data-k="${k}" aria-label="Descer opção ${k + 1}"${k < q.options.length - 1 ? "" : " disabled"}>↓</button><button class="icon-btn" type="button" data-form="o-del" data-i="${i}" data-k="${k}" aria-label="Remover opção ${k + 1}">×</button></li>`).join("")}
        ${q.other ? `<li class="fb-opt is-other"><span class="fb-opt-mark ${q.type === "multi" ? "sq" : ""}" aria-hidden="true"></span><span class="fb-other-t">Outro: <i>a pessoa escreve</i></span><button class="icon-btn" type="button" data-form="o-other" data-i="${i}" aria-label="Tirar a opção Outro">×</button></li>` : ""}</ol>
      <div class="fb-opt-add"><button class="btn sm ghost" type="button" data-form="o-add" data-i="${i}">+ Opção</button>${q.other ? "" : `<button class="btn sm ghost" type="button" data-form="o-other" data-i="${i}">+ “Outro” (a pessoa escreve)</button>`}<small class="hint">Enter cria a próxima; colar uma lista (uma por linha) cria várias.</small></div></div>` : ""}
    ${q.type === "scale" ? `<div class="fb-scale"><label class="field"><span>De 1 a</span><select class="fb-max"><option value="5"${q.max !== 10 ? " selected" : ""}>5</option><option value="10"${q.max === 10 ? " selected" : ""}>10</option></select></label>
      <label class="field"><span>Rótulo do 1</span><input type="text" class="fb-lo" value="${esc(q.lo || "")}" placeholder="Ruim" maxlength="40"></label><label class="field"><span>Rótulo do máximo</span><input type="text" class="fb-hi" value="${esc(q.hi || "")}" placeholder="Ótimo" maxlength="40"></label></div>` : ""}
    <div class="fb-q-foot"><label class="check"><input type="checkbox" class="fb-req"${q.required ? " checked" : ""}> Obrigatória</label><span class="spacer"></span>
      <button class="icon-btn" type="button" data-form="q-up" data-i="${i}" aria-label="Subir pergunta"${i ? "" : " disabled"}>↑</button><button class="icon-btn" type="button" data-form="q-down" data-i="${i}" aria-label="Descer pergunta"${i < d.questions.length - 1 ? "" : " disabled"}>↓</button>
      <button class="icon-btn" type="button" data-form="q-dup" data-i="${i}" aria-label="Duplicar pergunta" title="Duplicar">⧉</button><button class="icon-btn" type="button" data-form="q-del" data-i="${i}" aria-label="Remover pergunta"${d.questions.length > 1 ? "" : " disabled"}>×</button></div>
  </fieldset>`;
  const prev = d.id && (state.polls.forms || []).find((f) => f.id === d.id);
  return `<form class="poll-form fb" data-form-builder="${esc(d.id || "")}">
    <label class="field"><span>Título</span><input type="text" name="title" value="${esc(d.title)}" maxlength="120" required placeholder="Ex.: Pesquisa sobre a live"></label>
    <label class="field"><span>Descrição <small>(opcional)</small></span><textarea name="desc" rows="2" maxlength="1000" placeholder="Para que serve, quanto tempo leva…">${esc(d.desc)}</textarea></label>
    <div class="fb-qs">${d.questions.map(qHtml).join("")}</div>
    <button class="btn sm" type="button" data-form="q-add">+ Pergunta</button>
    ${prev && prev.count ? `<p class="hint">Já há ${plural(prev.count, "resposta", "respostas")}: mudar o texto de uma pergunta ou de uma opção mantém as respostas dela; apagar uma pergunta ou uma linha de opção apaga as respostas daquilo no painel.</p>` : ""}
    <div class="poll-form-row"><label class="field"><span>Encerra em <small>(opcional)</small></span><input type="datetime-local" name="closesAt" value="${esc(toLocalInput(d.closesAt))}"></label></div>
    <label class="check"><input type="checkbox" name="results"${d.results === "public" ? " checked" : ""}> Mostrar o resumo das respostas para todos <small>(as escolhas, escalas e números; os textos só quem edita vê)</small></label>
    <label class="check"><input type="checkbox" name="edit"${d.edit ? " checked" : ""}> Quem respondeu pode mudar a resposta enquanto estiver aberto</label>
    <div class="poll-form-act"><button class="btn sm primary" type="submit">${d.id ? "Salvar" : "Criar formulário"}</button><button class="btn sm ghost" type="button" data-form="cancel">Cancelar</button></div>
  </form>`;
}
// the builder's fields -> the draft (before any change of structure, so nothing typed is lost)
function formReadDraft() {
  const f = $("[data-form-builder]"), d = state.polls.fDraft; if (!f || !d) return;
  d.title = f.title.value; d.desc = f.desc.value; d.results = f.results.checked ? "public" : "editors"; d.edit = f.edit.checked;
  d.closesAt = f.closesAt.value ? new Date(f.closesAt.value).toISOString() : "";
  d.questions = [...f.querySelectorAll(".fb-q")].map((el, i) => {
    const old = d.questions[i] || {}, q = { ...old, text: $(".fb-text", el).value, type: $(".fb-type", el).value, help: $(".fb-help", el).value, required: $(".fb-req", el).checked };
    // options keep their ids (renaming one keeps its answers); empty rows stay in the draft until saving
    if ($(".fb-opts", el)) q.options = [...el.querySelectorAll(".fb-opt:not(.is-other)")].map((r) => ({ ...(r.dataset.oid ? { id: r.dataset.oid } : {}), text: $(".fb-opt-t", r).value }));
    else if (fChoice(q.type) && !fChoice(old.type || "")) q.options = (old.options && old.options.length ? old.options : [{ text: "" }, { text: "" }]); // just became a choice
    if ($(".fb-max", el)) { q.max = Number($(".fb-max", el).value); q.lo = $(".fb-lo", el).value; q.hi = $(".fb-hi", el).value; }
    return q;
  });
}
async function formSave(f) {
  formReadDraft();
  const P = state.polls, d = P.fDraft;
  d.questions.forEach((q) => { if (q.options) q.options = q.options.map((o) => ({ ...o, text: o.text.trim() })); });
  const bad = d.questions.find((q) => q.text.trim() && fChoice(q.type) && (q.options || []).filter((o) => o.text).length + (q.other ? 1 : 0) < 2);
  if (bad) { toast(`“${bad.text}” precisa de pelo menos duas opções de resposta.`); return; }
  const unnamed = d.questions.find((q) => !q.text.trim() && fChoice(q.type) && (q.options || []).some((o) => o.text));
  if (unnamed) { toast("Escreva a pergunta das opções que você preencheu."); return; }
  if (!d.questions.some((q) => q.text.trim())) { toast("Escreva pelo menos uma pergunta."); return; }
  const id = d.id || "f-" + Date.now().toString(36);
  const btn = f.querySelector("[type=submit]"); btn.disabled = true;
  try {
    const j = await api("/api/polls?form=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ form: { ...d, id } }) });
    formPut(j.form); P.formData = P.formData || {}; P.formData[id] = { form: j.form, responses: j.responses };
    P.formEdit = null; P.fDraft = null; toast(d.id ? "Formulário salvo." : "Formulário criado.");
    if (!d.id) return formGo(id);
  } catch (e) { toast(errMsg(e)); btn.disabled = false; return; }
  renderPolls();
}

// ---------- the form's page: Responder | Respostas
function formPageHtml() {
  const P = state.polls, data = (P.formData || {})[P.form], meta = (P.forms || []).find((f) => f.id === P.form);
  const f = (data && data.form) || meta;
  const back = `<button class="btn sm ghost poll-back" type="button" data-form="back">← Formulários</button>`;
  if (!f) return back + (data && data.error ? `<p class="err">${esc(data.error)}</p>` : loadingHtml());
  if (!$("#v-enquetes").hidden) document.title = f.title + " · Formulários · Central do Tohr";
  const canDash = state.canEdit || f.results === "public", tab = P.formTab === "dash" && canDash ? "dash" : "answer";
  const editing = state.canEdit && P.formEdit === f.id;
  return `${back}
    <header class="form-head"><div><h2>${esc(f.title)}</h2>${f.desc ? `<p class="form-desc">${esc(f.desc).replace(/\n/g, "<br>")}</p>` : ""}
      <p class="hint">${plural(f.count || 0, "resposta", "respostas")}${f.open ? (f.closesAt ? " · " + pollLeft(f) : "") : " · encerrado"}</p></div>
      <span class="spacer"></span>
      <button class="icon-btn" type="button" data-form="copy" title="Copiar o link" aria-label="Copiar o link do formulário">${pollIco.link}</button>
      ${state.canEdit && !editing ? `<button class="btn sm ghost" type="button" data-form="edit">${pollIco.edit} Editar</button>
        <button class="btn sm ghost" type="button" data-form="toggle">${f.closed ? pollIco.open + " Reabrir" : pollIco.lock + " Encerrar"}</button>
        <button class="btn sm ghost danger" type="button" data-form="del">${P.formDelArm === f.id ? "Toque de novo para excluir tudo" : pollIco.del + " Excluir"}</button>` : ""}</header>
    ${editing ? `<article class="panel poll-card is-editing">${formBuilderHtml()}</article>` : `
    ${canDash ? `<div class="poll-tabs" role="tablist" aria-label="Formulário"><button type="button" role="tab" data-form="tab" data-v="answer" aria-selected="${tab === "answer"}">Responder</button><button type="button" role="tab" data-form="tab" data-v="dash" aria-selected="${tab === "dash"}">Respostas <small>${f.count || 0}</small></button></div>` : ""}
    ${tab === "dash" ? formDashHtml(f, data) : formAnswerHtml(f)}`}`;
}
function formAnswerHtml(f) {
  const P = state.polls, mine = formMine()[f.id], again = P.formAgain === f.id;
  if (mine && !again) return `<section class="panel form-sent"><h3>✓ Resposta enviada</h3><p class="hint">Obrigado! Sua resposta ficou guardada.</p>
    ${f.open && f.edit !== false ? `<button class="btn sm" type="button" data-form="again">Mudar minha resposta</button>` : ""}${f.results === "public" ? ` <button class="btn sm ghost" type="button" data-form="tab" data-v="dash">Ver o resumo</button>` : ""}</section>`;
  if (!f.open) return `<section class="panel form-sent"><h3>Formulário encerrado</h3><p class="hint">Ele não recebe mais respostas.</p></section>`;
  const v = (again && mine) || {};
  const q = (x, i) => {
    const name = `fq-${x.id}`, req = x.required ? ' <span class="form-req" title="Obrigatória">*</span>' : "";
    let input = "";
    if (x.type === "short") input = `<input type="text" name="${name}" maxlength="300" value="${esc(v[x.id] || "")}">`;
    else if (x.type === "long") input = `<textarea name="${name}" rows="4" maxlength="3000">${esc(v[x.id] || "")}</textarea>`;
    else if (x.type === "number") input = `<input type="number" name="${name}" step="any" inputmode="decimal" value="${v[x.id] != null ? esc(String(v[x.id])) : ""}">`;
    else if (x.type === "single" || x.type === "multi") {
      const mine = x.type === "single" ? [v[x.id]] : v[x.id] || [], oth = mine.find((y) => String(y || "").startsWith(FORM_OTHER));
      input = `<div class="form-opts">${x.options.map((o) => `<label class="form-opt"><input type="${x.type === "single" ? "radio" : "checkbox"}" name="${name}" value="${esc(o.id)}"${mine.includes(o.id) ? " checked" : ""}><span>${esc(o.text)}</span></label>`).join("")}
        ${x.other ? `<label class="form-opt form-other"><input type="${x.type === "single" ? "radio" : "checkbox"}" name="${name}" value="${FORM_OTHER}"${oth ? " checked" : ""}><span>Outro:</span><input type="text" class="form-other-t" data-for="${name}" maxlength="200" placeholder="Escreva aqui" value="${esc(oth ? oth.slice(FORM_OTHER.length) : "")}" aria-label="Outra resposta para ${esc(x.text)}"></label>` : ""}</div>${x.type === "multi" ? `<small class="hint">Marque quantas quiser.</small>` : ""}`;
    }
    else if (x.type === "select") {
      const cur = v[x.id] || "", oth = String(cur).startsWith(FORM_OTHER);
      input = `<select name="${name}" class="form-select" aria-label="${esc(x.text)}"><option value="">Escolha…</option>${x.options.map((o) => `<option value="${esc(o.id)}"${cur === o.id ? " selected" : ""}>${esc(o.text)}</option>`).join("")}${x.other ? `<option value="${FORM_OTHER}"${oth ? " selected" : ""}>Outro…</option>` : ""}</select>
        ${x.other ? `<input type="text" class="form-other-t form-other-sel" data-for="${name}" maxlength="200" placeholder="Escreva a sua resposta" value="${esc(oth ? cur.slice(FORM_OTHER.length) : "")}"${oth ? "" : " hidden"} aria-label="Outra resposta para ${esc(x.text)}">` : ""}`;
    }
    else if (x.type === "scale") input = `<div class="form-scale">${x.lo ? `<small>${esc(x.lo)}</small>` : ""}<div class="form-scale-n">${Array.from({ length: x.max }, (_, k) => `<label><input type="radio" name="${name}" value="${k + 1}"${v[x.id] === k + 1 ? " checked" : ""}><span>${k + 1}</span></label>`).join("")}</div>${x.hi ? `<small>${esc(x.hi)}</small>` : ""}</div>`;
    return `<fieldset class="form-q" data-q="${esc(x.id)}"><legend><b>${i + 1}. ${esc(x.text)}</b>${req}</legend>${x.help ? `<p class="hint">${esc(x.help)}</p>` : ""}${input}<p class="err" data-q-err></p></fieldset>`;
  };
  return `<form class="panel form-fill" data-form-fill="${esc(f.id)}">${f.questions.map(q).join("")}
    <div class="form-fill-foot">${f.questions.some((x) => x.required) ? `<small class="hint"><span class="form-req">*</span> obrigatória</small>` : ""}<span class="spacer"></span>
      ${again ? `<button class="btn sm ghost" type="button" data-form="again-cancel">Cancelar</button>` : ""}<button class="btn primary" type="submit">${again ? "Salvar resposta" : "Enviar"}</button></div></form>`;
}
async function formSubmit(el) {
  const P = state.polls, id = el.dataset.formFill, f = ((P.formData || {})[id] || {}).form; if (!f) return;
  const a = {};
  for (const x of f.questions) {
    const n = `fq-${x.id}`;
    const othText = () => { const t = el.querySelector(`.form-other-t[data-for="${n}"]`); return t && t.value.trim() ? FORM_OTHER + t.value.trim() : ""; };
    if (x.type === "multi") a[x.id] = [...el.querySelectorAll(`[name="${n}"]:checked`)].map((i) => (i.value === FORM_OTHER ? othText() : i.value)).filter(Boolean);
    else if (x.type === "select") { const sv = el.querySelector(`select[name="${n}"]`).value; a[x.id] = sv === FORM_OTHER ? othText() : sv; }
    else if (x.type === "single" || x.type === "scale") { const c = el.querySelector(`[name="${n}"]:checked`); a[x.id] = c ? (x.type === "scale" ? Number(c.value) : c.value === FORM_OTHER ? othText() : c.value) : ""; }
    else { const i = el.querySelector(`[name="${n}"]`); a[x.id] = x.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.value; }
  }
  el.querySelectorAll("[data-q-err]").forEach((e) => (e.textContent = ""));
  const miss = f.questions.find((x) => x.required && (a[x.id] === "" || a[x.id] == null || (Array.isArray(a[x.id]) && !a[x.id].length) || (typeof a[x.id] === "string" && !a[x.id].trim())));
  if (miss) { const q = el.querySelector(`[data-q="${miss.id}"]`); q.querySelector("[data-q-err]").textContent = "Esta pergunta é obrigatória."; q.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  const btn = el.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Enviando…";
  try {
    const r = await fetch("/api/polls?form=" + encodeURIComponent(id), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: a, voter: pollVoter() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (j.question) { const q = el.querySelector(`[data-q="${j.question}"]`); if (q) q.querySelector("[data-q-err]").textContent = j.error; }
      toast(j.error || "Não foi possível enviar agora."); btn.disabled = false; btn.textContent = P.formAgain === id ? "Salvar resposta" : "Enviar"; return;
    }
    formSetMine(id, j.answers); P.formAgain = null; toast(j.edited ? "Resposta atualizada." : "Resposta enviada. Obrigado!");
    if (!j.edited) { const m = (P.forms || []).find((x) => x.id === id); if (m) m.count = (m.count || 0) + 1; if (f) f.count = (f.count || 0) + 1; }
    if (state.canEdit || f.results === "public") formLoad(id);
  } catch (e) { toast("Não foi possível enviar agora."); btn.disabled = false; return; }
  renderPolls(); window.scrollTo && window.scrollTo(0, 0);
}

// ---------- Respostas: the dashboard
const formDay = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
// one bar row: label, track with the bar, count and percent (hover shows the exact numbers)
// label and number on one line, a full-width bar below (the most chosen in bold); extra: a line under the bar
const formBar = (label, n, total, max, base, extra = "") => `<li class="fd-row${n && n === max ? " is-top" : ""}" data-tip="${esc(label)}: ${plural(n, "resposta", "respostas")} (${pct(n, base)}%)"><span class="fd-row-top"><span class="fd-lbl">${esc(label)}</span><span class="fd-val"><b>${n}</b> <small>${pct(n, base)}%</small></span></span><span class="fd-track"><i style="width:${max ? Math.max(n ? 2 : 0, (n / max) * 100) : 0}%"></i></span>${extra}</li>`;
// text answers -> groups of the same answer: equal once case, accents, punctuation and spaces are ignored, or very
// close (a typo or two, scaled to the length; or one is the other plus words, like "jujutsu" and "jujutsu kaisen").
// Each group: { label (the most used spelling), n, variants: [[spelling, count], ...] }, biggest first.
const formGKey = (t) => normText(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// on a tie, the name of a group is the best-written spelling: not all caps or all lower case, words capitalized
const formNice = (t) => (t !== t.toUpperCase() && t !== t.toLowerCase() ? 2 : t === t.toLowerCase() ? 1 : 0) + (t.match(/(^|\s)\p{Lu}/gu) || []).length * 0.1;
function formGroups(texts) {
  const byKey = new Map();
  for (const t of texts) {
    const k = formGKey(t); if (!k) continue;
    const g = byKey.get(k) || { key: k, n: 0, sp: new Map() };
    g.n++; const sp = String(t).trim().replace(/\s+/g, " "); g.sp.set(sp, (g.sp.get(sp) || 0) + 1); byKey.set(k, g);
  }
  const groups = [...byKey.values()].sort((a, b) => b.n - a.n || a.key.length - b.key.length);
  const close = (a, b) => {
    const L = Math.max(a.length, b.length), S = Math.min(a.length, b.length);
    if (S >= 4) { const cap = L >= 12 ? 2 : 1; if (levCap(a, b, cap) <= cap) return true; }
    if (S >= 4) { const [x, y] = a.length <= b.length ? [a, b] : [b, a]; if ((" " + y + " ").includes(" " + x + " ") && x.split(" ").length * 2 >= y.split(" ").length) return true; }
    return false;
  };
  const out = [];
  for (const g of groups.slice(0, 600)) { // the biggest group a similar answer finds takes it
    const host = out.find((h) => h.keys.some((k) => close(k, g.key)));
    if (host) { host.n += g.n; host.keys.push(g.key); for (const [t, c] of g.sp) host.sp.set(t, (host.sp.get(t) || 0) + c); }
    else out.push({ n: g.n, keys: [g.key], sp: new Map(g.sp) });
  }
  for (const g of groups.slice(600)) out.push({ n: g.n, keys: [g.key], sp: g.sp });
  // the name: the best-written spelling of the answer given most often (by its key), so "demon" ×2 beats "Demon Slayer" ×1
  const keyN = (t) => (byKey.get(formGKey(t)) || { n: 0 }).n;
  return out.map((g) => { const variants = [...g.sp].sort((a, b) => keyN(b[0]) - keyN(a[0]) || b[1] - a[1] || formNice(b[0]) - formNice(a[0])); return { label: variants[0][0], n: g.n, variants }; }).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}
function formDashHtml(f, data) {
  if (!data || (!data.responses && !data.summary)) return data && data.error ? `<p class="err">${esc(data.error)}</p>` : loadingHtml();
  const P = state.polls, full = !!data.responses, R = data.responses || [];
  const S = full ? null : data.summary, total = full ? R.length : S.total;
  if (!total) return `<section class="panel fd-empty"><p><b>Nenhuma resposta ainda.</b></p><p class="hint">Compartilhe o link do formulário: <button class="btn sm ghost" type="button" data-form="copy">${pollIco.link} Copiar o link</button></p></section>`;
  // headline numbers
  const today = formDay(new Date().toISOString());
  const tiles = full ? [["Respostas", total], ["Hoje", R.filter((r) => formDay(r.at) === today).length], ["Última", pollWhen(R[0].at)], ["Mudadas depois", R.filter((r) => r.edited).length]] : [["Respostas", total]];
  let html = `<div class="fd-tiles">${tiles.map(([l, v]) => `<div class="fd-tile${typeof v === "number" ? "" : " is-text"}"><span>${l}</span><b>${typeof v === "number" ? fmtN(v, 0) : esc(v)}</b></div>`).join("")}</div>`;
  // answers per day (editors): the last 30 days with answers in the range
  if (full) {
    // the last 14 days (zeros included, so one busy day doesn't fill the whole chart), or up to 30 when the answers go back further
    const first = formDay(R[R.length - 1].at), days = [];
    for (let d = today, k = 0; k < 30 && (k < 14 || d >= first); k++) { days.unshift(d); const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 1); d = t.toISOString().slice(0, 10); }
    const per = days.map((d) => [d, R.filter((r) => formDay(r.at) === d).length]), mx = Math.max(1, ...per.map((x) => x[1]));
    const busy = per.filter((x) => x[1]), dm = (d) => d.slice(8) + "/" + d.slice(5, 7);
    if (busy.length <= 1) { // one day only: a sentence says it better than a chart with one bar
      const d = formDay(R[0].at);
      html += `<p class="fd-dayline">${R.length === 1 ? "A resposta chegou" : `Todas as ${R.length} respostas chegaram`} em <b>${dm(d)}</b>${d === today ? " (hoje)" : ""}. O gráfico por dia aparece quando houver respostas em dias diferentes.</p>`;
    } else {
      const peak = busy.reduce((a, b) => (b[1] > a[1] ? b : a));
      html += `<section class="panel fd-card"><div class="fd-card-head"><h3>Respostas por dia</h3><span class="hint">últimos ${per.length} dias · mais respostas em ${dm(peak[0])} (${peak[1]})</span></div>
        <div class="fd-cols" role="img" aria-label="Respostas por dia, ${per.map(([d, n]) => `${dm(d)}: ${n}`).join(", ")}">${per.map(([d, n], k) => `<span class="fd-col${d === today ? " is-today" : ""}" data-tip="${dm(d)}: ${plural(n, "resposta", "respostas")}">${n ? `<em>${n}</em>` : ""}<i style="height:${(n / mx) * 100}%"></i>${(per.length - 1 - k) % 7 === 0 || k === 0 ? `<small>${d === today ? "hoje" : dm(d)}</small>` : ""}</span>`).join("")}</div></section>`;
    }
  }
  // one card per question
  html += `<div class="fd-grid">${f.questions.map((q, i) => {
    const given = full ? R.map((r) => r.a[q.id]).filter((v) => v != null && v !== "" && !(Array.isArray(v) && !v.length)) : null;
    const answered = full ? given.length : (S.questions[q.id] || {}).answered || 0;
    const blank = total > answered ? ` · ${total - answered} em branco` : "";
    let head = `<h3><span class="fd-n">${i + 1}</span>${esc(q.text)}</h3><p class="hint">${plural(answered, "resposta", "respostas")}${blank}${q.type === "multi" ? " · várias escolhas: o % é sobre quem respondeu" : ""}</p>`;
    let body = "";
    if (fChoice(q.type) || q.type === "scale") {
      const rows = q.type === "scale" ? Array.from({ length: q.max }, (_, k) => ({ id: k + 1, text: String(k + 1) + (k === 0 && q.lo ? " · " + q.lo : k + 1 === q.max && q.hi ? " · " + q.hi : "") })) : q.options.concat(q.other ? [{ id: "__other", text: "Outro" }] : []);
      const isOth = (x) => String(x).startsWith(FORM_OTHER);
      const count = (o) => (full ? given.filter((v) => (Array.isArray(v) ? v : [v]).some((x) => (o.id === "__other" ? isOth(x) : x === o.id))).length : ((S.questions[q.id] || {}).counts || {})[o.id] || 0);
      const c = rows.map((o) => [o, count(o)]), mx = Math.max(0, ...c.map((x) => x[1]));
      const avg = q.type === "scale" ? (full ? (given.length ? given.reduce((x, y) => x + y, 0) / given.length : null) : (S.questions[q.id] || {}).avg) : null;
      // what was written in "Outro", grouped like the text answers (only editors get the texts)
      const others = full && q.other ? formGroups(given.flatMap((v) => (Array.isArray(v) ? v : [v])).filter(isOth).map((x) => x.slice(FORM_OTHER.length))) : [];
      body = `${avg != null ? `<p class="fd-avg">Média <b>${fmtN(avg)}</b> <small>de ${q.max}</small></p>` : ""}<ul class="fd-bars${q.type === "scale" ? " is-scale" : ""}">${c.map(([o, n]) => formBar(o.text, n, total, mx, answered, o.id === "__other" && others.length ? `<span class="fd-var" aria-label="Escrito em Outro">${others.slice(0, 8).map((g) => `<span>${esc(g.label)}${g.n > 1 ? ` <b>×${g.n}</b>` : ""}</span>`).join("")}${others.length > 8 ? `<span>+${others.length - 8}</span>` : ""}</span>` : "")).join("")}</ul>`;
    } else if (q.type === "number") {
      const nums = full ? given.map(Number) : null, avg = full ? (nums.length ? nums.reduce((x, y) => x + y, 0) / nums.length : null) : (S.questions[q.id] || {}).avg;
      body = `<div class="fd-tiles sm"><div class="fd-tile"><span>Média</span><b>${avg == null ? "—" : fmtN(avg, 2)}</b></div>${full && nums.length ? `<div class="fd-tile"><span>Menor</span><b>${fmtN(Math.min(...nums), 2)}</b></div><div class="fd-tile"><span>Maior</span><b>${fmtN(Math.max(...nums), 2)}</b></div>` : ""}</div>`;
    } else if (!full) body = `<p class="hint">As respostas em texto só quem edita vê.</p>`;
    else {
      const q2 = normText((P.fdq || {})[q.id] || ""), list = R.filter((r) => r.a[q.id] && (!q2 || normText(r.a[q.id]).includes(q2)));
      const mode = (P.fdView || {})[q.id] || "groups", more = (P.fdMore || {})[q.id];
      let inner, sub = `${plural(list.length, "resposta", "respostas")}`;
      if (mode === "groups") { // the same answer written in different ways, counted together
        const G = formGroups(list.map((r) => r.a[q.id])), shownG = more ? G : G.slice(0, 10), mx = G.length ? G[0].n : 0;
        const merged = list.length - G.length;
        sub = `${plural(list.length, "resposta", "respostas")} · ${plural(G.length, "grupo", "grupos")}${merged ? ` <span class="fd-merged" title="Respostas iguais (sem contar maiúsculas, acentos e pontuação) ou muito parecidas contam juntas">${merged} ${merged === 1 ? "juntada" : "juntadas"} (iguais ou parecidas)</span>` : ""}`;
        // the ways each group was written, as small chips under its bar
        const forms = (g) => (g.variants.length > 1 ? `<span class="fd-var" aria-label="Escrito como">${g.variants.slice(0, 6).map(([t, n]) => `<span>${esc(t)}${n > 1 ? ` <b>×${n}</b>` : ""}</span>`).join("")}${g.variants.length > 6 ? `<span>+${g.variants.length - 6}</span>` : ""}</span>` : "");
        inner = `<ul class="fd-bars fd-groups">${shownG.map((g) => formBar(g.label, g.n, list.length, mx, list.length, forms(g))).join("") || `<li class="hint">Nada com essa busca.</li>`}</ul>
          ${G.length > shownG.length ? `<button class="btn sm ghost" type="button" data-form="more" data-q="${esc(q.id)}">Ver todos os grupos (${G.length})</button>` : ""}`;
      } else {
        const shown = more ? list : list.slice(0, 8);
        inner = `<ul class="fd-texts" data-texts="${esc(q.id)}">${shown.map((r) => `<li><p>${esc(r.a[q.id]).replace(/\n/g, "<br>")}</p><small>${pollWhen(r.at)}</small></li>`).join("") || `<li class="hint">Nada com essa busca.</li>`}</ul>
          ${list.length > shown.length ? `<button class="btn sm ghost" type="button" data-form="more" data-q="${esc(q.id)}">Ver todas (${list.length})</button>` : ""}`;
      }
      const seg = given.length > 1 ? `<div class="fd-seg" role="group" aria-label="Como mostrar as respostas de ${esc(q.text)}"><button type="button" data-form="tview" data-q="${esc(q.id)}" data-v="groups" aria-pressed="${mode === "groups"}">Agrupadas</button><button type="button" data-form="tview" data-q="${esc(q.id)}" data-v="all" aria-pressed="${mode === "all"}">Todas</button></div>` : "";
      head = `<div class="fd-card-head"><h3><span class="fd-n">${i + 1}</span>${esc(q.text)}</h3>${seg}</div><p class="hint">${q2 ? "Com a busca: " : ""}${sub}${blank}</p>`;
      body = `${given.length > 5 ? `<input type="search" class="fd-q" data-q="${esc(q.id)}" placeholder="Buscar nas respostas" value="${esc((P.fdq || {})[q.id] || "")}" aria-label="Buscar nas respostas de ${esc(q.text)}">` : ""}${inner}`;
    }
    return `<section class="panel fd-card${q.type === "long" || q.type === "short" ? " is-text" : ""}">${head}${body}</section>`;
  }).join("")}</div>`;
  // one answer at a time (editors), the table view of the dashboard, and the CSV
  if (full) {
    const k = Math.min(Math.max(0, P.fdOne || 0), R.length - 1), r = R[k];
    const val = (q) => { const v = r.a[q.id]; if (v == null || v === "") return '<span class="hint">em branco</span>'; if (q.type === "single" || q.type === "select") return esc(fOptText(q, v)); if (q.type === "multi") return v.map((x) => esc(fOptText(q, x))).join(", "); return esc(String(v)).replace(/\n/g, "<br>"); };
    html += `<section class="panel fd-card fd-one"><div class="fd-one-head"><h3>Uma por uma</h3><span class="spacer"></span>
      <button class="icon-btn" type="button" data-form="one" data-v="${k - 1}" aria-label="Resposta anterior"${k ? "" : " disabled"}>‹</button><span class="hint">${k + 1} de ${R.length}</span><button class="icon-btn" type="button" data-form="one" data-v="${k + 1}" aria-label="Próxima resposta"${k < R.length - 1 ? "" : " disabled"}>›</button></div>
      <p class="hint">Enviada ${pollWhen(r.at)}${r.edited ? ` · mudada ${pollWhen(r.edited)}` : ""}</p>
      <dl>${f.questions.map((q) => `<dt>${esc(q.text)}</dt><dd>${val(q)}</dd>`).join("")}</dl>
      <div class="fd-one-foot"><button class="btn sm ghost danger" type="button" data-form="rdel" data-v="${esc(r.rid)}">${P.fdDelArm === r.rid ? "Toque de novo para excluir esta resposta" : pollIco.del + " Excluir esta resposta"}</button><span class="spacer"></span>
        <button class="btn sm" type="button" data-form="csv">Baixar planilha (.csv)</button></div></section>`;
  }
  return html;
}
function formCsv(f, R) {
  const cell = (s) => { s = String(s == null ? "" : s); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const val = (q, v) => (v == null ? "" : q.type === "single" || q.type === "select" ? fOptText(q, v) : q.type === "multi" ? v.map((x) => fOptText(q, x)).join(" | ") : v);
  const rows = [["Enviada em", "Mudada em", ...f.questions.map((q) => q.text)], ...R.slice().reverse().map((r) => [pollWhen(r.at), r.edited ? pollWhen(r.edited) : "", ...f.questions.map((q) => val(q, r.a[q.id]))])];
  downloadBlob(new Blob(["﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }), f.title.replace(/[^\w\sÀ-ú-]+/g, "").trim().slice(0, 60) + " - respostas.csv");
}

// ---------- events
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-form]"); if (!b || !state.polls) return;
  const P = state.polls, act = b.dataset.form, data = (P.formData || {})[P.form], f = (data && data.form) || (P.forms || []).find((x) => x.id === P.form);
  if (act !== "del") P.formDelArm = null; if (act !== "rdel") P.fdDelArm = null;
  if (act === "open") return formGo(b.dataset.id);
  if (act === "dash") return formGo(b.dataset.id, "dash");
  if (act === "back") { formGo(null); return loadPolls(); } // fresh counts
  if (act === "new") { P.formEdit = "new"; P.fDraft = formDraftFrom(null); P.tab = "forms"; P.fbFresh = true; renderPolls(); const t = $("[data-form-builder] input[name=title]"); if (t) t.focus(); return; }
  if (act === "cancel") { P.formEdit = null; P.fDraft = null; return renderPolls(); }
  if (act === "edit" && f) { P.formEdit = f.id; P.fDraft = formDraftFrom(f); P.fbFresh = true; return renderPolls(); }
  if (act.startsWith("q-")) {
    formReadDraft(); const Q = P.fDraft.questions, i = Number(b.dataset.i);
    if (act === "q-add") { const t = Q.length ? Q[Q.length - 1].type : "single"; Q.push({ type: t, text: "", required: false, options: fChoice(t) ? [{ text: "" }, { text: "" }] : [] }); }
    else if (act === "q-del") Q.splice(i, 1);
    else if (act === "q-dup") { const c = JSON.parse(JSON.stringify(Q[i])); delete c.id; (c.options || []).forEach((o) => delete o.id); Q.splice(i + 1, 0, c); }
    else { const k = act === "q-up" ? i - 1 : i + 1; if (k < 0 || k >= Q.length) return; [Q[i], Q[k]] = [Q[k], Q[i]]; }
    P.fbFresh = true; renderPolls();
    const qs = document.querySelectorAll(".fb-q .fb-text"), t = act === "q-add" ? qs[qs.length - 1] : act === "q-dup" ? qs[i + 1] : null;
    if (t) { t.focus(); t.scrollIntoView({ block: "center" }); }
    return;
  }
  if (act.startsWith("o-")) { // the options of a choice
    formReadDraft(); const q = P.fDraft.questions[Number(b.dataset.i)], O = q.options = q.options || [], k = Number(b.dataset.k);
    let focus = null;
    if (act === "o-add") { if (O.length >= 30) return toast("Até 30 opções."); O.push({ text: "" }); focus = O.length - 1; }
    else if (act === "o-del") O.splice(k, 1);
    else if (act === "o-other") q.other = !q.other;
    else { const j = act === "o-up" ? k - 1 : k + 1; if (j < 0 || j >= O.length) return; [O[k], O[j]] = [O[j], O[k]]; }
    P.fbFresh = true; renderPolls();
    if (focus != null) formFocusOpt(Number(b.dataset.i), focus);
    return;
  }
  if (act === "tab") { P.formTab = b.dataset.v; try { history.replaceState(null, "", "#formulario/" + encodeURIComponent(P.form) + (P.formTab === "dash" ? "/respostas" : "")); } catch (e) {} if (P.formTab === "dash") formLoad(P.form); return renderPolls(); }
  if (act === "again") { P.formAgain = P.form; return renderPolls(); }
  if (act === "again-cancel") { P.formAgain = null; return renderPolls(); }
  if (act === "copy" && f) return pollCopy(location.origin + "/#formulario/" + encodeURIComponent(f.id), "Link do formulário copiado.");
  if (act === "tview") { P.fdView = P.fdView || {}; P.fdView[b.dataset.q] = b.dataset.v; (P.fdMore || {})[b.dataset.q] = false; return renderPolls(); }
  if (act === "more") { P.fdMore = P.fdMore || {}; P.fdMore[b.dataset.q] = true; return renderPolls(); }
  if (act === "one") { P.fdOne = Number(b.dataset.v); return renderPolls(); }
  if (act === "csv" && data && data.responses) return formCsv(f, data.responses);
  if (act === "toggle" && f) {
    try { const j = await api("/api/polls?form=" + encodeURIComponent(f.id), { method: "PUT", body: JSON.stringify({ form: { ...f, closed: !f.closed } }) }); formPut(j.form); P.formData[f.id] = { form: j.form, responses: j.responses }; toast(j.form.closed ? "Formulário encerrado." : "Formulário reaberto."); }
    catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
  if (act === "del" && f) {
    if (P.formDelArm !== f.id) { P.formDelArm = f.id; return renderPolls(); }
    try { await api("/api/polls?form=" + encodeURIComponent(f.id), { method: "DELETE" }); P.forms = P.forms.filter((x) => x.id !== f.id); toast("Formulário excluído (dá para desfazer em Modificações)."); return formGo(null); }
    catch (e) { toast(errMsg(e)); }
    return;
  }
  if (act === "rdel" && f) {
    if (P.fdDelArm !== b.dataset.v) { P.fdDelArm = b.dataset.v; return renderPolls(); }
    try { const j = await api("/api/polls?form=" + encodeURIComponent(f.id) + "&resp=" + encodeURIComponent(b.dataset.v), { method: "DELETE" }); P.formData[f.id] = { form: j.form, responses: j.responses }; formPut(j.form); P.fdOne = Math.max(0, (P.fdOne || 0) - 1); toast("Resposta excluída."); }
    catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
});
document.addEventListener("submit", (ev) => {
  const t = ev.target;
  if (t.matches && t.matches("[data-form-builder]")) { ev.preventDefault(); formSave(t); }
  else if (t.matches && t.matches("[data-form-fill]")) { ev.preventDefault(); formSubmit(t); }
});
function formFocusOpt(qi, k) { const r = document.querySelectorAll(`.fb-q[data-i="${qi}"] .fb-opt-t`)[k]; if (r) r.focus(); }
document.addEventListener("keydown", (ev) => {
  const i = ev.target; if (!i.matches || !i.matches(".fb-opt-t") || ev.key !== "Enter" || ev.isComposing) return;
  ev.preventDefault(); formReadDraft();
  const qi = Number(i.closest(".fb-q").dataset.i), k = [...i.closest(".fb-opt-list").querySelectorAll(".fb-opt-t")].indexOf(i), O = state.polls.fDraft.questions[qi].options;
  if (O.length >= 30) return toast("Até 30 opções.");
  O.splice(k + 1, 0, { text: "" }); state.polls.fbFresh = true; renderPolls(); formFocusOpt(qi, k + 1);
});
document.addEventListener("paste", (ev) => {
  const i = ev.target; if (!i.matches || !i.matches(".fb-opt-t")) return;
  const lines = (ev.clipboardData ? ev.clipboardData.getData("text") : "").split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  if (lines.length < 2) return;
  ev.preventDefault(); formReadDraft();
  const qi = Number(i.closest(".fb-q").dataset.i), k = [...i.closest(".fb-opt-list").querySelectorAll(".fb-opt-t")].indexOf(i), O = state.polls.fDraft.questions[qi].options;
  const fill = O[k] && !O[k].text ? 1 : 0; // the empty row takes the first line
  if (fill) O[k].text = lines[0];
  O.splice(k + 1, 0, ...lines.slice(fill).map((t) => ({ text: t })));
  state.polls.fDraft.questions[qi].options = O.filter((o, j) => o.text || j > k).slice(0, 30);
  state.polls.fbFresh = true; renderPolls(); toast(`${lines.length} opções coladas.`);
});
document.addEventListener("change", (ev) => { // a new kind of question shows its own fields
  if (ev.target.matches && ev.target.matches(".fb-type")) { formReadDraft(); state.polls.fbFresh = true; renderPolls(); }
});
document.addEventListener("input", (ev) => { // search inside the text answers, without losing the cursor
  const i = ev.target; if (!i.matches || !i.matches(".fd-q") || !state.polls) return;
  const P = state.polls; P.fdq = P.fdq || {}; P.fdq[i.dataset.q] = i.value;
  const pos = i.selectionStart; renderPolls();
  const n = document.querySelector(`.fd-q[data-q="${i.dataset.q}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
});

document.addEventListener("input", (ev) => {
  const t = ev.target; if (!t.matches || !t.matches(".form-other-t") || t.classList.contains("form-other-sel")) return;
  const r = t.closest(".form-other").querySelector("input[type=radio], input[type=checkbox]"); if (r) r.checked = !!t.value.trim() || r.checked;
});
document.addEventListener("change", (ev) => {
  const sel = ev.target; if (!sel.matches || !sel.matches(".form-select")) return;
  const t = sel.parentElement.querySelector(`.form-other-sel[data-for="${sel.name}"]`); if (!t) return;
  t.hidden = sel.value !== FORM_OTHER; if (!t.hidden) t.focus();
});
