// "Vídeos novos nos canais": a banner in the Agenda with the latest videos of the channels' YouTube, to promote them.
// Pure functions (tested in tests/ytpromo.test.mjs); the fetching is in api/youtube.js?latest=1, the settings in
// /api/settings ({ ytPromo }).
// Settings: { on, title, channels: [{ handle: "@Tohr", label }], per: 1..4 videos per channel, shorts: false (hide
// Shorts), pinned: [video ids] shown first, max: 3..20 cards, cols: 2..6 side by side on a computer, auto + secs }
const str = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
export const YT_ID = /^[\w-]{11}$/;
// a handle from "@Tohr", "Tohr" or "https://www.youtube.com/@Tohr/videos"
export function ytHandle(v) {
  const m = String(v || "").trim().match(/(?:youtube\.com\/)?@([\w.\-·]{3,40})/i) || String(v || "").trim().match(/^([\w.\-·]{3,40})$/);
  return m ? "@" + m[1] : "";
}
// a video id from a link (watch, youtu.be, shorts, live) or the id itself
export function ytVideoId(v) {
  const s = String(v || "").trim();
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : "";
}
export function cleanPromo(p) {
  p = p && typeof p === "object" ? p : {};
  const seen = new Set(), channels = [];
  for (const c of Array.isArray(p.channels) ? p.channels : []) {
    const handle = ytHandle(c && (c.handle || c.url || c)); if (!handle || seen.has(handle.toLowerCase())) continue;
    seen.add(handle.toLowerCase()); channels.push({ handle, label: str(c && c.label, 60) || handle });
    if (channels.length >= 8) break;
  }
  const pinned = [...new Set((Array.isArray(p.pinned) ? p.pinned : []).map(ytVideoId).filter(Boolean))].slice(0, 6);
  const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  // cols: cards side by side on a computer; auto: the strip turns by itself every secs seconds
  return { on: !!p.on, title: str(p.title, 60) || "Vídeos novos nos canais", channels, per: num(p.per, 1, 4, 2), max: num(p.max, 3, 20, 6), shorts: !!p.shorts, pinned,
    cols: num(p.cols, 2, 6, 4), auto: !!p.auto, secs: num(p.secs, 4, 30, 6) };
}
// "PT1H2M3S" -> seconds
export function isoDur(s) {
  const m = String(s || "").match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? ((+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0)) : 0;
}
// YouTube Shorts are up to 3 minutes; vertical videos can't be told apart from the API, so: up to 60 s is a Short
export const isShort = (secs) => secs > 0 && secs <= 60;
// the cards: pinned first (in the order given), then the newest of each channel (per channel), newest first, up to max
export function pickVideos(promo, byChannel, pinnedVideos) {
  const out = [], used = new Set();
  for (const id of promo.pinned) { const v = (pinnedVideos || []).find((x) => x.id === id); if (v && !used.has(v.id)) { out.push({ ...v, pinned: true }); used.add(v.id); } }
  const rest = [];
  for (const c of promo.channels) {
    const list = ((byChannel || {})[c.handle] || []).filter((v) => !used.has(v.id) && v.status !== "upcoming" && (promo.shorts || !v.short));
    for (const v of list.slice(0, promo.per)) { rest.push({ ...v, channelLabel: c.label }); used.add(v.id); }
  }
  rest.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return out.concat(rest).slice(0, promo.max);
}
