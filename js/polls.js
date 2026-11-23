// ---------------------------------------------------------------- "Enquetes" (Live do Tohr)
// Folders are cards that hold polls (e.g. "Premiação MAMA 2026", with one poll per category); polls can also stand alone.
// Anyone votes once per poll (an id kept in this browser; the server also limits votes per network, see api/polls.js).
// With the password: create/edit/delete folders and polls, close and reopen. Addresses: #enquetes, #enquetes/<pasta>,
// #enquete/<id> (a shared poll).
state.polls = null; // { list, folders, loading, error, dir, q, editing, fEditing, delArm, pick, more, focus, step: {folder: poll}, fmode }
const POLL_MAX = 40, POLL_SHOW = 6;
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
const pollState = () => (state.polls = state.polls || { list: [], folders: [], tab: lsGet("mujin_poll_tab", "open") });

async function loadPolls() {
  const P = pollState(); P.loading = true; P.error = ""; renderPolls();
  try {
    const j = await api("/api/polls");
    P.list = j.polls || []; P.folders = j.folders || []; P.forms = j.forms || [];
  } catch (e) { P.error = "Não foi possível carregar as enquetes agora."; }
  P.loading = false; renderPolls(); pollBadge();
}
// the tab's badge: how many open polls and forms this browser hasn't answered yet (a dot when everything open was
// answered). Looked up when the site opens and every 10 minutes, so it shows from any tab.
function pollBadge() {
  const el = $("#t-poll-badge"), P = state.polls; if (!el || !P) return;
  const voted = myVotes(), done = typeof formMine === "function" ? formMine() : {};
  const openP = (P.list || []).filter((p) => p.open), openF = (P.forms || []).filter((f) => f.open);
  const waiting = openP.filter((p) => !voted[p.id]).length + openF.filter((f) => !done[f.id]).length, open = openP.length + openF.length;
  // a red number with what this browser hasn't answered yet; nothing when everything open was answered
  el.hidden = !waiting; el.classList.remove("is-dot");
  el.textContent = waiting ? String(waiting) : "";
  el.title = waiting ? `${plural(waiting, "enquete ou formulário sem resposta", "enquetes e formulários sem resposta")}` : "";
  el.setAttribute("aria-label", el.title);
  const m = $("#mtop-badge"); // the same on the phone's ☰ button
  if (m) { m.hidden = el.hidden; m.className = el.className; m.textContent = el.textContent; m.title = el.title; }
}
async function pollPeek() {
  if (document.hidden && state.polls && state.polls.peeked) return;
  try {
    const r = await fetch("/api/polls"); if (!r.ok) return;
    const j = await r.json(), P = pollState();
    if (!P.loading) { P.list = j.polls || []; P.folders = j.folders || []; P.forms = j.forms || []; }
    P.peeked = true; pollBadge();
  } catch (e) {}
}
setTimeout(pollPeek, 1500); setInterval(pollPeek, 10 * 60000);
const pollPut = (p) => { const L = state.polls.list, i = L.findIndex((x) => x.id === p.id); if (i >= 0) L[i] = p; else L.unshift(p); };
const folderPut = (f) => { const L = state.polls.folders, i = L.findIndex((x) => x.id === f.id); if (i >= 0) L[i] = f; else L.unshift(f); };
const pollWhen = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const pollDay = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date(iso));
// <input type="datetime-local"> works in the browser's time: convert both ways
const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
// open a card (or the list, dir = null). Changes the screen right away: setting the same address again fires no
// "hashchange", e.g. after coming back from another tab while a card was open.
function pollGo(dir) {
  const P = pollState(), target = "#" + (dir ? "enquetes/" + encodeURIComponent(dir) : "enquetes");
  P.dir = dir || null;
  if (location.hash !== target) { try { history.pushState(null, "", target); } catch (e) { location.hash = target.slice(1); return; } }
  renderPolls(); window.scrollTo && window.scrollTo(0, 0);
}

const pollIco = {
  link: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  edit: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  lock: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  open: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>',
  del: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  trophy: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  folder: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>',
  image: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  arrow: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
};
// "encerra em 2 dias", "encerra em 3 h", "encerrou 02/11 20:00"
function pollLeft(p) {
  if (!p.closesAt) return "";
  const ms = Date.parse(p.closesAt) - Date.now();
  if (ms <= 0) return "encerrou " + pollWhen(p.closesAt);
  const h = ms / 36e5;
  return "encerra " + (h < 1 ? `em ${Math.max(1, Math.round(ms / 6e4))} min` : h < 48 ? `em ${Math.round(h)} h` : `em ${Math.round(h / 24)} dias`);
}

// ---------------------------------------------------------------- forms
function pollFormHtml(p) {
  const P = state.polls, opts = p ? p.options.map((o) => o.text).join("\n") : "", folder = p ? p.folder || "" : P.dir || "";
  return `<form class="poll-form" data-poll-form="${p ? esc(p.id) : ""}">
    <label class="field"><span>${folder ? "Categoria ou pergunta" : "Pergunta"}</span><input type="text" name="q" maxlength="200" required value="${p ? esc(p.question) : ""}" placeholder="${folder ? "Ex.: Música do ano" : "Ex.: Qual anime vemos depois?"}"></label>
    <label class="field"><span>Opções <small>(uma por linha, de 2 a ${POLL_MAX})</small> <small class="poll-count" data-poll-count>${p ? p.options.length : 0}/${POLL_MAX}</small></span><textarea name="o" rows="${Math.min(14, Math.max(5, p ? p.options.length + 1 : 5))}" required placeholder="${folder ? "IU — Shh..&#10;NewJeans — Supernatural&#10;aespa — Supernova" : "Naruto&#10;Frieren&#10;One Piece"}">${esc(opts)}</textarea></label>
    ${p ? `<p class="hint">Mudar o texto de uma opção mantém os votos dela; apagar a linha apaga a opção.</p>` : ""}
    <div class="poll-form-row">
      <label class="field"><span>Card</span><select name="f"><option value="">Nenhum (enquete avulsa)</option>${P.folders.map((f) => `<option value="${esc(f.id)}"${f.id === folder ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select></label>
      <label class="field"><span>Encerra em <small>(opcional)</small></span><input type="datetime-local" name="c" value="${p ? esc(toLocalInput(p.closesAt)) : ""}"></label>
    </div>
    <label class="check poll-pub" data-poll-pub${folder ? " hidden" : ""}><input type="checkbox" name="r"${p && p.results === "hidden" ? "" : " checked"}> Mostrar o resultado para quem não está logado <small>(depois de votar ou quando encerrar)</small></label>
    <p class="hint poll-pub-card" data-poll-pub-card${folder ? "" : " hidden"}>Quem vê o resultado é definido no card.</p>
    <div class="poll-form-act"><button class="btn sm primary" type="submit">${p ? "Salvar" : folder ? "Criar categoria" : "Criar enquete"}</button><button class="btn sm ghost" type="button" data-poll="cancel">Cancelar</button></div>
  </form>`;
}
function folderFormHtml(f) {
  return `<form class="poll-form" data-folder-form="${f ? esc(f.id) : ""}">
    <label class="field"><span>Nome do card</span><input type="text" name="n" maxlength="80" required value="${f ? esc(f.name) : ""}" placeholder="Ex.: Premiação MAMA 2026"></label>
    <label class="field"><span>Descrição <small>(opcional)</small></span><textarea name="d" rows="3" maxlength="400" placeholder="Ex.: Vote nos seus favoritos em cada categoria!">${f ? esc(f.desc || "") : ""}</textarea></label>
    <label class="check poll-pub"><input type="checkbox" name="r"${f && f.results === "hidden" ? "" : " checked"}> Mostrar o resultado para quem não está logado <small>(vale para todas as categorias do card)</small></label>
    <div class="poll-form-act"><button class="btn sm primary" type="submit">${f ? "Salvar card" : "Criar card"}</button><button class="btn sm ghost" type="button" data-poll="fcancel">Cancelar</button></div>
  </form>`;
}

// ---------------------------------------------------------------- a poll
function pollCardHtml(p, mine, inFolder) {
  const P = state.polls, voted = mine[p.id], pick = P.pick[p.id], step = inFolder === "step", more = step || P.more.has(p.id);
  if (P.editing === p.id) return `<article class="panel poll-card is-editing" id="poll-${esc(p.id)}">${pollFormHtml(p)}</article>`;
  const left = pollLeft(p), f = !inFolder && p.folder && P.folders.find((x) => x.id === p.folder);
  const status = !p.open ? `<span class="poll-st closed">Encerrada</span>`
    : `<span class="poll-st open"><i class="poll-dot"></i>${left ? esc(left.replace(/^encerra em /, "mais ")) : "Aberta"}</span>`;
  const voting = p.open && !voted;
  let body;
  if (voting) {
    const opts = more ? p.options : p.options.slice(0, POLL_SHOW);
    body = `${p.options.length > 12 ? `<input type="search" class="poll-filter" data-poll-filter="${esc(p.id)}" placeholder="Filtrar as ${p.options.length} opções" aria-label="Filtrar opções">` : ""}<div class="poll-opts" role="radiogroup" aria-label="${esc(p.question)}">${opts.map((o) => `<button class="poll-opt${pick === o.id ? " on" : ""}" type="button" role="radio" aria-checked="${pick === o.id}" data-poll="pick" data-id="${esc(p.id)}" data-o="${esc(o.id)}"><i class="poll-radio"></i><span>${esc(o.text)}</span></button>`).join("")}</div>
      ${step ? "" : pollMoreBtn(p, more)}
      <div class="poll-vote-row"><button class="btn sm primary" type="button" data-poll="vote" data-id="${esc(p.id)}"${pick ? "" : " disabled"}>Votar</button><span class="hint">${pick ? "Confira e confirme: não dá para mudar depois." : "Escolha uma opção."}</span></div>
      ${state.canEdit && p.total ? `<details class="poll-peek"><summary>Ver parcial</summary>${pollResHtml(p, voted, true)}</details>` : ""}`;
  } else if (p.hiddenResults) { // results only for who edits: show the options, and your vote
    body = `<ol class="poll-res is-hidden">${p.options.map((o) => `<li class="${o.id === voted ? "mine" : "zero"}"><span class="poll-txt">${esc(o.text)}${o.id === voted ? ` <small>seu voto</small>` : ""}</span></li>`).join("")}</ol>
      <p class="poll-hidden-note">${pollIco.lock} O resultado desta enquete não é divulgado aqui.</p>`;
  } else body = pollResHtml(p, voted, more) + (step ? "" : pollMoreBtn(p, more));
  const meta = [p.total == null ? "" : plural(p.total, "voto", "votos"), state.canEdit && p.rule === "hidden" ? "resultado oculto do público" : "", voted ? "você votou" : "", p.open && left ? left : "", inFolder ? "" : "criada " + pollDay(p.createdAt)].filter(Boolean);
  const tools = `<div class="poll-tools">
      <button class="icon-btn" type="button" data-poll="link" data-id="${esc(p.id)}" title="Copiar link" aria-label="Copiar link">${pollIco.link}</button>
      ${!inFolder && !p.hiddenResults && (voted || !p.open || state.canEdit) ? `<button class="icon-btn" type="button" data-poll="shot" data-id="${esc(p.id)}" data-m="poll" title="Compartilhar o resultado como imagem" aria-label="Compartilhar o resultado como imagem">${pollIco.image}</button>` : ""}
      ${state.canEdit ? `<button class="icon-btn" type="button" data-poll="edit" data-id="${esc(p.id)}" title="Editar" aria-label="Editar">${pollIco.edit}</button>
      <button class="icon-btn" type="button" data-poll="toggle" data-id="${esc(p.id)}" title="${p.closed ? "Reabrir" : "Encerrar agora"}" aria-label="${p.closed ? "Reabrir" : "Encerrar agora"}">${p.closed ? pollIco.open : pollIco.lock}</button>
      ${P.delArm === p.id ? `<button class="btn sm danger-solid" type="button" data-poll="del" data-id="${esc(p.id)}">Excluir mesmo?</button>` : `<button class="icon-btn danger" type="button" data-poll="del" data-id="${esc(p.id)}" title="Excluir" aria-label="Excluir">${pollIco.del}</button>`}` : ""}</div>`;
  return `<article class="panel poll-card${p.open ? "" : " is-closed"}${voting ? " is-voting" : ""}${step ? " is-step" : ""}" id="poll-${esc(p.id)}">
    <div class="poll-head"><div class="poll-title">${f ? `<button class="poll-folder" type="button" data-poll="dir" data-v="${esc(f.id)}" title="Abrir o card">${esc(f.name)}</button>` : ""}<h2>${esc(p.question)}</h2></div>${status}</div>
    ${body}
    <div class="poll-foot"><span class="hint">${meta.map(esc).join(" · ")}</span>${tools}</div></article>`;
}
function pollMoreBtn(p, more) {
  return p.options.length > POLL_SHOW ? `<button class="poll-more" type="button" data-poll="more" data-id="${esc(p.id)}" aria-expanded="${more}">${more ? "Mostrar menos" : `Mostrar todas as ${p.options.length} opções`}</button>` : "";
}
// results: most voted first (ties keep the poll's order); the winner of an ended poll gets a trophy
function pollResHtml(p, voted, all) {
  const max = Math.max(0, ...p.options.map((o) => o.votes));
  let list = p.options.map((o, i) => ({ ...o, i })).sort((a, b) => b.votes - a.votes || a.i - b.i);
  if (!all) { const cut = list.slice(0, POLL_SHOW); if (voted && !cut.some((o) => o.id === voted)) { const m = list.find((o) => o.id === voted); if (m) cut[cut.length - 1] = m; } list = cut; }
  return `<ol class="poll-res">${list.map((o) => {
    const pct = p.total ? Math.round((o.votes / p.total) * 100) : 0, top = o.votes && o.votes === max;
    return `<li class="${o.id === voted ? "mine" : ""}${top ? " top" : ""}${o.votes ? "" : " zero"}"><div class="poll-bar" style="--w:${pct}%"></div>
      <span class="poll-txt">${top && !p.open ? `<span class="poll-win" title="Mais votada">${pollIco.trophy}</span>` : ""}${esc(o.text)}${o.id === voted ? ` <small>seu voto</small>` : ""}</span><span class="poll-num"><b>${pct}%</b> <small>${plural(o.votes, "voto", "votos")}</small></span></li>`;
  }).join("")}</ol>`;
}

// ---------------------------------------------------------------- folders
// a folder's polls in the order they were created (the order of the show's categories)
const folderPolls = (fid) => state.polls.list.filter((p) => p.folder === fid).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
function folderStats(f, mine) {
  const polls = folderPolls(f.id), open = polls.filter((p) => p.open);
  const voted = open.filter((p) => mine[p.id]).length;
  return { polls, open: open.length, voted, waiting: open.length - voted, votes: polls.reduce((n, p) => n + (p.total || 0), 0), hidden: polls.some((p) => p.hiddenResults) || f.results === "hidden" && !state.canEdit };
}
// ---------------------------------------------------------------- the list: one kind of tile for cards, polls and forms
// { kind: "card" | "poll" | "form", act/id (what opens it), title, desc, status: [cls, text], meta: [..], prog (0..100),
//   lead (a line in bold, e.g. who is ahead), cta, extra (buttons under the tile, for editors) }
const PT_KIND = { card: ["Card", "trophy"], poll: ["Enquete", "poll"], form: ["Formulário", "form"] };
function ptTile(t) {
  const [kindLabel] = PT_KIND[t.kind], ic = t.kind === "card" ? pollIco.trophy : t.kind === "form" ? formIco : '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>';
  // every tile has the same rows in the same places (empty ones keep their room), so a row of tiles lines up
  return `<article class="panel pt pt-${t.kind}${t.closed ? " is-closed" : ""}${t.waiting ? " is-waiting" : ""}" id="${esc(t.domId || "")}">
    <button class="pt-main" type="button" ${t.open} aria-label="${esc(kindLabel + ": " + t.title + (t.status ? " · " + t.status[1] : ""))}">
      <span class="pt-top"><span class="pt-ic" aria-hidden="true">${ic}</span><span class="pt-kind">${kindLabel}</span>${t.status ? `<span class="poll-st ${t.status[0]}">${t.status[0] === "open" ? '<i class="poll-dot"></i>' : ""}${esc(t.status[1])}</span>` : ""}</span>
      <b class="pt-title">${esc(t.title)}</b>
      <span class="pt-desc${t.desc ? "" : " is-empty"}">${t.desc ? esc(t.desc) : "&nbsp;"}</span>
      <span class="pt-lead${t.lead ? "" : " is-empty"}">${t.lead || "&nbsp;"}</span>
      <span class="pf-prog pt-prog${t.prog == null ? " is-none" : ""}" aria-hidden="true"><i style="--w:${t.prog || 0}%"></i></span>
    </button>
    <div class="pt-foot"><span class="pt-meta">${t.meta.filter(Boolean).map(esc).join(" · ")}</span>${t.extra || ""}<button class="pt-cta" type="button" ${t.open} tabindex="-1" aria-hidden="true">${esc(t.cta)} ${pollIco.arrow}</button></div>
  </article>`;
}
function pollTileHtml(p, mine) {
  const voted = mine[p.id], left = pollLeft(p);
  const top = !p.hiddenResults && p.total ? p.options.slice().sort((a, b) => b.votes - a.votes)[0] : null;
  return ptTile({ kind: "poll", domId: "poll-" + p.id, open: `data-poll="one" data-id="${esc(p.id)}"`, title: p.question, closed: !p.open, waiting: p.open && !voted,
    status: !p.open ? ["closed", "Encerrada"] : voted ? ["done", "Você votou"] : ["open", left ? left.replace(/^encerra em /, "mais ") : "Aberta"],
    desc: p.options.slice(0, 4).map((o) => o.text).join(" · ") + (p.options.length > 4 ? ` · +${p.options.length - 4}` : ""),
    lead: top && (voted || !p.open || state.canEdit) ? `${p.open ? "Na frente" : "Venceu"}: <b>${esc(top.text)}</b> <small>${p.total ? Math.round((top.votes / p.total) * 100) : 0}%</small>` : "",
    meta: [plural(p.options.length, "opção", "opções"), p.total == null ? "" : plural(p.total, "voto", "votos")],
    cta: p.open && !voted ? "Votar" : p.hiddenResults ? "Abrir" : "Ver resultado" });
}
function folderCardHtml(f, mine) {
  const s = folderStats(f, mine), pct = s.open ? Math.round((s.voted / s.open) * 100) : 0;
  return ptTile({ kind: "card", open: `data-poll="dir" data-v="${esc(f.id)}"`, title: f.name, desc: f.desc || "", closed: !s.open && s.polls.length > 0, waiting: s.waiting > 0,
    status: s.waiting ? ["open", `${s.waiting} esperando seu voto`] : s.open ? ["done", "Você votou em tudo"] : ["closed", s.polls.length ? "Encerrada" : "Vazia"],
    prog: s.open ? pct : null, lead: s.open ? `Você votou em <b>${s.voted}</b> de ${s.open}` : "",
    meta: [plural(s.polls.length, "categoria", "categorias"), s.open && s.open < s.polls.length ? `${s.open} abertas` : "", s.hidden ? "" : plural(s.votes, "voto", "votos")],
    cta: s.open || !s.polls.length || s.hidden ? "Abrir" : "Ver resultado" });
}
const pollTileInCard = (p, mine) => pollTileHtml(p, mine).split(`data-poll="one" data-id="${esc(p.id)}"`).join(`data-poll="dir" data-v="${esc(p.folder)}"`);
function folderViewHtml(f, mine) {
  const P = state.polls, s = folderStats(f, mine), pct = s.open ? Math.round((s.voted / s.open) * 100) : 0;
  const head = P.fEditing === f.id ? `<div class="panel poll-fhead is-editing">${folderFormHtml(f)}</div>`
    : `<div class="panel poll-fhead">
      <div class="pfh-main"><span class="pf-ic big">${pollIco.trophy}</span><div class="pfh-txt"><h2>${esc(f.name)}</h2>${f.desc ? `<p class="pf-desc">${esc(f.desc)}</p>` : ""}
        <p class="pf-meta">${plural(s.polls.length, "categoria", "categorias")}${s.hidden ? "" : " · " + plural(s.votes, "voto", "votos")}${state.canEdit && f.results === "hidden" ? " · resultado oculto do público" : ""}${s.open ? ` · você votou em ${s.voted} de ${s.open}` : ""}</p>
        ${s.open ? `<span class="pf-prog"><i style="--w:${pct}%"></i></span>` : ""}</div></div>
      <div class="pfh-tools">
        <button class="btn sm ghost" type="button" data-poll="flink" data-v="${esc(f.id)}">${pollIco.link} Copiar link</button>
        ${s.polls.some((p) => mine[p.id]) ? `<button class="btn sm ghost" type="button" data-poll="shot" data-v="${esc(f.id)}" data-m="mine">${pollIco.image} Imagem dos meus votos</button>` : ""}
        ${s.polls.length && pollCanSeeAll(s.polls, mine) ? `<button class="btn sm ghost" type="button" data-poll="shot" data-v="${esc(f.id)}" data-m="result">${pollIco.image} Imagem do resultado</button>` : ""}
        ${state.canEdit ? `<button class="btn sm ghost" type="button" data-poll="fedit" data-v="${esc(f.id)}">${pollIco.edit} Editar card</button>
        ${s.polls.length ? `<button class="btn sm ghost" type="button" data-poll="fclose" data-v="${esc(f.id)}">${s.open ? pollIco.lock + " Encerrar todas" : pollIco.open + " Reabrir todas"}</button>` : ""}
        ${P.delArm === "f:" + f.id ? `<button class="btn sm danger-solid" type="button" data-poll="fdel" data-v="${esc(f.id)}">Excluir o card${s.polls.length ? ` e ${plural(s.polls.length, "categoria", "categorias")}` : ""}?</button>` : `<button class="btn sm ghost danger" type="button" data-poll="fdel" data-v="${esc(f.id)}">${pollIco.del} Excluir</button>`}` : ""}
      </div></div>`;
  return `<a class="poll-back" href="#enquetes" data-poll="up">← Enquetes e pesquisas</a>${head}
    ${state.canEdit ? (P.editing === "new" ? `<article class="panel poll-card is-editing poll-new-card"><h2 class="poll-form-title">Nova categoria</h2>${pollFormHtml(null)}</article>` : `<div class="poll-new"><button class="btn sm primary" type="button" data-poll="new">+ Nova categoria</button></div>`) : ""}
    ${s.polls.length ? folderBodyHtml(f, s.polls, mine) : pollEmpty(state.canEdit ? "Crie a primeira categoria em “+ Nova categoria”." : "As categorias aparecem aqui assim que forem abertas.", "Nenhuma categoria ainda.")}`;
}
// Many categories: one at a time, with an index of all of them (✓ for the ones voted), or a compact summary list.
function folderBodyHtml(f, polls, mine) {
  const P = state.polls, mode = P.fmode === "list" ? "list" : "step";
  const waiting = (p) => p.open && !mine[p.id];
  const tabs = `<div class="seg pstep-mode" role="group" aria-label="Como ver"><button type="button" data-poll="fmode" data-v="step" aria-pressed="${mode === "step"}" class="${mode === "step" ? "on" : ""}">Uma por uma</button><button type="button" data-poll="fmode" data-v="list" aria-pressed="${mode === "list"}" class="${mode === "list" ? "on" : ""}">Resumo</button></div>`;
  if (mode === "list") {
    return tabs + `<ol class="pstep-list">${polls.map((p, i) => {
      const my = mine[p.id] && p.options.find((o) => o.id === mine[p.id]);
      const lead = (!p.open || mine[p.id] || state.canEdit) && p.total ? p.options.reduce((a, b) => (b.votes > a.votes ? b : a)) : null;
      return `<li><button type="button" class="pstep-row${waiting(p) ? " todo" : ""}" data-poll="step" data-v="${esc(f.id)}" data-id="${esc(p.id)}">
        <span class="pstep-n">${mine[p.id] ? "✓" : i + 1}</span>
        <span class="pstep-q"><b>${esc(p.question)}</b><small>${waiting(p) ? "Falta votar" : my ? "Seu voto: " + esc(my.text) : p.open ? "Aberta" : "Encerrada"}</small></span>
        <span class="pstep-lead">${lead ? `${p.open ? "Liderando" : "Vencedora"}: <b>${esc(lead.text)}</b> ${Math.round((lead.votes / p.total) * 100)}%` : `<small>${plural(p.options.length, "opção", "opções")}</small>`}</span>
        ${pollIco.arrow}</button></li>`;
    }).join("")}</ol>`;
  }
  let cur = polls.find((p) => p.id === P.step[f.id]) || polls.find(waiting) || polls[0];
  P.step[f.id] = cur.id; // stay on it after voting, to see the result before moving on
  const i = polls.indexOf(cur), prev = polls[i - 1], next = polls[i + 1];
  const nextTodo = polls.slice(i + 1).find(waiting) || polls.slice(0, i).find(waiting);
  const done = mine[cur.id] || !cur.open;
  const after = !done ? "" : nextTodo
    ? `<button class="btn primary pstep-next" type="button" data-poll="step" data-v="${esc(f.id)}" data-id="${esc(nextTodo.id)}">Próxima categoria: ${esc(nextTodo.question)} ${pollIco.arrow}</button>`
    : polls.some((p) => p.open) ? `<div class="pstep-done"><b>Você votou em todas as categorias abertas!</b> <button class="btn sm" type="button" data-poll="fmode" data-v="list">Ver o resumo dos seus votos</button></div>` : "";
  return tabs + `<div class="pstep">
    <nav class="pstep-nav" aria-label="Categorias">${polls.map((p, j) => `<button type="button" class="pstep-item${p === cur ? " on" : ""}${waiting(p) ? " todo" : ""}${p.open ? "" : " closed"}" data-poll="step" data-v="${esc(f.id)}" data-id="${esc(p.id)}"${p === cur ? ' aria-current="step"' : ""} title="${esc(p.question)}"><span class="pstep-n">${mine[p.id] ? "✓" : j + 1}</span><span class="pstep-q">${esc(p.question)}</span></button>`).join("")}</nav>
    <div class="pstep-main" id="pstep-main">
      <div class="pstep-top"><span class="pstep-count">Categoria <b>${i + 1}</b> de ${polls.length}</span><span class="spacer"></span>
        <button class="btn sm ghost" type="button" data-poll="step" data-v="${esc(f.id)}" data-id="${prev ? esc(prev.id) : ""}"${prev ? "" : " disabled"} aria-label="Categoria anterior">← Anterior</button>
        <button class="btn sm ghost" type="button" data-poll="step" data-v="${esc(f.id)}" data-id="${next ? esc(next.id) : ""}"${next ? "" : " disabled"} aria-label="Próxima categoria">Próxima →</button></div>
      ${pollCardHtml(cur, mine, "step")}
      ${after}
    </div></div>`;
}
// results of a whole card can be shown once you voted in every open category, it ended, or you edit
const pollCanSeeAll = (polls, mine) => state.canEdit || (!polls.some((p) => p.hiddenResults) && polls.every((p) => !p.open || mine[p.id]));

// ---------------------------------------------------------------- share as an image
// Same dark look as the other share images (.agh-shot), drawn by agShot (agenda-export.js) and shown in its window.
function pollShotParts(t) {
  const P = state.polls, mine = myVotes(), today = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(new Date());
  const bars = (p, n) => {
    const max = Math.max(0, ...p.options.map((o) => o.votes));
    return `<ol class="ps-res">${p.options.slice().sort((a, b) => b.votes - a.votes).slice(0, n).map((o) => {
      const pct = p.total ? Math.round((o.votes / p.total) * 100) : 0;
      return `<li class="${o.votes && o.votes === max ? "top" : ""}"><i style="width:${pct}%"></i><span>${o.votes && o.votes === max && !p.open ? "🏆 " : ""}${esc(o.text)}</span><b>${pct}%</b></li>`;
    }).join("")}</ol>`;
  };
  const head = (kicker, title, sub) => `<div class="agh-shot-head"><div><p>${esc(kicker)}</p><h1>${esc(title)}</h1><p class="agh-shot-sub">${esc(sub)}</p></div><img src="/assets/img/tohr.jpg" alt="" width="52" height="52"></div>`;
  const foot = (path) => `<p class="agh-shot-foot"><span>${esc(today)}</span><span>central-do-tohr.vercel.app/#${esc(path)}</span></p>`;
  const file = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w -]+/g, "").trim().slice(0, 60) + ".png";
  if (t.m === "poll") {
    const p = P.list.find((x) => x.id === t.id);
    const html = head("Central do Tohr · Enquete", p.question, `${p.open ? "Resultado parcial" : "Resultado final"} · ${plural(p.total, "voto", "votos")}`)
      + `<div class="ps-one">${bars(p, 10)}</div>` + foot("enquete/" + p.id);
    return { html, name: file("Enquete " + p.question), title: "Resultado da enquete", alt: "Resultado da enquete " + p.question,
      caption: `📊 ${p.open ? "Parcial" : "Resultado"} da enquete: ${p.question}`, url: location.origin + "/#enquete/" + p.id };
  }
  const f = P.folders.find((x) => x.id === t.v), polls = folderPolls(f.id), url = location.origin + "/#enquetes/" + f.id;
  if (t.m === "mine") {
    const done = polls.filter((p) => mine[p.id]);
    const html = head("Central do Tohr · Meus votos", f.name, `Votei em ${done.length} de ${plural(polls.length, "categoria", "categorias")}`)
      + `<div class="ps-grid ps-mine">${polls.map((p) => { const o = p.options.find((x) => x.id === mine[p.id]); return `<div class="ps-cat${o ? "" : " none"}"><small>${esc(p.question)}</small><b>${o ? esc(o.text) : "—"}</b></div>`; }).join("")}</div>` + foot("enquetes/" + f.id);
    return { html, name: file("Meus votos " + f.name), title: "Meus votos", alt: "Meus votos em " + f.name, caption: `🗳️ Meus votos em ${f.name}. E os seus?`, url };
  }
  const ended = polls.every((p) => !p.open), votes = polls.reduce((n, p) => n + p.total, 0);
  const html = head("Central do Tohr · " + (ended ? "Resultado final" : "Resultado parcial"), f.name, `${plural(polls.length, "categoria", "categorias")} · ${plural(votes, "voto", "votos")}`)
    + `<div class="ps-grid">${polls.map((p) => `<div class="ps-cat"><small>${esc(p.question)}</small>${p.total ? bars(p, 3) : `<p class="ps-empty">Sem votos</p>`}</div>`).join("")}</div>` + foot("enquetes/" + f.id);
  return { html, name: file((ended ? "Resultado " : "Parcial ") + f.name), title: ended ? "Resultado final" : "Resultado parcial", alt: "Resultado de " + f.name,
    caption: `📊 ${ended ? "Resultado final" : "Parcial"}: ${f.name}`, url };
}
async function pollShare(btn, t) {
  const parts = pollShotParts(t), cls = "agh-shot poll-shot" + (t.m === "poll" ? " is-one" : "");
  const make = () => agShot(cls, parts.html, parts.name, "#121418");
  if (!isTouch()) { agImgOpen(null, btn, { make, title: parts.title, alt: parts.alt, caption: parts.caption, url: parts.url }); return; }
  btn.disabled = true; toast("Gerando a imagem…");
  try {
    const img = await make();
    if (agCanShareFile(img.file)) {
      try { await navigator.share({ files: [img.file], text: parts.caption + "\n" + parts.url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    agDownload(img); toast("Imagem salva.");
  } catch (e) { console.warn("poll image", e); toast("Não foi possível gerar a imagem agora. Tente de novo."); }
  finally { btn.disabled = false; }
}
const pollEmpty = (sub, title) => `<div class="poll-empty">${pollIco.trophy.replace('class="i"', 'class="i big"')}<p><b>${esc(title)}</b><br><span class="hint">${esc(sub)}</span></p></div>`;

// ---------------------------------------------------------------- the page
function renderPolls() {
  const el = $("#poll-body"); if (!el) return;
  const P = pollState(), mine = myVotes();
  if (P.fdMode == null) P.fdMode = lsGet("mujin_fd_mode", "groups") === "all" ? "all" : "groups";
  if (typeof formReadDraft === "function" && !P.fbFresh) formReadDraft(); // a form being built keeps what was typed
  P.fbFresh = false;
  P.forms = P.forms || [];
  if (P.form) { el.innerHTML = formPageHtml(); return; } // one form: Responder | Respostas
  P.pick = P.pick || {}; P.more = P.more || new Set(); P.folders = P.folders || []; P.step = P.step || {};
  // a shared poll inside a folder: open its folder
  if (P.focus && !P.loading) { const fp = P.list.find((p) => p.id === P.focus); if (fp && !(fp.folder && P.folders.some((f) => f.id === fp.folder))) { P.one = fp.id; P.dir = null; } if (fp && fp.folder && P.folders.some((f) => f.id === fp.folder)) { P.dir = fp.folder; P.step = P.step || {}; P.step[fp.folder] = fp.id; P.fmode = "step"; try { history.replaceState(null, "", "#enquetes/" + encodeURIComponent(fp.folder)); } catch (e) {} } }
  const dir = P.dir && P.folders.find((f) => f.id === P.dir);
  if (P.dir && !dir && !P.loading) P.dir = null;
  if (!$("#v-enquetes").hidden) document.title = (dir ? dir.name + " · " : "") + "Enquetes e pesquisas · Central do Tohr";
  if (!P.list.length && !P.folders.length && P.loading) {
    el.innerHTML = `<div class="poll-grid">${'<article class="panel poll-card poll-skel"><i></i><i></i><i></i><i></i></article>'.repeat(2)}</div>`; return;
  }
  const err = P.error ? `<p class="err">${esc(P.error)}</p>` : "";
  if (dir) { el.innerHTML = err + folderViewHtml(dir, mine); return pollFocus(); }
  // one poll on its own page (a tile in the list was opened, or a shared link)
  const one = P.one && P.list.find((p) => p.id === P.one);
  if (P.one && !one && !P.loading) P.one = null;
  if (one) { el.innerHTML = `${err}<a class="poll-back" href="#enquetes" data-poll="up">← Enquetes e pesquisas</a><div class="poll-one">${pollCardHtml(one, mine, false)}</div>`; return pollFocus(); }
  const q = normText(P.q || "");
  const loose = P.list.filter((p) => !p.folder || !P.folders.some((f) => f.id === p.folder));
  const fDone = typeof formMine === "function" ? formMine() : {};
  const waiting = P.list.filter((p) => p.open && !mine[p.id]).length + (P.forms || []).filter((f) => f.open && !fDone[f.id]).length;
  const bar = `<div class="poll-bar-top"><span class="hint">${waiting ? `${plural(waiting, "votação ou pesquisa esperando", "votações e pesquisas esperando")} a sua resposta` : P.list.length || (P.forms || []).length ? "Você já respondeu tudo o que está aberto." : ""}</span>
    <span class="spacer"></span>
    ${P.list.length + (P.forms || []).length > 4 ? `<input type="search" id="poll-q" placeholder="Buscar enquete, card ou formulário" aria-label="Buscar enquete, card ou formulário" value="${esc(P.q || "")}">` : ""}
    ${state.canEdit ? `<button class="btn sm" type="button" data-poll="fnew">${pollIco.folder} Novo card</button><button class="btn sm" type="button" data-form="new">${formIco} Novo formulário</button><button class="btn sm primary" type="button" data-poll="new">+ Nova enquete</button>` : ""}</div>`;
  const forms = `${state.canEdit && P.fEditing === "new" ? `<article class="panel poll-card is-editing poll-new-card"><h2 class="poll-form-title">Novo card</h2><p class="hint">Um card reúne várias enquetes, por exemplo uma premiação com uma enquete para cada categoria.</p>${folderFormHtml(null)}</article>` : ""}
    ${state.canEdit && P.editing === "new" ? `<article class="panel poll-card is-editing poll-new-card"><h2 class="poll-form-title">Nova enquete</h2>${pollFormHtml(null)}</article>` : ""}
    ${state.canEdit && P.formEdit === "new" ? `<article class="panel poll-card is-editing poll-new-card fb-card"><h2 class="poll-form-title">Novo formulário</h2>${formBuilderHtml()}</article>` : ""}`;
  const formsF = P.forms || [], fMine = typeof formMine === "function" ? formMine() : {};
  if (q) { // search everything, folders included
    const hits = P.list.filter((p) => normText([p.question, ...p.options.map((o) => o.text), (P.folders.find((f) => f.id === p.folder) || {}).name || ""].join(" ")).includes(q));
    const fh = formsF.filter((f) => normText([f.title, f.desc, ...f.questions.map((x) => x.text)].join(" ")).includes(q)), cards = P.folders.filter((f) => normText(f.name + " " + (f.desc || "")).includes(q));
    const tiles = [...cards.map((f) => folderCardHtml(f, mine)), ...hits.map((p) => (p.folder && P.folders.some((f) => f.id === p.folder) ? pollTileInCard(p, mine) : pollTileHtml(p, mine))), ...fh.map((f) => formTileHtml(f, fMine))];
    el.innerHTML = bar + forms + err + (tiles.length ? `<div class="poll-grid pt-grid">${tiles.join("")}</div>` : pollEmpty("Tente outra palavra.", "Nada encontrado."));
    return pollFocus();
  }
  // two tabs: what can still be voted on, and what has ended
  const fOpen = (f) => { const st = folderStats(f, mine); return st.open > 0 || (!st.polls.length && state.canEdit); };
  const fClosed = (f) => { const st = folderStats(f, mine); return st.polls.length > 0 && st.open === 0; };
  const tab = P.tab === "closed" ? "closed" : "open";
  const nOpen = P.folders.filter(fOpen).length + loose.filter((p) => p.open).length + formsF.filter((f) => f.open).length, nClosed = P.folders.filter(fClosed).length + loose.filter((p) => !p.open).length + formsF.filter((f) => !f.open).length;
  const folders = P.folders.filter(tab === "open" ? fOpen : fClosed).sort((a, b) => folderStats(b, mine).waiting - folderStats(a, mine).waiting);
  const polls = loose.filter((p) => (tab === "open" ? p.open : !p.open)).sort((a, b) => !!mine[a.id] - !!mine[b.id]);
  const tabs = `<div class="poll-tabs" role="tablist" aria-label="Enquetes">
    <button type="button" role="tab" data-poll="tab" data-v="open" aria-selected="${tab === "open"}">Em aberto <small>${nOpen}</small></button>
    <button type="button" role="tab" data-poll="tab" data-v="closed" aria-selected="${tab === "closed"}">Encerradas <small>${nClosed}</small></button></div>`;
  // cards, polls and forms together, as the same kind of tile: what waits for you first, then the newest
  const fList = formsF.filter((f) => (tab === "open" ? f.open : !f.open));
  const tiles = [...folders.map((f) => ({ html: folderCardHtml(f, mine), wait: folderStats(f, mine).waiting > 0, at: f.createdAt })),
    ...polls.map((p) => ({ html: pollTileHtml(p, mine), wait: p.open && !mine[p.id], at: p.createdAt })),
    ...fList.map((f) => ({ html: formTileHtml(f, fMine), wait: f.open && !fMine[f.id], at: f.createdAt }))].sort((a, b) => b.wait - a.wait || String(b.at).localeCompare(String(a.at)));
  el.innerHTML = `${bar}${forms}${err}${tabs}
    ${tiles.length ? `<div class="poll-grid pt-grid">${tiles.map((x) => x.html).join("")}</div>` : ""}
    ${!tiles.length && !P.loading ? (tab === "open"
      ? pollEmpty(state.canEdit ? "Crie um card (ex.: uma premiação com várias categorias), uma enquete ou um formulário." : nClosed ? "Veja os resultados na aba Encerradas." : "Quando o Tohr abrir uma votação ou pesquisa, ela aparece aqui.", "Nada aberto agora.")
      : pollEmpty("Quando uma votação ou pesquisa terminar, ela fica guardada aqui.", "Nada encerrado ainda.")) : ""}`;
  pollFocus();
}
function pollFocus() {
  const P = state.polls; if (!P.focus || P.loading) return;
  const c = document.getElementById("poll-" + P.focus); P.focus = null;
  if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); c.classList.add("flash"); setTimeout(() => c.classList.remove("flash"), 2200); }
}

// ---------------------------------------------------------------- actions
async function pollVote(id, opt, btn) {
  if (!opt) return;
  for (const b of document.querySelectorAll(`#poll-${CSS.escape(id)} button`)) b.disabled = true;
  if (btn) { btn.classList.add("busy"); btn.textContent = "Enviando…"; }
  let r, j = null;
  try { r = await fetch("/api/polls?id=" + encodeURIComponent(id), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vote: opt, voter: pollVoter() }) }); j = await r.json(); }
  catch (e) { toast("Sem conexão. Tente votar de novo."); renderPolls(); return; }
  if (j && j.poll) pollPut(j.poll);
  delete state.polls.pick[id];
  if (r.ok) {
    setMyVote(id, opt); pollBadge();
    const p = state.polls.list.find((x) => x.id === id), mine = myVotes();
    const next = p && p.folder && state.polls.list.filter((x) => x.folder === p.folder && x.open && !mine[x.id]).length;
    toast(p && p.hiddenResults ? (next ? `Voto registrado! ${next === 1 ? "Falta 1 categoria" : `Faltam ${next} categorias`} neste card.` : "Voto registrado!") : next ? `Voto registrado! ${next === 1 ? "Falta 1 categoria" : `Faltam ${next} categorias`} neste card.` : "Voto registrado! Veja como está a votação.");
  } else {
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
  // keep each option's id when its line is still there (same text, or same position), so the votes stay
  const options = lines.map((text, i) => {
    if (!prev) return text;
    const same = prev.options.find((o) => o.text === text) || prev.options[i];
    return same ? { id: same.id, text } : text;
  });
  const ids = new Set();
  for (const o of options) if (typeof o === "object") { if (ids.has(o.id)) delete o.id; else ids.add(o.id); }
  if (!form.q.value.trim() || lines.length < 2) { toast("Escreva a pergunta e pelo menos duas opções."); return; }
  if (lines.length > POLL_MAX) { toast(`No máximo ${POLL_MAX} opções.`); return; }
  const closesAt = form.c.value ? new Date(form.c.value).toISOString() : "";
  try {
    const j = await api("/api/polls?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ poll: { question: form.q.value, folder: form.f.value, results: form.r.checked ? "voted" : "hidden", options, closesAt, closed: prev ? !!prev.closed : false } }) });
    pollPut(j.poll); state.polls.editing = null; if (!prev && j.poll.folder) { state.polls.step[j.poll.folder] = j.poll.id; state.polls.fmode = "step"; }
    toast(prev ? "Salvo." : j.poll.folder ? "Categoria criada." : "Enquete criada.");
  } catch (e) { toast(errMsg(e)); }
  renderPolls();
}
async function folderSave(form) {
  const isNew = !form.dataset.folderForm, id = form.dataset.folderForm || "pasta-" + Date.now().toString(36);
  try {
    const j = await api("/api/polls?folder=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ folder: { name: form.n.value, desc: form.d.value, results: form.r.checked ? "voted" : "hidden" } }) });
    folderPut(j.folder); state.polls.fEditing = null;
    toast(isNew ? "Card criado. Agora crie as categorias." : "Card salvo.");
    if (isNew) { state.polls.editing = "new"; pollGo(id); return; }
  } catch (e) { toast(errMsg(e)); }
  renderPolls();
}
async function pollCopy(url, msg) {
  try { await navigator.clipboard.writeText(url); toast(msg); } catch (e) { prompt("Copie o link:", url); }
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-poll]"); if (!b || !state.polls) return;
  const P = state.polls, act = b.dataset.poll, id = b.dataset.id, p = id && P.list.find((x) => x.id === id);
  if (act !== "del" && act !== "fdel") P.delArm = null;
  if (act === "pick") { P.pick[id] = b.dataset.o; return renderPolls(); }
  if (act === "vote") return pollVote(id, P.pick[id], b);
  if (act === "more") { P.more.has(id) ? P.more.delete(id) : P.more.add(id); return renderPolls(); }
  if (act === "step") {
    if (!id) return;
    P.step[b.dataset.v] = id; P.fmode = "step"; renderPolls();
    const m = $("#pstep-main"); if (m && m.getBoundingClientRect().top < 0) m.scrollIntoView({ behavior: "smooth", block: "start" });
    const on = $(".pstep-nav .on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" });
    return;
  }
  if (act === "shot") return pollShare(b, { m: b.dataset.m, id, v: b.dataset.v });
  if (act === "tab") { P.tab = b.dataset.v; lsSet("mujin_poll_tab", P.tab); return renderPolls(); }
  if (act === "fmode") { P.fmode = b.dataset.v; return renderPolls(); }
  if (act === "dir") { P.q = ""; P.editing = null; return pollGo(b.dataset.v); }
  if (act === "up") { ev.preventDefault(); P.editing = null; P.fEditing = null; P.one = null; return pollGo(null); }
  if (act === "one") { P.q = ""; P.one = b.dataset.id; P.dir = null; try { history.pushState(null, "", "#enquete/" + encodeURIComponent(P.one)); } catch (e) {} renderPolls(); window.scrollTo && window.scrollTo(0, 0); return; }
  if (act === "link") return pollCopy(location.origin + "/#enquete/" + encodeURIComponent(id), "Link da enquete copiado.");
  if (act === "flink") return pollCopy(location.origin + "/#enquetes/" + encodeURIComponent(b.dataset.v), "Link do card copiado.");
  if (act === "new") { P.editing = "new"; P.fEditing = null; renderPolls(); const q = $("#poll-body .poll-new-card input[name=q]"); if (q) q.focus(); return; }
  if (act === "fnew") { P.fEditing = "new"; P.editing = null; renderPolls(); const n = $("#poll-body input[name=n]"); if (n) n.focus(); return; }
  if (act === "edit") { P.editing = id; renderPolls(); const q = $(`#poll-${CSS.escape(id)} input[name=q]`); if (q) q.focus(); return; }
  if (act === "fedit") { P.fEditing = b.dataset.v; renderPolls(); const n = $("#poll-body input[name=n]"); if (n) n.focus(); return; }
  if (act === "cancel") { P.editing = null; return renderPolls(); }
  if (act === "fcancel") { P.fEditing = null; return renderPolls(); }
  if (act === "toggle" && p) {
    try { const j = await api("/api/polls?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ poll: { ...p, closed: !p.closed } }) }); pollPut(j.poll); toast(p.closed ? "Reaberta." : "Encerrada."); }
    catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
  if (act === "fclose") { // close (or reopen) every poll in the folder
    const inside = P.list.filter((x) => x.folder === b.dataset.v), close = inside.some((x) => x.open);
    b.disabled = true;
    try {
      for (const x of inside) if (close ? x.open : x.closed) pollPut((await api("/api/polls?id=" + encodeURIComponent(x.id), { method: "PUT", body: JSON.stringify({ poll: { ...x, closed: close } }) })).poll);
      toast(close ? "Todas as categorias foram encerradas." : "Categorias reabertas.");
    } catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
  if (act === "del" && p) {
    if (P.delArm !== id) { P.delArm = id; return renderPolls(); }
    try { await api("/api/polls?id=" + encodeURIComponent(id), { method: "DELETE" }); P.list = P.list.filter((x) => x.id !== id); P.delArm = null; toast("Excluída."); }
    catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
  if (act === "fdel") {
    const fid = b.dataset.v;
    if (P.delArm !== "f:" + fid) { P.delArm = "f:" + fid; return renderPolls(); }
    try {
      await api("/api/polls?folder=" + encodeURIComponent(fid), { method: "DELETE" });
      P.list = P.list.filter((x) => x.folder !== fid); P.folders = P.folders.filter((f) => f.id !== fid); P.delArm = null; toast("Card excluído.");
      return pollGo(null);
    } catch (e) { toast(errMsg(e)); }
    return renderPolls();
  }
});
document.addEventListener("submit", (ev) => {
  const f = ev.target.closest && ev.target.closest("[data-poll-form]"), g = ev.target.closest && ev.target.closest("[data-folder-form]");
  if (f) { ev.preventDefault(); pollSave(f); }
  if (g) { ev.preventDefault(); folderSave(g); }
});
document.addEventListener("change", (ev) => {
  const t = ev.target; if (t.name !== "f" || !t.closest || !t.closest("[data-poll-form]")) return;
  const form = t.closest("form"), a = form.querySelector("[data-poll-pub]"), b = form.querySelector("[data-poll-pub-card]");
  if (a) a.hidden = !!t.value; if (b) b.hidden = !t.value;
});
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.name === "o" && t.closest && t.closest("[data-poll-form]")) {
    const n = t.value.split("\n").filter((x) => x.trim()).length, c = t.closest("form").querySelector("[data-poll-count]");
    if (c) { c.textContent = `${n}/${POLL_MAX}`; c.classList.toggle("over", n > POLL_MAX || n < 2); }
  }
  if (t.dataset && t.dataset.pollFilter) { // long lists: filter the options as you type
    const q = normText(t.value), card = t.closest(".poll-card");
    for (const o of card.querySelectorAll(".poll-opt")) o.hidden = !!q && !normText(o.textContent).includes(q);
  }
  if (t.id === "poll-q") {
    state.polls.q = t.value; renderPolls();
    const f = $("#poll-q"); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
  }
});
document.addEventListener("keydown", (ev) => {
  const P = state.polls; if (ev.key !== "Escape" || !P || !ev.target.closest) return;
  if (ev.target.closest("[data-poll-form]") && P.editing) { P.editing = null; renderPolls(); }
  else if (ev.target.closest("[data-folder-form]") && P.fEditing) { P.fEditing = null; renderPolls(); }
});
