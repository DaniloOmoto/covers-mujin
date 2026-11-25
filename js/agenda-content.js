// ---------------------------------------------------------------- the page of one content (#conteudo/<id>)
// A card of "Conteúdos da live e Reacts do Incentive" opens it: the poster, andamento and progress, the dates (started,
// last seen, finished or dropped), the link to its ficha, the lives where it was on the agenda (this week and every
// week in the Arquivo de agendas) and the episodes seen per month.
state.agContent = null;   // the id of the open content
let agcWeeks = null, agcWeeksAt = 0; // the archive, read once in a while

async function agcLoadWeeks() {
  if (agcWeeks && Date.now() - agcWeeksAt < 5 * 60000) return;
  try { const r = await fetch(edUrl("/api/settings?archive=1"), { cache: "no-store" }); const j = r.ok ? await r.json() : {}; agcWeeks = j.weeks || []; agcWeeksAt = Date.now(); }
  catch (e) { agcWeeks = agcWeeks || []; }
  if (state.agContent && !$("#v-agenda").hidden) renderAgenda();
}
function agcOpen(id) {
  state.agContent = id; state.agArch = null; state.agEdit = null;
  agcLoadWeeks();
}
// every live where this content was on the agenda, newest first: { date, day, time, ep, label }
function agcLives(c) {
  const seen = new Map();
  const weeks = [agData().week, ...(agcWeeks || [])];
  for (const w of weeks) w.forEach((d, i) => {
    if (d.off || seen.has(d.date)) return;
    for (const t of d.items) {
      const it = agItem(t);
      if (it.cls === "show" || it.cls === "publi" || agContentFor(it.name, [c]) !== c) continue;
      seen.set(d.date, { date: d.date, day: AG_DAYS[i], time: durLabel(d), ep: it.ep || "" });
    }
  });
  return [...seen.values()].sort((a, b) => b.date.localeCompare(a.date));
}
function agContentPageHtml() {
  const a = agData(), c = a.contents.find((x) => x.id === state.agContent);
  const back = `<a class="poll-back" href="#agenda" data-agc="back">← Home e Agenda</a>`;
  if (!c) return `${back}<div class="empty"><h3>Conteúdo não encontrado</h3><p>Ele pode ter sido excluído dos Reacts.</p></div>`;
  if (!$("#v-agenda").hidden) document.title = c.name + " · Central do Tohr";
  agWantPosters([c]); // opened straight from a link: the poster and the ficha may not be known yet
  const p = agPoster(c), cls = agTypeCls(c.type), game = cls === "game", st = Object.fromEntries(AG_STATUS);
  const n = agNum(c.progress), pc = agPct(c.progress), total = c.total || (p && p.total) || 0;
  const pct = pc !== null ? pc : total > 1 && n ? Math.min(100, Math.round((n / total) * 100)) : c.status === "done" ? 100 : 0;
  const src = p && p.url && !agBadImg.has(p.url) ? p.url : p && p.alt && !agBadImg.has(p.alt) ? p.alt : "";
  const status = c.status === "watching" ? (game ? "Jogando" : "Vendo") : st[c.status] || "";
  const prog = c.status === "done" ? "Finalizado" : c.status === "dropped" ? (c.progress && c.progress !== "-" ? `Parou em ${esc(c.progress)}` : "Dropado")
    : pc !== null ? `${pc}% concluído` : c.progress && c.progress !== "-" ? esc(c.progress) + (total > 1 ? ` de ${total}` : "") : c.status === "todo" ? "Ainda não começou" : "—";
  const dates = [["Começou", c.started], [game ? "Jogado por último" : "Visto por último", c.last], ["Terminou", c.finished], ["Dropado", c.dropped]].filter((x) => x[1]);
  const lives = agcLives(c), seenTotal = agSeenTotal(c);
  const months = Object.entries(c.seen || {}).sort((x, y) => x[0].localeCompare(y[0])).slice(-12), mx = Math.max(1, ...months.map((m) => m[1]));
  return `${back}
  <section class="panel agc">
    <div class="agc-hero">
      <div class="agc-poster k-${cls}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : `<span class="ag-ph">${agIcon(cls)}<b>${esc(c.name)}</b></span>`}</div>
      <div class="agc-main">
        <p class="agc-kind"><span class="ag-badge agc-type">${esc(c.type)}</span><span class="ag-st st-${esc(c.status)}">${esc(status)}</span></p>
        <h2>${esc(c.name)}</h2>
        <p class="agc-prog">${prog}</p>
        ${pct ? `<span class="ag-bar agc-bar" role="img" aria-label="${pct}% ${game ? "jogado" : "visto"}"><i style="width:${pct}%"></i></span>` : ""}
        <dl class="agc-facts">
          ${dates.map(([l, d]) => `<div><dt>${l}</dt><dd>${fmtDate(d)} <small>${agAgo(d)}</small></dd></div>`).join("")}
          ${seenTotal ? `<div><dt>Episódios contados</dt><dd>${seenTotal}</dd></div>` : ""}
          <div><dt>Lives na agenda</dt><dd>${lives.length}${agcWeeks ? "" : " <small>(carregando o arquivo…)</small>"}</dd></div>
        </dl>
        <div class="agc-acts">
          ${p && p.link ? `<a class="btn sm" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Abrir a ficha ↗</a>` : ""}
          <button class="btn sm ghost" type="button" data-agc="copy">${pollIco.link} Copiar link</button>
          ${state.canEdit ? `<button class="btn sm ghost" type="button" data-agc="edit" data-id="${esc(c.id)}">✎ Editar</button>` : ""}
        </div>
      </div>
    </div>
  </section>
  <div class="agc-grid">
    <section class="panel agc-lives"><div class="panel-head"><h2>Lives em que apareceu</h2><span class="pill">${lives.length}</span></div>
      ${lives.length ? `<p class="hint">${lives.length > 1 ? `A primeira em ${fmtDate(lives[lives.length - 1].date)}, a última em ${fmtDate(lives[0].date)}.` : `Em ${fmtDate(lives[0].date)}.`}</p>
        <ul class="agc-list">${lives.map((l) => `<li><span class="agc-d"><b>${l.day.slice(0, 3)} ${agShortDate(l.date)}</b><small>${esc(l.time)}</small></span>${l.ep ? `<span class="ag-prog ag-plan">Ep. ${esc(l.ep)}</span>` : ""}</li>`).join("")}</ul>`
        : `<p class="hint">${agcWeeks ? "Ainda não apareceu na agenda (o arquivo guarda as semanas desde que foi criado)." : "Carregando o arquivo de agendas…"}</p>`}
    </section>
    <section class="panel agc-months"><div class="panel-head"><h2>${game ? "Avanço" : "Episódios vistos"} por mês</h2></div>
      ${months.length ? `<div class="agc-bars">${months.map(([m, v]) => `<div class="agc-mrow" title="${AG_MONTHS[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}: ${plural(v, "episódio", "episódios")}"><span>${AG_MONTHS[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}</span><span class="fd-track"><i style="width:${(v / mx) * 100}%"></i></span><b>${v}</b></div>`).join("")}</div>`
        : `<p class="hint">Nenhum episódio contado ainda. Cada avanço (+1 ep. ou o episódio editado) entra no mês em que foi visto.</p>`}
    </section>
  </div>`;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-agc]"); if (!b) return;
  const act = b.dataset.agc;
  if (act === "back") { ev.preventDefault(); state.agContent = null; try { history.pushState(null, "", "#agenda"); } catch (e) {} renderAgenda(); document.title = "Home e Agenda · Central do Tohr"; window.scrollTo && window.scrollTo(0, 0); }
  else if (act === "copy") pollCopy(location.origin + "/#conteudo/" + encodeURIComponent(state.agContent), "Link do conteúdo copiado.");
  else if (act === "edit") { const id = b.dataset.id; state.agContent = null; try { history.pushState(null, "", "#agenda"); } catch (e) {} state.agCEdit = id; renderAgenda(); setTimeout(() => { const f = $("#ag-cform"); if (f) f.scrollIntoView({ block: "start", behavior: "smooth" }); }, 30); }
});
