// ---------------------------------------------------------------- episode form: "Puxar do YouTube"
// Fills the form from the episode's video on YouTube (/api/youtube): the songs listed in its chapters, except the
// first one (the opening), with the original artists turned into the names the site already uses. A chapter without
// "원곡" is a song of the guest, so its artist is the guest. Rows the site doesn't know yet are marked to be checked.
// The chapters may miss short songs sung outside the main performances, so the form is filled, never saved.
const ytSquash = (s) => normText(s).replace(/[^\p{L}\p{N}]+/gu, "");
function ytDistance(a, b) { // letters to change to turn a into b (small strings only)
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// a name from YouTube/Deezer -> the artist already on the site (same name, or one or two letters apart)
function ytArtist(name, artists) {
  if (!name) return null;
  const k = artistKey(name), sq = ytSquash(name);
  let hit = artists.find((a) => a.key === k) || artists.find((a) => ytSquash(a.name) === sq);
  if (!hit && sq.length >= 6) hit = artists.find((a) => { const o = ytSquash(a.name); return o.length >= 6 && ytDistance(o, sq) <= 2; });
  return hit || null;
}
// a title from YouTube -> a song of that artist already on the site ("미워 (Ego)" finds "Ego")
function ytSong(title, artistName, songs) {
  const mine = songs.filter((s) => artistKey(s.artist) === artistKey(artistName));
  const tries = [title, ...[...title.matchAll(/\(([^()]+)\)/g)].map((m) => m[1]), title.replace(/\s*\([^()]*\)\s*/g, " ").trim()];
  for (const t of tries) { const k = songKey(t); const s = k && mine.find((x) => songKey(x.title) === k); if (s) return s; }
  // one title inside the other, for titles long enough not to match by chance ("That's How I Am" / "How I Am")
  for (const t of tries) {
    const k = songKey(t); if (!k) continue;
    const s = mine.find((x) => { const o = songKey(x.title); const short = o.length < k.length ? o : k; return short.length >= 6 && (k.includes(o) || o.includes(k)); });
    if (s) return s;
  }
  return null;
}
// "BTOB LEE CHANGSUB" -> "BTOB Lee Changsub": a registered group keeps its spelling, and so does any word already
// written in the guests of other episodes ("IVE" from "IVE Rei"); the rest goes to title case when it is all caps
function ytGuest(g) {
  if (!g) return "";
  const groups = [...state.groups.values()].map((x) => x.name).sort((a, b) => b.length - a.length);
  const lead = groups.find((n) => normText(g).startsWith(normText(n) + " ") || normText(g) === normText(n));
  let rest = lead ? g.slice(lead.length).trim() : g;
  if (rest && rest === rest.toUpperCase()) {
    const known = new Map();
    for (const e of allEpisodes()) for (const w of String(e.guest || "").split(/[\s&,]+/)) if (w) known.set(w.toLowerCase(), w);
    rest = rest.split(/\s+/).map((w) => known.get(w.toLowerCase()) || w.toLowerCase().replace(/(^|-)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())).join(" ");
  }
  return (lead ? lead + (rest ? " " + rest : "") : rest).trim();
}
async function ytFill(btn) {
  readForm();
  const ed = state.editing, msg = $("#f-yt-msg");
  const num = Number(ed.num);
  if (!Number.isInteger(num) || num < 1) { msg.textContent = "Informe o nº do episódio primeiro."; $("#f-num").focus(); return; }
  btn.disabled = true; msg.textContent = "Procurando o vídeo…";
  let d;
  try { d = await api("/api/youtube?num=" + num); }
  catch (e) { msg.textContent = e.status && e.status !== 401 && e.message ? e.message : errMsg(e); btn.disabled = false; return; }
  btn.disabled = false;
  const artists = aggregateArtists(), songs = aggregateSongs();
  const rows = [];
  // the first song of the video (the opening) doesn't count; every other one does, the guest's own songs included
  const guestName = ed.guest.trim() || ytGuest(d.guest);
  for (const s of d.songs.slice(1)) {
    const own = !s.cover; // no "원곡": a song of the guest, so the artist is the guest
    // the guest's own song: the name iTunes uses for the artist helps ("swja" on YouTube, "sunwoojunga" on iTunes)
    const a = ytArtist(own ? guestName : s.artist, artists) || (own && s.intlArtist ? ytArtist(s.intlArtist, artists) : null);
    const artist = a ? a.name : own ? s.intlArtist || guestName : s.artist || s.artistKo || "";
    // the song already on the site, by its Korean or its international title (이런 엔딩 / Ending Scene)
    const known = a ? ytSong(s.song, artist, songs) || (s.songIntl ? ytSong(s.songIntl, artist, songs) : null) : null;
    const title = known ? known.title : s.songIntl || s.song;
    const notes = [];
    if (!a) notes.push(own ? "música do próprio convidado: confira o nome do artista" : "artista novo no site" + (s.artistKo ? ` (${s.artistKo})` : ""));
    else if (!known) notes.push("música nova deste artista");
    if (!known && s.songIntl) notes.push(`título internacional sugerido pelo iTunes (no vídeo: ${s.song})`);
    rows.push({ artist, song: title, intl: a ? !!a.intl : false, feat: false, note: notes.join("; ") });
    for (const f of s.feats) {
      const fa = ytArtist(f.name, artists);
      rows.push({ artist: fa ? fa.name : f.name || f.ko || "", intl: fa ? !!fa.intl : false, feat: true, note: fa ? "" : "artista novo no site" + (f.ko ? ` (${f.ko})` : "") });
    }
  }
  if (!rows.length) { msg.innerHTML = `Achei o vídeo, mas a descrição não tem capítulos além da música de abertura. <a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">Abrir no YouTube</a>`; return; }
  const filled = ed.covers.some((c) => (c.artist || "").trim() || (c.song || "").trim());
  if (filled && !confirm("Substituir as músicas já preenchidas pelas do YouTube?")) { msg.textContent = ""; return; }
  ed.covers = rows.map(({ note, ...c }) => c).concat(blankRow());
  if (!ed.guest.trim() && guestName) ed.guest = guestName;
  if (!ed.videoDate && d.videoDate) ed.videoDate = d.videoDate;
  ed.yt = { url: d.url, first: d.songs[0] ? d.songs[0].song : "", notes: rows.map((r) => r.note), covers: rows.filter((r) => !r.feat).length };
  $("#e-form-slot").dataset.open = ""; renderForm();
  ytMarkRows();
}
// after the form is drawn: the summary and the marks on the rows to check
function ytMarkRows() {
  const ed = state.editing, y = ed && ed.yt, msg = $("#f-yt-msg"); if (!y || !msg) return;
  const rows = [...document.querySelectorAll("#cover-rows .cover-row")];
  let n = 0;
  y.notes.forEach((note, i) => { if (note && rows[i]) { rows[i].classList.add("f-check"); rows[i].title = "Confira: " + note; n++; } });
  msg.innerHTML = `Preenchido pelo <a href="${esc(y.url)}" target="_blank" rel="noopener noreferrer">vídeo no YouTube</a>: ${plural(y.covers, "música", "músicas")}`
    + (n ? `, <b>${plural(n, "linha para conferir", "linhas para conferir")}</b> (destacadas)` : "")
    + (y.first ? `. A primeira música do vídeo (abertura) não entra: ${esc(y.first)}` : "")
    + `. Os capítulos podem não trazer músicas curtas cantadas fora das apresentações: confira antes de salvar.`;
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest('[data-act="f-yt"]'); if (b) ytFill(b);
});
