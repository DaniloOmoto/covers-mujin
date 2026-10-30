// Year in review ("Retrospectiva"): what was watched in the lives of one year (by live date).
// Pure functions, used by /api/og (Edge) and /api/meta (Node).
const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const artistKey = (s) => norm(s).replace(/\s+/g, " ");
const songKey = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, "");

// years with at least one episode watched in a live, newest first
export function liveYears(episodes) {
  return [...new Set(episodes.map((e) => String(e.liveDate || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
}

const top = (map) => [...map.values()].sort((a, b) => b.n - a.n || a.first - b.first)[0] || null;

export function yearStats(year, episodes) {
  const y = String(year || "");
  const eps = /^\d{4}$/.test(y) ? episodes.filter((e) => String(e.liveDate || "").startsWith(y + "-")) : [];
  if (!eps.length) return null;
  // in watching order, so a tie goes to whoever got there first
  eps.sort((a, b) => String(a.liveDate).localeCompare(String(b.liveDate)) || (a.seq || 0) - (b.seq || 0));
  const artists = new Map(), songs = new Map(), guests = new Map();
  let songsSung = 0, i = 0;
  for (const ep of eps) {
    let main = 0;
    for (const c of ep.covers || []) {
      i++;
      const ak = artistKey(c.artist);
      if (ak) { const a = artists.get(ak) || { name: c.artist, n: 0, first: i }; a.n++; artists.set(ak, a); }
      if (c.feat) continue;
      main++;
      const sk = songKey(c.song);
      if (sk && ak) { const k = sk + "|" + ak; const s = songs.get(k) || { key: ak + "|" + sk, title: c.song, artist: c.artist, n: 0, first: i }; s.n++; songs.set(k, s); }
    }
    songsSung += main;
    const gk = norm(ep.guest);
    if (gk) { const g = guests.get(gk) || { name: ep.guest, n: 0, eps: 0, first: i }; g.n += main; g.eps++; guests.set(gk, g); }
  }
  const song = top(songs);
  return {
    year: y,
    episodes: eps.length,
    songs: songsSung,
    artists: artists.size,
    lives: new Set(eps.map((e) => e.liveDate)).size,
    topArtist: top(artists),
    topGuest: top(guests),
    // "most repeated" only means something when a song was sung more than once
    topSong: song && song.n > 1 ? song : null,
    top3: [...artists.values()].sort((a, b) => b.n - a.n || a.first - b.first).slice(0, 3),
  };
}
