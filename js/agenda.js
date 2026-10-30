// ======================================================================
// Agenda: the week's live calendar, official links and the contents
// being watched (it replaces the "Calendário Live do Tohr" spreadsheet).
// Times are Brasília time. Saved in /api/settings ("agenda"), edited with the password.
// ======================================================================
const AG_TZ = "America/Sao_Paulo";
const AG_DAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const AG_STATUS = [["watching", "Vendo/jogando"], ["todo", "Não iniciado"], ["paused", "Pausado"], ["done", "Finalizado"]];
// first version, from the spreadsheet (week of 26/10/2026)
const AG_SEED = {
  week: [
    { date: "2026-10-26", start: "17:00", end: "00:00", items: ["*publi gameplay: Meadgard", "Os Últimos Lançamentos do Kpop"] },
    { date: "2026-10-27", start: "15:00", end: "00:00", items: ["Os Últimos Lançamentos do Kpop", "Lee Mujin Service", "Time To Twice", "Gameplay: Pokémon Shield"] },
    { date: "2026-10-28", start: "13:00", end: "21:00", items: ["Os Últimos Lançamentos do Kpop", "KODE", "Programa do JOHNNY, Canal do Minho e mais!"] },
    { date: "2026-10-29", start: "13:00", end: "00:00", items: ["Os Últimos Lançamentos do Kpop", "Gameplay: Yakuza: Like a Dragon", "Filme: Trapezium (2024)"] },
    { date: "2026-10-30", start: "13:00", end: "00:00", items: ["Os Últimos Lançamentos do Kpop", "K-Drama: Weak Hero Class", "K-Drama: Hospital Playlist", "Anime: Hunter x Hunter", "Anime: Jujutsu Kaisen", "Anime: Daemons of the Shadow Realm", "Anime: The Apothecary Diaries"] },
    { date: "2026-10-31", off: true, start: "", end: "", items: [] },
    { date: "2026-11-01", off: true, start: "", end: "", items: [] },
  ],
  links: [
    { label: "Twitch", url: "https://www.twitch.tv/tohr" },
    { label: "Cortes do Tohr", url: "https://www.youtube.com/@Tohr" },
    { label: "Tohr Gameplays", url: "https://www.youtube.com/@TohrGameplays" },
    { label: "Rafael Tohr (vlogs e outros conteúdos)", url: "https://www.youtube.com/@RafaelTohr" },
    { label: "Cinefy", url: "https://cinefy.gg/tohr" },
    { label: "Incentive", url: "https://incentive.gg/tohr" },
    { label: "Telegram", url: "https://t.me/tohrnmail" },
    { label: "Instagram", url: "https://www.instagram.com/rafaeltohr/" },
    { label: "X (twitter)", url: "https://x.com/RafaelTohr" },
    { label: "TikTok", url: "https://www.tiktok.com/@rafaeltohr" },
  ],
  contents: [
    ["Anime", "Hunter x Hunter (2011)", "watching", "Ep. 93"], ["Anime", "Daemons of the Shadow Realm", "watching", "Ep. 22"],
    ["Anime", "Jujutsu Kaisen", "watching", "Ep. 13"], ["Anime", "Naruto", "watching", "Ep. 18"], ["Anime", "The Apothecary Diaries", "watching", "Ep. 4"],
    ["Anime", "SPY X FAMILY", "watching", "Ep. 6"], ["K-drama", "Weak Hero Class", "watching", "Ep. 4"], ["K-drama", "Hospital Playlist", "watching", "Ep. 93"],
    ["Jogo", "Idol Manager", "watching", ""], ["Filme", "Thor (2011)", "done", ""], ["Filme", "Capitão América: O Primeiro Vingador (2011)", "done", ""],
    ["Filme", "Os Vingadores (2012)", "done", ""], ["Filme", "Green Book: O Guia (2018)", "done", ""], ["Filme", "Your Eyes Tell (2020)", "done", ""],
    ["Filme", "Cães de Guerra (2016)", "done", ""], ["Filme", "Trapezium (2024)", "todo", ""],
  ].map(([type, name, status, progress]) => ({ id: agSlug(name), type, name, status, progress })),
};
function agSlug(s) { return (normText(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "c").slice(0, 60); }
state.agenda = null; state.agLoaded = false; state.agEdit = null; state.agFilter = state.agFilter || "watching"; state.agType = "";

async function loadAgenda() {
  try {
    const r = await fetch("/api/settings", { cache: "no-store" });
    const j = r.ok ? await r.json() : {};
    state.agenda = j.agenda || null;
  } catch (e) {}
  state.agLoaded = true;
  if (!$("#v-agenda").hidden) renderAgenda();
}
const agData = () => state.agenda || AG_SEED;
async function saveAgenda(next, msg) {
  const prev = state.agenda;
  state.agenda = next; renderAgenda();
  try { const r = await api("/api/settings", { method: "PUT", body: JSON.stringify({ agenda: next }) }); state.agenda = r.agenda; if (msg) toast(msg); renderAgenda(); return true; }
  catch (e) { state.agenda = prev; renderAgenda(); toast(e.status === 401 ? "Entre com a senha para editar a agenda." : "Não foi possível salvar: " + errMsg(e)); return false; }
}

// ---------- time (always Brasília time, wherever the viewer is) ----------
function agNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: AG_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const agStamp = (date, time) => date + "T" + time;
// a live from 17:00 to 00:00 ends at midnight of the next day
function agRange(d) {
  if (d.off || !d.start) return null;
  const end = d.end || "23:59";
  return { from: agStamp(d.date, d.start), to: agStamp(end <= d.start ? addDays(d.date, 1) : d.date, end) };
}
const hLabel = (t) => (t ? (t.endsWith(":00") ? String(Number(t.slice(0, 2))).padStart(2, "0") + "h" : t.replace(":", "h")) : "");
const durLabel = (d) => (d.off || !d.start ? "Sem live" : `${hLabel(d.start)} às ${hLabel(d.end || "")}`.replace(/ às $/, ""));
function minutesUntil(fromStamp, toStamp) {
  const a = new Date(fromStamp + ":00-03:00"), b = new Date(toStamp + ":00-03:00");
  return Math.round((b - a) / 60000);
}
const inLabel = (min) => (min < 60 ? `em ${min} min` : min < 60 * 24 ? `em ${Math.floor(min / 60)} h${min % 60 ? " " + (min % 60) + " min" : ""}` : `em ${Math.round(min / 60 / 24)} ${Math.round(min / 60 / 24) === 1 ? "dia" : "dias"}`);
function agStatus(week) {
  const now = agNow(), stamp = agStamp(now.date, now.time);
  for (const d of week) { const r = agRange(d); if (r && stamp >= r.from && stamp < r.to) return { live: true, day: d, until: d.end }; }
  const next = week.map((d) => ({ d, r: agRange(d) })).filter((x) => x.r && x.r.from > stamp).sort((a, b) => (a.r.from < b.r.from ? -1 : 1))[0];
  return next ? { live: false, day: next.d, in: minutesUntil(stamp, next.r.from) } : null;
}

// ---------- items: what kind of content each line is ----------
const AG_KINDS = [
  [/^\*?\s*publi/i, "publi", "Publi"], [/^gameplay\s*:/i, "game", "Gameplay"], [/^anime\s*:/i, "anime", "Anime"],
  [/^k-?drama\s*:/i, "drama", "K-drama"], [/^filme\s*:/i, "movie", "Filme"], [/^s[ée]rie\s*:/i, "drama", "Série"],
  [/^reality(\s*show)?\s*:/i, "reality", "Reality"], [/^outros?\s*:/i, "other", "Outro"],
];
// "Anime: Jujutsu Kaisen · Ep. 14-15" -> { cls: "anime", label: "Anime", name: "Jujutsu Kaisen", ep: "14-15" }
const AG_EP_RE = /\s+·\s+Ep\.?\s*([^·]+?)\s*$/i;
function agItem(raw) {
  const m = String(raw || "").match(AG_EP_RE), ep = m ? m[1] : "", text = m ? raw.slice(0, m.index) : String(raw || "");
  for (const [re, cls, label] of AG_KINDS) if (re.test(text)) return { cls, label, ep, name: text.replace(/^\*?\s*publi\s*(gameplay)?\s*:?\s*/i, "").replace(/^[^:]+:\s*/, "") || text };
  return { cls: "show", label: "", name: text, ep };
}
// kinds that are watched episode by episode
const agHasEp = (kind) => ["Anime", "K-drama", "Série", "Reality", "Outro"].includes(kind);
const agCleanEp = (v) => String(v || "").trim().replace(/^ep(is[oó]dio)?s?\.?\s*/i, "").replace(/\s*(a|até)\s*/i, "-").slice(0, 20);
// "Anime: Hunter x Hunter" -> the content "Hunter x Hunter (2011)" and how far it is
function agContentFor(name, contents) {
  const k = normText(name).replace(/\s*\(\d{4}\)\s*$/, "").replace(/[^a-z0-9]+/g, "");
  if (!k) return null;
  return contents.find((c) => { const ck = normText(c.name).replace(/\s*\(\d{4}\)\s*$/, "").replace(/[^a-z0-9]+/g, ""); return ck === k || (k.length >= 5 && (ck.startsWith(k) || k.startsWith(ck))); }) || null;
}
const AG_ICON = {
  publi: '<path d="M4 10v4h3l5 4V6L7 10H4zM16 9a4 4 0 0 1 0 6"/>',
  game: '<rect x="2.5" y="7" width="19" height="10" rx="4"/><path d="M7 12h3M8.5 10.5v3M15.5 11h.01M17.5 13h.01"/>',
  anime: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z"/>',
  drama: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  movie: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  reality: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="m8 3 4 5 4-5M7 13.5h.01M7 16.5h.01"/>',
  other: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  show: '<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5v7l5.5-3.5z"/>',
};
const agIcon = (cls) => `<svg class="i ag-ic" viewBox="0 0 24 24" aria-hidden="true">${AG_ICON[cls] || AG_ICON.show}</svg>`;

// ---------- render ----------
function renderAgenda() {
  const body = $("#ag-body"); if (!body) return;
  if (!state.agLoaded) { body.innerHTML = loadingHtml(); return; }
  if (state.agEdit) { body.innerHTML = agEditHtml(); return; }
  const a = agData(), now = agNow(), st = agStatus(a.week);
  const first = a.week[0].date, last = a.week[6].date;
  const fmt = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  const current = now.date >= first && now.date <= last;
  let banner;
  // "ao vivo" follows the real channel status (the same red dot as the sidebar), not the schedule
  const isLive = state.twLive === true;
  if (isLive) banner = `<div class="ag-banner live"><span class="ag-live-dot" aria-hidden="true"></span><b>Ao vivo agora</b><span>${st && st.live ? `${AG_DAYS[a.week.indexOf(st.day)]} · até ${hLabel(st.until)}` : "fora do horário da agenda"}</span>${agTwitch(a)}</div>`;
  else if (st && st.live) banner = `<div class="ag-banner"><span class="live-dot" data-live="${state.twLive === false ? "0" : ""}" aria-hidden="true"></span><b>Horário da live</b><span>${AG_DAYS[a.week.indexOf(st.day)]} · até ${hLabel(st.until)}${state.twLive === false ? " · o canal ainda está offline" : ""}</span>${agAlertBtn()}${agTwitch(a)}</div>`;
  else if (st) banner = `<div class="ag-banner"><b>Próxima live</b><span>${AG_DAYS[a.week.indexOf(st.day)]}, ${fmt(st.day.date)} às ${hLabel(st.day.start)} · ${inLabel(st.in)}</span>${agAlertBtn()}${agTwitch(a)}</div>`;
  else banner = `<div class="ag-banner off"><b>${current ? "Sem mais lives nesta semana" : now.date > last ? "A agenda desta semana já passou" : "Agenda da próxima semana"}</b><span>${now.date > last ? "A agenda nova ainda não foi publicada." : ""}</span>${agAlertBtn()}${agTwitch(a)}</div>`;
  const days = a.week.map((d, i) => {
    const past = d.date < now.date, today = d.date === now.date, live = isLive && (st && st.live ? st.day === d : today);
    return `<article class="ag-day${d.off ? " off" : ""}${past ? " past" : ""}${today ? " today" : ""}${live ? " live" : ""}" aria-label="${AG_DAYS[i]}, ${fmt(d.date)}">
      <header><span class="ag-wd">${AG_DAYS[i]}${today ? ' <em>hoje</em>' : ""}</span><span class="ag-date">${fmt(d.date)}</span>${d.off ? "" : `<button class="icon-btn ag-day-share" type="button" data-ag="share" data-v="day" data-i="${i}" aria-label="Compartilhar ${AG_DAYS[i]}" title="Compartilhar o dia"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg></button>`}</header>
      <p class="ag-time">${live ? '<span class="ag-live-dot" aria-hidden="true"></span>' : ""}${esc(durLabel(d))}</p>
      ${d.items.length ? `<ul class="ag-items">${d.items.map((t) => {
        const it = agItem(t), c = it.cls !== "show" && it.cls !== "publi" ? agContentFor(it.name, a.contents) : null, mujin = /lee\s*mujin/i.test(t);
        return `<li class="k-${it.cls}">${agIcon(it.cls)}<span>${it.label ? `<small>${esc(it.label)}</small>` : ""}${mujin ? `<a href="#episodios">${esc(it.name)}</a>` : esc(it.name)}${it.ep ? ` <span class="ag-prog ag-plan" title="Episódio${/[-,]/.test(it.ep) ? "s" : ""} previsto${/[-,]/.test(it.ep) ? "s" : ""} para esta live">Ep. ${esc(it.ep)}</span>` : c && c.progress ? ` <span class="ag-prog" title="Parou em">${esc(c.progress)}</span>` : ""}</span></li>`;
      }).join("")}</ul>` : d.off ? `<p class="ag-none">Sem live</p>` : `<p class="ag-none">Conteúdos a definir</p>`}
    </article>`;
  }).join("");
  body.innerHTML = `${banner}
    <div class="ag-head"><h2>Semana de ${fmt(first)} a ${fmt(last)}</h2><span class="hint">Horários de Brasília</span><span class="spacer"></span>
      <button class="btn sm" type="button" data-ag="pdf"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z"/></svg>Exportar PDF</button>
      <button class="btn sm" type="button" data-ag="png"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>Exportar imagem</button>
      ${state.canEdit ? `<button class="btn sm primary" type="button" data-ag="edit">Editar semana</button>` : ""}</div>
    <div class="ag-week">${days}</div>
    <section class="panel ag-contents">${agContentsHtml(a)}</section>
    <section class="panel ag-links"><div class="panel-head"><h2>Links da live e canais oficiais</h2>${state.canEdit ? `<button class="btn sm ghost" type="button" data-ag="edit-links">Editar links</button>` : ""}</div>
      <ul class="ag-linklist">${a.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${agLinkIcon(l.url)}<span><b>${esc(l.label)}</b><small>${esc(l.url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""))}</small></span><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a></li>`).join("")}</ul>
      ${!state.agenda && state.canEdit ? `<p class="hint">Estes dados vieram da planilha. Ao salvar qualquer mudança, a agenda passa a ficar guardada no site.</p>` : ""}
    </section>`;
}
const agTwitch = (a) => { const t = a.links.find((l) => /twitch\.tv/i.test(l.url)); return t ? `<a class="btn sm ag-watch" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Assistir na Twitch</a>` : ""; };
function agLinkIcon(url) {
  const u = url.toLowerCase();
  const k = /twitch/.test(u) ? "tw" : /youtube|youtu\.be/.test(u) ? "yt" : /instagram/.test(u) ? "ig" : /tiktok/.test(u) ? "tt" : /t\.me|telegram/.test(u) ? "tg" : /x\.com|twitter/.test(u) ? "x" : "web";
  const txt = { tw: "TW", yt: "YT", ig: "IG", tt: "TT", tg: "TG", x: "X", web: "↗" }[k];
  return `<span class="ag-li ag-li-${k}" aria-hidden="true">${txt}</span>`;
}

// ---------- week editor ----------
function agEditHtml() {
  const e = state.agEdit;
  if (e.links) return `<section class="panel ag-edit"><div class="panel-head"><h2>Editar links</h2></div>
    <p class="hint">Um link por linha, no formato <code>Nome | https://endereço</code>.</p>
    <textarea id="ag-links-text" rows="12">${esc(e.links.map((l) => `${l.label} | ${l.url}`).join("\n"))}</textarea>
    <div class="form-foot"><span class="err" id="ag-err" role="alert"></span><div class="right"><button class="btn sm" type="button" data-ag="cancel">Cancelar</button><button class="btn sm primary" type="button" data-ag="save-links">Salvar links</button></div></div></section>`;
  const fmt = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  return `<section class="panel ag-edit"><div class="panel-head"><h2>Editar semana</h2><span class="hint">Horários de Brasília</span></div>
    <div class="ag-edit-top">
      <label class="field">Segunda-feira da semana<input type="date" id="ag-monday" value="${esc(e.week[0].date)}"></label>
      <button class="btn sm" type="button" data-ag="next-week" title="Avança as datas 7 dias">Começar a próxima semana</button>
      <span class="spacer"></span>
      <button class="btn sm ghost danger" type="button" data-ag="clear-all" title="Apaga os conteúdos de todos os dias (os horários ficam)">${e.clearArm ? "Toque de novo para limpar tudo" : "Limpar tudo"}</button>
    </div>
    ${e.askClear ? `<div class="notice warn ag-ask" role="status"><span><b>Semana nova: ${fmt(e.week[0].date)} a ${fmt(e.week[6].date)}.</b> Quer limpar os conteúdos de todos os dias? Os horários continuam.</span><span class="ag-ask-btns"><button class="btn sm" type="button" data-ag="nw-keep">Manter conteúdos</button><button class="btn sm primary" type="button" data-ag="nw-clear">Limpar tudo</button></span></div>` : ""}
    <div class="ag-edit-days">${e.week.map((d, i) => `<fieldset class="ag-ed" data-i="${i}">
      <legend>${AG_DAYS[i]} · ${fmt(d.date)}</legend>
      ${!d.off && d.items.some((x) => x && x !== "\u0000") ? `<button class="btn sm ghost ag-ed-clear" type="button" data-ag="clear-day" data-i="${i}">Limpar dia</button>` : ""}
      <label class="check"><input type="checkbox" class="ag-off" ${d.off ? "checked" : ""}>Sem live</label>
      <div class="ag-ed-times"${d.off ? " hidden" : ""}><label class="field">Começa<input type="time" class="ag-start" value="${esc(d.start)}"></label><label class="field">Termina<input type="time" class="ag-end" value="${esc(d.end)}"></label></div>
      <div class="ag-ed-items"${d.off ? " hidden" : ""}><span class="ag-ed-lbl">Conteúdos</span>
        <ol class="ag-ed-list">${d.items.map((x, j) => agEdRow(x, i, j, d.items.length)).join("")}</ol>
        <button class="btn sm ghost ag-ed-add" type="button" data-ag="it-add" data-i="${i}">+ Adicionar conteúdo</button></div>
    </fieldset>`).join("")}</div>
    <datalist id="ag-names">${agNameSuggestions().map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
    <p class="hint">Escolha o tipo para o conteúdo ganhar ícone. Em animes, K-dramas, séries, realities e outros dá para informar o episódio da live (um número, ou vários como 14-16); a dica cinza é o episódio seguinte ao que parou nos Reacts do Incentive.</p>
    <div class="form-foot"><span class="err" id="ag-err" role="alert"></span><div class="right"><button class="btn sm" type="button" data-ag="cancel">Cancelar</button><button class="btn sm primary" type="button" data-ag="save-week">Salvar semana</button></div></div>
  </section>`;
}
// one row per content: type + name, with move up / down / remove
const AG_EDIT_KINDS = [["", "Quadro"], ["Gameplay", "Gameplay"], ["Anime", "Anime"], ["K-drama", "K-Drama"], ["Filme", "Filme"], ["Série", "Série"], ["Reality", "Reality"], ["Publi", "Publi"], ["Outro", "Outro"]];
function agEdRow(raw, i, j, n) {
  const text = raw === "\u0000" ? "" : raw, it = agItem(text), kind = text ? it.label : "", name = text ? it.name : "";
  return `<li class="ag-ed-row${agHasEp(kind) ? " has-ep" : ""}" data-orig="${esc(text)}">
    <select class="ag-k" aria-label="Tipo">${AG_EDIT_KINDS.map(([v, l]) => `<option value="${v}"${v === kind ? " selected" : ""}>${l}</option>`).join("")}</select>
    <input type="text" class="ag-n" list="ag-names" value="${esc(name)}" placeholder="Nome do conteúdo" aria-label="Conteúdo ${j + 1}" enterkeyhint="next">
    <label class="ag-e"><span>Ep.</span><input type="text" class="ag-ep" value="${esc(it.ep || "")}" placeholder="${esc(agNextEp(name))}" inputmode="numeric" aria-label="Episódio" enterkeyhint="next"></label>
    <span class="ag-ed-btns"><button class="icon-btn mv" type="button" data-ag="it-up" data-i="${i}" data-j="${j}" aria-label="Subir"${j === 0 ? " disabled" : ""}>↑</button><button class="icon-btn mv" type="button" data-ag="it-down" data-i="${i}" data-j="${j}" aria-label="Descer"${j === n - 1 ? " disabled" : ""}>↓</button><button class="icon-btn" type="button" data-ag="it-del" data-i="${i}" data-j="${j}" aria-label="Remover">×</button></span>
  </li>`;
}
// back to the stored text ("Anime: Jujutsu Kaisen"); an untouched row keeps its original wording
function agEdText(row) {
  const kind = $(".ag-k", row).value, name = $(".ag-n", row).value.trim(), orig = row.dataset.orig || "";
  const ep = agHasEp(kind) ? agCleanEp($(".ag-ep", row).value) : "";
  if (!name) return "";
  if (orig) { const o = agItem(orig); if (o.label === kind && o.name === name && (o.ep || "") === ep) return orig; }
  const base = !kind ? name : (kind === "Publi" ? "*publi" : kind === "K-drama" ? "K-Drama" : kind) + ": " + name;
  return ep ? `${base} · Ep. ${ep}` : base;
}
// the episode after the one it stopped at, as a hint ("14" when the list says "Ep. 13")
function agNextEp(name) {
  if (!name) return "";
  const c = agContentFor(name, agData().contents), n = c ? agNum(c.progress) : 0;
  return n ? String(n + 1) : "";
}
function agNameSuggestions() {
  const a = agData(), set = new Set();
  for (const d of a.week) for (const x of d.items) set.add(agItem(x).name);
  for (const c of a.contents) if (c.status !== "done") set.add(c.name);
  return [...set].sort(byName);
}
function agReadWeek() {
  const e = state.agEdit;
  e.week = e.week.map((d, i) => {
    const f = document.querySelector(`.ag-ed[data-i="${i}"]`); if (!f) return d;
    const off = $(".ag-off", f).checked;
    return { date: d.date, off, start: off ? "" : $(".ag-start", f).value, end: off ? "" : $(".ag-end", f).value, items: off ? [] : [...f.querySelectorAll(".ag-ed-row")].map((r) => (r.querySelector(".ag-n").value.trim() ? agEdText(r) : "\u0000")) };
  });
}
const agClone = (x) => JSON.parse(JSON.stringify(x));

document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-ag]"); if (!b) return;
  const act = b.dataset.ag, a = agData();
  if (act !== "c-del") state.agDelArm = null;
  if (act === "live-alert") { toggleLiveAlert(); return; }
  if (act === "filter") { state.agFilter = b.dataset.v; renderAgenda(); }
  else if (act === "type") { state.agType = b.dataset.v; renderAgenda(); }
  else if (act === "edit") { state.agEdit = { week: agClone(a.week) }; renderAgenda(); window.scrollTo && window.scrollTo(0, 0); }
  else if (act === "edit-links") { state.agEdit = { links: agClone(a.links) }; renderAgenda(); }
  else if (act === "cancel") { state.agEdit = null; renderAgenda(); }
  else if (act === "it-add" || act === "it-up" || act === "it-down" || act === "it-del") {
    agReadWeek();
    const i = Number(b.dataset.i), j = Number(b.dataset.j), items = state.agEdit.week[i].items;
    if (act === "it-add") items.push("\u0000");
    else if (act === "it-del") items.splice(j, 1);
    else { const k = act === "it-up" ? j - 1 : j + 1; if (k < 0 || k >= items.length) return; [items[j], items[k]] = [items[k], items[j]]; }
    renderAgenda();
    const f = document.querySelector(`.ag-ed[data-i="${i}"]`), rows = f ? f.querySelectorAll(".ag-ed-row .ag-n") : [];
    const focus = act === "it-add" ? rows[rows.length - 1] : act === "it-del" ? null : rows[act === "it-up" ? j - 1 : j + 1];
    if (focus) focus.focus(); else if (act === "it-del" && f) { const add = f.querySelector(".ag-ed-add"); if (add) add.focus(); }
  }
  else if (act === "next-week") {
    agReadWeek(); state.agEdit.week = state.agEdit.week.map((d) => ({ ...d, date: addDays(d.date, 7) }));
    state.agEdit.askClear = state.agEdit.week.some((d) => d.items.some((x) => x && x !== "\u0000"));
    renderAgenda(); if (!state.agEdit.askClear) toast("Datas avançadas uma semana.");
  }
  else if (act === "nw-keep") { agReadWeek(); state.agEdit.askClear = false; renderAgenda(); toast("Conteúdos mantidos. Ajuste o que mudou e salve."); }
  else if (act === "nw-clear" || act === "clear-all") {
    if (act === "clear-all" && !state.agEdit.clearArm) { state.agEdit.clearArm = true; b.textContent = "Toque de novo para limpar tudo"; return; }
    agReadWeek(); state.agEdit.askClear = false; state.agEdit.clearArm = false;
    state.agEdit.week = state.agEdit.week.map((d) => ({ ...d, items: d.off ? [] : ["\u0000"] }));
    renderAgenda(); toast("Conteúdos apagados. Nada é salvo até você clicar em Salvar semana.");
    const first = $(".ag-ed-row .ag-n"); if (first) first.focus();
  }
  else if (act === "clear-day") {
    agReadWeek(); const i = Number(b.dataset.i); state.agEdit.week[i].items = ["\u0000"]; renderAgenda();
    const f = document.querySelector(`.ag-ed[data-i="${i}"] .ag-n`); if (f) f.focus();
    toast(`${AG_DAYS[i]} limpo.`);
  }
  else if (act === "save-week") {
    agReadWeek();
    const bad = state.agEdit.week.find((d) => !d.off && !d.start);
    if (bad) { $("#ag-err").textContent = `Informe o horário de ${AG_DAYS[state.agEdit.week.indexOf(bad)]} ou marque “Sem live”.`; return; }
    const week = state.agEdit.week.map((d) => ({ ...d, items: d.items.filter((x) => x && x !== "\u0000") })); state.agEdit = null;
    await saveAgenda({ ...agClone(a), week }, "Semana salva.");
  }
  else if (act === "save-links") {
    const lines = $("#ag-links-text").value.split("\n").map((s) => s.trim()).filter(Boolean);
    const links = [], wrong = [];
    for (const l of lines) { const m = l.match(/^(.+?)\s*\|\s*(https:\/\/\S+)$/); if (m) links.push({ label: m[1].trim(), url: m[2] }); else wrong.push(l); }
    if (wrong.length) { $("#ag-err").textContent = `Confira: “${wrong[0]}” (use Nome | https://…)`; return; }
    state.agEdit = null;
    await saveAgenda({ ...agClone(a), links }, "Links salvos.");
  }
  else if (act === "pdf") agPrint(a);
  else if (act === "share") { if (b.dataset.v === "day") agShareMenu(b, Number(b.dataset.i)); else agShareWeek(b); }
  else if (act === "share-to") agShareTo(b.dataset.v);
  else if (act === "png") {
    if (b.disabled) return;
    if (!isTouch()) { agImgOpen(a, b); return; } // computer: small window, image already copied
    b.disabled = true; try { await agImage(a); } finally { b.disabled = false; }
  }
  else if (act === "c-done" || act === "c-reopen") {
    const next = agClone(a), c = next.contents.find((x) => x.id === b.dataset.id); if (!c) return;
    c.status = act === "c-done" ? "done" : "watching";
    await saveAgenda(next, act === "c-done" ? `${c.name}: finalizado!` : `${c.name} voltou para Vendo/jogando.`);
  }
  else if (act === "plus-pct") {
    const next = agClone(a), c = next.contents.find((x) => x.id === b.dataset.id); if (!c) return;
    const v = Math.min(100, (agPct(c.progress) || 0) + 5); c.progress = v + "%";
    if (v === 100) c.status = "done";
    await saveAgenda(next, v === 100 ? `${c.name}: 100%, finalizado!` : `${c.name}: ${v}%`);
  }
  else if (act === "plus") {
    const next = agClone(a), c = next.contents.find((x) => x.id === b.dataset.id); if (!c) return;
    c.progress = c.progress.replace(/(\d+)(?!.*\d)/, (n) => String(Number(n) + 1));
    await saveAgenda(next, `${c.name}: ${c.progress}`);
  }
  else if (act === "c-new" || act === "c-edit") { state.agCEdit = act === "c-new" ? "new" : b.dataset.id; renderAgenda(); setTimeout(() => { const f = $("#ag-cform"); if (f && f.scrollIntoView) f.scrollIntoView({ behavior: "smooth", block: "nearest" }); const n = $("#agc-name"); if (n) n.focus(); }, 30); }
  else if (act === "c-cancel") { state.agCEdit = null; renderAgenda(); }
  else if (act === "c-del") {
    if (state.agDelArm !== b.dataset.id) { state.agDelArm = b.dataset.id; renderAgenda(); return; }
    const next = agClone(a); next.contents = next.contents.filter((x) => x.id !== b.dataset.id); state.agCEdit = null; state.agDelArm = null;
    await saveAgenda(next, "Conteúdo excluído.");
  }
});
document.addEventListener("submit", async (ev) => {
  if (ev.target.id !== "ag-cform") return;
  ev.preventDefault();
  const a = agClone(agData()), name = $("#agc-name").value.trim(), type = $("#agc-type").value.trim() || "Outro";
  if (!name) { $("#agc-err").textContent = "Informe o nome."; return; }
  const img = $("#agc-img").value.trim(), total = parseInt($("#agc-total").value, 10);
  if (img && !/^https:\/\/\S+$/i.test(img)) { $("#agc-err").textContent = "O link da imagem precisa começar com https://"; return; }
  const pctIn = $("#agc-pct").value.trim(), pct = pctIn === "" ? null : Math.max(0, Math.min(100, Math.round(Number(pctIn))));
  if (agIsGame(type) && pctIn !== "" && !Number.isFinite(Number(pctIn))) { $("#agc-err").textContent = "Informe o progresso como um número de 0 a 100."; return; }
  const progress = agIsGame(type) ? (pct === null ? "" : pct + "%") : $("#agc-prog").value.trim();
  const item = { type, name, status: agIsGame(type) && pct === 100 && $("#agc-status").value === "watching" ? "done" : $("#agc-status").value, progress, img: img || undefined, total: !agIsGame(type) && total > 0 ? total : undefined };
  if (state.agCEdit === "new") {
    let id = agSlug(name), n = 2; while (a.contents.some((c) => c.id === id)) id = agSlug(name).slice(0, 55) + "-" + n++;
    a.contents.push({ id, ...item });
  } else { const c = a.contents.find((x) => x.id === state.agCEdit); if (c) { delete c.img; delete c.total; Object.assign(c, item); } }
  state.agCEdit = null;
  await saveAgenda(a, "Conteúdo salvo.");
});
document.addEventListener("change", (ev) => {
  if (!state.agEdit || !state.agEdit.week) return;
  if (ev.target.classList.contains("ag-off")) {
    agReadWeek();
    const d = state.agEdit.week[Number(ev.target.closest(".ag-ed").dataset.i)];
    if (d && !d.off && !d.items.length) d.items.push("\u0000");
    renderAgenda();
  }
  if (ev.target.id === "ag-monday" && ev.target.value) {
    agReadWeek();
    // move the whole week so that it starts on the Monday of the chosen date
    const d = new Date(ev.target.value + "T12:00:00Z"), dow = (d.getUTCDay() + 6) % 7, monday = addDays(ev.target.value, -dow);
    state.agEdit.week = state.agEdit.week.map((x, i) => ({ ...x, date: addDays(monday, i) })); renderAgenda();
  }
});
// "Limpar tudo" asks for a second tap; any other click cancels it
document.addEventListener("click", (ev) => {
  if (!state.agEdit || !state.agEdit.clearArm || (ev.target.closest && ev.target.closest('[data-ag="clear-all"]'))) return;
  state.agEdit.clearArm = false; const cb = $('[data-ag="clear-all"]'); if (cb) cb.textContent = "Limpar tudo";
}, true);
document.addEventListener("change", (ev) => {
  if (ev.target.id !== "agc-type") return;
  const f = $("#ag-cform"); if (f) f.classList.toggle("is-game", agIsGame(ev.target.value));
});
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Enter" || !ev.target.classList || !(ev.target.classList.contains("ag-n") || ev.target.classList.contains("ag-ep"))) return;
  ev.preventDefault();
  const f = ev.target.closest(".ag-ed"), add = f && f.querySelector(".ag-ed-add"); if (add) add.click();
});
document.addEventListener("change", (ev) => {
  if (ev.target.classList && ev.target.classList.contains("ag-k")) { const row = ev.target.closest(".ag-ed-row"); row.classList.toggle("has-ep", agHasEp(ev.target.value)); return; }
  if (!ev.target.classList || !ev.target.classList.contains("ag-n")) return;
  const row = ev.target.closest(".ag-ed-row"), k = row && $(".ag-k", row); if (!k) return;
  const epIn = $(".ag-ep", row); if (epIn) epIn.placeholder = agNextEp(ev.target.value.trim());
  if (k.value) return;
  const c = agData().contents.find((x) => normText(x.name) === normText(ev.target.value) || normText(x.name).replace(/\s*\(\d{4}\)$/, "") === normText(ev.target.value));
  if (!c) return;
  const kind = agTypeCls(c.type), map = { anime: "Anime", drama: /s[ée]rie/i.test(c.type) ? "Série" : "K-drama", movie: "Filme", game: "Gameplay", reality: "Reality", other: "Outro" };
  if (map[kind]) { k.value = map[kind]; row.classList.toggle("has-ep", agHasEp(k.value)); }
});
// keep "ao vivo" / "em 2 h" fresh while the tab is open
setInterval(() => { const v = $("#v-agenda"); if (v && !v.hidden && !state.agEdit && !state.agCEdit && !document.hidden) renderAgenda(); }, 60000);

// ---------- real live status (red dot beside "tohr | Twitch") ----------
state.twLive = null;
function setLive(v) {
  const was = state.twLive;
  state.twLive = v === true || v === false ? v : null;
  if (was === false && v === true) liveStarted();
  for (const d of document.querySelectorAll(".live-dot")) d.dataset.live = v === true ? "1" : v === false ? "0" : "";
  const a = document.getElementById("live-link");
  if (a) {
    a.title = v === true ? "Ao vivo agora" : v === false ? "Offline agora" : "";
    a.setAttribute("aria-label", `Assista a live em: tohr | Twitch${v === true ? ", ao vivo agora" : v === false ? ", offline agora" : ""} (abre em outra aba)`);
  }
  const view = $("#v-agenda"); if (view && !view.hidden && !state.agEdit && !state.agCEdit) renderAgenda();
}
async function checkLive() {
  try { const r = await fetch("/api/settings?live=1"); if (!r.ok) return; const j = await r.json(); if (j.live !== state.twLive) setLive(j.live); } catch (e) {}
}
// with the reminder on, keep checking in a background tab too (the browser may slow it to once a minute or so)
setInterval(() => { if (!document.hidden || liveAlertOn()) checkLive(); }, 120000);

// ---------- "Avisar quando começar": a browser notification when the live starts ----------
// Works while the site is open (in any tab); saved in this browser only.
const liveAlertOn = () => lsGet("mujin_live_alert", "") === "1" && "Notification" in window && Notification.permission === "granted";
function agAlertBtn() {
  if (!("Notification" in window)) return "";
  const on = liveAlertOn();
  return `<button class="btn sm ghost ag-alert${on ? " on" : ""}" type="button" data-ag="live-alert" aria-pressed="${on}" title="${on ? "Desligar o aviso" : "Receber uma notificação quando a live começar (com o site aberto)"}">`
    + `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>${on ? "" : '<path d="M3 3l18 18" class="ag-alert-off"/>'}</svg>${on ? "Aviso ligado" : "Avisar quando começar"}</button>`;
}
async function toggleLiveAlert() {
  if (liveAlertOn()) { lsSet("mujin_live_alert", ""); toast("Aviso desligado."); renderAgenda(); return; }
  let perm = Notification.permission;
  if (perm === "default") { try { perm = await Notification.requestPermission(); } catch (e) { perm = "denied"; } }
  if (perm !== "granted") { toast("O navegador bloqueou as notificações deste site. Libere no ícone ao lado do endereço e tente de novo."); return; }
  lsSet("mujin_live_alert", "1"); renderAgenda();
  toast("Pronto! Com o site aberto (pode ser em outra aba), você recebe um aviso quando a live começar.");
  checkLive();
}
function liveStarted() {
  if (!liveAlertOn()) return;
  const url = (agData().links.find((l) => /twitch\.tv/i.test(l.url)) || {}).url || AG_TW_URL;
  try {
    const n = new Notification("O tohr está ao vivo! 🔴", { body: "A live começou. Clique para assistir na Twitch.", icon: "/assets/img/tohr.jpg", tag: "tohr-live" });
    n.onclick = () => { window.open(url, "_blank"); n.close(); };
  } catch (e) { /* some phones only allow notifications from a service worker */ }
  toast("O tohr está ao vivo! 🔴");
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkLive(); });
