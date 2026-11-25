// ======================================================================
// Agenda: the week's live calendar, official links and the contents
// being watched (it replaces the "Calendário Live do Tohr" spreadsheet).
// Times are Brasília time. Saved in /api/settings ("agenda"), edited with the password.
// ======================================================================
const AG_TZ = "America/Sao_Paulo";
const AG_DAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const AG_STATUS = [["watching", "Vendo/jogando"], ["todo", "Não iniciado"], ["paused", "Pausado"], ["done", "Finalizado"], ["dropped", "Dropado"]];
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
state.agPastOpen = new Set(); // phones: past days are folded; the dates opened by a tap
state.agenda = null; state.agLoaded = false; state.agEdit = null; state.agFilter = state.agFilter || "watching"; state.agType = "";

async function loadAgenda() {
  try {
    // with the password: also the scheduled week and the banners waiting for their time
    const j = (await api("/api/settings")) || {};
    state.agenda = j.agenda || null;
    state.agSched = j.agSched || null;
    state.agLayout = j.agLayout || state.agLayout;
    const ytWas = JSON.stringify(state.ytPromo); state.ytPromo = j.ytPromo || null;
    if (state.ytPromo && state.ytPromo.on && (!state.yt || ytWas !== JSON.stringify(state.ytPromo)) && typeof ytLoad === "function") ytLoad();
    state.specials = j.specials || [];
    state.spLayout = j.spLayout || state.spLayout;
    if (typeof dbGameOn === "function") dbGameOn(!!j.gameOn);
  } catch (e) {}
  if (typeof spGlobal === "function") spGlobal();
  state.agLoaded = true;
  if (!$("#v-agenda").hidden) renderAgenda();
}
const agData = () => state.agenda || AG_SEED;
async function saveAgenda(next, msg) {
  const prev = state.agenda;
  agTrackHistory(agData(), next);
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
  if (state.agContent) { body.innerHTML = agContentPageHtml(); return; } // one content's page (agenda-content.js)
  if (state.agArch) { body.innerHTML = agArchHtml(); return; }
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
    // phones fold a past day to its header; a tap on the header opens it
    const fold = past && !d.off && d.items.length, open = fold && state.agPastOpen.has(d.date);
    return `<article class="ag-day${d.off ? " off" : ""}${past ? " past" : ""}${fold ? " foldable" : ""}${open ? " open" : ""}${typeof spDayCls === "function" ? spDayCls(d.date) : ""}${today ? " today" : ""}${live ? " live" : ""}" aria-label="${AG_DAYS[i]}, ${fmt(d.date)}">
      <header${fold ? ` data-ag="past" data-v="${d.date}"` : ""}><span class="ag-wd">${AG_DAYS[i]}${today ? ' <em>hoje</em>' : ""}</span>${fold ? `<button class="ag-past-toggle" type="button" aria-expanded="${open}" aria-label="${open ? "Esconder" : "Mostrar"} o que teve ${AG_DAYS[i]}">${plural(d.items.length, "item", "itens")}<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>` : ""}<span class="ag-date">${fmt(d.date)}</span>${d.off ? "" : `<button class="icon-btn ag-day-share" type="button" data-ag="share" data-v="day" data-i="${i}" aria-label="Compartilhar ${AG_DAYS[i]}" title="Compartilhar o dia"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg></button>`}</header>
      ${typeof spDayChip === "function" ? spDayChip(d.date) : ""}
      <p class="ag-time">${live ? '<span class="ag-live-dot" aria-hidden="true"></span>' : ""}${esc(durLabel(d))}</p>
      ${d.items.length ? `<ul class="ag-items">${d.items.map((t) => {
        const it = agItem(t), c = it.cls !== "show" && it.cls !== "publi" ? agContentFor(it.name, a.contents) : null, mujin = /lee\s*mujin/i.test(t);
        return `<li class="k-${it.cls}">${agIcon(it.cls)}<span>${it.label ? `<small>${esc(it.label)}</small>` : ""}${mujin ? `<a href="#episodios">${esc(it.name)}</a>` : esc(it.name)}${it.ep ? ` <span class="ag-prog ag-plan" title="Episódio${/[-,]/.test(it.ep) ? "s" : ""} previsto${/[-,]/.test(it.ep) ? "s" : ""} para esta live">Ep. ${esc(it.ep)}</span>` : c && c.progress ? ` <span class="ag-prog" title="Parou em">${esc(c.progress)}</span>` : ""}</span></li>`;
      }).join("")}</ul>` : d.off ? `<p class="ag-none">Sem live</p>` : `<p class="ag-none">Conteúdos a definir</p>`}
    </article>`;
  }).join("");
  // the official links first (the most used part of the page), then the week and the Reacts
  const spKeep = typeof spFormSnapshot === "function" ? spFormSnapshot() : null; // a special-event form being filled in
  const ytKeep = typeof ytFormSnapshot === "function" ? ytFormSnapshot() : null; // the videos banner's settings
  const blocks = {
    status: banner,
    links: `<section class="panel ag-links"><div class="panel-head"><h2>Links da live e canais oficiais</h2>${state.canEdit ? `<button class="btn sm ghost" type="button" data-ag="edit-links">Editar links</button>` : ""}</div>
      <ul class="ag-linklist">${a.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" title="${esc(l.label)}">${agLinkIcon(l.url)}<span><b>${esc(l.label)}</b><small>${esc(l.url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""))}</small></span><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a></li>`).join("")}</ul>
      ${!state.agenda && state.canEdit ? `<p class="hint">Estes dados vieram da planilha. Ao salvar qualquer mudança, a agenda passa a ficar guardada no site.</p>` : ""}
    </section>`,
    videos: typeof ytPromoHtml === "function" ? ytPromoHtml() : "",
    specials: typeof spBannersHtml === "function" ? spBannersHtml() : "",
    week: `${agSchedNotice()}
    <h2 class="ag-title"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Agenda</h2>
    <div class="ag-head"><h2>Semana de ${fmt(first)} a ${fmt(last)}</h2><span class="hint">Horários de Brasília</span><span class="spacer"></span>
      <button class="btn sm" type="button" data-ag="arch" title="As semanas anteriores, com busca"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/></svg>Arquivo</button>
      <button class="btn sm" type="button" data-ag="pdf"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z"/></svg>Exportar PDF</button>
      <button class="btn sm" type="button" data-ag="png"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>Exportar imagem</button>
      ${state.canEdit ? `<button class="btn sm primary" type="button" data-ag="edit">Editar semana</button>` : ""}</div>
    <div class="ag-week">${days}</div>`,
    reacts: `<section class="panel ag-contents">${agContentsHtml(a)}</section>`,
  };
  body.innerHTML = agLayoutHtml(blocks); // in the order the editor chose (agenda-layout.js)
  if (spKeep) spFormRestore(spKeep);
  if (ytKeep) ytFormRestore(ytKeep);
}
const agTwitch = (a) => { const t = a.links.find((l) => /twitch\.tv/i.test(l.url)); return t ? `<a class="btn sm ag-watch" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Assistir na Twitch</a>` : ""; };
// brand logos of the official links (paths from Simple Icons, CC0); Cinefy and Incentive use their own images
const AG_LOGOS = {
  tw: "M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z",
  yt: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  ig: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  tt: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
  tg: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z",
  x: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
};
function agLinkIcon(url) {
  const u = url.toLowerCase();
  const k = /twitch/.test(u) ? "tw" : /youtube|youtu\.be/.test(u) ? "yt" : /instagram/.test(u) ? "ig" : /tiktok/.test(u) ? "tt" : /t\.me|telegram/.test(u) ? "tg" : /x\.com|twitter/.test(u) ? "x" : /cinefy/.test(u) ? "cf" : /incentive/.test(u) ? "inc" : "web";
  const inner = AG_LOGOS[k] ? `<svg viewBox="0 0 24 24"><path d="${AG_LOGOS[k]}"/></svg>`
    : k === "cf" ? `<img src="/assets/img/cinefy.png" alt="" width="30" height="30">`
    : k === "inc" ? `<img src="/assets/img/incentive.png" alt="" width="12" height="20">`
    : `<svg viewBox="0 0 24 24" class="ag-li-web-ic"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`;
  return `<span class="ag-li ag-li-${k}" aria-hidden="true">${inner}</span>`;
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
    ${agPubHtml(e)}
    <div class="form-foot"><span class="err" id="ag-err" role="alert"></span><div class="right"><button class="btn sm" type="button" data-ag="cancel">Cancelar</button><button class="btn sm primary" type="button" data-ag="save-week">${e.sched && e.sched.on ? "Agendar semana" : "Salvar semana"}</button></div></div>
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
  agReadPub();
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
  if (act === "hist-img") {
    if (b.disabled) return;
    if (!isTouch()) { agImgOpen(a, b, "hist"); return; } // computer: small window, image already copied
    b.disabled = true; try { await agImage(a, "hist"); } finally { b.disabled = false; }
    return;
  }
  if (act === "hist") { state.agHist = !state.agHist; lsSet("mujin_ag_hist", state.agHist ? "1" : ""); renderAgenda(); return; }
  if (act === "filter") { state.agFilter = b.dataset.v; state.agPage = 0; renderAgenda(); }
  if (act === "past") { // a past day on a phone: open or fold it (the share button inside the header keeps its own action)
    if (ev.target.closest(".ag-day-share")) return;
    const day = b.closest(".ag-day"), d = b.dataset.v, open = !state.agPastOpen.has(d);
    if (open) state.agPastOpen.add(d); else state.agPastOpen.delete(d);
    day.classList.toggle("open", open);
    const t = day.querySelector(".ag-past-toggle"); if (t) { t.setAttribute("aria-expanded", String(open)); t.setAttribute("aria-label", t.getAttribute("aria-label").replace(/^(Esconder|Mostrar)/, open ? "Esconder" : "Mostrar")); }
    return;
  }
  else if (act === "type") { state.agType = b.dataset.v; state.agPage = 0; renderAgenda(); }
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
    const week = state.agEdit.week.map((d) => ({ ...d, items: d.items.filter((x) => x && x !== "\u0000") }));
    if (await agSaveSched(week)) return; // "Agendar para": kept apart until then
    state.agEdit = null;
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
  // dates typed by hand (empty = keep the automatic ones)
  const started = $("#agc-started").value, finished = $("#agc-finished").value;
  if (started) item.started = started;
  if (finished && item.status === "done") item.finished = finished;
  const seenIn = $("#agc-seen");
  if (seenIn && seenIn.value !== seenIn.dataset.was) item.seenSet = Math.max(0, Math.min(999, parseInt(seenIn.value, 10) || 0));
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
setInterval(() => { const v = $("#v-agenda"); if (v && !v.hidden && !state.agEdit && !state.agCEdit && !state.spEdit && !state.ytEdit && !state.agArrange && !document.hidden) renderAgenda(); }, 60000);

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
  const view = $("#v-agenda"); if (view && !view.hidden && !state.agEdit && !state.agCEdit && !state.spEdit && !state.ytEdit) renderAgenda();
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
