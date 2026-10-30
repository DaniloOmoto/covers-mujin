// ---------- import ----------
function readFile(file) {
  const name = file.name.toLowerCase();
  const isCsv = name.endsWith(".csv");
  if (file.size > 20 * 1024 * 1024) {
    state.importData = { file: file.name, error: "O arquivo é muito grande (mais de 20 MB). Use um .xlsx ou .csv menor." };
    renderImportPreview();
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const XLSX = await loadXLSX();
      const wb = isCsv ? XLSX.read(reader.result, { type: "string", raw: true }) : XLSX.read(new Uint8Array(reader.result), { type: "array" });
      const res = parseWorkbook(XLSX, wb);
      if (!res.episodes.length) throw new Error("empty");
      state.importData = { file: file.name, ...res, mode: "merge", done: 0, total: 0 };
    } catch (e) {
      state.importData = { file: file.name, error: e && e.message === "xlsx" ? "Não consegui carregar a ferramenta de planilha. Confira a conexão e tente de novo." : "Não encontrei episódios nesse arquivo. Confira se ele tem as colunas Episódio, Artistas Original e Música." };
    }
    renderImportPreview();
  };
  reader.onerror = () => { state.importData = { file: file.name, error: "Não consegui ler o arquivo. Tente de novo." }; renderImportPreview(); };
  if (isCsv) reader.readAsText(file, "utf-8"); else reader.readAsArrayBuffer(file);
}
function renderImportPreview() {
  const el = $("#i-preview"); const d = state.importData;
  if (!d) { el.innerHTML = ""; return; }
  if (d.error) { el.innerHTML = `<div class="preview"><span class="err">${esc(d.error)}</span></div>`; return; }
  const songs = d.episodes.reduce((n, e) => n + e.covers.filter((c) => !c.feat).length, 0);
  const feats = d.episodes.reduce((n, e) => n + e.covers.filter((c) => c.feat).length, 0);
  const artists = new Set(d.episodes.flatMap((e) => e.covers.map((c) => artistKey(c.artist)))).size;
  const existing = d.episodes.filter((e) => state.eps.has(e.id)).length;
  const onlyHere = allEpisodes().filter((e) => !d.episodes.some((x) => x.id === e.id)).length;
  if (d.finished) {
    el.innerHTML = `<div class="preview"><span style="color:var(--ok)">Importação concluída: ${plural(d.written, "episódio gravado", "episódios gravados")}${d.removed ? `, ${d.removed} removidos` : ""}${d.unchanged ? `, ${d.unchanged} sem mudanças` : ""}.</span>
      <div><button class="btn sm" type="button" data-act="go-ranking">Ver ranking</button></div></div>`;
    return;
  }
  el.innerHTML = `<div class="preview">
    <div class="hint">${esc(d.file)} · aba “${esc(d.sheet)}”</div>
    <div class="kv"><span><b class="num">${d.episodes.length}</b> episódios</span><span><b class="num">${songs}</b> músicas</span><span><b class="num">${feats}</b> feats</span><span><b class="num">${artists}</b> artistas</span></div>
    ${d.warnings && d.warnings.length ? `<details class="import-warnings"><summary><b>${d.warnings.length} linha(s) com problema</b></summary><ul>${d.warnings.map((w) => `<li><b>Linha ${w.row}</b> — ${esc(w.message)}</li>`).join("")}</ul></details>` : ""}
    ${state.loaded && state.eps.size ? `
    <label class="radio"><input type="radio" name="imode" value="merge" ${d.mode === "merge" ? "checked" : ""} ${state.importing ? "disabled" : ""}><span>Mesclar com o que já está aqui<small>${d.episodes.length - existing} novos; ${existing} com o mesmo número serão atualizados pela planilha. Os outros ${onlyHere} ficam como estão.</small></span></label>
    <label class="radio"><input type="radio" name="imode" value="replace" ${d.mode === "replace" ? "checked" : ""} ${state.importing ? "disabled" : ""}><span>Substituir tudo pela planilha<small>${onlyHere ? `Apaga os ${onlyHere} episódios que não estão no arquivo.` : "Nenhum episódio será apagado."}</small></span></label>` : ""}
    ${state.importing ? `<div class="progress"><i style="width:${d.total ? (d.done / d.total) * 100 : 0}%"></i></div><div class="hint">Gravando ${d.done} de ${d.total}…</div>` : `
    <div class="toolbar"><button class="btn primary" type="button" data-act="import">Importar ${d.episodes.length} episódios</button><button class="btn ghost" type="button" data-act="import-cancel">Cancelar</button></div>`}
  </div>`;
}
async function runImport() {
  const d = state.importData; if (!d || state.importing) return;
  const maxSeq = allEpisodes().reduce((m, e) => Math.max(m, e.seq || 0), -1);
  const replace = d.mode === "replace" || !state.eps.size;
  const list = d.episodes.map((ep, i) => {
    const cur = state.eps.get(ep.id);
    return { id: ep.id, ...sanitizeEp({ ...ep, seq: replace ? ep.seq : (cur ? cur.seq : maxSeq + 1 + i) }) };
  });
  state.importing = true; d.total = 1; d.done = 0; renderImportPreview();
  try {
    await api("/api/episodes", { method: "POST", body: JSON.stringify({ episodes: list, replace: d.mode === "replace" }) });
    await loadEpisodes();
    d.finished = true; d.written = list.length; d.removed = 0; d.unchanged = 0;
    toast("Planilha importada.");
    setTimeout(() => autoGroupsFor(list.map((e) => e.guest)), 2500);
  } catch (e) {
    d.error = errMsg(e);
  }
  state.importing = false; render();
}
async function loadSeed(btn) {
  if (btn) { btn.disabled = true; btn.textContent = "Carregando…"; }
  try {
    const r = await fetch("/data/seed.json"); if (!r.ok) throw new Error("seed");
    const list = await r.json();
    await api("/api/episodes", { method: "POST", body: JSON.stringify({ episodes: list, replace: false }) });
    await loadEpisodes();
    toast(`${list.length} episódios carregados.`);
  } catch (e) {
    toast(errMsg(e)); if (btn) { btn.disabled = false; btn.textContent = "Carregar os episódios já contados"; }
  }
}
