// ---------------------------------------------------------------- Visitas (Planilha, with the password)
// Each page view is counted on the server per day and per section, and each browser counts as a visitor on its first
// view of the day (a date kept in this browser). Nothing about who visits is sent or stored. Editors aren't counted.
const STAT_NAMES = { agenda: "Home e Agenda", enquetes: "Enquetes e pesquisas", ranking: "Ranking", episodios: "Episódios", grupos: "Grupos", conexoes: "Conexões", planilha: "Planilha", palette: "IU's Palette", artista: "Páginas de artista", convidado: "Páginas de convidado", conteudo: "Páginas de conteúdo", formulario: "Formulários", enquete: "Enquetes (página própria)", debut: "Idol Draft (jogo)" };
let statLast = "";
function statHit(v) {
  if (state.canEdit || !STAT_NAMES[v]) return;
  const h = location.hash.slice(1), sub = h.startsWith("conteudo/") ? "conteudo" : h.startsWith("formulario/") ? "formulario" : h.startsWith("enquete/") ? "enquete" : v;
  if (sub + h === statLast) return; statLast = sub + h;
  const today = new Date().toISOString().slice(0, 10), first = lsGet("mujin_seen_day", "") !== today;
  if (first) lsSet("mujin_seen_day", today);
  try { fetch("/api/settings?hit=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ v: sub, first }), keepalive: true }).catch(() => {}); } catch (e) {}
}
state.stats = null; // { days, period, loading, error }
async function loadStats(period) {
  const S = (state.stats = { ...(state.stats || {}), period: period || (state.stats && state.stats.period) || 30, loading: true });
  renderStats();
  try { const j = await api("/api/settings?stats=1&days=" + S.period); S.days = j.days || []; S.error = ""; }
  catch (e) { S.error = "Não foi possível carregar as visitas agora."; }
  S.loading = false; renderStats();
}
function renderStats() {
  const el = $("#stats-panel"); if (!el) return;
  if (!state.canEdit) { el.innerHTML = ""; return; }
  const S = state.stats || {}, D = S.days || [], sum = (k, list = D) => list.reduce((s, d) => s + (d[k] || 0), 0);
  const last7 = D.slice(-7), today = D[D.length - 1] || {};
  const head = `<div class="panel-head"><div><h2>Visitas</h2><p class="hint">Contagem por dia, sem guardar nada sobre quem visita. Quem está logado não conta.</p></div><span class="spacer"></span>
    <div class="seg" role="group" aria-label="Período">${[7, 30, 90].map((n) => `<button type="button" data-stats="period" data-v="${n}" aria-pressed="${S.period === n}">${n} dias</button>`).join("")}</div></div>`;
  if (S.error) { el.innerHTML = head + `<p class="err">${esc(S.error)}</p>`; return; }
  if (!D.length) { el.innerHTML = head + loadingHtml(); return; }
  const mx = Math.max(1, ...D.map((d) => d.visitors)), dm = (d) => d.slice(8) + "/" + d.slice(5, 7);
  const secs = {}; for (const d of D) for (const [k, n] of Object.entries(d.v || {})) secs[k] = (secs[k] || 0) + n;
  const secList = Object.entries(secs).sort((a, b) => b[1] - a[1]), secTotal = secList.reduce((s, x) => s + x[1], 0), secMax = Math.max(1, ...secList.map((x) => x[1]));
  const tile = (l, v, sub) => `<div class="fd-tile"><span>${l}</span><b>${fmtN(v, 0)}</b>${sub ? `<small class="st-sub">${sub}</small>` : ""}</div>`;
  el.innerHTML = `${head}
    <div class="fd-tiles st-tiles">${tile("Visitantes hoje", today.visitors || 0)}${tile("Visitantes em 7 dias", sum("visitors", last7))}${tile(`Páginas vistas em ${S.period} dias`, sum("views"))}${tile(`Votos em ${S.period} dias`, sum("votes"))}${tile(`Respostas de formulário em ${S.period} dias`, sum("answers"))}</div>
    <h3 class="st-h">Visitantes por dia</h3>
    <div class="fd-cols st-cols" role="img" aria-label="Visitantes por dia: ${D.map((d) => `${dm(d.date)} ${d.visitors}`).join(", ")}">${D.map((d, k) => `<span class="fd-col${k === D.length - 1 ? " is-today" : ""}" data-tip="${dm(d.date)}: ${plural(d.visitors, "visitante", "visitantes")} · ${plural(d.views, "página", "páginas")}${d.votes ? " · " + plural(d.votes, "voto", "votos") : ""}${d.answers ? " · " + plural(d.answers, "resposta", "respostas") : ""}">${d.visitors && D.length <= 31 ? `<em>${d.visitors}</em>` : ""}<i style="height:${(d.visitors / mx) * 100}%"></i>${(D.length - 1 - k) % 7 === 0 || (k === 0 && (D.length - 1) % 7 > 3) ? `<small>${k === D.length - 1 ? "hoje" : dm(d.date)}</small>` : ""}</span>`).join("")}</div>
    <h3 class="st-h">Seções mais abertas <small>(${S.period} dias)</small></h3>
    ${secList.length ? `<ul class="fd-bars st-secs">${secList.map(([k, n]) => `<li class="fd-row" data-tip="${esc(STAT_NAMES[k] || k)}: ${plural(n, "visita", "visitas")}"><span class="fd-row-top"><span class="fd-lbl">${esc(STAT_NAMES[k] || k)}</span><span class="fd-val"><b>${fmtN(n, 0)}</b> <small>${Math.round((n / secTotal) * 100)}%</small></span></span><span class="fd-track"><i style="width:${(n / secMax) * 100}%"></i></span></li>`).join("")}</ul>` : `<p class="hint">Ainda não há visitas contadas neste período.</p>`}`;
}
document.addEventListener("click", (ev) => { const b = ev.target.closest && ev.target.closest('[data-stats="period"]'); if (b) loadStats(Number(b.dataset.v)); });
