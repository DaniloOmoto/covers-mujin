// ---------- K-pop groups: which members have been on the show ----------
// Needs from the app: state.groups (Map id -> group), state.groupsLoaded, saveGroup(id, g), removeGroup(id), seedGroups (optional).
const gsq = (s) => normText(s).replace(/[^\p{L}\p{N}]+/gu, "");
function lev1(a, b) { // edit distance <= 1
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
}
const memberNames = (m) => [m.name, ...(m.aka || [])].map(gsq).filter(Boolean);
function memberIndex(part, members) {
  const p = gsq(part); if (!p) return -1;
  let i = members.findIndex((m) => memberNames(m).includes(p)); if (i >= 0) return i;
  i = members.findIndex((m) => memberNames(m).some((n) => { const [s, l] = n.length < p.length ? [n, p] : [p, n]; return s.length >= 4 && l.includes(s); })); if (i >= 0) return i;
  return members.findIndex((m) => memberNames(m).some((n) => n.length >= 5 && p.length >= 5 && lev1(n, p)));
}
// textarea line <-> member: "DK (Lee Seok-min, Dokyeom)"
const memberLine = (m) => (m.aka && m.aka.length ? `${m.name} (${m.aka.join(", ")})` : m.name);
function parseMemberLine(line) {
  const t = String(line || "").trim(); if (!t) return null;
  const mm = t.match(/^(.*?)\s*\((.+)\)\s*$/);
  if (!mm || !mm[1].trim()) return { name: t };
  const aka = mm[2].split(/\s*[,/]\s*/).map((x) => x.trim()).filter(Boolean).slice(0, 5);
  return aka.length ? { name: mm[1].trim(), aka } : { name: mm[1].trim() };
}
function groupPrefix(tokens, groups) {
  let best = null;
  for (const g of groups) for (const al of [g.name, ...(g.aliases || [])]) {
    const a = gsq(al); if (!a) continue;
    let acc = "";
    for (let i = 0; i < tokens.length; i++) {
      acc += gsq(tokens[i]);
      if (acc === a) { if (!best || i + 1 > best.used) best = { group: g, used: i + 1 }; break; }
      if (!a.startsWith(acc)) break;
    }
  }
  return best;
}
// "fromis_9 Hayoung & Jiwon" -> fromis_9: Hayoung, fromis_9: Jiwon. "NMIXX" -> whole group. "IVE Rei & ITZY Lia" -> two groups.
// "&" before a word is part of a name ("&TEAM Maki"), not a separator
const guestParts = (guest) => String(guest || "").split(/\s*(?:&(?![\p{L}\p{N}])|,|\+|\/)\s*|\s+(?:e|and)\s+/iu).map((s) => s.trim()).filter(Boolean);
function parseGuest(guest, groups) {
  const parts = guestParts(guest);
  const out = []; let cur = null;
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const m = groupPrefix(tokens, groups);
    if (m) { cur = m.group; const rest = tokens.slice(m.used).join(" ").trim(); out.push({ group: cur, member: rest || null }); }
    // a name after a group belongs to it ("fromis_9 Hayoung & Jiwon") when it's one word, a listed member,
    // or a 2-word stage/full name in an incomplete group that isn't another group prefix
    else if (cur && (tokens.length === 1 || memberIndex(part, cur.members || []) >= 0 || (!cur.complete && tokens.length === 2 && !groupPrefix(tokens, groups)))) out.push({ group: cur, member: part });
    else { cur = null; out.push({ group: null, member: part }); }
  }
  return out;
}
function groupStats() {
  const groups = [...state.groups.values()];
  const res = new Map(groups.map((g) => [g.id, { g, members: (g.members || []).map((m) => ({ ...m, eps: [] })), extra: [], whole: [], eps: new Set() }]));
  const unmatched = [];
  for (const ep of allEpisodes()) {
    if (!ep.guest) continue;
    let any = false;
    for (const p of parseGuest(ep.guest, groups)) {
      if (!p.group) continue;
      any = true;
      const r = res.get(p.group.id); r.eps.add(ep.id);
      if (!p.member) { r.whole.push(ep); continue; }
      const i = memberIndex(p.member, p.group.members || []);
      if (i >= 0) r.members[i].eps.push(ep);
      else {
        let x = r.extra.find((e) => gsq(e.name) === gsq(p.member));
        if (!x) { x = { name: p.member, eps: [] }; r.extra.push(x); }
        x.eps.push(ep);
      }
    }
    if (!any) unmatched.push(ep);
  }
  const list = [...res.values()].map((r) => {
    const done = r.members.filter((m) => m.eps.length || m.manual).length + r.extra.length;
    const total = r.members.length + r.extra.length;
    return { ...r, done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  });
  return { list, unmatched };
}
// Generation of a group: calculated from the debut year by rules.js, or set by hand (which always wins).
function gGen(g) {
  const MR = typeof globalThis !== "undefined" ? globalThis.MujinRules : null;
  if (MR) return MR.groupGen(g);
  const m = Number(g && (g.genManual || g.gen));
  return { gen: m >= 1 && m <= 6 ? m : null, source: m ? "manual" : null, year: (g && g.debut) || null, reason: (g && g.genReason) || "", auto: null };
}
function genBadge(g) {
  const x = gGen(g); if (!x.gen) return "";
  const tip = x.source === "manual" ? `${x.gen}ª geração, definida à mão${x.reason ? ": " + x.reason : ""}` : `${x.gen}ª geração, calculada pela estreia em ${x.year}`;
  return `<span class="gen-b${x.source === "manual" ? " man" : ""}" title="${esc(tip)}">${x.gen}ª${x.source === "manual" ? "✎" : ""}</span>`;
}
const genSourceText = (g) => {
  const s = String((g && g.debutSource) || "");
  const m = s.match(/^wikidata:(Q\d+)(?::(P\d+))?/);
  if (m) return `Wikidata (<a href="https://www.wikidata.org/wiki/${m[1]}" target="_blank" rel="noopener">${m[1]}</a>, ${m[2] === "P571" ? "data de fundação" : "início das atividades"})`;
  return s === "manual" ? "digitado à mão" : s ? esc(s) : "";
};
const groupSlug = (s) => "g-" + (normText(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || Date.now().toString(36));
const canEditNow = () => document.body.classList.contains("can-edit");
const epTag = (ep) => `<span class="m-ep" title="${esc(ep.guest)}">${esc(epLabel(ep))}</span>`;

function groupFormHtml(g, isNew) {
  const members = (g.members || []).map(memberLine).join("\n");
  return `<form class="g-card g-form" data-g="${esc(g.id || "")}" novalidate>
    <h3>${isNew ? "Novo grupo" : "Editar " + esc(g.name)}</h3>
    <label class="field">Nome do grupo<span class="gf-name-row"><input type="text" id="gf-name" value="${esc(g.name || "")}" placeholder="NMIXX">${typeof lookupMembers === "function" ? `<button class="btn sm" type="button" data-gact="lookup">Buscar integrantes</button>` : ""}</span></label>
    ${typeof lookupMembers === "function" ? `<div class="gf-lookup" id="gf-lookup" aria-live="polite"></div>` : ""}
    <label class="field">Outros nomes, separados por vírgula<input type="text" id="gf-aliases" value="${esc((g.aliases || []).join(", "))}" placeholder="(G)I-DLE, I-DLE"></label>
    <label class="field">Integrantes, um por linha. Outros nomes vão entre parênteses<textarea id="gf-members" rows="7" placeholder="Haewon&#10;Lily&#10;DK (Lee Seok-min)">${esc(members)}</textarea></label>
    <label class="check"><input type="checkbox" id="gf-complete" ${g.complete ? "checked" : ""}>A lista tem todos os integrantes</label>
    <div class="gf-row2">
      <label class="field">Ano de estreia<input type="number" id="gf-debut" min="1950" max="2100" inputmode="numeric" value="${esc(g.debut || "")}" placeholder="2021" data-src="${esc(g.debutSource || "")}" data-orig="${esc(g.debut || "")}"></label>
      <div class="field"><span>Geração calculada</span><output id="gf-gen-calc" class="gf-calc">${gGen({ debut: g.debut }).gen ? gGen({ debut: g.debut }).gen + "ª geração" : "sem ano, não classificada"}</output></div>
      <label class="field">Corrigir à mão<select id="gf-genman"><option value="">Não, usar a calculada</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}"${Number(g.genManual || g.gen) === n ? " selected" : ""}>${n}ª geração</option>`).join("")}</select></label>
      ${typeof openFormPicker === "function" ? `<div class="field gf-photo-wrap"><span>Foto do grupo</span><div class="gf-photo">${avatarHtml({ type: "artist", name: g.name || "?", label: g.name || "?" })}<button class="btn sm" type="button" data-gact="photo">Trocar imagem</button></div></div>` : ""}
    </div>
    <label class="field gf-reason"${Number(g.genManual || g.gen) ? "" : " hidden"}>Justificativa da correção<input type="text" id="gf-genreason" maxlength="200" value="${esc(g.genReason || "")}" placeholder="Ex.: estreou como projeto em 2017, mas é considerada 4ª geração"></label>
    <p class="hint gf-src" id="gf-src">${g.debut && genSourceText(g) ? `Ano de estreia: ${genSourceText(g)}.` : ""}</p>
    ${typeof openFormPicker === "function" ? `<div class="gf-pics" id="gf-pics" aria-live="polite"></div>` : ""}
    <div class="form-foot"><span class="err" id="gf-err" role="alert"></span>
      <div class="right">${isNew ? "" : `<button class="btn sm ghost danger" type="button" data-gact="delete" data-g="${esc(g.id)}">Excluir grupo</button>`}
        <button class="btn sm" type="button" data-gact="cancel">Cancelar</button><button class="btn sm primary" type="submit">Salvar</button></div></div>
  </form>`;
}
function groupRowHtml(r, ctx) {
  const g = r.g, editable = canEditNow(), open = state.gOpen === g.id;
  const epsSorted = [...r.members.flatMap((m) => m.eps), ...r.extra.flatMap((x) => x.eps), ...r.whole].sort((a, b) => (b.seq || 0) - (a.seq || 0));
  const last = epsSorted[0];
  const isNew = (eps) => eps.some((e) => ctx.liveIds.has(e.id));
  const guestLink = typeof guestMenu === "function";
  const pill = (m, i) => {
    const auto = m.eps.length > 0, on = auto || !!m.manual;
    const cls = `pm${on ? " on" : ""}${!auto && m.manual ? " manual" : ""}${auto && isNew(m.eps) ? " new" : ""}`;
    const who = m.aka && m.aka.length ? `${m.name} (${m.aka.join(", ")})` : m.name;
    const tip = auto ? `${who} · ${m.eps.map(epLabel).join(", ")}` : m.manual ? `${who} · marcado à mão` : `${who} · ainda não foi`;
    const inner = `${on ? '<span class="pm-tick" aria-hidden="true">✓</span>' : ""}${esc(m.name)}`;
    // a member who went is clickable: their episodes or their summary in Conexões (web only)
    if (auto && guestLink) return `<button type="button" class="${cls} pm-link" data-guest-key="${esc(m.wd ? "wd:" + m.wd : gsq(g.id) + ":m" + i)}" data-guest-name="${esc(g.name + " " + m.name)}" aria-haspopup="menu" title="${esc(tip)}. Clique para ver os episódios ou o resumo">${inner}</button>`;
    return !auto && editable
      ? `<button type="button" class="${cls}" data-gact="toggle" data-g="${esc(g.id)}" data-i="${i}" aria-pressed="${on}" title="${esc(tip)}. Clique para ${on ? "desmarcar" : "marcar à mão"}">${inner}</button>`
      : `<span class="${cls}" title="${esc(tip)}">${inner}</span>`;
  };
  const pills = r.members.map(pill).join("")
    + r.extra.map((x) => { const tip = `${x.name} · ${x.eps.map(epLabel).join(", ")} · fora da lista`, inner = `<span class="pm-tick" aria-hidden="true">✓</span>${esc(x.name)}`, cls = `pm on extra${isNew(x.eps) ? " new" : ""}`;
      return guestLink ? `<button type="button" class="${cls} pm-link" data-guest-key="${esc(gsq(g.id) + ":" + gsq(x.name))}" data-guest-name="${esc(g.name + " " + x.name)}" aria-haspopup="menu" title="${esc(tip)}">${inner}</button>` : `<span class="${cls}" title="${esc(tip)}">${inner}</span>`; }).join("")
    + (g.complete ? "" : `<span class="pm unk" title="Lista de integrantes incompleta">+ ?</span>`);
  const sub = [plural(r.eps.size, "episódio", "episódios"), last ? `último: ${epLabel(last)}` : "ainda não foi", r.whole.length ? "grupo inteiro já foi" : ""].filter(Boolean).join(" · ");
  const full = g.complete && r.total > 0 && r.done === r.total;
  let html = `<li class="g-row${open ? " open" : ""}${full ? " full" : ""}">
    <div class="g-line" role="button" tabindex="0" data-gact="open" data-g="${esc(g.id)}" aria-expanded="${open}">
      ${avatarHtml({ type: "artist", name: g.name, label: g.name })}
      <div class="g-title"><b>${esc(g.name)} ${genBadge(g)}</b><small>${esc(sub)}</small></div>
      <div class="g-pills">${pills}</div>
      <div class="g-prog"><span class="g-frac num"><b>${r.done}</b>/${r.total}${g.complete ? "" : "+"}</span><span class="g-bar" aria-hidden="true"><i style="width:${r.pct}%"></i></span></div>
      <svg class="i g-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </div>`;
  if (open) {
    if (state.gEdit === g.id) html += `<div class="g-detail">${groupFormHtml(g, false)}</div>`;
    else {
      const went = [...r.members.filter((m) => m.eps.length || m.manual), ...r.extra.map((x) => ({ ...x, extra: true }))];
      const missing = r.members.filter((m) => !m.eps.length && !m.manual);
      html += `<div class="g-detail">
        ${r.whole.length ? `<p class="g-note"><b>Grupo inteiro:</b> ${r.whole.map((e) => `${esc(epLabel(e))} (${fmtDate(e.videoDate)})`).join(", ")}</p>` : ""}
        ${went.length ? `<table class="g-table"><thead><tr><th>Já foram</th><th>Episódio</th><th>Vídeo</th></tr></thead><tbody>${went.map((m) => m.eps.length
          ? m.eps.map((e, k) => `<tr><td>${k ? "" : `${esc(m.name)}${m.extra ? ' <span class="hint">· fora da lista</span>' : ""}`}</td><td class="num">${esc(epLabel(e))}</td><td class="num">${fmtDate(e.videoDate)}</td></tr>`).join("")
          : `<tr><td>${esc(m.name)}</td><td colspan="2"><span class="hint">marcado à mão</span></td></tr>`).join("")}</tbody></table>` : `<p class="hint">Ninguém deste grupo foi ao programa ainda.</p>`}
        ${missing.length ? `<p class="g-note"><b>Ainda não foram:</b> ${missing.map((m) => esc(m.name)).join(", ")}</p>` : ""}
        ${g.complete ? "" : `<p class="g-note hint">A lista de integrantes deste grupo está incompleta.${editable ? " Complete em “Editar grupo” e marque “A lista tem todos os integrantes”." : ""}</p>`}
        ${editable ? `<div class="g-foot"><button class="btn sm" type="button" data-gact="edit" data-g="${esc(g.id)}">${g.complete ? "Editar grupo" : "Completar lista"}</button></div>` : ""}
      </div>`;
    }
  }
  return html + `</li>`;
}
function renderGroups() {
  const body = $("#g-body"); if (!body) return;
  const editable = canEditNow();
  if (!state.groupsLoaded) { body.innerHTML = `<div class="empty"><p>Carregando grupos…</p></div>`; return; }
  const { list, unmatched } = groupStats();
  $("#g-count").textContent = state.groups.size ? plural(state.groups.size, "grupo", "grupos") : "";
  let html = "";
  if (state.gEdit === "new") html += `<div class="g-new">${groupFormHtml(state.gDraft || { name: "", members: [], complete: false }, true)}</div>`;
  if (!state.groups.size && state.gEdit !== "new") {
    html += `<div class="empty"><h3>Nenhum grupo cadastrado</h3><p>${editable ? "Cadastre os grupos e integrantes para ver quem já foi ao programa." : "Entre com a senha para cadastrar grupos."}</p>
      ${editable ? `<div class="toolbar" style="justify-content:center">${typeof seedGroups === "function" ? `<button class="btn primary" type="button" data-gact="seed">Carregar grupos sugeridos</button>` : ""}<button class="btn" type="button" data-gact="new">+ Novo grupo</button></div>` : ""}</div>`;
    body.innerHTML = html; return;
  }
  // summary
  const went = list.reduce((n, r) => n + r.done, 0), known = list.reduce((n, r) => n + r.total, 0);
  const full = list.filter((r) => r.g.complete && r.total && r.done === r.total).length;
  const unknown = list.filter((r) => !r.g.complete).length;
  const live = lastLive(allEpisodes());
  const ctx = { liveIds: live ? live.ids : new Set() };
  html += `<div class="g-summary">
    <div class="stat"><dt>Integrantes que já foram</dt><dd>${went}<small> de ${known}</small></dd></div>
    <div class="stat"><dt>Grupos completos</dt><dd>${full}</dd></div>
    <div class="stat"><dt>Listas incompletas</dt><dd>${unknown}</dd></div>
  </div>`;
  // filter + sort
  const q = gsq(state.gSearch || "");
  const f = state.gFilter || "all";
  let shown = list.filter((r) => f === "all" ? true
    : f === "missing" ? r.g.complete && r.done < r.total
    : f === "full" ? r.g.complete && r.total && r.done === r.total
    : !r.g.complete);
  if (q) shown = shown.filter((r) => [r.g.name, ...(r.g.aliases || []), ...r.members.map((m) => m.name), ...r.extra.map((x) => x.name)].some((s) => gsq(s).includes(q)));
  const lastSeq = (r) => Math.max(-1, ...[...r.members.flatMap((m) => m.eps), ...r.extra.flatMap((x) => x.eps), ...r.whole].map((e) => e.seq || 0));
  const by = state.gSort || "progress";
  shown = [...shown].sort((a, b) => by === "name" ? byName(a.g.name, b.g.name)
    : by === "eps" ? b.eps.size - a.eps.size || byName(a.g.name, b.g.name)
    : by === "recent" ? lastSeq(b) - lastSeq(a)
    : by === "pct" ? (b.g.complete - a.g.complete) || b.pct - a.pct || b.done - a.done || byName(a.g.name, b.g.name)
    : b.done - a.done || b.pct - a.pct || byName(a.g.name, b.g.name));
  const segBtn = (v, label, n) => `<button type="button" data-gact="filter" data-v="${v}" aria-pressed="${f === v}">${label} <span class="num">${n}</span></button>`;
  html += `<div class="toolbar g-filters"><div class="seg" role="group" aria-label="Filtrar grupos">
    ${segBtn("all", "Todos", list.length)}${segBtn("missing", "Faltam integrantes", list.filter((r) => r.g.complete && r.done < r.total).length)}${segBtn("full", "Completos", full)}${segBtn("unknown", "Lista incompleta", unknown)}
  </div><span class="hint g-legend"><span class="pm on mini"><span class="pm-tick">✓</span>já foi</span><span class="pm mini">ainda não</span><span class="pm on new mini">última live</span></span></div>`;
  if (!shown.length) html += `<div class="empty"><p>Nenhum grupo encontrado.</p></div>`;
  else html += `<ul class="g-list">${shown.map((r) => groupRowHtml(r, ctx)).join("")}</ul>`;
  if (unmatched.length && !q && f === "all") {
    html += `<details class="g-unmatched"><summary>Convidados sem grupo (${unmatched.length})</summary>
      <p class="hint">Solistas ou grupos que ainda não estão cadastrados.${editable ? " Use “Criar grupo” para cadastrar o grupo do convidado." : ""}</p>
      ${editable && typeof lookupMembers === "function" ? `<p><button class="btn sm" type="button" data-gact="auto-all"${state.gAutoBusy ? " disabled" : ""}>${state.gAutoBusy ? "Procurando grupos…" : "Procurar e criar os grupos automaticamente"}</button></p>` : ""}
      <ul>${unmatched.map((ep) => `<li>${epTag(ep)}<span>${esc(ep.guest)}</span>${editable ? `<button class="btn sm ghost" type="button" data-gact="from-guest" data-guest="${esc(ep.guest)}">Criar grupo</button>` : ""}</li>`).join("")}</ul></details>`;
  }
  body.innerHTML = html;
  if (typeof hydrateArt === "function") hydrateArt();
}
async function saveGroupForm(form) {
  const err = $("#gf-err", form);
  const name = $("#gf-name", form).value.trim();
  if (!name) { err.textContent = "Dê um nome ao grupo."; return; }
  const oldId = form.dataset.g || null;
  const old = oldId ? state.groups.get(oldId) : null;
  const lines = $("#gf-members", form).value.split(/\n/).map(parseMemberLine).filter(Boolean);
  const seen = new Set(), members = [];
  for (const m of lines) { const k = gsq(m.name); if (!k || seen.has(k)) continue; seen.add(k); const prev = old && (old.members || [])[memberIndex(m.name, old.members || [])]; members.push(prev && prev.manual ? { ...m, manual: true } : m); }
  const aliases = $("#gf-aliases", form).value.split(",").map((s) => s.trim()).filter(Boolean);
  let id = oldId || groupSlug(name);
  if (!oldId) { let n = 2; while (state.groups.has(id)) id = groupSlug(name) + "-" + n++; }
  // Wikidata ids of members (from "Buscar integrantes" or kept from before): the same person in two groups
  const wdMap = form._wd || new Map();
  for (const m of members) { const k = gsq(m.name); if (wdMap.has(k)) m.wd = wdMap.get(k); else if (old) { const p = (old.members || [])[memberIndex(m.name, old.members || [])]; if (p && p.wd) m.wd = p.wd; } }
  const debEl = $("#gf-debut", form), debut = debEl ? Number(debEl.value) : 0;
  const okYear = Number.isInteger(debut) && debut >= 1950 && debut <= 2100;
  const debutSource = !okYear ? "" : form.dataset.wdYear && Number(form.dataset.wdYear) === debut ? form.dataset.wdSource : String(debut) === debEl.dataset.orig && debEl.dataset.src ? debEl.dataset.src : "manual";
  const gm = $("#gf-genman", form), genManual = gm ? Number(gm.value) : 0, reason = $("#gf-genreason", form);
  if (debEl && debEl.value && !okYear) { err.textContent = "O ano de estreia precisa estar entre 1950 e 2100."; return; }
  const g = { id, name, aliases, members, complete: $("#gf-complete", form).checked,
    ...(okYear ? { debut, debutSource } : {}),
    ...(genManual >= 1 && genManual <= 6 ? { genManual, genReason: reason ? reason.value.trim() : "" } : {}) };
  const btn = form.querySelector("[type=submit]"); btn.disabled = true;
  try { await saveGroup(id, g); state.gEdit = null; state.gDraft = null; state.gOpen = id; renderGroups(); toast(`${name} salvo.`); }
  catch (e) { btn.disabled = false; err.textContent = errMsg(e); }
}
async function toggleMember(id, i) {
  const g = state.groups.get(id); if (!g) return;
  const members = g.members.map((m, j) => { if (j !== i) return m; const { manual, ...rest } = m; return manual ? rest : { ...rest, manual: true }; });
  try { await saveGroup(id, { ...g, members }); renderGroups(); } catch (e) { toast(errMsg(e)); }
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-gact]"); if (!b) return;
  const act = b.dataset.gact, id = b.dataset.g;
  if (act === "new") { state.gEdit = "new"; state.gDraft = null; renderGroups(); const f = $("#gf-name"); if (f) f.focus(); }
  else if (act === "edit") {
    state.gEdit = id; state.gOpen = id; renderGroups();
    const g = state.groups.get(id), form = document.querySelector(".g-form");
    if (g && !g.complete && form) runLookup(form);
  }
  else if (act === "open") { if (state.gEdit && state.gEdit === state.gOpen) return; state.gOpen = state.gOpen === id ? null : id; renderGroups(); }
  else if (act === "filter") { state.gFilter = b.dataset.v; state.gOpen = null; renderGroups(); }
  else if (act === "cancel") { state.gEdit = null; state.gDraft = null; renderGroups(); }
  else if (act === "toggle") toggleMember(id, Number(b.dataset.i));
  else if (act === "add-extra") {
    const g = state.groups.get(id); if (!g) return;
    try { await saveGroup(id, { ...g, members: [...(g.members || []), { name: b.dataset.name }] }); renderGroups(); toast(`${b.dataset.name} entrou na lista de ${g.name}.`); } catch (e) { toast(errMsg(e)); }
  }
  else if (act === "delete") {
    if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Confirmar exclusão"; b.classList.add("solid"); return; }
    const g = state.groups.get(id);
    try { await removeGroup(id); state.gEdit = null; renderGroups(); toast(`${g ? g.name : "Grupo"} excluído.`); } catch (e) { toast(errMsg(e)); }
  }
  else if (act === "from-guest") {
    const parts = String(b.dataset.guest).split(/\s*(?:&|,)\s*/);
    const first = parts[0].split(/\s+/);
    const name = first[0], members = [first.slice(1).join(" "), ...parts.slice(1)].map((s) => s.trim()).filter(Boolean).map((n) => ({ name: n }));
    state.gEdit = "new"; state.gDraft = { name, aliases: [], members, complete: false };
    renderGroups(); const f = $("#gf-name"); if (f) { f.focus(); f.select(); }
    const form = document.querySelector(".g-form"); if (form) runLookup(form);
  }
  else if (act === "auto-all") {
    const { unmatched } = groupStats();
    autoGroupsFor(unmatched.map((ep) => ep.guest), { all: true });
  }
  else if (act === "use-debut") { const f = b.closest(".g-form"), d = $("#gf-debut", f); if (d && f.dataset.wdYear) { d.value = f.dataset.wdYear; d.dispatchEvent(new Event("input", { bubbles: true })); b.remove(); } }
  else if (act === "lookup") { const form = b.closest(".g-form"); if (form) runLookup(form); }
  else if (act === "seed" && typeof seedGroups === "function") { b.disabled = true; b.textContent = "Carregando…"; seedGroups().catch((e) => { toast(errMsg(e)); b.disabled = false; b.textContent = "Carregar grupos sugeridos"; }); }
});
document.addEventListener("submit", (ev) => { if (ev.target.classList && ev.target.classList.contains("g-form")) { ev.preventDefault(); saveGroupForm(ev.target); } });
document.addEventListener("keydown", (ev) => {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches && ev.target.matches('.g-line[data-gact="open"]')) { ev.preventDefault(); ev.target.click(); }
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "gf-debut") {
    const out = $("#gf-gen-calc"); const x = gGen({ debut: Number(ev.target.value) });
    if (out) out.textContent = x.gen ? x.gen + "ª geração" : ev.target.value ? "fora dos intervalos" : "sem ano, não classificada";
  }
  if (ev.target.id === "g-search") { clearTimeout(window.__gT); window.__gT = setTimeout(() => { state.gSearch = ev.target.value; renderGroups(); }, 120); }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "g-sort") { state.gSort = ev.target.value; renderGroups(); }
  if (ev.target.id === "gf-genman") { const r = ev.target.closest(".g-form").querySelector(".gf-reason"); if (r) r.hidden = !ev.target.value; }
  if (ev.target.id === "gf-pick" && ev.target.value) { const form = ev.target.closest(".g-form"); if (form) runLookup(form, ev.target.value); }
});
// new group: look the members up as soon as the name is typed
document.addEventListener("focusout", (ev) => {
  if (ev.target.id !== "gf-name" || typeof lookupMembers !== "function") return;
  const form = ev.target.closest(".g-form"); if (!form || form.dataset.g) return;
  const name = ev.target.value.trim();
  if (name && form.dataset.lookedUp !== name) runLookup(form);
});

// ---- automatic member lookup (Wikidata), reviewed by the user before saving ----
async function runLookup(form, qid) {
  if (typeof lookupMembers !== "function") return;
  const box = $("#gf-lookup", form), nameEl = $("#gf-name", form), ta = $("#gf-members", form);
  const name = nameEl.value.trim();
  if (!name) { box.innerHTML = `<span class="err">Digite o nome do grupo primeiro.</span>`; return; }
  form.dataset.lookedUp = name;
  box.innerHTML = `<span class="hint">Buscando os integrantes de “${esc(name)}” na internet…</span>`;
  let res;
  try { res = await lookupMembers(name, qid); }
  catch (e) { box.innerHTML = `<span class="err">Não consegui buscar agora. Confira a conexão e tente de novo.</span>`; return; }
  if (!res.found) { box.innerHTML = `<span class="hint">Não encontrei “${esc(name)}” como grupo no Wikidata. Preencha os integrantes à mão.</span>`; return; }
  const picker = res.others.length ? `<label class="gf-pick">Não é este grupo? <select id="gf-pick"><option value="">Escolher outro resultado…</option>${res.others.map((o) => `<option value="${esc(o.id)}">${esc(o.label)}${o.description ? " — " + esc(o.description) : ""}</option>`).join("")}</select></label>` : "";
  const link = `<a href="${esc(res.entity.url)}" target="_blank" rel="noopener">${esc(res.entity.label)}</a>${res.entity.description ? ` (${esc(res.entity.description)})` : ""}`;
  const found = [...res.current, ...res.unsure]; // [{ name, aka }]
  if (!found.length) { box.innerHTML = `<span class="hint">Achei ${link}, mas o Wikidata não lista os integrantes. Preencha à mão.</span>${picker}`; return; }
  // keep names already typed (e.g. from the guest) that the lookup doesn't cover
  const typed = ta.value.split(/\n/).map(parseMemberLine).filter(Boolean);
  const kept = typed.filter((t) => memberIndex(t.name, found) < 0 && memberIndex(t.name, res.former) < 0);
  ta.value = [...found, ...kept].map(memberLine).join("\n");
  form._wd = new Map(); for (const m of [...found, ...res.former]) if (m.wd) for (const n of [m.name, ...(m.aka || [])]) form._wd.set(gsq(n), m.wd);
  const deb = $("#gf-debut", form), y = res.entity.debut;
  if (deb && y && y.year) {
    form.dataset.wdYear = y.year; form.dataset.wdSource = `wikidata:${res.entity.id}:${y.prop}`;
    if (!deb.value) { deb.value = y.year; deb.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  $("#gf-complete", form).checked = found.length >= 2;
  box.innerHTML = `<p><b>${found.length} integrantes</b> de ${link}, segundo o Wikidata. Confira e corrija antes de salvar.</p>
    ${res.unsure.length ? `<p class="hint">Dados conflitantes, confira se ainda estão no grupo: ${res.unsure.map((m) => esc(m.name)).join(", ")}.</p>` : ""}
    ${res.former.length ? `<p class="hint">Ex-integrantes, não incluídos: ${res.former.map((m) => esc(m.name)).join(", ")}.</p>` : ""}
    ${kept.length ? `<p class="hint">Mantidos da lista anterior: ${kept.map((m) => esc(m.name)).join(", ")}.</p>` : ""}
    ${res.entity.debut ? `<p class="hint">Estreia segundo o Wikidata: <b>${res.entity.debut.year}</b> (${res.entity.debut.prop === "P571" ? "data de fundação" : "início das atividades"})${$("#gf-debut", form) && Number($("#gf-debut", form).value) !== res.entity.debut.year ? ` — diferente do ano preenchido. <button class="btn sm ghost" type="button" data-gact="use-debut">Usar ${res.entity.debut.year}</button>` : ""}.</p>` : ""}
    ${picker}`;
}
