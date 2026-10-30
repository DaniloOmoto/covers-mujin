// ---- Spreadsheet parsing (shared by page and test) ----
function normText(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
function cleanCell(v) {
  if (v == null) return "";
  return String(v).replace(/\s+/g, " ").trim();
}
// "x"/"sim"/"yes"/"1"/"internacional" contam como verdadeiro;
// "Não"/"no"/"0"/"-"/vazio contam como falso. Celula não reconhecida = verdadeiro,
// para não perder dados de uma planilha antiga.
function cellTruthy(v) {
  const s = normText(cleanCell(v));
  if (!s) return false;
  return !["nao", "no", "n", "false", "falso", "0", "f", "-", "n/a", "na", "nenhum", "nenhuma", "✗"].includes(s);
}
function pad2(n) { return String(n).padStart(2, "0"); }
function toISODate(v) {
  if (v == null || v === "") return "";
  if (typeof v === "number" && isFinite(v)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86400000));
    return d.toISOString().slice(0, 10);
  }
  if (v instanceof Date && !isNaN(v)) {
    return v.getFullYear() + "-" + pad2(v.getMonth() + 1) + "-" + pad2(v.getDate());
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    return y + "-" + pad2(+m[2]) + "-" + pad2(+m[1]);
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + "-" + pad2(+m[2]) + "-" + pad2(+m[3]);
  return "";
}
function parseEpisodeLabel(raw) {
  const s = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
  const m = s.match(/^ep(?:is[oó]dio)?\.?\s*#?\s*(\d+)\s*[-–:·]?\s*(.*)$/i);
  if (m) return { num: +m[1], guest: m[2].trim() };
  const m2 = s.match(/^(\d+)\s*[-–:·]?\s*(.*)$/);
  if (m2) return { num: +m2[1], guest: m2[2].trim() };
  return { num: null, guest: s };
}
function slugId(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}
function episodeDocId(num, guest) {
  return num != null ? "ep-" + num : "x-" + slugId(normText(guest) || String(Math.random()));
}

// Turns a SheetJS workbook into episodes [{id,num,guest,liveDate,videoDate,covers:[{artist,song,intl}],seq}]
function parseWorkbook(XLSX, wb) {
  const want = (row) => {
    const t = row.map(normText);
    return t.some((c) => c.includes("artista")) && t.some((c) => c.includes("musica"));
  };
  let best = null;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
    const hi = aoa.slice(0, 15).findIndex((r) => want(r || []));
    if (hi >= 0) { best = { name, ws, aoa, hi }; break; }
  }
  if (!best) {
    const name = wb.SheetNames[0];
    const ws = wb.Sheets[name];
    best = { name, ws, aoa: XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }), hi: -1 };
  }
  const { ws, aoa, hi } = best;
  // Text as shown in the sheet (so a song called "11:11" isn't read as a time number)
  const txt = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: null, blankrows: true });
  // Expand merged cells: copy the top-left value into the whole range
  for (const grid of [aoa, txt]) {
    for (const m of ws["!merges"] || []) {
      const v = grid[m.s.r] ? grid[m.s.r][m.s.c] : null;
      for (let r = m.s.r; r <= m.e.r; r++) {
        grid[r] = grid[r] || [];
        for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) grid[r][c] = v;
      }
    }
  }
  const col = { live: 0, video: 1, ep: 2, artist: 3, song: 4, intl: 5, feat: -1 };
  if (hi >= 0) {
    const h = aoa[hi].map(normText);
    const find = (re) => h.findIndex((c) => re.test(c));
    const pick = { live: find(/live/), video: find(/video/), ep: find(/epis/), artist: find(/artista/), song: find(/musica/), intl: find(/internac/), feat: find(/feat/) };
    for (const k in pick) if (pick[k] >= 0) col[k] = pick[k];
  }
  const episodes = new Map();
  const warnings = [];
  const missingSongWarned = new Set();
  let last = { live: null, video: null, ep: null, song: "", epKey: null };
  let seq = 0, skipped = 0;
  for (let r = hi + 1; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const trow = txt[r] || [];
    const rowNum = r + 1;
    const artist = cleanCell(trow[col.artist]);
    const epRaw = trow[col.ep];
    const hasEp = cleanCell(epRaw) !== "";
    if (hasEp && (!last.ep || cleanCell(epRaw) !== cleanCell(last.ep))) {
      last.ep = epRaw; last.song = "";
      last.live = row[col.live] != null && row[col.live] !== "" ? row[col.live] : null;
      last.video = row[col.video] != null && row[col.video] !== "" ? row[col.video] : null;
    } else {
      if (row[col.live] != null && row[col.live] !== "") last.live = row[col.live];
      if (row[col.video] != null && row[col.video] !== "") last.video = row[col.video];
    }
    if (!artist) {
      if (cleanCell(trow[col.song])) {
        skipped++;
        warnings.push({ row: rowNum, code: "missing_artist", message: "Linha sem artista original." });
      }
      continue;
    }
    if (!last.ep) {
      skipped++;
      warnings.push({ row: rowNum, code: "missing_episode", message: "Linha antes do primeiro episódio." });
      continue;
    }
    let song = cleanCell(trow[col.song]);
    if (!song) song = last.song;
    last.song = song;
    const { num, guest } = parseEpisodeLabel(last.ep);
    const key = num != null ? "n" + num : "g" + normText(guest);
    let ep = episodes.get(key);
    if (!ep) {
      const liveISO = toISODate(last.live), videoISO = toISODate(last.video);
      if (last.live != null && last.live !== "" && !liveISO) warnings.push({ row: rowNum, code: "invalid_date", message: "Data de live inválida: \"" + cleanCell(last.live) + "\"." });
      if (last.video != null && last.video !== "" && !videoISO) warnings.push({ row: rowNum, code: "invalid_date", message: "Data de vídeo inválida: \"" + cleanCell(last.video) + "\"." });
      ep = { id: episodeDocId(num, guest), num, guest, liveDate: liveISO, videoDate: videoISO, covers: [], seq: seq++ };
      episodes.set(key, ep);
    }
    if (!song && !missingSongWarned.has(key)) {
      warnings.push({ row: rowNum, code: "missing_song", message: "Linha sem música (nem a anterior tem)." });
      missingSongWarned.add(key);
    }
    const intl = cellTruthy(trow[col.intl]);
    const prev = ep.covers[ep.covers.length - 1];
    const sameSong = !!(prev && song && normText(song) === normText(prev.song));
    const featCell = col.feat >= 0 && cellTruthy(trow[col.feat]);
    if (featCell && !prev) warnings.push({ row: rowNum, code: "feat_without_prev", message: "Feat sem música anterior — tratado como música normal." });
    const feat = col.feat >= 0 ? (featCell && !!prev) : sameSong;
    ep.covers.push({ artist, song: feat && prev ? prev.song : song, intl, feat });
  }
  return { sheet: best.name, episodes: [...episodes.values()], skipped, warnings };
}
