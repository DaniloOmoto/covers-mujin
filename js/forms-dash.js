// ---------------------------------------------------------------- Formulários: the "Respostas" dashboard
// Only presentation: the answers and their format don't change. Pieces:
// - numbers at the top (Respostas, Últimas 24h, Última, Editadas após envio: a filter), the CSV in the page header;
// - one card per question, in the form's order, in a 3 / 2 / 1 column grid of the same height. Bars are the real share
//   of the question's answers (40% = 40% of the width); under 10 answers only the count. Up to 8 different answers:
//   all of them; more: the 6 most given (ties A–Z), "Outras (N diferentes)" and "Ver todas as N →";
// - a page-wide "Agrupadas / Todas": the same answer written differently (or very close) counted together;
// - "Ver todas": a side panel with search, sort (mais comum / A–Z / mais recente), the whole list, the answers given only
//   once folded, "Possíveis duplicatas" (Juntar / Ignorar), renaming a group and taking a spelling out of it;
// - "Uma por uma": one answer at a time, ← → keys, jump to N, "há 13 min", ⋯ menu to delete (with Desfazer for 5 s),
//   filtered by a click on an answer in a card (a removable chip).
// Changes to the groups (join, ignore, rename, take out, undo the automatic grouping of a question) are kept in this
// browser, per form (localStorage), since they only change how the answers are shown.

// ---------- grouping
const formGKey = (t) => normText(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const fdSpell = (t) => String(t).trim().replace(/\s+/g, " ");
// on a tie, the name of a group is the best-written spelling: not all caps or all lower case, words capitalized
const formNice = (t) => (t !== t.toUpperCase() && t !== t.toLowerCase() ? 2 : t === t.toLowerCase() ? 1 : 0) + (t.match(/(^|\s)\p{Lu}/gu) || []).length * 0.1;
const fdClose = (a, b) => {
  const L = Math.max(a.length, b.length), S = Math.min(a.length, b.length);
  if (S >= 4) { const cap = L >= 12 ? 2 : 1; if (levCap(a, b, cap) <= cap) return true; }
  if (S >= 4) { const [x, y] = a.length <= b.length ? [a, b] : [b, a]; if ((" " + y + " ").includes(" " + x + " ") && x.split(" ").length * 2 >= y.split(" ").length) return true; }
  return false;
};
// texts -> groups { id, label, n, variants: [[spelling, count]], keys, auto (merged automatically) }, biggest first.
// mode "groups": same key (case, accents, punctuation, spaces) and very close answers together; "all": only identical
// texts. ov: { split: [spellings kept apart], merge: [[keyA, keyB]], rename: { id: name } }
function formGroups(texts, mode = "groups", ov = {}) {
  const split = new Set((ov.split || []).map(fdSpell)), byKey = new Map();
  for (const t of texts) {
    const sp = fdSpell(t); if (!sp) continue;
    const k = mode === "all" || split.has(sp) ? "=" + sp : formGKey(sp); if (!k) continue;
    const g = byKey.get(k) || { key: k, n: 0, sp: new Map() };
    g.n++; g.sp.set(sp, (g.sp.get(sp) || 0) + 1); byKey.set(k, g);
  }
  const base = [...byKey.values()].sort((a, b) => b.n - a.n || a.key.length - b.key.length);
  let out = [];
  for (const g of base) {
    const host = mode === "groups" && !g.key.startsWith("=") && base.length <= 1500 ? out.find((h) => !h.keys[0].startsWith("=") && h.keys.some((k) => fdClose(k, g.key))) : null;
    if (host) { host.n += g.n; host.keys.push(g.key); for (const [t, c] of g.sp) host.sp.set(t, (host.sp.get(t) || 0) + c); }
    else out.push({ n: g.n, keys: [g.key], sp: new Map(g.sp) });
  }
  // joined by hand
  for (const [a, b] of ov.merge || []) {
    const x = out.find((g) => g.keys.includes(a)), y = out.find((g) => g.keys.includes(b));
    if (!x || !y || x === y) continue;
    x.n += y.n; x.keys.push(...y.keys); for (const [t, c] of y.sp) x.sp.set(t, (x.sp.get(t) || 0) + c); out = out.filter((g) => g !== y);
  }
  const keyN = (t) => { const g = byKey.get(split.has(t) || mode === "all" ? "=" + t : formGKey(t)); return g ? g.n : 0; };
  return out.map((g) => {
    const variants = [...g.sp].sort((a, b) => keyN(b[0]) - keyN(a[0]) || b[1] - a[1] || formNice(b[0]) - formNice(a[0]));
    const id = g.keys.slice().sort()[0];
    return { id, label: (ov.rename || {})[id] || variants[0][0], named: !!(ov.rename || {})[id], n: g.n, variants, keys: g.keys };
  }).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "pt"));
}
// pairs of groups that look alike but weren't put together (for "Possíveis duplicatas")
function fdDuplicates(groups, ignored) {
  const out = [], ig = new Set(ignored || []);
  const L = groups.slice(0, 300);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], ka = formGKey(a.label), kb = formGKey(b.label);
    const pair = [a.id, b.id].sort().join("|"); if (ig.has(pair)) continue;
    const S = Math.min(ka.length, kb.length);
    if (ka === kb || (S >= 3 && levCap(ka, kb, S >= 8 ? 2 : 1) <= (S >= 8 ? 2 : 1)) || (S >= 3 && (ka.startsWith(kb) || kb.startsWith(ka)))) out.push({ a, b, pair });
    if (out.length >= 20) return out;
  }
  return out;
}

// ---------- the editor's choices for one form (this browser)
// Saved on the server with the form (PUT /api/polls?form=<id>&view=1), so every editor on any device sees the same.
// What an earlier version kept in this browser (localStorage) is sent up once and then forgotten here.
const fdOvKey = (fid) => "mujin_fd_" + fid;
const fdLocal = (fid) => { try { return JSON.parse(lsGet(fdOvKey(fid), "{}")) || {}; } catch (e) { return {}; } };
function fdOv(fid) {
  const d = ((state.polls && state.polls.formData) || {})[fid];
  if (d && d.view) return JSON.parse(JSON.stringify(d.view));
  return fdLocal(fid);
}
let fdSaveT = null;
function fdOvSet(fid, fn) {
  const o = fdOv(fid); fn(o);
  const d = ((state.polls && state.polls.formData) || {})[fid];
  if (d && d.responses) d.view = o; else lsSet(fdOvKey(fid), JSON.stringify(o));
  clearTimeout(fdSaveT); fdSaveT = setTimeout(() => fdOvPush(fid, o), 400); // a few clicks in a row: one save
}
async function fdOvPush(fid, o) {
  if (!state.canEdit) return;
  try {
    const j = await api("/api/polls?form=" + encodeURIComponent(fid) + "&view=1", { method: "PUT", body: JSON.stringify({ view: o }) });
    const d = (state.polls.formData || {})[fid]; if (d) d.view = j.view;
    try { localStorage.removeItem(fdOvKey(fid)); } catch (e) {}
  } catch (e) { toast("Não foi possível salvar o ajuste no servidor: " + errMsg(e)); }
}
// on opening the dashboard: anything left in this browser goes to the server (when the server has nothing yet)
function fdOvMigrate(fid) {
  const d = ((state.polls && state.polls.formData) || {})[fid], local = fdLocal(fid);
  if (!state.canEdit || !d || !d.responses || !local.q || !Object.keys(local.q).length) return;
  if (d.view && Object.keys(d.view.q || {}).length) { try { localStorage.removeItem(fdOvKey(fid)); } catch (e) {} return; }
  d.view = local; fdOvPush(fid, local);
}
const fdQ = (o, qid) => { o.q = o.q || {}; return (o.q[qid] = o.q[qid] || {}); };
const fdQr = (o, qid) => ((o && o.q) || {})[qid] || {}; // reading only

// ---------- one question -> its items (what the bars show)
const fdIsOth = (x) => String(x).startsWith(FORM_OTHER);
const fdGiven = (v) => v != null && v !== "" && !(Array.isArray(v) && !v.length);
function fdItems(f, q, R, S, mode) {
  const P = state.polls, ov = fdQr(fdOv(f.id), q.id), full = !!R;
  const given = full ? R.map((r) => r.a[q.id]).filter(fdGiven) : null;
  const answered = full ? given.length : ((S.questions[q.id] || {}).answered || 0);
  const res = { answered, items: [], kind: "list", merged: 0 };
  if (q.type === "scale") {
    res.kind = "fixed";
    res.items = Array.from({ length: q.max }, (_, k) => ({ id: "s" + (k + 1), match: k + 1, label: String(k + 1) + (k === 0 && q.lo ? " · " + q.lo : k + 1 === q.max && q.hi ? " · " + q.hi : ""), n: full ? given.filter((v) => v === k + 1).length : ((S.questions[q.id] || {}).counts || {})[k + 1] || 0 }));
    res.avg = full ? (given.length ? given.reduce((x, y) => x + y, 0) / given.length : null) : (S.questions[q.id] || {}).avg;
  } else if (fChoice(q.type)) {
    const one = (v) => (Array.isArray(v) ? v : [v]);
    res.items = q.options.map((o) => ({ id: "o:" + o.id, match: o.id, label: o.text, n: full ? given.filter((v) => one(v).includes(o.id)).length : ((S.questions[q.id] || {}).counts || {})[o.id] || 0 }));
    if (q.other) {
      const texts = full ? given.flatMap(one).filter(fdIsOth).map((x) => x.slice(FORM_OTHER.length)) : [];
      res.items.push({ id: "other", match: "__other", label: "Outro", n: full ? given.filter((v) => one(v).some(fdIsOth)).length : ((S.questions[q.id] || {}).counts || {}).__other || 0, variants: full ? formGroups(texts, mode).map((g) => [g.label, g.n]) : [] });
    }
    res.kind = q.options.length + (q.other ? 1 : 0) <= 8 ? "fixed" : "list";
  } else if (q.type === "short" || q.type === "long") {
    if (!full) return { answered, items: [], kind: "hidden" };
    const m = ov.off ? "all" : mode;
    const groups = formGroups(given, m, ov);
    res.items = groups.map((g) => ({ id: "g:" + g.id, gid: g.id, label: g.label, named: g.named, n: g.n, variants: g.variants, keys: g.keys }));
    res.merged = given.length - groups.reduce((s, g) => s + g.variants.length, 0) + groups.reduce((s, g) => s + g.variants.length - 1, 0); // answers that joined another
    res.merged = groups.reduce((s, g) => s + (g.variants.length > 1 ? g.n - g.variants[0][1] : 0), 0);
    res.text = true; res.off = !!ov.off; res.groups = groups;
  } else if (q.type === "number") {
    res.kind = "number";
    const nums = full ? given.map(Number) : [];
    res.avg = full ? (nums.length ? nums.reduce((x, y) => x + y, 0) / nums.length : null) : (S.questions[q.id] || {}).avg;
    if (nums.length) { res.min = Math.min(...nums); res.max = Math.max(...nums); }
  }
  res.distinct = res.items.filter((x) => x.n > 0).length;
  return res;
}
// does a response's answer to q belong to this item (cross filter)
function fdMatches(q, v, item, mode, f) {
  if (!fdGiven(v)) return false;
  if (q.type === "scale") return v === item.match;
  if (fChoice(q.type)) { const one = Array.isArray(v) ? v : [v]; return item.match === "__other" ? one.some(fdIsOth) : one.includes(item.match); }
  if (item.variants) return item.variants.some(([t]) => t === fdSpell(v));
  return false;
}

// ---------- the dashboard
const fdShare = (n, answered) => (answered ? (n / answered) * 100 : 0);
const fdPctTxt = (n, answered) => (answered >= 10 ? ` <small>${Math.round(fdShare(n, answered))}%</small>` : "");
const fdAgo = (iso) => (typeof ytAgo === "function" ? ytAgo(iso) : pollWhen(iso));
const fdFull = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" }).format(new Date(iso));
function fdBar(q, it, answered, opts = {}) {
  const w = Math.max(it.n ? 1.5 : 0, fdShare(it.n, answered));
  const tip = `${it.label}: ${plural(it.n, "resposta", "respostas")}${answered >= 10 ? ` (${Math.round(fdShare(it.n, answered))}%)` : ""}`;
  const vars = it.variants && it.variants.length > 1 ? it.variants : null, open = (state.polls.fdVarOpen || {})[q.id + "|" + it.id];
  const lbl = opts.rest ? `<span class="fd-lbl">${esc(it.label)}</span>`
    : `<button type="button" class="fd-lbl fd-pick" data-fd="pick" data-q="${esc(q.id)}" data-item="${esc(it.id)}" title="${esc(it.label)} · clique para ver só estes envios em Uma por uma">${esc(it.label)}</button>`;
  return `<li class="fd-row${opts.rest ? " is-rest" : ""}${opts.top ? " is-top" : ""}" data-tip="${esc(tip)}">
    <span class="fd-row-top">${lbl}${vars ? `<button type="button" class="fd-varpill" data-fd="vars" data-q="${esc(q.id)}" data-item="${esc(it.id)}" aria-expanded="${!!open}" title="${open ? "Esconder" : "Ver"} as formas como foi escrito" aria-label="${open ? "Esconder" : "Ver"} ${vars.length - 1} ${vars.length - 1 === 1 ? "variação" : "variações"}">+${vars.length - 1}</button>` : ""}<span class="fd-val"><b>${it.n}</b>${fdPctTxt(it.n, answered)}</span></span>
    <span class="fd-track" role="img" aria-label="${esc(tip)}"><i style="width:${w}%"></i></span>
    ${vars && open ? `<span class="fd-var">${vars.map(([t, c]) => `<span title="${esc(t)}">${esc(t)}${c > 1 ? ` <b>×${c}</b>` : ""}</span>`).join("")}</span>` : ""}
  </li>`;
}
function fdCardHtml(f, q, i, R, S, mode) {
  const x = fdItems(f, q, R, S, mode), A = x.answered, total = R ? R.length : S.total;
  const blank = total > A ? ` · ${total - A} em branco` : "";
  const head = (extra = "") => `<header class="fd-ch"><span class="fd-n" aria-label="Pergunta ${i + 1}">P${i + 1}</span><h3>${esc(q.text)}</h3></header>
    <p class="fd-sub">${plural(A, "resposta", "respostas")}${x.items.length && q.type !== "scale" ? ` · ${plural(x.distinct, "diferente", "diferentes")}` : ""}${blank}${extra}</p>`;
  if (x.kind === "hidden") return `<section class="panel fd-card">${head()}<p class="fd-sub">As respostas em texto só quem edita vê.</p></section>`;
  if (x.kind === "number") return `<section class="panel fd-card">${head()}<div class="fd-tiles sm"><div class="fd-tile"><span>Média</span><b>${x.avg == null ? "—" : fmtN(x.avg, 2)}</b></div>${x.min != null ? `<div class="fd-tile"><span>Menor</span><b>${fmtN(x.min, 2)}</b></div><div class="fd-tile"><span>Maior</span><b>${fmtN(x.max, 2)}</b></div>` : ""}</div></section>`;
  if (!A) return `<section class="panel fd-card">${head()}<p class="fd-sub">Ninguém respondeu esta pergunta ainda.</p></section>`;
  const merged = x.text && x.merged ? ` <span class="fd-merged">· ${plural(x.merged, "resposta parecida foi juntada", "respostas parecidas foram juntadas")} · <button type="button" class="fd-link" data-fd="drawer" data-q="${esc(q.id)}">ver</button> / <button type="button" class="fd-link" data-fd="nogroup" data-q="${esc(q.id)}">desfazer</button></span>` : x.text && x.off ? ` <span class="fd-merged">· sem juntar parecidas · <button type="button" class="fd-link" data-fd="regroup" data-q="${esc(q.id)}">juntar de novo</button></span>` : "";
  const byN = (a, b) => b.n - a.n || a.label.localeCompare(b.label, "pt");
  let rows, foot = "";
  const topN = Math.max(0, ...x.items.map((it) => it.n));
  if (x.kind === "fixed" || x.distinct <= 8) {
    const list = x.kind === "fixed" ? x.items : x.items.filter((it) => it.n).sort(byN);
    rows = list.map((it) => fdBar(q, it, A, { top: it.n && it.n === topN })).join("");
  } else {
    const list = x.items.filter((it) => it.n).sort(byN), top = list.slice(0, 6), rest = list.slice(6), restN = rest.reduce((s, it) => s + it.n, 0);
    rows = top.map((it, k) => fdBar(q, it, A, { top: k === 0 })).join("") + fdBar(q, { id: "rest", label: `Outras (${rest.length} diferentes)`, n: restN }, A, { rest: true });
    foot = `<footer class="fd-cfoot"><button type="button" class="fd-link" data-fd="drawer" data-q="${esc(q.id)}">Ver todas as ${list.length} →</button></footer>`;
  }
  if (!foot && x.text && R) foot = `<footer class="fd-cfoot"><button type="button" class="fd-link" data-fd="drawer" data-q="${esc(q.id)}">Detalhes →</button></footer>`;
  return `<section class="panel fd-card">${head(merged)}${x.avg != null ? `<p class="fd-avg">Média <b>${fmtN(x.avg)}</b> <small>de ${q.max}</small></p>` : ""}<ul class="fd-bars">${rows}</ul>${foot}</section>`;
}

function formDashHtml(f, data) {
  if (!data || (!data.responses && !data.summary)) return data && data.error ? `<p class="err">${esc(data.error)}</p>` : loadingHtml();
  const P = state.polls, full = !!data.responses, pend = P.fdPendingDel && P.fdPendingDel.form === f.id ? P.fdPendingDel.rid : null;
  const R = full ? data.responses.filter((r) => r.rid !== pend) : null, S = full ? null : data.summary, total = full ? R.length : S.total;
  const mode = P.fdMode || "groups";
  if (!total) return `<section class="panel fd-empty"><p><b>Nenhuma resposta ainda.</b></p><p class="fd-sub">Compartilhe o link do formulário: <button class="btn sm ghost" type="button" data-form="copy">${pollIco.link} Copiar o link</button></p></section>`;
  let html = "";
  // numbers at the top
  if (full) {
    const d24 = R.filter((r) => Date.now() - Date.parse(r.at) < 864e5).length, edited = R.filter((r) => r.edited).length;
    html += `<div class="fd-tiles">
      <div class="fd-tile"><span>Respostas</span><b>${fmtN(total, 0)}</b></div>
      ${d24 !== total ? `<div class="fd-tile"><span>Últimas 24h</span><b>${fmtN(d24, 0)}</b></div>` : ""}
      <div class="fd-tile is-text"><span>Última</span><b title="${esc(fdFull(R[0].at))}">${esc(fdAgo(R[0].at))}</b></div>
      <button type="button" class="fd-tile is-btn${P.fdEdited ? " is-on" : ""}" data-fd="edited" aria-pressed="${!!P.fdEdited}"${edited ? "" : " disabled"} title="${edited ? "Mostrar em Uma por uma só as respostas editadas" : "Nenhuma resposta foi editada"}"><span>Editadas após envio</span><b>${fmtN(edited, 0)}</b></button>
    </div>`;
    // per day: a quiet line when it all came in one day
    const today = formDay(new Date().toISOString()), first = formDay(R[R.length - 1].at), days = [];
    for (let d = today, k = 0; k < 30 && (k < 14 || d >= first); k++) { days.unshift(d); const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 1); d = t.toISOString().slice(0, 10); }
    const per = days.map((d) => [d, R.filter((r) => formDay(r.at) === d).length]), busy = per.filter((x) => x[1]), mx = Math.max(1, ...per.map((x) => x[1])), dm = (d) => d.slice(8) + "/" + d.slice(5, 7);
    if (busy.length <= 1) html += `<p class="fd-dayline">Todas as respostas chegaram em ${dm(formDay(R[0].at))}${formDay(R[0].at) === today ? " (hoje)" : ""}.</p>`;
    else html += `<section class="panel fd-card fd-days"><header class="fd-ch"><h3>Respostas por dia</h3><span class="fd-sub">últimos ${per.length} dias</span></header>
      <div class="fd-cols" role="img" aria-label="Respostas por dia, ${per.map(([d, n]) => `${dm(d)}: ${n}`).join(", ")}">${per.map(([d, n], k) => `<span class="fd-col${d === today ? " is-today" : ""}" data-tip="${dm(d)}: ${plural(n, "resposta", "respostas")}">${n ? `<em>${n}</em>` : ""}<i style="height:${(n / mx) * 100}%"></i>${(per.length - 1 - k) % 7 === 0 || k === 0 ? `<small>${d === today ? "hoje" : dm(d)}</small>` : ""}</span>`).join("")}</div></section>`;
  }
  // the page-wide switch for the text answers
  if (full && f.questions.some((q) => q.type === "short" || q.type === "long" || q.other)) html += `<div class="fd-modebar"><div class="fd-seg" role="group" aria-label="Respostas de texto"><button type="button" data-fd="mode" data-v="groups" aria-pressed="${mode === "groups"}">Agrupadas</button><button type="button" data-fd="mode" data-v="all" aria-pressed="${mode === "all"}">Todas</button></div><span class="fd-sub">${mode === "groups" ? "Respostas iguais ou muito parecidas contam juntas." : "Cada forma de escrever conta separada."}</span></div>`;
  html += `<div class="fd-grid">${f.questions.map((q, i) => fdCardHtml(f, q, i, R, S, mode)).join("")}</div>`;
  if (full) html += fdOneHtml(f, R, mode);
  if (P.fdDrawer && full) html += fdDrawerHtml(f, R, mode);
  return `<div class="fd">${html}</div>`;
}

// ---------- Uma por uma
function fdFiltered(f, R, mode) {
  const P = state.polls; let list = R;
  if (P.fdEdited) list = list.filter((r) => r.edited);
  const F = P.fdFilter;
  if (F && F.form === f.id) {
    const q = f.questions.find((x) => x.id === F.q), it = q && fdItems(f, q, R, null, mode).items.find((x) => x.id === F.item);
    if (q && it) list = list.filter((r) => fdMatches(q, r.a[q.id], it, mode, f));
  }
  return list;
}
function fdOneHtml(f, R, mode) {
  const P = state.polls, list = fdFiltered(f, R, mode), F = P.fdFilter && P.fdFilter.form === f.id ? P.fdFilter : null;
  const chips = `${F ? `<span class="fd-chip">${esc(F.qText)}: <b title="${esc(F.label)}">${esc(F.label)}</b><button type="button" data-fd="unfilter" aria-label="Tirar o filtro ${esc(F.label)}">×</button></span>` : ""}${P.fdEdited ? `<span class="fd-chip">Editadas após envio<button type="button" data-fd="edited" aria-label="Tirar o filtro de editadas">×</button></span>` : ""}`;
  if (!list.length) return `<section class="panel fd-card fd-one" id="fd-one"><header class="fd-one-head"><h3>Uma por uma</h3>${chips}</header><p class="fd-sub">Nenhum envio com este filtro.</p></section>`;
  const k = Math.min(Math.max(0, P.fdOne || 0), list.length - 1), r = list[k];
  const val = (q) => { const v = r.a[q.id]; if (!fdGiven(v)) return '<span class="fd-sub">em branco</span>'; if (q.type === "single" || q.type === "select") return esc(fOptText(q, v)); if (q.type === "multi") return v.map((x) => esc(fOptText(q, x))).join(", "); return esc(String(v)).replace(/\n/g, "<br>"); };
  return `<section class="panel fd-card fd-one" id="fd-one" tabindex="-1" aria-label="Uma resposta por vez. Use as setas esquerda e direita.">
    <header class="fd-one-head"><h3>Uma por uma</h3>${chips}<span class="spacer"></span>
      <button class="icon-btn" type="button" data-fd="one" data-v="${k - 1}" aria-label="Resposta anterior (←)"${k ? "" : " disabled"}>←</button>
      <label class="fd-jump"><input type="number" min="1" max="${list.length}" value="${k + 1}" data-fd-jump aria-label="Ir para a resposta número"> <span>de ${list.length}</span></label>
      <button class="icon-btn" type="button" data-fd="one" data-v="${k + 1}" aria-label="Próxima resposta (→)"${k < list.length - 1 ? "" : " disabled"}>→</button>
      <span class="fd-menu"><button class="icon-btn" type="button" data-fd="menu" aria-haspopup="true" aria-expanded="${!!P.fdMenu}" aria-label="Mais ações">⋯</button>
        ${P.fdMenu ? `<span class="fd-menu-pop" role="menu"><button type="button" role="menuitem" class="danger" data-fd="rdel" data-v="${esc(r.rid)}">${pollIco.del} Excluir esta resposta</button></span>` : ""}</span></header>
    <p class="fd-sub">Enviada <span title="${esc(fdFull(r.at))}">${esc(fdAgo(r.at))}</span>${r.edited ? ` · editada <span title="${esc(fdFull(r.edited))}">${esc(fdAgo(r.edited))}</span>` : ""}</p>
    <dl>${f.questions.map((q) => `<dt>${esc(q.text)}</dt><dd>${val(q)}</dd>`).join("")}</dl>
  </section>`;
}

// ---------- the side panel: every answer of one question
function fdDrawerHtml(f, R, mode) {
  const P = state.polls, D = P.fdDrawer, q = f.questions.find((x) => x.id === D.q); if (!q) return "";
  const x = fdItems(f, q, R, null, mode), A = x.answered, s = normText(D.s || "");
  let list = x.items.filter((it) => it.n && (!s || normText(it.label).includes(s) || (it.variants || []).some(([t]) => normText(t).includes(s))));
  const last = (it) => { let best = ""; for (const r of R) if (r.at > best && fdMatches(q, r.a[q.id], it, mode, f)) best = r.at; return best; };
  if (D.sort === "az") list.sort((a, b) => a.label.localeCompare(b.label, "pt"));
  else if (D.sort === "new") { const m = new Map(list.map((it) => [it.id, last(it)])); list.sort((a, b) => m.get(b.id).localeCompare(m.get(a.id))); }
  else list.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "pt"));
  const once = list.filter((it) => it.n === 1), foldOnce = !s && D.sort !== "az" && once.length > 3 && !D.once;
  const shown = foldOnce ? list.filter((it) => it.n > 1) : list;
  const ov = fdQr(fdOv(f.id), q.id), dups = x.text && !x.off ? fdDuplicates(x.groups, ov.ignore) : [];
  const row = (it) => {
    const vars = it.variants && it.variants.length > 1 ? it.variants : null, open = (D.open || {})[it.id], ren = D.rename === it.id;
    return `<li class="fdd-row">
      <div class="fdd-top">${ren ? `<form class="fdd-ren" data-fd-ren="${esc(it.gid)}"><input type="text" name="name" value="${esc(it.label)}" maxlength="80" aria-label="Novo nome do grupo"><button class="btn sm primary" type="submit">OK</button><button class="btn sm ghost" type="button" data-fd="ren-cancel">Cancelar</button></form>`
        : `<button type="button" class="fd-lbl fd-pick" data-fd="pick" data-q="${esc(q.id)}" data-item="${esc(it.id)}" title="${esc(it.label)} · ver só estes envios">${esc(it.label)}</button>`}
        <span class="fd-val"><b>${it.n}</b>${fdPctTxt(it.n, A)}</span></div>
      <span class="fd-track"><i style="width:${Math.max(1.5, fdShare(it.n, A))}%"></i></span>
      <div class="fdd-acts">${vars ? `<button type="button" class="fd-varbtn" data-fd="dvars" data-item="${esc(it.id)}" aria-expanded="${!!open}">${open ? "esconder variações" : `+${vars.length - 1} ${vars.length - 1 === 1 ? "variação" : "variações"}`}</button>` : ""}
        ${it.gid && !ren ? `<button type="button" class="fd-link" data-fd="ren" data-item="${esc(it.id)}">renomear</button>${it.named ? ` <button type="button" class="fd-link" data-fd="ren-reset" data-gid="${esc(it.gid)}">nome automático</button>` : ""}` : ""}</div>
      ${vars && open ? `<ul class="fdd-vars">${vars.map(([t, c]) => `<li><span title="${esc(t)}">${esc(t)}</span><b>×${c}</b>${it.gid ? `<button type="button" class="fd-link" data-fd="split" data-v="${esc(t)}" title="Contar “${esc(t)}” separado">tirar do grupo</button>` : ""}</li>`).join("")}</ul>` : ""}
    </li>`;
  };
  return `<div class="fdd-back" data-fd="close"></div>
  <aside class="fdd" role="dialog" aria-modal="true" aria-labelledby="fdd-title">
    <header class="fdd-head"><div><h3 id="fdd-title">${esc(q.text)}</h3><p class="fd-sub">${plural(A, "resposta", "respostas")} · ${plural(x.distinct, "diferente", "diferentes")}</p></div><button class="icon-btn" type="button" data-fd="close" aria-label="Fechar">×</button></header>
    <div class="fdd-tools"><input type="search" data-fd-search placeholder="Buscar nas respostas" value="${esc(D.s || "")}" aria-label="Buscar nas respostas">
      <label class="fdd-sort">Ordenar <select data-fd-sort><option value="count"${!D.sort || D.sort === "count" ? " selected" : ""}>mais comum</option><option value="az"${D.sort === "az" ? " selected" : ""}>A–Z</option><option value="new"${D.sort === "new" ? " selected" : ""}>mais recente</option></select></label></div>
    ${dups.length ? `<section class="fdd-dups"><h4>Possíveis duplicatas</h4><ul>${dups.map((d) => `<li><span><b title="${esc(d.a.label)}">${esc(d.a.label)}</b> <small>×${d.a.n}</small> e <b title="${esc(d.b.label)}">${esc(d.b.label)}</b> <small>×${d.b.n}</small></span><span class="fdd-dup-acts"><button class="btn sm" type="button" data-fd="join" data-a="${esc(d.a.id)}" data-b="${esc(d.b.id)}">Juntar</button><button class="btn sm ghost" type="button" data-fd="ignore" data-v="${esc(d.pair)}">Ignorar</button></span></li>`).join("")}</ul></section>` : ""}
    <ul class="fdd-list">${shown.map(row).join("") || `<li class="fd-sub">Nada com essa busca.</li>`}</ul>
    ${foldOnce ? `<button type="button" class="fdd-once" data-fd="once">${plural(once.length, "resposta apareceu só 1 vez", "respostas apareceram só 1 vez")} · mostrar</button>` : D.once && once.length > 3 && !s ? `<button type="button" class="fdd-once" data-fd="once">esconder as que apareceram só 1 vez</button>` : ""}
    ${x.text ? `<p class="fd-sub fdd-note">Juntar, ignorar, renomear e tirar do grupo mudam só a forma de mostrar (as respostas não mudam) e ficam salvos no servidor: valem para todos os editores, em qualquer aparelho. ${x.off ? `<button type="button" class="fd-link" data-fd="regroup" data-q="${esc(q.id)}">Juntar parecidas de novo</button>` : `<button type="button" class="fd-link" data-fd="nogroup" data-q="${esc(q.id)}">Não juntar parecidas nesta pergunta</button>`}${Object.keys(ov).length ? ` · <button type="button" class="fd-link" data-fd="ovreset" data-q="${esc(q.id)}">desfazer tudo desta pergunta</button>` : ""}</p>` : ""}
  </aside>`;
}

function formCsv(f, R) {
  const cell = (s) => { s = String(s == null ? "" : s); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const val = (q, v) => (v == null ? "" : q.type === "single" || q.type === "select" ? fOptText(q, v) : q.type === "multi" ? v.map((x) => fOptText(q, x)).join(" | ") : v);
  const rows = [["Enviada em", "Editada em", ...f.questions.map((q) => q.text)], ...R.slice().reverse().map((r) => [pollWhen(r.at), r.edited ? pollWhen(r.edited) : "", ...f.questions.map((q) => val(q, r.a[q.id]))])];
  downloadBlob(new Blob(["﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }), f.title.replace(/[^\w\sÀ-ú-]+/g, "").trim().slice(0, 60) + " - respostas.csv");
}

// ---------- deleting with a 5 s "Desfazer"
function fdUndoBar(msg, onUndo) {
  let el = $("#fd-undo"); if (!el) { el = document.createElement("div"); el.id = "fd-undo"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.innerHTML = `<span>${esc(msg)}</span><button type="button">Desfazer</button>`; el.hidden = false;
  el.querySelector("button").onclick = () => { el.hidden = true; onUndo(); };
  clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 5000);
}
function fdDelete(f, rid) {
  const P = state.polls;
  if (P.fdPendingDel) fdCommitDel(); // one at a time
  P.fdMenu = false;
  P.fdPendingDel = { form: f.id, rid, t: setTimeout(fdCommitDel, 5000) };
  renderPolls(); fdUndoBar("Resposta excluída", () => { clearTimeout(P.fdPendingDel && P.fdPendingDel.t); P.fdPendingDel = null; renderPolls(); });
}
async function fdCommitDel() {
  const P = state.polls, d = P && P.fdPendingDel; if (!d) return;
  clearTimeout(d.t); P.fdPendingDel = null;
  try { const j = await api("/api/polls?form=" + encodeURIComponent(d.form) + "&resp=" + encodeURIComponent(d.rid), { method: "DELETE" }); P.formData[d.form] = { form: j.form, responses: j.responses }; formPut(j.form); }
  catch (e) { toast("Não foi possível excluir: " + errMsg(e)); }
  if (P.form === d.form) renderPolls();
}

// ---------- events
function fdRender(focusSel) {
  renderPolls();
  if (focusSel) { const el = document.querySelector(focusSel); if (el) el.focus(); }
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-fd]"); const P = state.polls;
  if (P && P.fdMenu && !(b && b.dataset.fd === "menu") && !(ev.target.closest && ev.target.closest(".fd-menu-pop"))) { P.fdMenu = false; if (!b) return renderPolls(); }
  if (!b || !P) return;
  const act = b.dataset.fd, data = (P.formData || {})[P.form], f = data && data.form; if (!f) return;
  const mode = P.fdMode || "groups";
  if (act === "mode") { P.fdMode = b.dataset.v; lsSet("mujin_fd_mode", P.fdMode); return fdRender(`[data-fd="mode"][data-v="${P.fdMode}"]`); }
  if (act === "vars") { P.fdVarOpen = P.fdVarOpen || {}; const k = b.dataset.q + "|" + b.dataset.item; P.fdVarOpen[k] = !P.fdVarOpen[k]; return fdRender(`[data-fd="vars"][data-q="${b.dataset.q}"][data-item="${b.dataset.item}"]`); }
  if (act === "drawer") { P.fdDrawer = { q: b.dataset.q, s: "", sort: "count", open: {}, back: b.dataset.q }; return fdRender("[data-fd-search]"); }
  if (act === "close") { const q = P.fdDrawer && P.fdDrawer.q; P.fdDrawer = null; return fdRender(`[data-fd="drawer"][data-q="${q}"]`); }
  if (act === "once") { P.fdDrawer.once = !P.fdDrawer.once; return fdRender(); }
  if (act === "dvars") { const D = P.fdDrawer; D.open = D.open || {}; D.open[b.dataset.item] = !D.open[b.dataset.item]; return fdRender(`.fdd [data-fd="dvars"][data-item="${b.dataset.item}"]`); }
  if (act === "ren") { P.fdDrawer.rename = b.dataset.item; return fdRender(".fdd-ren input"); }
  if (act === "ren-cancel") { P.fdDrawer.rename = null; return fdRender(); }
  if (act === "ren-reset") { const q = P.fdDrawer.q; fdOvSet(f.id, (o) => { delete (fdQ(o, q).rename || {})[b.dataset.gid]; }); return fdRender(); }
  if (act === "split") { const q = P.fdDrawer.q; fdOvSet(f.id, (o) => { const Q = fdQ(o, q); Q.split = [...new Set([...(Q.split || []), b.dataset.v])]; }); toast(`“${b.dataset.v}” agora conta separado.`); return fdRender(); }
  if (act === "join") { const q = P.fdDrawer.q; fdOvSet(f.id, (o) => { const Q = fdQ(o, q); Q.merge = [...(Q.merge || []), [b.dataset.a, b.dataset.b]]; }); toast("Respostas juntadas."); return fdRender(); }
  if (act === "ignore") { const q = P.fdDrawer.q; fdOvSet(f.id, (o) => { const Q = fdQ(o, q); Q.ignore = [...new Set([...(Q.ignore || []), b.dataset.v])]; }); return fdRender(); }
  if (act === "nogroup" || act === "regroup") { fdOvSet(f.id, (o) => { fdQ(o, b.dataset.q).off = act === "nogroup"; }); toast(act === "nogroup" ? "As parecidas desta pergunta não são mais juntadas." : "As parecidas voltaram a ser juntadas."); return fdRender(); }
  if (act === "ovreset") { fdOvSet(f.id, (o) => { delete (o.q || {})[b.dataset.q]; }); toast("Desfeito: esta pergunta voltou ao automático."); return fdRender(); }
  if (act === "pick") { // cross filter: only the submissions with this answer
    const q = f.questions.find((x) => x.id === b.dataset.q), it = q && fdItems(f, q, data.responses, null, mode).items.find((x) => x.id === b.dataset.item);
    if (!it) return;
    P.fdFilter = { form: f.id, q: q.id, item: it.id, label: it.label, qText: q.text }; P.fdOne = 0; P.fdDrawer = null;
    renderPolls(); const one = $("#fd-one"); if (one) { one.scrollIntoView({ behavior: "smooth", block: "start" }); one.focus({ preventScroll: true }); }
    return;
  }
  if (act === "unfilter") { P.fdFilter = null; P.fdOne = 0; return fdRender("#fd-one"); }
  if (act === "edited") { P.fdEdited = !P.fdEdited; P.fdOne = 0; renderPolls(); const one = $("#fd-one"); if (one && P.fdEdited) one.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (act === "one") { P.fdOne = Number(b.dataset.v); return fdRender(`[data-fd="one"][data-v="${b.dataset.v > (P.fdOne - 1) ? Number(b.dataset.v) + 1 : Number(b.dataset.v) - 1}"]`); }
  if (act === "menu") { P.fdMenu = !P.fdMenu; return fdRender(P.fdMenu ? '.fd-menu-pop [role="menuitem"]' : '[data-fd="menu"]'); }
  if (act === "rdel") return fdDelete(f, b.dataset.v);
});
document.addEventListener("submit", (ev) => {
  const fm = ev.target.closest && ev.target.closest("[data-fd-ren]"); if (!fm) return;
  ev.preventDefault();
  const P = state.polls, f = P.formData[P.form].form, q = P.fdDrawer.q, gid = fm.dataset.fdRen, name = fm.name.value.trim().slice(0, 80);
  fdOvSet(f.id, (o) => { const Q = fdQ(o, q); Q.rename = Q.rename || {}; if (name) Q.rename[gid] = name; else delete Q.rename[gid]; });
  P.fdDrawer.rename = null; fdRender();
});
document.addEventListener("input", (ev) => {
  const i = ev.target, P = state.polls; if (!P || !i.matches) return;
  if (i.matches("[data-fd-search]") && P.fdDrawer) { P.fdDrawer.s = i.value; const pos = i.selectionStart; renderPolls(); const n = $("[data-fd-search]"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }
});
document.addEventListener("change", (ev) => {
  const i = ev.target, P = state.polls; if (!P || !i.matches) return;
  if (i.matches("[data-fd-sort]") && P.fdDrawer) { P.fdDrawer.sort = i.value; fdRender("[data-fd-sort]"); }
  if (i.matches("[data-fd-jump]")) { const n = Math.round(Number(i.value)); if (n >= 1) { P.fdOne = n - 1; fdRender("[data-fd-jump]"); } }
});
document.addEventListener("keydown", (ev) => {
  const P = state.polls; if (!P || !P.form || P.formTab !== "dash" || $("#v-enquetes").hidden) return;
  if (ev.key === "Escape") { if (P.fdDrawer) { ev.preventDefault(); const q = P.fdDrawer.q; P.fdDrawer = null; return fdRender(`[data-fd="drawer"][data-q="${q}"]`); } if (P.fdMenu) { P.fdMenu = false; return fdRender('[data-fd="menu"]'); } }
  if (P.fdDrawer) { // keep the keyboard inside the side panel
    if (ev.key === "Tab") { const els = [...document.querySelectorAll(".fdd button, .fdd input, .fdd select")].filter((e) => !e.disabled); if (!els.length) return; const first = els[0], last = els[els.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); } }
    return;
  }
  const t = ev.target; if (t.matches && t.matches("input, textarea, select") && !t.matches("[data-fd-jump]")) return;
  if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight" || ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const btn = $(`.fd-one [data-fd="one"]:nth-of-type(${ev.key === "ArrowLeft" ? 1 : 2})`), all = document.querySelectorAll('.fd-one [data-fd="one"]'), use = all[ev.key === "ArrowLeft" ? 0 : 1];
  if (!use || use.disabled) return; ev.preventDefault(); P.fdOne = Number(use.dataset.v); fdRender(t.matches && t.matches("[data-fd-jump]") ? "[data-fd-jump]" : null);
});
