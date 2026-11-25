// The Debut game's idols as the editors adjusted them (the hidden "omoto" tab): attributes and photo per idol.
// Kept in the settings hash ("debutidols"): { [key]: { s?: { voc, dan, rap, vis, stg }, p?: "https://…" } }, where
// key is "<idol>|<group>" normalized (lower case, no accents). An idol added by hand (not in the Grupos tab) also has
// add: true, n (name), g (group) and k (girl | boy | coed, or "" for "by the group's name").
// Pure functions, tested in tests/debut.test.mjs.
import { createHmac, randomBytes } from "node:crypto";

// Multiplayer (the Debut game with friends) goes through Ably's realtime channels. The browser never sees the key:
// it gets a token request signed here, good for one hour, for its own player id and only the "debut:*" channels.
// ABLY_API_KEY is "<keyName>:<secret>" (Ably dashboard > the app > API Keys).
export const ABLY_CAPABILITY = JSON.stringify({ "debut:*": ["publish", "subscribe", "presence"] });
export function ablyTokenRequest(key, clientId, now = Date.now(), nonce = randomBytes(16).toString("hex")) {
  const i = String(key || "").indexOf(":"); if (i < 1) return null;
  const keyName = key.slice(0, i), secret = key.slice(i + 1);
  const tr = { keyName, ttl: 3600000, capability: ABLY_CAPABILITY, clientId, timestamp: now, nonce };
  const text = [tr.keyName, tr.ttl, tr.capability, tr.clientId, tr.timestamp, tr.nonce, ""].join("\n");
  return { ...tr, mac: createHmac("sha256", secret).update(text).digest("base64") };
}
// the key as pasted in the Vercel settings, without spaces, line breaks or quotes around it
export const cleanAblyKey = (k) => String(k || "").trim().replace(/^["']|["']$/g, "").trim();
// asks Ably itself whether the key works: a token for a test player (what the browsers do, but from the server)
export async function ablyCheck(key, fetchFn = fetch) {
  const tr = ablyTokenRequest(key, "check0000"); if (!tr) return { ok: false, error: "A chave do Ably está num formato inválido (o certo é parecido com xxxx.yyyy:zzzz)." };
  try {
    const r = await fetchFn(`https://rest.ably.io/keys/${encodeURIComponent(tr.keyName)}/requestToken`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tr) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.token) return { ok: true };
    const e = j.error || {}; return { ok: false, code: e.code, error: `O Ably recusou a chave: ${e.message || r.status}` };
  } catch (e) { return { ok: false, error: "Não foi possível falar com o Ably agora." }; }
}
export const okPid = (s) => /^[a-z0-9]{6,32}$/.test(String(s || ""));

export const DEBUT_STATS = ["voc", "dan", "rap", "vis", "stg"];
export const DEBUT_MAX = 3000;
const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
export const DEBUT_KINDS = ["girl", "boy", "coed"];
const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
export const debutKey = (name, group) => norm(name) + "|" + norm(group);
const KEY = /^[^|]{1,80}\|[^|]{1,80}$/;
export const IDOL_PH = /^debut\/[A-Za-z0-9._-]{1,140}$/; // an uploaded photo's Blob pathname
const okPhoto = (u) => typeof u === "string" && u.length <= 600 && (/^https:\/\/[^\s"'<>]+$/i.test(u) || (u.startsWith("/api/artwork?ph=") && IDOL_PH.test(u.slice(16))));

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
  if (v.x === true) out.x = true; // switched off: not in the game, kept as it is (the editors switch it back on)
  if (v.add) { // added by hand: kept even with nothing adjusted
    const n = str(v.n, 60), g = str(v.g, 60);
    if (!n || !g || n.includes("|") || g.includes("|")) return null;
    return { add: true, n, g, k: DEBUT_KINDS.includes(v.k) ? v.k : "", ...out };
  }
  return Object.keys(out).length ? out : null;
}
// whole groups switched off in the game (their idols stay in the list, with their numbers and photos)
export function cleanDebutOff(v) {
  const out = [];
  for (const g of Array.isArray(v) ? v : []) { const n = norm(g).slice(0, 60); if (n && !n.includes("|") && !out.includes(n)) out.push(n); if (out.length >= 300) break; }
  return out.sort();
}
export function cleanDebutIdols(all) {
  const out = {};
  if (!all || typeof all !== "object") return out;
  for (const [k, v] of Object.entries(all).slice(0, DEBUT_MAX)) { const c = cleanDebutIdol(v); if (KEY.test(k) && c && (!c.add || debutKey(c.n, c.g) === k)) out[k] = c; }
  return out;
}
// an editor's change: { key, s?, p? } sets that idol; { key, reset: true } (or nothing left) removes the adjustment
export function applyDebutIdol(cur, change) {
  const next = { ...cleanDebutIdols(cur) };
  const key = change && change.add && !change.reset ? debutKey(change.n, change.g) : String((change && change.key) || "");
  if (!KEY.test(key)) return { error: change && change.add ? "Preencha o nome e o grupo do idol." : "Idol inválido." };
  const c = change.reset ? null : cleanDebutIdol(change);
  if (change.add && !change.reset && !c) return { error: "Preencha o nome e o grupo do idol (sem o caractere |)." };
  if (change.add && change.isNew && next[key] && next[key].add) return { error: "Esse idol já foi adicionado." };
  if (c) next[key] = c; else delete next[key];
  if (Object.keys(next).length > DEBUT_MAX) return { error: "Ajustes demais." };
  return { idols: next, key };
}
