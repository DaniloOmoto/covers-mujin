// The Debut game's idols as the editors adjusted them (the hidden "omoto" tab): attributes and photo per idol.
// Kept in the settings hash ("debutidols"): { [key]: { s?: { voc, dan, rap, vis, stg }, p?: "https://…" } }, where
// key is "<idol>|<group>" normalized (lower case, no accents). Pure functions, tested in tests/debut.test.mjs.
export const DEBUT_STATS = ["voc", "dan", "rap", "vis", "stg"];
export const DEBUT_MAX = 3000;
const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
export const debutKey = (name, group) => norm(name) + "|" + norm(group);
const KEY = /^[^|]{1,80}\|[^|]{1,80}$/;
const okPhoto = (u) => typeof u === "string" && u.length <= 600 && /^https:\/\/[^\s"'<>]+$/i.test(u);

// one idol's adjustment -> clean, or null when nothing is left (back to the game's own numbers)
export function cleanDebutIdol(v) {
  if (!v || typeof v !== "object") return null;
  const out = {};
  if (v.s && typeof v.s === "object") {
    const s = {};
    for (const k of DEBUT_STATS) { const n = Math.round(Number(v.s[k])); if (!Number.isFinite(n)) return cleanDebutIdol({ p: v.p }); s[k] = Math.max(1, Math.min(99, n)); }
    out.s = s;
  }
  if (okPhoto(v.p)) out.p = v.p;
  return Object.keys(out).length ? out : null;
}
export function cleanDebutIdols(all) {
  const out = {};
  if (!all || typeof all !== "object") return out;
  for (const [k, v] of Object.entries(all).slice(0, DEBUT_MAX)) { const c = cleanDebutIdol(v); if (KEY.test(k) && c) out[k] = c; }
  return out;
}
// an editor's change: { key, s?, p? } sets that idol; { key, reset: true } (or nothing left) removes the adjustment
export function applyDebutIdol(cur, change) {
  const next = { ...cleanDebutIdols(cur) };
  const key = String((change && change.key) || "");
  if (!KEY.test(key)) return { error: "Idol inválido." };
  const c = change.reset ? null : cleanDebutIdol(change);
  if (c) next[key] = c; else delete next[key];
  if (Object.keys(next).length > DEBUT_MAX) return { error: "Ajustes demais." };
  return { idols: next };
}
