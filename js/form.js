// ---------- form ----------
function blankRow() { return { artist: "", song: "", intl: false, feat: false }; }
function openForm(ep) {
  const maxSeq = allEpisodes().reduce((m, e) => Math.max(m, e.seq || 0), -1);
  const lastEp = allEpisodes().find((e) => e.seq === maxSeq);
  state.editing = ep
    ? { origId: ep.id, num: ep.num ?? "", guest: ep.guest || "", liveDate: ep.liveDate || "", videoDate: ep.videoDate || "", vodUrl: ep.vodUrl || "", seq: ep.seq || 0, covers: withFeat(ep.covers).map((c) => ({ ...c })), error: "" }
    : { origId: null, num: typeof nextToWatch === "function" ? String(nextToWatch()) : "", guest: "", liveDate: lastEp ? lastEp.liveDate : "", videoDate: "", vodUrl: "", seq: maxSeq + 1, covers: [blankRow()], error: "" };
  if (!ep && typeof loadFormDraft === "function") { const d = loadFormDraft(); if (d) state.editing = { ...state.editing, ...d, origId: null, seq: maxSeq + 1, error: "", restored: true }; }
  state.confirmDel = null;
  $("#e-form-slot").dataset.open = "";
  switchView("episodios");
  render();
  const slot = $("#e-form-slot"); if (slot.scrollIntoView) slot.scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => { const f = $("#f-num"); if (f) f.focus(); }, 50);
}
function readForm() {
  const ed = state.editing; if (!ed) return;
  ed.num = $("#f-num").value; ed.guest = $("#f-guest").value; ed.liveDate = $("#f-live").value; ed.videoDate = $("#f-video").value;
  ed.vodUrl = $("#f-vod") ? $("#f-vod").value.trim() : "";
  let song = null;
  ed.covers = [...document.querySelectorAll("#cover-rows .cover-row")].map((row) => {
    const feat = row.classList.contains("feat");
    const c = { artist: $(".c-artist", row).value, intl: $(".c-intl", row).checked, feat };
    if (feat) { c.song = song == null ? "" : song; c.orphan = song == null; }
    else { c.song = $(".c-song", row).value; song = c.song; }
    return c;
  });
}
function renderForm() {
  const slot = $("#e-form-slot");
  const ed = state.editing;
  if (!ed) { slot.innerHTML = ""; return; }
  if (slot.dataset.open === "1" && slot.firstElementChild) { $("#f-err").textContent = ed.error || ""; return; }
  slot.dataset.open = "1";
  slot.innerHTML = `<form class="form" id="ep-form" novalidate>
    <h2>${ed.origId ? "Editar episódio" : "Novo episódio"}</h2>
    ${ed.restored ? `<p class="notice f-draft">Rascunho recuperado: o episódio que você estava cadastrando voltou como estava. <button class="btn sm ghost" type="button" data-act="f-draft-discard">Começar do zero</button></p>` : ""}
    <div class="grid4">
      <label class="field">Nº do episódio<input type="number" id="f-num" min="0" inputmode="numeric" value="${esc(ed.num)}" placeholder="186"></label>
      <label class="field">Convidado<input type="text" id="f-guest" value="${esc(ed.guest)}" placeholder="NMIXX Lily &amp; Haewon" title="Mais de um convidado: separe com &amp; ou vírgula"></label>
      <label class="field span2"><span>Data da live${typeof formChipsHtml === "function" ? ` <button class="linkish f-today" type="button" data-act="f-today">usar hoje</button>` : ""}</span><input type="date" id="f-live" value="${esc(ed.liveDate)}"></label>
      <label class="field span2">Data do vídeo<input type="date" id="f-video" value="${esc(ed.videoDate)}"></label>
    </div>
    ${typeof ytFill === "function" ? `<div class="f-yt"><button class="btn sm" type="button" data-act="f-yt" title="Preenche as músicas pelos capítulos do vídeo do episódio no YouTube">▶ Puxar do YouTube</button><span class="hint" id="f-yt-msg" role="status"></span></div>` : ""}
    <label class="field">Link do React / VOD (opcional, ex.: Cinefy ou YouTube)<input type="text" id="f-vod" value="${esc(ed.vodUrl || "")}" placeholder="https://cinefy.gg/tohr/..."></label>
    <div class="cover-rows" id="cover-rows">
      <div class="cover-head"><span></span><span>Artista original</span><span>Música</span><span>Intl.</span><span></span></div>
      ${ed.covers.map((c) => coverRowHtml(c)).join("")}
    </div>
    <div class="form-tools"><button class="btn sm" type="button" data-act="add-row">+ Adicionar música</button>
      <span class="hint">Uma linha nova aparece sozinha ao preencher a última. Enter vai para o próximo campo; Ctrl+Enter salva. Use “+ feat” para artistas convidados e ↑ ↓ (ou Alt+↑/↓) para mudar a ordem.</span><span id="f-live-msg" class="sr-only" aria-live="polite"></span></div>
    ${typeof formChipsHtml === "function" ? `<div class="f-chips" id="f-chips" aria-label="Toque para preencher o artista"></div>` : ""}
    <div class="form-foot"><span class="err" id="f-err" role="alert">${esc(ed.error || "")}</span>
      <div class="right"><button class="btn" type="button" data-act="cancel">Cancelar</button>${ed.origId ? "" : `<button class="btn" type="submit" data-next="1" id="f-save-next">Salvar e cadastrar outro</button>`}<button class="btn primary" type="submit" id="f-save">Salvar episódio</button></div></div>
  </form>`;
  renumberRows();
  if (typeof renderFormChips === "function") renderFormChips();
  if (typeof ytMarkRows === "function") ytMarkRows();
}
let rowSeq = 0;
function coverRowHtml(c) {
  const id = "cr" + (rowSeq++);
  if (c.feat) {
    return `<div class="cover-row feat">
      <span class="idx">ft.</span>
      <input type="text" class="c-artist" id="${id}-a" list="artist-list" value="${esc(c.artist)}" placeholder="Artista convidado" aria-label="Artista do feat">
      <span class="feat-label">feat. na música acima</span>
      <label class="intl"><input type="checkbox" class="c-intl" id="${id}-i" ${c.intl ? "checked" : ""}>Intl.</label>
      <span class="row-actions"><button class="icon-btn" type="button" data-act="rm-row" aria-label="Remover feat">×</button></span>
    </div>`;
  }
  return `<div class="cover-row">
    <span class="idx"></span>
    <input type="text" class="c-artist" id="${id}-a" list="artist-list" value="${esc(c.artist)}" placeholder="Artista" aria-label="Artista original">
    <input type="text" class="c-song" id="${id}-s" value="${esc(c.song)}" placeholder="Música" aria-label="Música">
    <label class="intl"><input type="checkbox" class="c-intl" id="${id}-i" ${c.intl ? "checked" : ""}>Intl.</label>
    <span class="row-actions"><button class="icon-btn mv" type="button" data-act="row-up" aria-label="Subir música" title="Subir (Alt+↑)">↑</button><button class="icon-btn mv" type="button" data-act="row-down" aria-label="Descer música" title="Descer (Alt+↓)">↓</button><button class="btn sm ghost" type="button" data-act="add-feat">+ feat</button><button class="icon-btn" type="button" data-act="rm-row" aria-label="Remover música">×</button></span>
  </div>`;
}
function renumberRows() { let n = 0; document.querySelectorAll("#cover-rows .cover-row:not(.feat) .idx").forEach((el) => (el.textContent = ++n)); }
function closeForm() { if (state.editing && !state.editing.origId && typeof clearFormDraft === "function") clearFormDraft(); state.editing = null; const slot = $("#e-form-slot"); slot.dataset.open = ""; render(); }
async function saveForm(next) {
  readForm();
  const ed = state.editing;
  const num = ed.num === "" ? null : Number(ed.num);
  const covers = ed.covers.filter((c) => c.artist.trim() || (!c.feat && c.song.trim()));
  const setErr = (m) => { ed.error = m; $("#f-err").textContent = m; };
  if (num != null && (!Number.isInteger(num) || num < 0)) return setErr("O número do episódio precisa ser um inteiro.");
  if (num == null && !ed.guest.trim()) return setErr("Informe o número do episódio ou o convidado.");
  if (covers.some((c) => !c.artist.trim())) return setErr("Toda música precisa de um artista original.");
  if (covers.some((c) => c.orphan)) return setErr("Um feat precisa ficar abaixo de uma música.");
  if (!covers.some((c) => !c.feat)) return setErr("Adicione pelo menos uma música.");
  const id = num != null ? "ep-" + num : (ed.origId && ed.origId.startsWith("x-") ? ed.origId : episodeDocId(null, ed.guest + Date.now()));
  if (id !== ed.origId && state.eps.has(id)) return setErr(`O Ep. ${num} já está cadastrado. Edite-o na lista.`);
  if (typeof checkSongTitles === "function" && !checkSongTitles()) return setErr("Confira os títulos parecidos acima antes de salvar.");
  const btn = $("#f-save"); btn.disabled = true; btn.textContent = "Salvando…";
  const clean = covers.map(({ orphan, ...c }) => c);
  try {
    await writeEp(id, { num, guest: ed.guest, liveDate: ed.liveDate, videoDate: ed.videoDate, vodUrl: ed.vodUrl, covers: clean, seq: ed.seq }, ed.origId);
    const n = clean.filter((c) => !c.feat).length;
    toast(`${num != null ? "Ep. " + num : "Episódio"} salvo com ${plural(n, "música", "músicas")}.`);
    closeForm();
    if (next) openForm(null);
    autoGroupsFor([ed.guest]);
  } catch (e) {
    btn.disabled = false; btn.textContent = "Salvar episódio"; setErr(errMsg(e));
  }
}
