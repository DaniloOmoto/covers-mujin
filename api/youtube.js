// GET /api/youtube?num=238            (password required)
//   songs[].songIntl: the international title from iTunes (US store) when the chapter has it in Korean (이런 엔딩 -> Ending Scene)
// GET /api/youtube?num=238&v=VIDEOID  (a specific video, when the search picks the wrong one)
//   -> { videoId, url, title, videoDate, guest, guestKo, songs: [{ time, song, cover, artist, artistKo, feats: [{ name, ko }] }] }
//
// Finds the Lee Mujin Service video of an episode (YouTube Data API v3, key in YOUTUBE_API_KEY), reads the chapters
// in its description and turns the Korean artist names into the romanized names Deezer uses (아이유 -> IU).
// The episode form uses this to fill itself in; the editor still checks it before saving.
// A search costs 100 of the 10,000 daily quota units, so results are kept in Redis for a week.
import { redis, send, checkAuth } from "./_lib.js";
import { SETTINGS_KEY } from "./_lib.js";
import { cleanPromo, isoDur, isShort, pickVideos } from "./_ytpromo.js";
import { parseChapters, parseTitle, latinName, hasHangul, pickIntl } from "./_youtube.js";

const YT = "https://www.googleapis.com/youtube/v3/";
const unescape = (s) => String(s || "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function getJson(url, ms = 6000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.message) || "HTTP " + r.status); e.status = r.status; throw e; }
  return j;
}
async function findVideo(num, key) {
  const q = new URLSearchParams({ part: "snippet", type: "video", maxResults: "8", q: `리무진서비스 EP.${num}`, key });
  if (process.env.YOUTUBE_CHANNEL_ID) q.set("channelId", process.env.YOUTUBE_CHANNEL_ID);
  const j = await getJson(YT + "search?" + q);
  const hit = (j.items || []).find((it) => { const t = parseTitle(unescape(it.snippet && it.snippet.title)); return t.isMujin && t.num === num; });
  return hit ? hit.id.videoId : null;
}
// Korean name -> romanized name (Deezer), null when Deezer has none
async function romanize(name, cache) {
  if (!name || !hasHangul(name)) return name || null;
  if (cache.has(name)) return cache.get(name);
  let out = null;
  try { const j = await getJson("https://api.deezer.com/search/artist?" + new URLSearchParams({ q: name, limit: "6" }), 3500); out = latinName(j.data); } catch (e) {}
  cache.set(name, out);
  return out;
}

// "<artist> <title>" in Korean -> the title the US iTunes store uses for it (null when it can't be found)
async function intlTitle(title, artists) {
  if (!hasHangul(title)) return null;
  const who = artists.find((a) => a && hasHangul(a)) || artists.find(Boolean) || "";
  try {
    const j = await getJson("https://itunes.apple.com/search?" + new URLSearchParams({ term: `${who} ${title}`.trim(), entity: "song", limit: "10", country: "US" }), 4000);
    const hit = pickIntl(j.results, artists);
    if (hit || !hasHangul(who)) return hit;
    // the artist may go by another name on iTunes ("swja" on YouTube, "sunwoojunga" on iTunes): ask iTunes
    // which artist the Korean name is (its first answer) and try the same results again
    const a = await getJson("https://itunes.apple.com/search?" + new URLSearchParams({ term: who, entity: "musicArtist", limit: "1", country: "US" }), 4000);
    const apple = a.results && a.results[0] && a.results[0].artistName;
    return apple ? pickIntl(j.results, [...artists, apple]) : null;
  } catch (e) { return null; } // iTunes limits ~20 searches a minute: then the Korean title stays
}

// ---------- GET /api/youtube?latest=1 (public): the latest videos of the channels in the Agenda's banner
// Costs a few quota units (channels once a month per channel, then 1 unit per channel + 1), kept 20 minutes.
const thumb = (sn, id) => { const t = (sn && sn.thumbnails) || {}; return (t.maxres || t.standard || t.high || t.medium || t.default || {}).url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; };
const asVideo = (it) => {
  const sn = it.snippet || {}, secs = isoDur(it.contentDetails && it.contentDetails.duration);
  return { id: it.id, title: unescape(sn.title), at: sn.publishedAt || "", channel: sn.channelTitle || "", channelId: sn.channelId || "", img: thumb(sn, it.id), secs, short: isShort(secs),
    status: sn.liveBroadcastContent === "live" ? "live" : sn.liveBroadcastContent === "upcoming" ? "upcoming" : "" };
};
async function videosById(ids, key) {
  if (!ids.length) return [];
  const j = await getJson(YT + "videos?" + new URLSearchParams({ part: "snippet,contentDetails", id: ids.join(","), key }));
  return (j.items || []).map(asVideo);
}
async function latest(req, res) {
  const db = redis();
  let raw = null; try { raw = await db.hget(SETTINGS_KEY, "ytpromo"); } catch (e) {}
  const promo = cleanPromo(typeof raw === "string" ? JSON.parse(raw) : raw);
  if (!promo.on || (!promo.channels.length && !promo.pinned.length)) return send(res, 200, { promo, videos: [] }, { "Cache-Control": "no-store" });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return send(res, 200, { promo, videos: [], needsKey: true }, { "Cache-Control": "no-store" });
  const ck = "mujin:ytlatest:" + JSON.stringify([promo.channels.map((c) => c.handle), promo.per, promo.max, promo.shorts, promo.pinned]);
  try { const hit = await db.get(ck); if (hit) return send(res, 200, { promo, ...(typeof hit === "string" ? JSON.parse(hit) : hit) }, { "Cache-Control": "public, max-age=120" }); } catch (e) {}
  const byChannel = {}, channels = {}, errors = [];
  await Promise.all(promo.channels.map(async (c) => {
    try {
      // the channel (its uploads list and picture): looked up by the handle once a month
      const chKey = "mujin:ytch:" + c.handle.toLowerCase();
      let ch = null; try { const h = await db.get(chKey); ch = h ? (typeof h === "string" ? JSON.parse(h) : h) : null; } catch (e) {}
      if (!ch) {
        const j = await getJson(YT + "channels?" + new URLSearchParams({ part: "contentDetails,snippet", forHandle: c.handle, key }));
        const it = j.items && j.items[0];
        if (!it) { errors.push(`Não achei o canal ${c.handle}.`); return; }
        ch = { id: it.id, uploads: it.contentDetails.relatedPlaylists.uploads, title: it.snippet.title, img: ((it.snippet.thumbnails || {}).default || {}).url || "" };
        try { await db.set(chKey, JSON.stringify(ch), { ex: 30 * 86400 }); } catch (e) {}
      }
      channels[c.handle] = ch;
      // its newest uploads (a few more than needed: Shorts and premieres may be skipped)
      const j = await getJson(YT + "playlistItems?" + new URLSearchParams({ part: "contentDetails", playlistId: ch.uploads, maxResults: String(Math.min(15, promo.per * 4 + 2)), key }));
      const ids = (j.items || []).map((x) => x.contentDetails && x.contentDetails.videoId).filter(Boolean);
      byChannel[c.handle] = (await videosById(ids, key)).sort((a, b) => b.at.localeCompare(a.at)).map((v) => ({ ...v, channelImg: ch.img }));
    } catch (e) { errors.push(`${c.handle}: ${e.message}`); }
  }));
  let pinnedVideos = [];
  try { pinnedVideos = await videosById(promo.pinned, key); } catch (e) { errors.push("Destaques: " + e.message); }
  const out = { videos: pickVideos(promo, byChannel, pinnedVideos), ...(errors.length ? { errors } : {}), at: new Date().toISOString() };
  try { await db.set(ck, JSON.stringify(out), { ex: errors.length ? 120 : 20 * 60 }); } catch (e) {}
  return send(res, 200, { promo, ...out }, { "Cache-Control": "public, max-age=120" });
}

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "Método não permitido." });
  if (new URL(req.url, "http://x").searchParams.get("latest")) {
    try { return await latest(req, res); }
    catch (e) { return send(res, 200, { videos: [], errors: [e.message] }, { "Cache-Control": "no-store" }); }
  }
  if (!checkAuth(req, res)) return;
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return send(res, 503, { error: "Falta a chave do YouTube: crie a variável YOUTUBE_API_KEY na Vercel (veja o README)." });
  const u = new URL(req.url, "http://x");
  const num = Number(u.searchParams.get("num"));
  const given = String(u.searchParams.get("v") || "").match(/(?:v=|youtu\.be\/|^)([\w-]{11})(?:\b|$)/);
  if (!given && (!Number.isInteger(num) || num < 1 || num > 9999)) return send(res, 400, { error: "Informe o número do episódio." });

  // v2: results saved before the international titles and the iTunes artist names are not reused
  const db = redis(), ck = "mujin:yt:v2:" + (given ? "v:" + given[1] : num);
  try { const hit = await db.get(ck); if (hit) return send(res, 200, typeof hit === "string" ? JSON.parse(hit) : hit); } catch (e) {}

  try {
    const videoId = given ? given[1] : await findVideo(num, key);
    if (!videoId) return send(res, 404, { error: `Não achei o vídeo do EP.${num} no YouTube.` });
    const j = await getJson(YT + "videos?" + new URLSearchParams({ part: "snippet", id: videoId, key }));
    const sn = j.items && j.items[0] && j.items[0].snippet;
    if (!sn) return send(res, 404, { error: "Esse vídeo não existe ou não é público." });
    const t = parseTitle(sn.title), chapters = parseChapters(sn.description);
    const names = new Map();
    const songs = [];
    for (const c of chapters) {
      const feats = [];
      for (const f of c.feats) feats.push({ name: await romanize(f, names), ko: hasHangul(f) ? f : null });
      songs.push({ time: c.time, song: c.song, cover: c.cover, artist: c.artist ? await romanize(c.artist, names) : null, artistKo: c.artist && hasHangul(c.artist) ? c.artist : null, feats });
    }
    // international titles, all at once (the guest's own songs are looked up under the guest's names)
    const intl = await Promise.all(chapters.map((c, i) => intlTitle(c.song, c.cover ? [songs[i].artist, c.artist] : [t.guest, t.guestKo])));
    intl.forEach((x, i) => { if (x) { songs[i].songIntl = x.title; songs[i].intlArtist = x.artist; } });
    // the day it came out in Korea (the show's own date)
    const videoDate = sn.publishedAt ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(sn.publishedAt)) : "";
    const out = { videoId, url: "https://www.youtube.com/watch?v=" + videoId, title: sn.title, num: t.num, videoDate, guest: t.guest, guestKo: t.guestKo, songs };
    // keep it a week (a day when no chapters were found: the description may still be edited)
    try { await db.set(ck, JSON.stringify(out), { ex: (songs.length ? 7 : 1) * 86400 }); } catch (e) {}
    return send(res, 200, out);
  } catch (e) {
    const quota = /quota/i.test(e.message);
    return send(res, quota ? 429 : 502, { error: quota ? "A cota diária da API do YouTube acabou. Tente de novo amanhã." : "O YouTube não respondeu agora (" + e.message + ")." });
  }
}
