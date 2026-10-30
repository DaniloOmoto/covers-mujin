// ---------- backups (Vercel Blob) ----------
const fmtDateTime = (iso) => { try { return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return iso; } };
async function loadBackups() {
  state.backups = { ...(state.backups || {}), loading: true, error: "" }; renderBackups();
  try {
    const j = await api("/api/backup");
    state.backups = { items: j.backups || [], configured: j.configured };
  } catch (e) {
    state.backups = { items: [], error: e.status === 401 ? "Entre com a senha para ver os backups." : e.message };
  }
  renderBackups();
}
function renderBackups() {
  const el = $("#b-list"); if (!el) return;
  const b = state.backups;
  if (!b || (b.loading && !b.items)) { el.innerHTML = `<p class="hint">Carregando backups…</p>`; return; }
  let html = "";
  if (b.error) html += `<p class="err">${esc(b.error)}</p>`;
  if (b.configured === false) html += `<p class="notice warn">O armazenamento de backups ainda não foi criado. Na Vercel, abra Storage, crie um <b>Blob</b> e ligue ao projeto (veja o README).</p>`;
  if (b.items && !b.items.length && !b.error) html += `<p class="hint">Nenhum backup ainda. O primeiro automático sai amanhã de manhã, ou use “Fazer backup agora”.</p>`;
  if (b.items && b.items.length) {
    html += `<ul class="b-list">${b.items.map((x) => {
      const confirm = b.confirm === x.id;
      return `<li class="b-row${confirm ? " confirm-on" : ""}">
        <span class="b-when num">${esc(fmtDateTime(x.createdAt))}</span>
        <span class="b-kind k-${esc(x.reason)}">${esc(x.reasonLabel)}</span>
        <span class="b-count">${x.count != null ? plural(x.count, "episódio", "episódios") : ""}</span>
        <span class="b-act">${confirm
          ? `<span class="b-ask">Trocar os ${state.eps.size} episódios atuais por este backup?</span><button class="btn sm danger solid" type="button" data-act="b-restore-yes" data-id="${esc(x.id)}" ${b.busy ? "disabled" : ""}>${b.busy ? "Restaurando…" : "Restaurar"}</button><button class="btn sm" type="button" data-act="b-restore-no">Cancelar</button>`
          : `<button class="btn sm" type="button" data-act="b-restore" data-id="${esc(x.id)}">Restaurar</button>`}</span>
      </li>`;
    }).join("")}</ul>`;
  }
  el.innerHTML = html;
}
async function backupNow(btn) {
  btn.disabled = true; btn.textContent = "Fazendo backup…";
  try { const r = await api("/api/backup", { method: "POST", body: JSON.stringify({ action: "run" }) }); toast(`Backup feito com ${plural(r.count, "episódio", "episódios")}.`); await loadBackups(); }
  catch (e) { toast(e.message); }
  btn.disabled = false; btn.textContent = "Fazer backup agora";
}
async function restoreBackup(id) {
  state.backups.busy = true; renderBackups();
  try {
    const r = await api("/api/backup", { method: "POST", body: JSON.stringify({ action: "restore", id }) });
    await loadEpisodes();
    toast(`Backup de ${fmtDateTime(r.from.createdAt)} restaurado: ${plural(r.restored, "episódio", "episódios")}.`);
    state.backups = null; await loadBackups();
  } catch (e) { state.backups.busy = false; state.backups.confirm = null; state.backups.error = e.message; renderBackups(); }
}

// ---------- export ----------
async function exportXlsx() {
  let XLSX;
  try { XLSX = await loadXLSX(); } catch (e) { toast("Não consegui carregar a ferramenta de planilha. Confira a conexão e tente de novo."); return; }
  const msg = $("#x-msg");
  const eps = allEpisodes().sort((a, b) => (a.seq || 0) - (b.seq || 0));
  if (!eps.length) { msg.textContent = "Não há episódios para exportar."; return; }
  const aoa = [["Data da live", "Data do vídeo", "Episódio", "Artistas Original", "Música", "Internacional?", "Feat?"]];
  const merges = [];
  for (const e of eps) {
    const start = aoa.length; const cv = withFeat(e.covers);
    if (!cv.length) continue;
    cv.forEach((c, i) => aoa.push([i ? null : fmtDate(e.liveDate), i ? null : fmtDate(e.videoDate), i ? null : (e.num != null ? "Ep. " + e.num + "\n" : "") + (e.guest || ""), c.artist, c.feat ? null : c.song, c.intl ? "x" : null, c.feat ? "x" : null]));
    const end = aoa.length - 1;
    if (end > start) for (const col of [0, 1, 2]) merges.push({ s: { r: start, c: col }, e: { r: end, c: col } });
    let i = 0;
    while (i < cv.length) { let j = i; while (j + 1 < cv.length && cv[j + 1].feat) j++; if (j > i) merges.push({ s: { r: start + i, c: 4 }, e: { r: start + j, c: 4 } }); i = j + 1; }
  }
  const ws1 = XLSX.utils.aoa_to_sheet(aoa); ws1["!merges"] = merges;
  ws1["!cols"] = [{ wch: 12 }, { wch: 12 }, { wch: 26 }, { wch: 24 }, { wch: 40 }, { wch: 14 }, { wch: 8 }];
  const artists = aggregateArtists().sort((x, y) => (y.main + y.feat) - (x.main + x.feat) || byName(x.name, y.name));
  const aoa2 = [["Artista", "Vezes", "Como principal", "Em feat", "Internacional?", null, "Episódios vistos", eps.length]];
  artists.forEach((a, i) => { const r = [a.name, a.main + a.feat, a.main, a.feat, a.intl ? "x" : null]; if (i === 0) r.push(null, "Artistas diferentes", artists.length); aoa2.push(r); });
  const ws2 = XLSX.utils.aoa_to_sheet(aoa2); ws2["!cols"] = [{ wch: 26 }, { wch: 8 }, { wch: 14 }, { wch: 9 }, { wch: 14 }, { wch: 3 }, { wch: 20 }, { wch: 8 }];
  const songs = aggregateSongs().sort((x, y) => y.count - x.count || byName(x.title, y.title));
  const aoa3 = [["Música", "Artista original", "Feat", "Vezes", "Internacional?"]];
  songs.forEach((s) => aoa3.push([s.title, s.artist, s.feats.join(", ") || null, s.count, s.intl ? "x" : null]));
  const ws3 = XLSX.utils.aoa_to_sheet(aoa3); ws3["!cols"] = [{ wch: 40 }, { wch: 24 }, { wch: 24 }, { wch: 8 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, "Episódios Mujin");
  XLSX.utils.book_append_sheet(wb, ws2, "Tabela Contabilizando");
  XLSX.utils.book_append_sheet(wb, ws3, "Ranking de músicas");
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `covers-mujin-${today}.xlsx`);
  msg.textContent = "Planilha baixada.";
}

try { if (localStorage.getItem("mujin_listmode") === "scroll") state.listMode = "scroll"; } catch (e) {}

// ---------- theme (Auto / Claro / Escuro) ----------
function applyTheme(t) {
  const root = document.documentElement;
  if (t === "light" || t === "dark") root.setAttribute("data-theme", t); else root.removeAttribute("data-theme");
  for (const b of document.querySelectorAll("[data-theme-set]")) b.setAttribute("aria-pressed", String(b.dataset.themeSet === (t || "system")));
}
function setTheme(t) { try { if (t === "system") localStorage.removeItem("mujin_theme"); else localStorage.setItem("mujin_theme", t); } catch (e) {} applyTheme(t); }
(function () { let t = null; try { t = localStorage.getItem("mujin_theme"); } catch (e) {} if (t) applyTheme(t); else for (const b of document.querySelectorAll("[data-theme-set]")) b.setAttribute("aria-pressed", String(b.dataset.themeSet === "system")); })();
