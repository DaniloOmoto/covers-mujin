// Reading a Lee Mujin Service video: its title and the chapters in its description.
// Pure functions (no network), used by /api/youtube and by the tests.
//
// A description looks like:
//   00:00 삐그덕 (Feat. 아이유)                     <- no "원곡": the guest's own song
//   05:09 이런 엔딩 (원곡: 아이유)                  <- a cover: 원곡 = original artist
//   31:24 When You Fall (원곡: 샘킴 (Feat. CHAI))   <- original artist with a feat
// and the title: "[리무진서비스] EP.238 크러쉬 | Crush | 삐그덕, 이런 엔딩, 미워 (Ego), When You Fall"

const TIME = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+?)\s*$/;

// the text inside the parentheses that start at `open` (nested ones included); null if they never close
function inside(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0) return { text: s.slice(open + 1, i), end: i };
  }
  return null;
}
// "샘킴 (Feat. CHAI)" -> { name: "샘킴", feats: ["CHAI"] }; "A, B" stays one name (the site writes it as typed)
function splitFeat(s) {
  const m = s.match(/^(.*?)\s*[([]\s*(?:feat\.?|ft\.?|with)\s+(.+?)\s*[)\]]\s*$/i) || s.match(/^(.*?)\s+(?:feat\.?|ft\.?)\s+(.+)$/i);
  if (!m) return { name: s.trim(), feats: [] };
  return { name: m[1].trim(), feats: m[2].split(/\s*(?:,|&|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean) };
}

export function parseChapters(description) {
  const out = [];
  for (const line of String(description || "").split(/\r?\n/)) {
    const m = line.match(TIME); if (!m) continue;
    let text = m[2], original = null;
    const at = text.search(/\(\s*원곡\s*[:：]/);
    if (at >= 0) {
      const p = inside(text, at);
      if (p) { original = p.text.replace(/^\s*원곡\s*[:：]\s*/, "").trim(); text = (text.slice(0, at) + text.slice(p.end + 1)).trim(); }
    }
    const song = splitFeat(text), orig = original ? splitFeat(original) : null;
    out.push({
      time: m[1], song: song.name,
      cover: !!orig,
      artist: orig ? orig.name : null,          // original artist, as written (usually in Korean)
      feats: orig ? orig.feats : song.feats,    // featured artists of the original (or of the guest's own song)
    });
  }
  return out;
}

// "[리무진서비스] EP.238 크러쉬 | Crush | …" -> { num: 238, guestKo: "크러쉬", guest: "Crush" }
export function parseTitle(title) {
  const t = String(title || "");
  const num = t.match(/EP\.?\s*0*(\d{1,4})\b/i);
  const parts = t.replace(/^\s*\[[^\]]*\]\s*/, "").split("|").map((x) => x.trim());
  const first = (parts[0] || "").replace(/EP\.?\s*\d+\s*/i, "").trim();
  return { num: num ? Number(num[1]) : null, guestKo: first || null, guest: parts.length > 2 ? parts[1] || null : null, isMujin: /리무진\s*서비스|mujin/i.test(t) };
}

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
export const hasHangul = (s) => HANGUL.test(String(s || ""));
// Deezer artist search results -> the first name written in Latin letters (Deezer lists Korean artists
// by their romanized name: 김동률 -> Kim Dong Ryul, 박재범 -> Jay Park)
export function latinName(results) {
  const hit = (results || []).slice(0, 6).find((a) => a && a.name && !hasHangul(a.name));
  return hit ? hit.name : null;
}

// International title of a Korean song, from an iTunes (US store) search for "<artist in Korean> <title in Korean>":
// the first result by the same artist that isn't another version (instrumental, remix, live, piano…), with the
// extras taken off ("(2021 Remaster Version)", "(feat. …)"). artists: names the artist may have (romanized, Korean).
const squash = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const OTHER_VERSION = /instrumental|inst\.|remix|\blive\b|piano|karaoke|\bmr\b|acoustic|ver\.\)|cover|8d|sped up|slowed/i;
export function cleanIntlTitle(t) {
  return String(t || "")
    .replace(/\s*[([](?:feat\.?|ft\.?|with|prod\.?)\s[^)\]]*[)\]]/gi, "")
    .replace(/\s*[([][^)\]]*(?:remaster|version|ver\.|edit|mix)[^)\]]*[)\]]/gi, "")
    .replace(/\s+/g, " ").trim();
}
export function pickIntl(results, artists) {
  const names = (artists || []).map(squash).filter(Boolean);
  const same = (a) => { const s = squash(a); return names.some((n) => s.includes(n) || n.includes(s)); };
  for (const r of results || []) {
    const t = r && r.trackName;
    if (!t || hasHangul(t) || OTHER_VERSION.test(t) || !same(r.artistName)) continue;
    const title = cleanIntlTitle(t);
    if (title) return { title, artist: r.artistName };
  }
  return null;
}
