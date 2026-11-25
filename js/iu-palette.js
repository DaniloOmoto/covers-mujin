// ---------------------------------------------------------------- "IU's Palette" (only in lilac / UAENA mode)
// IU's talk show on her YouTube channel (이지금 [IU Official]). In the "Color Switch" part she sings a song of the guest
// and the guest sings one of hers. The episode list is fixed below; the Color Switch songs and the video link come from
// /api/settings ("palette"), filled in by editors (the ones checked in the news are already in PAL_KNOWN).
// [n, date, guest (as on the show), title of the episode, name to find a photo]
const PAL_EPS = [
  [1, "2020-09-01", "적재 (Jukjae)", "아이유의 팔레트 Ep.1", "Jukjae"],
  [2, "2020-10-15", "로꼬 (Loco)", "맛있게 그려요", "Loco"],
  [3, "2020-12-16", "이승기 (Lee Seung-gi)", "이승기님이 '니 곡 내 곡' 스킬을 시전하셨습니다", "Lee Seung Gi"],
  [4, "2020-12-30", "ITZY", "팔레트에 '있지'", "ITZY"],
  [5, "2021-02-27", "SHINee", "빛나는 팔레트", "SHINee"],
  [6, "2021-03-19", "변요한 (Byun Yo-han)", "형이 왜 거기서 나와...?", ""],
  [7, "2021-04-01", "아이유 (IU)", "팔레트에서 지겹게 보자고", "IU"],
  [8, "2021-04-14", "공유 (Gong Yoo)", "팔레트에 설치된 와이파이", ""],
  [9, "2021-07-27", "AKMU", "IKMU(아익뮤)와 눈 딱 감고 낙하", "AKMU"],
  [10, "2021-11-04", "2AM", "올해 F/W는 2am Ballad다!", "2AM"],
  [11, "2022-03-16", "박재범 (Jay Park)", "내 연락처 차단한 사람?", "Jay Park"],
  [12, "2022-05-30", "SEVENTEEN", "세븐틴이에유는 일촌이에유", "SEVENTEEN"],
  [13, "2022-06-07", "Elenco de Broker", "6월에는 행복해지자꾸나!", ""],
  [14, "2022-07-28", "j-hope", "j-hope In The Palette", "j-hope"],
  [15, "2022-09-22", "크러쉬 (Crush)", "팔레트 상담소에 크분이 왔습니다", "Crush"],
  [16, "2022-12-03", "KARA", "여왕들의 귀환 \"KARA IS BACK\"", "KARA"],
  [17, "2022-12-08", "god", "내 마음속 영원히 맑은 하늘", "god"],
  [18, "2023-04-04", "유인나 (Yoo In-na)", "언니가 울면 나는 좋아", ""],
  [19, "2023-04-10", "SUGA", "'아'이유 X '슈'가 '팔'레트", "Agust D"],
  [20, "2023-04-25", "Elenco de Dream", "홍보로 할 수 있는 건 다 보여 드림", ""],
  [21, "2023-07-24", "NewJeans", "뉴진스의 컬러 스위치요", "NewJeans"],
  [22, "2023-08-18", "NELL", "'넬'도 '넬'모레도 '넬'하세요", "NELL"],
  [23, "2023-09-07", "김세정 (Kim Sejeong)", "세정의 마음은 아이유를 '항해'", "Kim Sejeong"],
  [24, "2023-09-12", "V", "'뷔'긴 어게인", "V"],
  [25, "2024-05-13", "도경수 (D.O.)", "'뚀'렷! '경'례! 박'수'!", "D.O."],
  [26, "2024-07-17", "조정석 (Jo Jung-suk)", "최고다 이 조합", ""],
  [27, "2024-08-07", "HYUKOH × Sunset Rollercoaster", "품질 보증 AAA급 콜라보", "HYUKOH"],
  [28, "2024-09-09", "DAY6", "고막 살살 녹아내려요", "DAY6"],
  [29, "2024-11-15", "윤하 (YOUNHA)", "수고했다 참", "YOUNHA"],
  [30, "2024-12-16", "TWICE", "미리 메리 트아이스마스유", "TWICE"],
  [31, "2025-01-20", "IVE", "'아이'가문과 함께 쏘아 올려", "IVE"],
  [32, "2025-03-27", "G-DRAGON", "8레트로 88날아 왔지용", "G-DRAGON"],
  ["sp1", "2025-03-22", "박보검 (Park Bo-gum)", "Mini Palette", ""],
  [33, "2025-05-22", "i-dle", "'아이'들", "i-dle"],
  [34, "2026-03-10", "WOODZ", "WOULDZ you like a 3-step high note?", "WOODZ"],
];
// from the clips in the show's playlist on her channel ("Guest - IU song" = the guest sang IU; "IU - song" = IU sang
// the guest; both names = duet) and from the news (Soompi, IBTimes, allkpop, 월요신문, 위키트리, 오마이스타).
// Used until an editor fills that episode in. iu = the IU song; guest = the guest's song.
const PAL_KNOWN = {
  "4": { iu: "BBIBBI (삐삐)", iuDuet: true, guest: "Surf", guestDuet: true },
  "5": { iu: "Dear Name (이름에게)", guest: "Sherlock (셜록)" },
  "12": { iu: "Blueming", guest: "Darl+ing" },
  "14": { iu: "Pierrot Laughs at Us (삐에로는 우릴 보고 웃지)", iuDuet: true, guest: "= (Equal Sign)", guestDuet: true },
  "15": { guest: "How are you? (어떻게 지내)" },
  "16": { guest: "Mamma Mia (맘마미아)" },
  "19": { iu: "eight", iuDuet: true, guest: "People Pt.2", guestDuet: true },
  "20": { iu: "Love Poem · Knees (무릎) · A Dreamer", iuDuet: true },
  "21": { iu: "Celebrity", guest: "Hurt" },
  "22": { iu: "Ending Scene (이런 엔딩)", guest: "Four Times Around the Sun (지구가 태양을 네 번)" },
  "23": { guest: "Plant (화분)" },
  "24": { iu: "Ending Scene (이런 엔딩)", iuDuet: true, guest: "Love Me Again" },
  "25": { iu: "Love wins all", iuDuet: true, guest: "I Do (별 떨어진다)", guestDuet: true },
  "26": { iu: "Love wins all", guest: "Aloha (아로하) · I Like You (좋아좋아)" },
  "27": { iu: "Can't Love You Anymore (사랑이 잘)", iuDuet: true, guest: "Glue", guestDuet: true },
  "28": { iu: "I Stan U (관객이 될게)", guest: "Congratulations", guestDuet: true },
  "31": { iu: "Holssi (홀씨)", guest: "ELEVEN" },
  "32": { iu: "Palette (versão 2025)", iuDuet: true, guest: "THAT XX · Butterfly" },
};
// the official videos on her channel (found by title; Ep. 34 still opens a YouTube search)
const PAL_VIDEOS = {
  "1": "caCVe6fRPQQ", "2": "MI5ChXiW8oY", "3": "J4BZNlUNUsA", "4": "cFppUAKWM_E", "5": "2LnCaecCDd0", "6": "Y-4m_bwhdVA", 
  "7": "L1vjymW7eNg", "8": "nvuJXEuYNr8", "9": "mrBwXXj0p34", "10": "DkO0z4-FHJ0", "11": "4vDh05pwc7U", "12": "kUOIJ2OFxsY", 
  "13": "x93bn7dGN3w", "14": "nw1qH6vR-8o", "15": "40bRn--FL3Y", "16": "_tZzcovPDNM", "17": "nfpeLXirBc0", "18": "Noku6OCqyeo", "19": "OP9I2w7UMDc", 
  "20": "K50_QEMYqg8", "21": "MSQhnXRdECs", "22": "fdJLdQFgDiM", "23": "DFvKDNgbPrc", "24": "ebu2cxRXU-I", "25": "jjeGH2df_qw", 
  "26": "pf7QYivvs4c", "27": "7EHLhS4sNhs", "28": "Ho-LkB1VWv4", "29": "RWf25nVfBlw", "30": "2rwrOtpQCl4", "31": "occjvSuXgy0", 
  "32": "96v6HW7ozR8", "33": "WE4LU1ks8u4", "sp1": "C52Mm5ZCj7U"
};
state.pal = { data: null, q: "", only: false, edit: null, adding: false };
// the built-in list plus the episodes added on the site (saved with a name in /api/settings "palette"), oldest first
function palEpisodes() {
  const base = new Set(PAL_EPS.map((e) => String(e[0]))), data = state.pal.data || {};
  const extra = Object.entries(data).filter(([k, v]) => !base.has(k) && v && v.name)
    .map(([k, v]) => [/^\d+$/.test(k) ? Number(k) : k, v.date || "", v.name, v.title || "", v.art || "", true]);
  return PAL_EPS.concat(extra).sort((a, b) => (a[1] || "9999").localeCompare(b[1] || "9999") || String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }));
}
const palNextNum = () => 1 + Math.max(0, ...palEpisodes().map((e) => (typeof e[0] === "number" ? e[0] : 0)));
async function loadPalette() {
  try { const j = await (await fetch(edUrl("/api/settings"), { cache: "no-store" })).json(); state.pal.data = j.palette || {}; }
  catch (e) { state.pal.data = state.pal.data || {}; }
  renderPalette();
}
function palInfo(n) {
  const saved = (state.pal.data || {})[n];
  const i = saved ? { ...saved } : { ...(PAL_KNOWN[n] || {}) };
  if (!i.yt && PAL_VIDEOS[n]) i.yt = "https://www.youtube.com/watch?v=" + PAL_VIDEOS[n];
  return i;
}
const palYtId = (u) => { const m = String(u || "").match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{6,})/); return m ? m[1] : ""; };
const palWatch = (n, info) => info.yt || "https://www.youtube.com/results?search_query=" + encodeURIComponent("아이유의 팔레트 " + (String(n).startsWith("sp") ? "Mini Palette" : "Ep." + n));
const palShort = (g) => g.replace(/\s*\(.*\)$/, "");
function renderPalette() {
  const el = $("#pal-body"); if (!el) return;
  const P = state.pal, q = normText(P.q || "");
  const eps = palEpisodes();
  const rows = eps.map((e) => ({ e, info: palInfo(String(e[0])) }))
    .filter(({ e, info }) => (!P.only || info.iu || info.guest) && (!q || normText([e[2], e[3], info.iu, info.guest].join(" ")).includes(q)))
    .reverse(); // newest first
  const filled = eps.filter((e) => { const i = palInfo(String(e[0])); return i.iu || i.guest; }).length;
  el.innerHTML = `<div class="pal-intro panel">
      <div class="pal-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <p>O talk show da IU no canal <a href="https://www.youtube.com/@dlwlrma" target="_blank" rel="noopener noreferrer">이지금 [IU Official]</a>. No quadro <b>Color Switch</b>, o convidado canta uma música da IU e a IU canta uma do convidado (às vezes, em dueto). ${eps.length} episódios desde 2020; ${filled} com o Color Switch preenchido.</p>
    </div>
    <div class="pal-tools">
      <input type="search" id="pal-q" placeholder="Buscar convidado ou música" aria-label="Buscar convidado ou música" value="${esc(P.q || "")}">
      <label class="check"><input type="checkbox" id="pal-only"${P.only ? " checked" : ""}> Só com Color Switch</label>
      ${state.canEdit && !P.adding ? `<span class="spacer"></span><button class="btn sm primary" type="button" data-pal="add">+ Novo episódio</button>` : ""}
    </div>
    ${state.canEdit && P.adding ? `<div class="panel pal-new"><h2 class="pal-new-h">Novo episódio</h2>${palFormHtml("new", { date: new Date().toISOString().slice(0, 10) }, true)}</div>` : ""}
    ${rows.length ? `<div class="pal-grid">${rows.map(({ e, info }) => palCardHtml(e, info)).join("")}</div>` : `<p class="hint">Nada encontrado.</p>`}`;
  if (typeof hydrateArt === "function") hydrateArt();
}
// the form: songs and video for any episode; who/when/title too for an episode added on the site
function palFormHtml(id, v, meta) {
  const isNew = id === "new";
  return `<form class="pal-form" data-pal-form="${esc(id)}">
    ${meta ? `<div class="pal-form-row">
      ${isNew ? `<label class="field"><span>Número</span><input name="num" type="number" min="1" max="999" required value="${palNextNum()}"></label>` : ""}
      <label class="field"><span>Data</span><input name="date" type="date" required value="${esc(v.date || "")}"></label></div>
    ${isNew ? `<label class="check"><input type="checkbox" name="special"> Episódio especial, sem número (ex.: Mini Palette)</label>` : ""}
    <label class="field"><span>Convidado</span><input name="name" maxlength="80" required placeholder="Ex.: 우즈 (WOODZ)" value="${esc(v.name || "")}"></label>
    <label class="field"><span>Título do episódio <small>(opcional)</small></span><input name="title" maxlength="150" value="${esc(v.title || "")}"></label>
    <label class="field"><span>Nome para buscar a foto <small>(opcional, em inglês)</small></span><input name="art" maxlength="80" placeholder="Ex.: WOODZ" value="${esc(v.art || "")}"></label>` : ""}
    <label class="field"><span>Música da IU <small>(cantada pelo convidado)</small></span><input name="iu" maxlength="150" value="${esc(v.iu || "")}"></label>
    <label class="check"><input type="checkbox" name="iuDuet"${v.iuDuet ? " checked" : ""}> Foi um dueto</label>
    <label class="field"><span>Música do convidado <small>(cantada pela IU)</small></span><input name="guest" maxlength="150" value="${esc(v.guest || "")}"></label>
    <label class="check"><input type="checkbox" name="guestDuet"${v.guestDuet ? " checked" : ""}> Foi um dueto</label>
    <label class="field"><span>Link do episódio no YouTube</span><input name="yt" maxlength="200" placeholder="https://www.youtube.com/watch?v=…" value="${esc(v.yt || "")}"></label>
    <div class="pal-form-act"><button class="btn sm primary" type="submit">${isNew ? "Adicionar episódio" : "Salvar"}</button><button class="btn sm ghost" type="button" data-pal="cancel">Cancelar</button>
      ${meta && !isNew ? `<span class="spacer"></span><button class="btn sm ghost danger" type="button" data-pal="del" data-id="${esc(id)}">${state.pal.delArm === id ? "Excluir mesmo?" : "Excluir episódio"}</button>` : ""}</div></form>`;
}
const PAL_DUET = '<span class="pal-duet" title="Cantada em dueto">🎤 Dueto</span>';
function palCardHtml(e, info) {
  const [n, date, guest, title, artName] = e, id = String(n), sp = id.startsWith("sp"), vid = palYtId(info.yt), who = palShort(guest);
  const edit = state.canEdit && state.pal.edit === id, has = info.iu || info.guest;
  const row = (label, song, duet, artist) => `<div class="pal-row${song ? "" : " none"}"><dt>${esc(label)}</dt><dd>${song ? `${artist ? spotifyLink(song.replace(/\s*\(.*\)$/, ""), artist) : esc(song)}${duet ? PAL_DUET : ""}` : "—"}</dd></div>`;
  const cs = `<dl class="pal-cs${has ? "" : " none"}">
      ${row("Música da IU", info.iu, info.iuDuet, "IU")}
      ${row("Música do convidado", info.guest, info.guestDuet, artName || who)}
      ${has ? "" : `<p class="pal-cs-empty">Color Switch ainda não preenchido</p>`}</dl>`;
  const form = edit ? palFormHtml(id, { ...info, name: guest, date, title, art: artName }, !!e[5]) : "";
  return `<article class="panel pal-card${has ? "" : " pal-nocs"}${edit ? " editing" : ""}" id="pal-${esc(id)}">
    <a class="pal-thumb" href="${esc(palWatch(n, info))}" target="_blank" rel="noopener noreferrer" aria-label="Assistir ${sp ? "Mini Palette" : "Ep. " + n} com ${esc(who)} no YouTube">
      ${vid ? `<img src="https://i.ytimg.com/vi/${esc(vid)}/mqdefault.jpg" alt="" loading="lazy">` : `<span class="pal-av">${artName ? avatarHtml({ type: "artist", name: artName, label: who }) : `<span class="av" style="--h:${hue(who)}"><b>${esc(initials((guest.match(/\(([^)]+)\)/) || [, who])[1]))}</b></span>`}</span>`}
      <span class="pal-ep">${sp ? "Especial" : "Ep. " + n}</span><span class="pal-play" aria-hidden="true">▶</span></a>
    <div class="pal-txt"><p class="pal-date">${esc(fmtDate(date))}</p><h3 title="${esc(guest)}">${esc(guest)}</h3><p class="pal-title" title="${esc(title)}">${esc(title)}</p></div>
    ${edit ? form : cs}
    ${state.canEdit && !edit ? `<button class="btn sm ghost pal-edit" type="button" data-pal="edit" data-id="${esc(id)}">Editar Color Switch</button>` : ""}
  </article>`;
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-pal]"); if (!b) return;
  if (b.dataset.pal === "edit") { state.pal.edit = b.dataset.id; renderPalette(); const f = $(`#pal-${CSS.escape(b.dataset.id)} input[name=iu]`); if (f) f.focus(); }
  if (b.dataset.pal === "cancel") { state.pal.edit = null; state.pal.adding = false; state.pal.delArm = null; renderPalette(); }
  if (b.dataset.pal === "add") { state.pal.adding = true; state.pal.edit = null; renderPalette(); const f = $('.pal-new input[name=name]'); if (f) f.focus(); }
  if (b.dataset.pal === "del") palDelete(b.dataset.id);
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target.closest && ev.target.closest("[data-pal-form]"); if (!f) return;
  ev.preventDefault();
  let ep = f.dataset.palForm;
  const data = { iu: f.iu.value, iuDuet: f.iuDuet.checked, guest: f.guest.value, guestDuet: f.guestDuet.checked, yt: f.yt.value.trim() };
  if (f.name) { data.name = f.name.value.trim(); data.date = f.date.value; data.title = f.title.value; data.art = f.art.value.trim(); if (!data.name) { toast("Escreva o convidado."); return; } }
  if (ep === "new" && f.special.checked) { // specials are "sp1", "sp2"…: they show as "Especial" and take no number
    let k = 1; while (palEpisodes().some((e) => String(e[0]) === "sp" + k)) k++;
    ep = "sp" + k;
  } else if (ep === "new") {
    ep = String(Number(f.num.value) || 0);
    if (ep === "0") { toast("Escreva o número do episódio."); return; }
    if (palEpisodes().some((e) => String(e[0]) === ep)) { toast(`O Ep. ${ep} já existe. Use outro número ou edite o card dele.`); return; }
  }
  if (data.yt && !palYtId(data.yt)) { toast("Cole um link do YouTube (youtube.com/watch?v=… ou youtu.be/…)."); return; }
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ palette: { ep, data } }) }); state.pal.data = j.palette; state.pal.edit = null; const added = state.pal.adding; state.pal.adding = false; toast(added ? (ep.startsWith("sp") ? "Episódio especial adicionado." : `Ep. ${ep} adicionado.`) : "Episódio salvo."); }
  catch (e) { toast(errMsg(e)); }
  renderPalette();
});
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "pal-q") return;
  state.pal.q = ev.target.value; renderPalette();
  const i = $("#pal-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
});
document.addEventListener("change", (ev) => { if (ev.target.id === "pal-only") { state.pal.only = ev.target.checked; renderPalette(); } });
// an episode added on the site can be deleted (two clicks); the built-in ones only lose what was filled in
async function palDelete(id) {
  if (state.pal.delArm !== id) { state.pal.delArm = id; return renderPalette(); }
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ palette: { ep: id, data: {} } }) }); state.pal.data = j.palette; state.pal.edit = null; toast("Episódio excluído."); }
  catch (e) { toast(errMsg(e)); }
  state.pal.delArm = null; renderPalette();
}
// a special takes no number: the number field is set aside while the box is ticked
document.addEventListener("change", (ev) => {
  if (ev.target.name !== "special" || !ev.target.closest("[data-pal-form]")) return;
  const n = ev.target.form.num; if (!n) return;
  n.disabled = ev.target.checked; n.required = !ev.target.checked;
});
