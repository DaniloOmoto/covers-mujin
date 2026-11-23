// ---------------------------------------------------------------- "Programação especial" (Agenda)
// Banners above the week for special events (MAMA, a game launch…), saved in /api/settings ("specials") by editors.
// Each one shows from `showFrom` days before until it ends, counts down, can be hidden by each visitor (×), marks its day
// in the week, goes into the week's image/PDF (`export`), can show a bar on every tab on the day (`bar`) and tint the
// site with its color on the day (`theme`). Times are Brasília time.
state.specials = [];
state.spLayout = { mode: "stack", secs: 8 }; // stacked, or a carousel that turns by itself (editor's choice)
const SP_TYPE = {
  award: { label: "Premiação", icon: "🏆", c: ["#1b1030", "#3b1d6e", "#b8860b"] },
  game: { label: "Lançamento de jogo", icon: "🎮", c: ["#12091f", "#7a1f5c", "#f07a2a"] },
  show: { label: "Show / comeback", icon: "🎤", c: ["#0f172a", "#1e3a8a", "#ec4899"] },
  marathon: { label: "Maratona", icon: "📺", c: ["#0b1220", "#0f766e", "#22c55e"] },
  birthday: { label: "Aniversário", icon: "🎂", c: ["#1f0b18", "#9d174d", "#f59e0b"] },
  community: { label: "Evento da comunidade", icon: "💬", c: ["#0b1020", "#4338ca", "#06b6d4"] },
  other: { label: "Programação especial", icon: "✨", c: ["#111827", "#374151", "#a78bfa"] },
};
const spType = (e) => SP_TYPE[e.type] || SP_TYPE.other;
const spColor = (e) => e.color || spType(e).c[2];
const spBg = (e) => { const c = spType(e).c; return `linear-gradient(120deg, ${c[0]} 0%, ${c[1]} 55%, ${spColor(e)} 125%)`; };
// when it starts and ends, in Brasília time. An event can last several days (date … endDate): the times are those
// of each day. An end before the start is the next day; no end: 4 hours, or the whole day without a start.
const spLast = (e) => e.endDate || e.date;
const spAddDay = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const spDays = (e) => { const out = []; for (let d = e.date; d <= spLast(e) && out.length < 62; d = spAddDay(d, 1)) out.push(d); return out; };
// one day's window
function spWin(e, iso) {
  const s = Date.parse(`${iso}T${e.start || "00:00"}:00-03:00`);
  if (!e.end) return [s, s + (e.start ? 4 : 24) * 36e5];
  let t = Date.parse(`${iso}T${e.end}:00-03:00`); if (t <= s) t += 864e5; return [s, t];
}
const spStart = (e) => spWin(e, e.date)[0];
const spEnd = (e) => spWin(e, spLast(e))[1];
const spToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
// live during one of its days (with times), or any time between its first and last day (without)
const spLive = (e, now = Date.now()) => (e.start ? spDays(e).some((d) => { const [a, b] = spWin(e, d); return now >= a && now < b; }) : now >= spStart(e) && now < spEnd(e));
// the next start still to come (for the countdown of an event of several days)
const spNextStart = (e, now = Date.now()) => { for (const d of spDays(e)) { const [a] = spWin(e, d); if (a > now) return a; } return spStart(e); };
const spWd = (iso) => ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][new Date(iso + "T12:00:00Z").getUTCDay()];
const spDay1 = (iso) => `${spWd(iso)} ${iso.slice(8, 10)}/${iso.slice(5, 7)}${iso.slice(0, 4) !== spToday().slice(0, 4) ? "/" + iso.slice(0, 4) : ""}`;
const spDateLabel = (e) => (e.endDate ? `${spDay1(e.date)} a ${spDay1(e.endDate)}` : spDay1(e.date));
const spH = (t) => (t.endsWith(":00") ? String(Number(t.slice(0, 2))) + "h" : t.replace(":", "h"));
const spTimeLabel = (e) => (e.start ? spH(e.start) + (e.end ? " às " + spH(e.end) : "") : "");
const spHidden = () => { try { return new Set(JSON.parse(lsGet("mujin_sp_hidden", "[]"))); } catch (e) { return new Set(); } };
// scheduled and not published yet (only editors get these from the server)
const spPending = (e) => { if (!e.pubAt) return false; const n = agNow(); return e.pubAt > n.date + "T" + n.time; };
const spPubLabel = (e) => `${e.pubAt.slice(8, 10)}/${e.pubAt.slice(5, 7)} às ${hLabel(e.pubAt.slice(11))}`;
// what the agenda shows now: from showFrom days before until it ends
function spVisible(all = false) {
  const now = Date.now(), hid = spHidden();
  return (state.specials || []).filter((e) => now >= spStart(e) - (e.showFrom ?? 7) * 864e5 - 864e5 && now < spEnd(e) && (all || !hid.has(e.id)));
}
function spCountHtml(e) {
  if (spLive(e)) return `<span class="sp-live"><i></i>Ao vivo agora</span>`;
  const ms = Math.max(0, spNextStart(e) - Date.now()), d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  const blocks = d >= 3 ? [[d, d === 1 ? "dia" : "dias"]] : d >= 1 ? [[d, d === 1 ? "dia" : "dias"], [h, "horas"]] : [[h, "horas"], [m, "min"]];
  return blocks.map(([n, l]) => `<div><b>${String(n).padStart(d >= 3 || l === "dias" ? 1 : 2, "0")}</b><small>${l}</small></div>`).join("");
}
function spCountText(e) {
  if (spLive(e)) return "● ao vivo agora";
  const ms = Math.max(0, spNextStart(e) - Date.now()), d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  return "faltam " + (d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${m}min`);
}

// ---------------------------------------------------------------- the banners
function spCardHtml(e) {
  const T = spType(e), live = spLive(e);
  const bg = e.img ? `linear-gradient(90deg, rgba(10,8,20,.92) 0%, rgba(10,8,20,.72) 55%, rgba(10,8,20,.25) 100%), url('${esc(e.img)}') center/cover, ${spBg(e)}` : spBg(e);
  const btns = (e.buttons || []).map((b, i) => `<a class="sp-btn${i ? " ghost" : ""}" href="${esc(b.url)}"${b.url.startsWith("#") ? "" : ' target="_blank" rel="noopener noreferrer"'}>${esc(b.label)}</a>`).join("");
  return `<article class="sp${live ? " is-live" : ""}${spPending(e) ? " is-sched" : ""}" style="background:${bg}" data-sp-id="${esc(e.id)}">
    ${e.img ? "" : `<span class="sp-art" aria-hidden="true">${T.icon}</span>`}
    <button class="sp-x" type="button" data-sp="hide" data-id="${esc(e.id)}" title="Esconder este aviso" aria-label="Esconder ${esc(e.title)}">×</button>
    <div class="sp-body">
      ${spPending(e) ? `<span class="sp-sched">Agendado · publica em ${esc(spPubLabel(e))}</span>` : ""}<span class="sp-tag">${T.icon} ${e.type === "other" ? "Programação especial" : "Programação especial · " + esc(T.label)}</span>
      <h3>${esc(e.title)}</h3>${e.desc ? `<p>${esc(e.desc)}</p>` : ""}
      <div class="sp-meta"><span>📅 <b>${esc(spDateLabel(e))}</b></span>${e.start ? `<span>⏰ <b>${esc(spTimeLabel(e))}</b></span>` : ""}${e.where ? `<span>📍 ${esc(e.where)}</span>` : ""}<span class="sp-count-txt" data-sp-count-txt="${esc(e.id)}">${esc(spCountText(e))}</span></div>
      <div class="sp-acts">${btns}
        <button class="sp-btn ghost" type="button" data-sp="share" data-id="${esc(e.id)}">Compartilhar</button>
        ${state.canEdit ? `<button class="sp-btn ghost" type="button" data-sp="edit" data-id="${esc(e.id)}">Editar</button>` : ""}</div>
    </div>
    <div class="sp-count" data-sp-count="${esc(e.id)}">${spCountHtml(e)}</div>
  </article>`;
}
// called by renderAgenda, above the week
function spBannersHtml() {
  const L = state.spLayout || { mode: "stack", secs: 8 };
  const list = spVisible(), hidden = spVisible(true).length - list.length, many = L.mode === "carousel" && list.length > 1;
  const layout = `<label class="sp-layout">Exibição <select data-sp-layout="mode"><option value="stack"${L.mode === "stack" ? " selected" : ""}>Empilhados</option><option value="carousel"${L.mode === "carousel" ? " selected" : ""}>Carrossel automático</option></select></label>`
    + (L.mode === "carousel" ? `<label class="sp-layout">troca a cada <select data-sp-layout="secs">${[5, 8, 12, 20].map((n) => `<option value="${n}"${L.secs === n ? " selected" : ""}>${n} s</option>`).join("")}${[5, 8, 12, 20].includes(L.secs) ? "" : `<option value="${L.secs}" selected>${L.secs} s</option>`}</select></label>` : "");
  const editor = state.canEdit ? (state.spEdit ? `<div class="panel sp-form-wrap">${spFormHtml(state.specials.find((x) => x.id === state.spEdit))}</div>`
    : `<div class="sp-tools"><button class="btn sm" type="button" data-sp="new">+ Programação especial</button>${state.specials.length ? layout + `<span class="hint">${plural(state.specials.length, "evento cadastrado", "eventos cadastrados")}${state.specials.length > spVisible(true).length ? " (os outros aparecem perto da data)" : ""}</span>` : ""}</div>`) : "";
  if (!list.length) return editor + (hidden ? `<p class="sp-hidden-note"><button type="button" data-sp="unhide">Mostrar ${plural(hidden, "programação especial escondida", "programações especiais escondidas")}</button></p>` : "");
  return `${editor}<section class="sp-wrap${many ? " sp-carousel" : ""}" aria-label="Programação especial"${many ? ` aria-roledescription="carrossel"` : ""}>
    ${many ? `<div class="sp-track" data-sp-track data-secs="${L.secs}">${list.map(spCardHtml).join("")}</div>
      <div class="sp-nav"><button type="button" data-sp="prev" aria-label="Anterior">‹</button>
        <span class="sp-dots">${list.map((e, i) => `<button type="button" data-sp="go" data-i="${i}" class="${i ? "" : "on"}" aria-label="${esc(e.title)}"></button>`).join("")}</span>
        <button type="button" data-sp="next" aria-label="Próximo">›</button></div>` : list.map(spCardHtml).join("")}
    ${hidden ? `<p class="sp-hidden-note"><button type="button" data-sp="unhide">Mostrar ${plural(hidden, "escondida", "escondidas")}</button></p>` : ""}
  </section>`;
}
// the carousel: which card is showing, go to one, and turn by itself (paused while the mouse/finger/keyboard is on it,
// while the tab is hidden, while a form is open, and for people who asked the system for less motion)
const spIdx = (t) => Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
function spGo(t, i, smooth = true) {
  const n = t.children.length; i = ((i % n) + n) % n;
  t.scrollTo({ left: i * t.clientWidth, behavior: smooth ? "smooth" : "auto" });
  t.dataset.at = Date.now(); spDots(t, i);
}
// the agenda redraws itself now and then: the carousel stays on the card it was showing
function spDots(t, i = spIdx(t)) { if (t.dataset.ready) state.spAt = i; const w = t.closest(".sp-wrap"); if (w) w.querySelectorAll(".sp-dots button").forEach((d, k) => d.classList.toggle("on", k === i)); }
const spCalm = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
setInterval(() => {
  if (document.hidden || state.spEdit) return;
  for (const t of document.querySelectorAll("[data-sp-track]")) {
    const w = t.closest(".sp-wrap"), secs = Number(t.dataset.secs) || 8;
    if (!t.dataset.ready && t.clientWidth) { t.dataset.ready = 1; if (state.spAt) { t.scrollLeft = (state.spAt % t.children.length) * t.clientWidth; spDots(t); } }
    if (!t.offsetParent || w.matches((matchMedia("(hover: hover)").matches ? ":hover, " : "") + ":focus-within") || Number(t.dataset.hold || 0) > Date.now()) { t.dataset.at = Date.now(); continue; }
    if (!t.dataset.at) { t.dataset.at = Date.now(); continue; }
    if (!spCalm() && Date.now() - Number(t.dataset.at) >= secs * 1000) spGo(t, spIdx(t) + 1);
  }
}, 500);
document.addEventListener("scroll", (ev) => { const t = ev.target; if (t && t.matches && t.matches("[data-sp-track]")) spDots(t); }, true);
document.addEventListener("touchstart", (ev) => { const t = ev.target.closest && ev.target.closest(".sp-wrap"); const tr = t && t.querySelector("[data-sp-track]"); if (tr) tr.dataset.hold = Date.now() + 10000; }, { passive: true });
async function spSaveLayout(patch) {
  const prev = state.spLayout; state.spLayout = { ...prev, ...patch }; spRefresh();
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ spLayout: state.spLayout }) }); state.spLayout = j.spLayout || state.spLayout; toast(state.spLayout.mode === "carousel" ? `Carrossel: troca a cada ${state.spLayout.secs} s.` : "Eventos empilhados."); }
  catch (e) { state.spLayout = prev; toast("Não foi possível salvar a exibição."); }
  spRefresh();
}
// the day of an event in the week (and in the image/PDF)
const spOn = (iso) => (state.specials || []).filter((e) => e.date <= iso && iso <= spLast(e));
const spDayCls = (iso) => (spOn(iso).length ? " sp-day" : "");
const spDayChip = (iso, cls = "sp-chip") => spOn(iso).map((e) => `<span class="${cls}" style="--sp:${spColor(e)}">${spType(e).icon} ${esc(e.chip || e.title.split(/[\s—–-]+/)[0])}</span>`).join("");
// strips at the top of the week's image/PDF: events of that week (or of the 7 days after it) marked to go there
function spPrintHtml(a) {
  const from = a.week[0].date, to = new Date(Date.parse(a.week[6].date + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  return (state.specials || []).filter((e) => e.export && e.date <= to && spLast(e) >= from).map((e) => `<div class="agp-sp" style="background:${spBg(e)}">
    <span class="ic">${spType(e).icon}</span><div><small>${e.type === "other" ? "Programação especial" : "Programação especial · " + esc(spType(e).label)}</small><b>${esc(e.title)}</b>${e.desc ? `<span>${esc(e.desc)}</span>` : ""}</div>
    <div class="when"><b>${esc(spDateLabel(e))}</b>${e.start || e.where ? `<br>${esc([spTimeLabel(e), e.where].filter(Boolean).join(" · "))}` : ""}</div></div>`).join("");
}

// ---------------------------------------------------------------- the form (with the password)
function spFormHtml(e) {
  const v = e || { type: "award", showFrom: 7, export: true, date: spToday() }, b = v.buttons || [];
  return `<form class="sp-form" data-sp-form="${e ? esc(e.id) : ""}">
    <h2>${e ? "Editar programação especial" : "Nova programação especial"}</h2>
    <div class="sp-grid">
      <label class="field"><span>Tipo</span><select name="type">${Object.entries(SP_TYPE).map(([k, t]) => `<option value="${k}"${v.type === k ? " selected" : ""}>${t.icon} ${t.label}</option>`).join("")}</select></label>
      <label class="field"><span>Selo no dia <small>(curto, opcional)</small></span><input name="chip" maxlength="16" placeholder="Ex.: MAMA" value="${esc(v.chip || "")}"></label>
    </div>
    <label class="field"><span>Título</span><input name="title" maxlength="90" required placeholder="Ex.: MAMA AWARDS 2026 — react ao vivo" value="${esc(v.title || "")}"></label>
    <label class="field"><span>Descrição <small>(opcional)</small></span><input name="desc" maxlength="220" placeholder="Ex.: Tohr reage à premiação inteira, categoria por categoria" value="${esc(v.desc || "")}"></label>
    <div class="sp-grid sp-grid-5">
      <label class="field"><span>Data</span><input name="date" type="date" required value="${esc(v.date || "")}"></label>
      <label class="field"><span>Até o dia <small>(vários dias)</small></span><input name="endDate" type="date" value="${esc(v.endDate || "")}"></label>
      <label class="field"><span>Começa <small>(opcional)</small></span><input name="start" type="time" value="${esc(v.start || "")}"></label>
      <label class="field"><span>Termina <small>(opcional)</small></span><input name="end" type="time" value="${esc(v.end || "")}"></label>
      <label class="field"><span>Onde <small>(opcional)</small></span><input name="where" maxlength="40" placeholder="Twitch" value="${esc(v.where || "")}"></label>
    </div>
    <p class="hint sp-days-hint">Com vários dias, o começo e o fim valem para cada dia (a contagem vai até o próximo dia que falta).</p>
    <div class="sp-grid">
      <div class="field"><span>Imagem de fundo <small>(opcional)</small></span>
        <span class="sp-img-row"><span class="sp-img-prev" data-sp-prev${v.img ? ` style="background-image:url('${esc(v.img)}')"` : ""}></span>
          <input name="img" type="hidden" value="${esc(v.img || "")}">
          <label class="btn sm sp-up"><input type="file" accept="image/*" data-sp-file hidden>Enviar imagem</label>
          <button class="btn sm" type="button" data-sp="find-img">Buscar capa</button>
          <button class="btn sm ghost" type="button" data-sp="link-img">Colar link</button>
          ${v.img ? `<button class="btn sm ghost" type="button" data-sp="clear-img">Tirar</button>` : ""}</span></div>
      <label class="field"><span>Cor <small>(vazio = cor do tipo)</small></span><span class="sp-img-row"><input name="color" type="color" value="${esc(spColor(v))}"><label class="check"><input type="checkbox" name="ownColor"${v.color ? " checked" : ""}> usar esta cor</label></span></label>
    </div>
    <fieldset class="sp-btns"><legend>Botões <small>(até 3; para abrir algo do site use #, ex.: #enquetes ou #enquetes/pasta-…)</small></legend>
      ${[0, 1, 2].map((i) => `<div class="sp-grid"><input name="bl${i}" maxlength="30" placeholder="${["Votar nas categorias", "Assistir na Twitch", "Texto do botão"][i]}" value="${esc((b[i] || {}).label || "")}"><input name="bu${i}" maxlength="300" list="sp-links" placeholder="${["#enquetes", "https://www.twitch.tv/tohr", "https://…"][i]}" value="${esc((b[i] || {}).url || "")}"></div>`).join("")}
      <datalist id="sp-links"><option value="#enquetes"><option value="#agenda"><option value="#episodios"><option value="https://www.twitch.tv/tohr"></datalist>
    </fieldset>
    <div class="sp-checks">
      <label class="field sp-days"><span>Aparece</span><span class="sp-img-row"><input name="showFrom" type="number" min="0" max="60" value="${esc(String(v.showFrom ?? 7))}"> <small>dias antes, e some sozinho quando acaba</small></span></label>
      <label class="field sp-days"><span>Publicação</span><span class="sp-img-row"><label class="check"><input type="checkbox" name="pubOn"${v.pubAt ? " checked" : ""}>Agendar para</label> <input name="pubDate" type="date" value="${esc((v.pubAt || "").slice(0, 10))}" aria-label="Dia da publicação"> <input name="pubTime" type="time" value="${esc((v.pubAt || "").slice(11))}" aria-label="Hora da publicação"> <small>até lá, só quem edita vê o banner</small></span></label>
      <label class="check"><input type="checkbox" name="export"${v.export !== false ? " checked" : ""}> Mostrar no Exportar imagem / PDF da semana</label>
      <label class="check"><input type="checkbox" name="bar"${v.bar ? " checked" : ""}> Faixa no topo de todas as abas no dia</label>
      <label class="check"><input type="checkbox" name="theme"${v.theme ? " checked" : ""}> Site com a cor do evento no dia</label>
    </div>
    <div class="sp-form-act"><button class="btn sm primary" type="submit">${e ? "Salvar" : "Criar"}</button><button class="btn sm ghost" type="button" data-sp="cancel">Cancelar</button>
      ${e ? `<span class="spacer"></span><button class="btn sm ghost danger" type="button" data-sp="del" data-id="${esc(e.id)}">${state.spDelArm === e.id ? "Excluir mesmo?" : "Excluir"}</button>` : ""}</div>
  </form>`;
}
async function spSave(f) {
  const id = f.dataset.spForm || "sp-" + Date.now().toString(36);
  const ev = { id, type: f.type.value, title: f.title.value, desc: f.desc.value, date: f.date.value, endDate: f.endDate.value > f.date.value ? f.endDate.value : "", start: f.start.value, end: f.end.value, where: f.where.value,
    chip: f.chip.value, img: f.img.value.trim(), color: f.ownColor.checked ? f.color.value : "", showFrom: Number(f.showFrom.value) || 0,
    export: f.export.checked, bar: f.bar.checked, theme: f.theme.checked,
    pubAt: f.pubOn.checked && f.pubDate.value && f.pubTime.value ? f.pubDate.value + "T" + f.pubTime.value : "",
    buttons: [0, 1, 2].map((i) => ({ label: f["bl" + i].value.trim(), url: f["bu" + i].value.trim() })).filter((b) => b.label && b.url) };
  if (!ev.title.trim() || !ev.date) { toast("Escreva o título e a data."); return; }
  if (f.pubOn.checked && !ev.pubAt) { toast("Escolha o dia e a hora da publicação."); return; }
  if (ev.img && !/^https:\/\/|^data:image\//.test(ev.img)) { toast("A imagem precisa ser um link https."); return; }
  const bad = ev.buttons.find((b) => !/^#|^https:\/\//.test(b.url)); if (bad) { toast(`O botão "${bad.label}" precisa de um link https ou começando com #.`); return; }
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ special: { event: ev } }) });
    state.specials = j.specials || []; state.spEdit = null; toast(f.dataset.spForm ? "Programação especial salva." : "Programação especial criada.");
  } catch (e) { toast(errMsg(e)); return; }
  spRefresh();
}
async function spDelete(id) {
  if (state.spDelArm !== id) { state.spDelArm = id; return spRefresh(); }
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ special: { del: id } }) }); state.specials = j.specials || []; state.spEdit = null; toast("Programação especial excluída."); }
  catch (e) { toast(errMsg(e)); }
  state.spDelArm = null; spRefresh();
}
// the cover shown in the form (and the hidden field the form sends)
function spSetImg(f, url) {
  f.img.value = url || "";
  const p = f.querySelector("[data-sp-prev]"); if (p) p.style.backgroundImage = url ? `url('${url.replace(/'/g, "%27")}')` : "";
}
// an image from the computer or the phone: made smaller here (max 1600 px, JPEG), then sent to the server
function spShrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      let q = 0.85, out = c.toDataURL("image/jpeg", q);
      while (out.length > 650000 && q > 0.45) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
      ok(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("img")); };
    img.src = url;
  });
}
async function spUpload(input) {
  const f = input.closest("form"), file = input.files && input.files[0]; if (!f || !file) return;
  if (!/^image\//.test(file.type)) { toast("Escolha um arquivo de imagem."); return; }
  const lbl = input.closest(".sp-up"); if (lbl) lbl.classList.add("busy");
  try {
    const data = await spShrink(file);
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ upload: { data } }) });
    spSetImg(f, j.url); toast(f.dataset.spForm ? "Imagem enviada. Clique em Salvar para usar." : "Imagem enviada. Clique em Criar para usar.");
  } catch (e) { toast(e && e.status ? errMsg(e) : "Não foi possível usar essa imagem."); }
  if (lbl) lbl.classList.remove("busy"); input.value = "";
}
// the cover of a game / movie, from the same search as the Reacts posters
async function spFindImg(f, btn) {
  const name = f.title.value.replace(/\s+[—–-].*$/, "").trim(); if (!name) { toast("Escreva o título primeiro."); return; }
  btn.disabled = true; btn.textContent = "Buscando…";
  try {
    const j = await (await fetch("/api/artwork?" + new URLSearchParams({ poster: "1", kind: f.type.value === "game" ? "Jogo" : "Filme", name }))).json();
    if (j && j.url) { spSetImg(f, j.url); toast("Capa encontrada."); } else toast("Não achei uma capa. Cole um link de imagem.");
  } catch (e) { toast("Não foi possível buscar agora."); }
  btn.disabled = false; btn.textContent = "Buscar capa";
}

// ---------------------------------------------------------------- share image
// an image as a data URL, so it can be drawn into the PNG (a picture from another site can't otherwise); null if not
async function spDataUrl(url) {
  if (!url) return null;
  if (url.startsWith("data:")) return url;
  try {
    const bl = await (await fetch(url, { mode: "cors" })).blob();
    return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => ok(null); fr.readAsDataURL(bl); });
  } catch (x) { return null; }
}
// share image of one event. bg: { mode: "type" | "cover" | "file", data (file), dim: 0..2 } — chosen in the window
const SP_DIM = [[.55, .25, .05], [.82, .55, .25], [.92, .78, .6]];
function spShare(e, btn, bg, redo) {
  bg = bg || { mode: e.img ? "cover" : "type", dim: 1 };
  const T = spType(e), when = [spDateLabel(e), spTimeLabel(e), e.where].filter(Boolean).join(" · ");
  const inner = (pic) => {
    const d = SP_DIM[bg.dim ?? 1];
    const back = pic ? `linear-gradient(90deg, rgba(10,8,20,${d[0]}) 0%, rgba(10,8,20,${d[1]}) 60%, rgba(10,8,20,${d[2]}) 100%), url('${pic}') center / cover no-repeat, ${spBg(e)}` : spBg(e);
    return `<div class="sp-shot-in" style="background:${back}">${pic ? "" : `<span class="sp-shot-art">${T.icon}</span>`}
    <p class="sp-shot-tag">${T.icon} ${e.type === "other" ? "Programação especial" : "Programação especial · " + esc(T.label)}</p>
    <h1>${esc(e.title)}</h1>${e.desc ? `<p class="sp-shot-desc">${esc(e.desc)}</p>` : ""}
    <p class="sp-shot-when">${esc(when)}</p>
    <p class="sp-shot-foot"><img src="/assets/img/tohr.jpg" alt="" width="36" height="36"><span>Central do Tohr · central-do-tohr.vercel.app/#agenda</span></p></div>`;
  };
  const name = e.title.replace(/[^\w\s-]+/g, "").trim().slice(0, 50) + ".png", caption = `${T.icon} ${e.title} · ${when}`;
  const make = async () => {
    let pic = bg.mode === "file" ? bg.data : bg.mode === "cover" ? await spDataUrl(e.img) : null;
    if (bg.mode === "cover" && !pic) toast("Não deu para usar a capa nesta imagem (o site dela não permite). Use \"Outra imagem…\".");
    return agShot("sp-shot", inner(pic), name, "#121418");
  };
  if (!isTouch()) {
    const kind = { make, title: "Programação especial", alt: e.title, caption, url: location.origin + "/#agenda" };
    // a new background in the window already open: redrawn in place, with the choice shown at once
    const done = redo && document.getElementById("ag-img-modal") ? agImgRedo(kind) : (agImgOpen(null, btn, kind), Promise.resolve());
    spShareTools(e, btn, bg, done);
    return;
  }
  make().then(async (img) => {
    if (agCanShareFile(img.file)) { try { await navigator.share({ files: [img.file], text: caption }); return; } catch (x) { if (x && x.name === "AbortError") return; } }
    agDownload(img); toast("Imagem salva.");
  }, () => toast("Não foi possível gerar a imagem agora."));
}
// the background choice inside the share window; a change draws the image again
function spShareTools(e, btn, bg, done) {
  const m = document.getElementById("ag-img-modal"); if (!m) return;
  const old = m.querySelector(".sp-bg-tools"); if (old) old.remove();
  const box = document.createElement("div"); box.className = "sp-bg-tools busy";
  const opt = (v, l) => `<button type="button" class="u-chip${bg.mode === v ? " on" : ""}" data-spbg="${v}">${l}</button>`;
  box.innerHTML = `<span>Fundo:</span>${opt("type", "Cores do tipo")}${e.img ? opt("cover", "Capa do evento") : ""}
    <label class="u-chip${bg.mode === "file" ? " on" : ""}"><input type="file" accept="image/*" hidden data-spbg-file>Outra imagem…</label>
    ${bg.mode !== "type" ? `<span class="sp-bg-dim">Escurecer: ${["pouco", "médio", "muito"].map((l, i) => `<button type="button" class="u-chip${(bg.dim ?? 1) === i ? " on" : ""}" data-spbg-dim="${i}">${l}</button>`).join("")}</span>` : ""}`;
  const st = m.querySelector("[data-agi-status]"); st.parentNode.insertBefore(box, st);
  // while the image is being made the choices wait (and show it)
  const lock = (on) => { box.classList.toggle("busy", on); for (const el of box.querySelectorAll("button, input")) el.disabled = on; };
  lock(true); (done || Promise.resolve()).finally(() => { if (document.body.contains(box)) lock(false); });
  const go = (next, chip) => { for (const c of box.querySelectorAll(".u-chip.on")) if (!c.closest(".sp-bg-dim") === !chip.closest(".sp-bg-dim")) c.classList.remove("on"); chip.classList.add("on"); spShare(e, btn, next, true); };
  box.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-spbg], [data-spbg-dim]"); if (!b || box.classList.contains("busy")) return;
    if (b.dataset.spbg) { if (b.dataset.spbg !== bg.mode) go({ ...bg, mode: b.dataset.spbg }, b); }
    else if (Number(b.dataset.spbgDim) !== (bg.dim ?? 1)) go({ ...bg, dim: Number(b.dataset.spbgDim) }, b);
  });
  box.querySelector("[data-spbg-file]").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    const chip = ev.target.closest(".u-chip"); lock(true); chip.classList.add("on");
    try { spShare(e, btn, { ...bg, mode: "file", data: await spShrink(f) }, true); } catch (x) { lock(false); toast("Não foi possível usar essa imagem."); }
  });
}

// ---------------------------------------------------------------- on every tab: a bar on the day, and the event's color
function spGlobal() {
  const today = spToday(), list = (state.specials || []).filter((e) => ((e.date <= today && today <= spLast(e)) || spLive(e)) && Date.now() < spEnd(e));
  let bar = $("#sp-bar"); const barEv = list.find((e) => e.bar);
  let closed = ""; try { closed = sessionStorage.getItem("mujin_sp_bar") || ""; } catch (x) {}
  if (barEv && closed !== barEv.id) {
    const html = `<span>${spType(barEv).icon} ${spLive(barEv) ? "<b>Ao vivo agora:</b>" : "<b>Hoje:</b>"} ${esc(barEv.title)}${barEv.start ? " · " + esc(spTimeLabel(barEv)) : ""}</span><a href="#agenda">Ver na agenda ›</a><button type="button" data-sp="bar-x" data-id="${esc(barEv.id)}" aria-label="Fechar">×</button>`;
    if (!bar) { bar = document.createElement("div"); bar.id = "sp-bar"; const m = $(".main"); if (m) m.insertBefore(bar, m.firstChild); }
    bar.style.background = spBg(barEv); bar.innerHTML = html;
  } else if (bar) bar.remove();
  const th = list.find((e) => e.theme), root = document.documentElement;
  if (th && !root.hasAttribute("data-iu")) { root.style.setProperty("--accent", spColor(th)); root.style.setProperty("--accent-soft", `color-mix(in srgb, ${spColor(th)} 16%, transparent)`); root.dataset.spTheme = th.id; }
  else if (root.dataset.spTheme) { root.style.removeProperty("--accent"); root.style.removeProperty("--accent-soft"); delete root.dataset.spTheme; }
}
// the agenda redraws itself (every minute, when the live status or the episodes change…): what was typed in the
// special-event form is copied before and put back after, with the cursor where it was
function spFormSnapshot() {
  const f = $(".sp-form"); if (!f) return null;
  const vals = {};
  for (const el of f.elements) if (el.name) vals[el.name] = el.type === "checkbox" ? el.checked : el.value;
  const a = document.activeElement, focus = a && f.contains(a) && a.name ? { name: a.name, s: a.selectionStart, e: a.selectionEnd } : null;
  return { id: f.dataset.spForm, vals, focus };
}
function spFormRestore(k) {
  const f = $(".sp-form"); if (!f || f.dataset.spForm !== k.id) return;
  for (const el of f.elements) if (el.name && el.name in k.vals) { if (el.type === "checkbox") el.checked = k.vals[el.name]; else el.value = k.vals[el.name]; }
  if ("img" in k.vals) spSetImg(f, k.vals.img);
  if (k.focus && f.elements[k.focus.name]) { const el = f.elements[k.focus.name]; el.focus({ preventScroll: true }); try { if (k.focus.s != null) el.setSelectionRange(k.focus.s, k.focus.e); } catch (x) {} }
}
// redraw the agenda (keeps a form being filled) and the global parts
function spRefresh() { if (typeof renderAgenda === "function" && !$("#v-agenda").hidden) renderAgenda(); spGlobal(); }
// the countdowns tick every 30 s; an event that started/ended redraws
setInterval(() => {
  for (const el of document.querySelectorAll("[data-sp-count]")) { const e = state.specials.find((x) => x.id === el.dataset.spCount); if (e) el.innerHTML = spCountHtml(e); }
  for (const el of document.querySelectorAll("[data-sp-count-txt]")) { const e = state.specials.find((x) => x.id === el.dataset.spCountTxt); if (e) el.textContent = spCountText(e); }
  spGlobal();
}, 30000);

document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-sp]"); if (!b) return;
  const act = b.dataset.sp, e = state.specials.find((x) => x.id === b.dataset.id);
  if (act === "hide") { const h = spHidden(); h.add(b.dataset.id); lsSet("mujin_sp_hidden", JSON.stringify([...h])); spRefresh(); toast("Escondido só para você."); }
  else if (act === "unhide") { lsSet("mujin_sp_hidden", "[]"); spRefresh(); }
  else if (act === "share" && e) spShare(e, b);
  else if (act === "new") { state.spEdit = "__new"; state.specials = state.specials || []; renderAgenda(); const t = $(".sp-form input[name=title]"); if (t) t.focus(); }
  else if (act === "edit" && e) { state.spEdit = e.id; renderAgenda(); const f = $(".sp-form"); if (f) f.scrollIntoView({ block: "start", behavior: "smooth" }); }
  else if (act === "cancel") { state.spEdit = null; state.spDelArm = null; renderAgenda(); }
  else if (act === "del") spDelete(b.dataset.id);
  else if (act === "find-img") spFindImg(b.closest("form"), b);
  else if (act === "clear-img") { spSetImg(b.closest("form"), ""); b.remove(); }
  else if (act === "link-img") { const f = b.closest("form"), u = prompt("Cole o link da imagem (https://…):", /^https:/.test(f.img.value) ? f.img.value : ""); if (u == null) return; if (u && !/^https:\/\//.test(u.trim())) { toast("O link precisa começar com https://"); return; } spSetImg(f, u.trim()); }
  else if (act === "bar-x") { try { sessionStorage.setItem("mujin_sp_bar", b.dataset.id); } catch (x) {} spGlobal(); }
  else if (act === "prev" || act === "next" || act === "go") { const t = b.closest(".sp-wrap").querySelector("[data-sp-track]"); if (t) spGo(t, act === "go" ? Number(b.dataset.i) : spIdx(t) + (act === "next" ? 1 : -1)); }
});
document.addEventListener("submit", (ev) => { const f = ev.target.closest && ev.target.closest("[data-sp-form]"); if (f) { ev.preventDefault(); spSave(f); } });
document.addEventListener("change", (ev) => {
  if (!ev.target.matches) return;
  if (ev.target.matches("[data-sp-file]")) spUpload(ev.target);
  else if (ev.target.matches("[data-sp-layout]")) spSaveLayout(ev.target.dataset.spLayout === "secs" ? { secs: Number(ev.target.value) } : { mode: ev.target.value });
});
