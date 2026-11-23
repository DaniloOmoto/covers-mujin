// ---------------------------------------------------------------- "Vídeos novos nos canais" (Agenda)
// A banner under the live links with the newest videos of the YouTube channels, to promote them: a strip of cards
// (thumbnail, duration, title, channel, "há 2 dias", NOVO for the last 48 h) that open YouTube, and the channels with
// "Inscrever-se". Editors choose the channels (from the links of the Agenda or any @handle), how many per channel,
// Shorts or not, and up to 6 videos in highlight. Settings: /api/settings (ytPromo); videos: /api/youtube?latest=1.
state.ytPromo = null; // the settings (everyone gets them with the Agenda)
state.yt = null;      // { videos, loading, errors, needsKey }
state.ytEdit = false;

const YT_ICON = '<svg class="i yt-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="#ff0033" stroke="none"/><path d="m10 9 5 3-5 3z" fill="#fff" stroke="none"/></svg>';
const ytDur = (s) => { if (!s) return ""; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
function ytAgo(iso) {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4));
  if (min < 60) return min <= 1 ? "agora" : `há ${min} min`;
  const h = Math.round(min / 60); if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24); if (d < 30) return d === 1 ? "ontem" : `há ${d} dias`;
  const mo = Math.round(d / 30); return mo < 12 ? `há ${mo} ${mo === 1 ? "mês" : "meses"}` : "há mais de um ano";
}
// the YouTube channels among the Agenda's links: the starting list of the settings
const ytLinkChannels = () => agData().links.map((l) => { const m = l.url.match(/youtube\.com\/@([\w.\-·]{3,40})/i); return m ? { handle: "@" + m[1], label: l.label } : null; }).filter(Boolean);

async function ytLoad() {
  const P = state.ytPromo; if (!P || !P.on) { state.yt = null; return; }
  state.yt = { ...(state.yt || {}), loading: true };
  try { const r = await fetch("/api/youtube?latest=1"); const j = await r.json(); state.yt = { videos: j.videos || [], errors: j.errors || [], needsKey: !!j.needsKey }; }
  catch (e) { state.yt = { videos: [], errors: ["O YouTube não respondeu agora."] }; }
  if (!$("#v-agenda").hidden && !state.agEdit) renderAgenda();
}
setInterval(() => { if (state.ytPromo && state.ytPromo.on && !document.hidden) ytLoad(); }, 20 * 60000);

function ytPromoHtml() {
  const P = state.ytPromo, Y = state.yt || {};
  if (state.canEdit && state.ytEdit) return `<section class="panel yt-promo is-editing">${ytFormHtml()}</section>`;
  if (!P || !P.on) return state.canEdit ? `<p class="yt-off">${YT_ICON}<span>Banner de vídeos novos dos canais: desligado.</span><button class="btn sm ghost" type="button" data-yt="edit">Configurar</button></p>` : "";
  const vids = Y.videos || [], chans = P.channels;
  if (!vids.length && !Y.loading && !state.canEdit) return ""; // nothing to show (no key, YouTube down): no empty box
  const card = (v) => {
    const fresh = Date.now() - Date.parse(v.at) < 48 * 3600e3;
    const badge = v.status === "live" ? `<em class="yt-b live">AO VIVO</em>` : v.pinned ? `<em class="yt-b pin">Destaque</em>` : fresh ? `<em class="yt-b new">NOVO</em>` : "";
    return `<a class="yt-card" href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener noreferrer" title="${esc(v.title)}">
      <span class="yt-th"><img src="${esc(v.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">${badge}${v.secs && v.status !== "live" ? `<small class="yt-dur">${ytDur(v.secs)}</small>` : ""}<span class="yt-play" aria-hidden="true">▶</span></span>
      <b class="yt-t">${esc(v.title)}</b>
      <span class="yt-meta">${v.channelImg ? `<img src="${esc(v.channelImg)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<span>${esc(v.channelLabel || v.channel)}</span><span>· ${ytAgo(v.at)}</span></span></a>`;
  };
  const skel = '<span class="yt-card yt-skel"><span class="yt-th"></span><i></i><i></i></span>'.repeat(4);
  return `<section class="panel yt-promo" aria-label="${esc(P.title)}">
    <div class="panel-head"><h2>${YT_ICON}${esc(P.title)}</h2><span class="spacer"></span>
      ${vids.length > (P.cols || 4) ? `<span class="yt-nav"><button class="icon-btn" type="button" data-yt="prev" aria-label="Vídeos anteriores">‹</button><button class="icon-btn" type="button" data-yt="next" aria-label="Mais vídeos">›</button></span>` : ""}
      ${state.canEdit ? `<button class="btn sm ghost" type="button" data-yt="edit">Configurar</button>` : ""}</div>
    ${state.canEdit && Y.needsKey ? `<p class="notice warn">Falta a chave do YouTube: crie <code>YOUTUBE_API_KEY</code> na Vercel (a mesma do preenchimento dos episódios, veja o README). Até lá, só quem edita vê este quadro.</p>` : ""}
    ${state.canEdit && Y.errors && Y.errors.length ? `<p class="hint">${Y.errors.map(esc).join(" · ")}</p>` : ""}
    <div class="yt-strip" data-yt-strip style="--yt-cols:${P.cols || 4}"${P.auto && vids.length > (P.cols || 4) ? ` data-auto="${P.secs || 6}"` : ""} aria-roledescription="carrossel">${vids.length ? vids.map(card).join("") : Y.loading ? skel : `<p class="hint">Nenhum vídeo para mostrar ainda.</p>`}</div>
    ${vids.length > (P.cols || 4) ? `<div class="yt-dots" aria-hidden="true">${Array.from({ length: Math.ceil(vids.length / (P.cols || 4)) }, (_, k) => `<i class="${k ? "" : "on"}"></i>`).join("")}</div>` : ""}
    ${chans.length ? `<div class="yt-subs"><span class="hint">Inscreva-se:</span>${chans.map((c) => `<a href="https://www.youtube.com/${esc(c.handle)}?sub_confirmation=1" target="_blank" rel="noopener noreferrer">${YT_ICON}${esc(c.label)}</a>`).join("")}</div>` : ""}
  </section>`;
}
function ytFormHtml() {
  const P = state.ytPromo || { on: false, title: "Vídeos novos nos canais", channels: [], per: 2, max: 6, shorts: false, pinned: [] };
  const fromLinks = ytLinkChannels(), chosen = new Set(P.channels.map((c) => c.handle.toLowerCase()));
  const others = P.channels.filter((c) => !fromLinks.some((l) => l.handle.toLowerCase() === c.handle.toLowerCase()));
  const first = !state.ytPromo || (!P.on && !P.channels.length); // first time: the Agenda's channels come checked
  return `<form class="yt-form" data-yt-form>
    <div class="panel-head"><h2>${YT_ICON}Vídeos novos nos canais</h2></div>
    <label class="check"><input type="checkbox" name="on"${P.on || first ? " checked" : ""}> Mostrar o banner na Agenda</label>
    <label class="field"><span>Título</span><input type="text" name="title" maxlength="60" value="${esc(P.title)}"></label>
    <fieldset class="yt-chans"><legend>Canais</legend>
      ${fromLinks.map((c) => `<label class="check"><input type="checkbox" name="ch" value="${esc(c.handle)}" data-label="${esc(c.label)}"${chosen.has(c.handle.toLowerCase()) || first ? " checked" : ""}> ${esc(c.label)} <small>${esc(c.handle)}</small></label>`).join("") || `<p class="hint">Nenhum canal do YouTube nos links da live.</p>`}
      <label class="field"><span>Outros canais <small>(um por linha: @canal ou o link, e o nome depois de |)</small></span><textarea name="more" rows="2" placeholder="@OutroCanal | Nome que aparece">${esc(others.map((c) => c.handle + (c.label !== c.handle ? " | " + c.label : "")).join("\n"))}</textarea></label>
    </fieldset>
    <div class="yt-form-row">
      <label class="field"><span>Vídeos por canal</span><select name="per">${[1, 2, 3, 4].map((n) => `<option${P.per === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="field"><span>No máximo</span><select name="max">${[3, 4, 6, 8, 10, 12, 16, 20].map((n) => `<option${P.max === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="field"><span>Lado a lado no computador</span><select name="cols">${[2, 3, 4, 5, 6].map((n) => `<option value="${n}"${(P.cols || 4) === n ? " selected" : ""}>${n} vídeos</option>`).join("")}</select></label>
    </div>
    <div class="yt-form-row yt-auto-row"><label class="check"><input type="checkbox" name="auto"${P.auto ? " checked" : ""}> Carrossel automático <small>(passa sozinho quando há mais vídeos do que cabem; pausa com o mouse em cima)</small></label>
      <label class="field"><span>Troca a cada</span><select name="secs">${[4, 6, 8, 12].map((n) => `<option value="${n}"${(P.secs || 6) === n ? " selected" : ""}>${n} s</option>`).join("")}</select></label></div>
    <label class="check"><input type="checkbox" name="shorts"${P.shorts ? " checked" : ""}> Incluir Shorts <small>(vídeos de até 1 minuto)</small></label>
    <label class="field"><span>Em destaque <small>(opcional: links de vídeos, um por linha, até 6; aparecem primeiro)</small></span><textarea name="pinned" rows="2" placeholder="https://www.youtube.com/watch?v=…">${esc(P.pinned.map((id) => "https://youtu.be/" + id).join("\n"))}</textarea></label>
    <p class="hint">Os vídeos vêm da API do YouTube (chave <code>YOUTUBE_API_KEY</code>) e são atualizados a cada 20 minutos. Ao vivo aparece com o selo AO VIVO; estreias marcadas ficam de fora.</p>
    <div class="poll-form-act"><button class="btn sm primary" type="submit">Salvar</button><button class="btn sm ghost" type="button" data-yt="cancel">Cancelar</button></div>
  </form>`;
}
async function ytSave(f) {
  const channels = [...f.querySelectorAll('input[name="ch"]:checked')].map((i) => ({ handle: i.value, label: i.dataset.label }));
  for (const line of f.more.value.split("\n")) {
    const [h, label] = line.split("|").map((x) => x.trim()); if (!h) continue;
    const m = h.match(/@([\w.\-·]{3,40})/) || h.match(/^([\w.\-·]{3,40})$/);
    if (!m) { toast(`Não entendi o canal “${h}”. Use @canal ou o link dele.`); return; }
    channels.push({ handle: "@" + m[1], label: label || "@" + m[1] });
  }
  const pinned = f.pinned.value.split("\n").map((x) => x.trim()).filter(Boolean);
  const bad = pinned.find((x) => !/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)[\w-]{11}|^[\w-]{11}$/.test(x)); if (bad) { toast(`Não é link de vídeo do YouTube: ${bad}`); return; }
  const next = { on: f.on.checked, title: f.title.value, channels, per: Number(f.per.value), max: Number(f.max.value), shorts: f.shorts.checked, pinned, cols: Number(f.cols.value), auto: f.auto.checked, secs: Number(f.secs.value) };
  if (next.on && !channels.length && !pinned.length) { toast("Escolha pelo menos um canal."); return; }
  const btn = f.querySelector("[type=submit]"); btn.disabled = true;
  try {
    const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ ytPromo: next }) });
    state.ytPromo = j.ytPromo; state.ytEdit = false; toast(j.ytPromo.on ? "Banner de vídeos salvo." : "Banner de vídeos desligado.");
    state.yt = null; renderAgenda(); ytLoad();
  } catch (e) { toast(errMsg(e)); btn.disabled = false; }
}
// a form being filled keeps its values when the Agenda redraws
function ytFormSnapshot() { const f = $("[data-yt-form]"); if (!f) return null; return [...f.elements].map((el) => (el.type === "checkbox" ? el.checked : el.value)); }
function ytFormRestore(v) { const f = $("[data-yt-form]"); if (!f || !v) return; [...f.elements].forEach((el, i) => { if (i >= v.length) return; if (el.type === "checkbox") el.checked = v[i]; else if (el.tagName !== "BUTTON") el.value = v[i]; }); }

document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-yt]"); if (!b) return;
  const act = b.dataset.yt;
  if (act === "edit") { state.ytEdit = true; renderAgenda(); const f = $("[data-yt-form]"); if (f) f.scrollIntoView({ block: "start", behavior: "smooth" }); }
  else if (act === "cancel") { state.ytEdit = false; renderAgenda(); }
  else if (act === "prev" || act === "next") { const s = b.closest(".yt-promo").querySelector("[data-yt-strip]"); ytStep(s, act === "next" ? 1 : -1); }
});
document.addEventListener("submit", (ev) => { const f = ev.target.closest && ev.target.closest("[data-yt-form]"); if (f) { ev.preventDefault(); ytSave(f); } });

// the strip as a carousel: a page (the cards that fit) at a time, back to the start after the last one; it turns by
// itself when the editor chose it, paused while the mouse, a finger or the keyboard is on it, or the tab is hidden
function ytStep(s, dir) {
  const max = s.scrollWidth - s.clientWidth - 2;
  const to = dir > 0 && s.scrollLeft >= max ? 0 : dir < 0 && s.scrollLeft <= 2 ? s.scrollWidth : s.scrollLeft + dir * s.clientWidth;
  s.scrollTo({ left: to, behavior: "smooth" }); s.dataset.at = Date.now();
}
function ytDots(s) {
  const w = s.closest(".yt-promo"); if (!w) return;
  const dots = w.querySelectorAll(".yt-dots i"), k = Math.round(s.scrollLeft / Math.max(1, s.clientWidth));
  dots.forEach((d, i) => d.classList.toggle("on", i === Math.min(k, dots.length - 1) || (s.scrollLeft >= s.scrollWidth - s.clientWidth - 2 && i === dots.length - 1)));
}
document.addEventListener("scroll", (ev) => { const t = ev.target; if (t && t.matches && t.matches("[data-yt-strip]")) ytDots(t); }, true);
document.addEventListener("touchstart", (ev) => { const s = ev.target.closest && ev.target.closest("[data-yt-strip]"); if (s) s.dataset.hold = Date.now() + 10000; }, { passive: true });
setInterval(() => {
  if (document.hidden || state.ytEdit || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
  for (const s of document.querySelectorAll("[data-yt-strip][data-auto]")) {
    const w = s.closest(".yt-promo"), hover = window.matchMedia && matchMedia("(hover: hover)").matches;
    if (!s.offsetParent || w.matches((hover ? ":hover, " : "") + ":focus-within") || Number(s.dataset.hold || 0) > Date.now()) { s.dataset.at = Date.now(); continue; }
    if (!s.dataset.at) { s.dataset.at = Date.now(); continue; }
    if (Date.now() - Number(s.dataset.at) >= Number(s.dataset.auto) * 1000) ytStep(s, 1);
  }
}, 500);
