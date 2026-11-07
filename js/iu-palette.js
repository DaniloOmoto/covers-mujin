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
// checked in the news (Soompi, IBTimes, allkpop): used until an editor fills that episode in
const PAL_KNOWN = {
  "19": { duet: "People Pt.2" },
  "21": { iu: "Hurt", guest: "Celebrity", yt: "https://www.youtube.com/watch?v=MSQhnXRdECs" },
  "31": { iu: "ELEVEN", guest: "Holssi (홀씨)" },
  "32": { iu: "THAT XX · Butterfly", duet: "Palette (versão 2025)" },
};
state.pal = { data: null, q: "", only: false, edit: null };
async function loadPalette() {
  try { const j = await (await fetch("/api/settings", { cache: "no-store" })).json(); state.pal.data = j.palette || {}; }
  catch (e) { state.pal.data = state.pal.data || {}; }
  renderPalette();
}
const palInfo = (n) => ({ ...(PAL_KNOWN[n] || {}), ...((state.pal.data || {})[n] || {}) });
const palYtId = (u) => { const m = String(u || "").match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{6,})/); return m ? m[1] : ""; };
const palWatch = (n, info) => info.yt || "https://www.youtube.com/results?search_query=" + encodeURIComponent("아이유의 팔레트 " + (String(n).startsWith("sp") ? "Mini Palette" : "Ep." + n));
const palShort = (g) => g.replace(/\s*\(.*\)$/, "");
function renderPalette() {
  const el = $("#pal-body"); if (!el) return;
  const P = state.pal, q = normText(P.q || "");
  const rows = PAL_EPS.map((e) => ({ e, info: palInfo(String(e[0])) }))
    .filter(({ e, info }) => (!P.only || info.iu || info.guest || info.duet) && (!q || normText([e[2], e[3], info.iu, info.guest, info.duet].join(" ")).includes(q)))
    .reverse(); // newest first
  const filled = PAL_EPS.filter((e) => { const i = palInfo(String(e[0])); return i.iu || i.guest || i.duet; }).length;
  el.innerHTML = `<div class="pal-intro panel">
      <div class="pal-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <p>O talk show da IU no canal <a href="https://www.youtube.com/@dlwlrma" target="_blank" rel="noopener noreferrer">이지금 [IU Official]</a>. No quadro <b>Color Switch</b>, a IU canta uma música do convidado e o convidado canta uma da IU. ${PAL_EPS.length} episódios desde 2020; ${filled} com o Color Switch preenchido.</p>
    </div>
    <div class="pal-tools">
      <input type="search" id="pal-q" placeholder="Buscar convidado ou música" aria-label="Buscar convidado ou música" value="${esc(P.q || "")}">
      <label class="check"><input type="checkbox" id="pal-only"${P.only ? " checked" : ""}> Só com Color Switch</label>
    </div>
    ${rows.length ? `<div class="pal-grid">${rows.map(({ e, info }) => palCardHtml(e, info)).join("")}</div>` : `<p class="hint">Nada encontrado.</p>`}`;
  if (typeof hydrateArt === "function") hydrateArt();
}
function palCardHtml(e, info) {
  const [n, date, guest, title, artName] = e, id = String(n), sp = id.startsWith("sp"), vid = palYtId(info.yt), who = palShort(guest);
  const edit = state.canEdit && state.pal.edit === id;
  const cs = info.iu || info.guest || info.duet ? `<dl class="pal-cs">
      ${info.iu ? `<div><dt>IU canta ${esc(who)}</dt><dd>${esc(info.iu)}</dd></div>` : ""}
      ${info.guest ? `<div><dt>${esc(who)} canta IU</dt><dd>${spotifyLink(info.guest.replace(/\s*\(.*\)$/, ""), "IU")}</dd></div>` : ""}
      ${info.duet ? `<div><dt>Dueto</dt><dd>${esc(info.duet)}</dd></div>` : ""}</dl>` : `<p class="pal-cs-empty">Color Switch ainda não preenchido.</p>`;
  const form = edit ? `<form class="pal-form" data-pal-form="${esc(id)}">
      <label class="field"><span>IU canta (música do convidado)</span><input name="iu" maxlength="150" value="${esc(info.iu || "")}"></label>
      <label class="field"><span>Convidado canta (música da IU)</span><input name="guest" maxlength="150" value="${esc(info.guest || "")}"></label>
      <label class="field"><span>Dueto</span><input name="duet" maxlength="150" value="${esc(info.duet || "")}"></label>
      <label class="field"><span>Link do episódio no YouTube</span><input name="yt" maxlength="200" placeholder="https://www.youtube.com/watch?v=…" value="${esc(info.yt || "")}"></label>
      <div class="pal-form-act"><button class="btn sm primary" type="submit">Salvar</button><button class="btn sm ghost" type="button" data-pal="cancel">Cancelar</button></div></form>` : "";
  return `<article class="panel pal-card${cs.includes("pal-cs-empty") ? " pal-nocs" : ""}" id="pal-${esc(id)}">
    <a class="pal-thumb" href="${esc(palWatch(n, info))}" target="_blank" rel="noopener noreferrer" aria-label="Assistir ${sp ? "Mini Palette" : "Ep. " + n} com ${esc(who)} no YouTube">
      ${vid ? `<img src="https://i.ytimg.com/vi/${esc(vid)}/mqdefault.jpg" alt="" loading="lazy">` : `<span class="pal-av">${artName ? avatarHtml({ type: "artist", name: artName, label: who }) : `<span class="av" style="--h:${hue(who)}"><b>${esc(initials((guest.match(/\(([^)]+)\)/) || [, who])[1]))}</b></span>`}</span>`}
      <span class="pal-ep">${sp ? "Especial" : "Ep. " + n}</span><span class="pal-play" aria-hidden="true">▶</span></a>
    <div class="pal-txt"><p class="pal-date">${esc(fmtDate(date))}</p><h3>${esc(guest)}</h3><p class="pal-title">${esc(title)}</p></div>
    ${cs}${form}
    ${state.canEdit && !edit ? `<button class="btn sm ghost pal-edit" type="button" data-pal="edit" data-id="${esc(id)}">Editar Color Switch</button>` : ""}
  </article>`;
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-pal]"); if (!b) return;
  if (b.dataset.pal === "edit") { state.pal.edit = b.dataset.id; renderPalette(); const f = $(`#pal-${CSS.escape(b.dataset.id)} input[name=iu]`); if (f) f.focus(); }
  if (b.dataset.pal === "cancel") { state.pal.edit = null; renderPalette(); }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target.closest && ev.target.closest("[data-pal-form]"); if (!f) return;
  ev.preventDefault();
  const ep = f.dataset.palForm, data = { iu: f.iu.value, guest: f.guest.value, duet: f.duet.value, yt: f.yt.value.trim() };
  if (data.yt && !palYtId(data.yt)) { toast("Cole um link do YouTube (youtube.com/watch?v=… ou youtu.be/…)."); return; }
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ palette: { ep, data } }) }); state.pal.data = j.palette; state.pal.edit = null; toast("Episódio salvo."); }
  catch (e) { toast(errMsg(e)); }
  renderPalette();
});
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "pal-q") return;
  state.pal.q = ev.target.value; renderPalette();
  const i = $("#pal-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
});
document.addEventListener("change", (ev) => { if (ev.target.id === "pal-only") { state.pal.only = ev.target.checked; renderPalette(); } });
