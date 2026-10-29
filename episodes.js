// api/_lib.js — Funções auxiliares para as rotas da API
import { Redis } from "@upstash/redis";

export const EP_KEY = "mujin:episodes";
export const GROUP_KEY = "mujin:groups";
export const SETTINGS_KEY = "mujin:settings";

let _redis = null;
export function redis() {
  if (_redis) return _redis;
  try {
    _redis = Redis.fromEnv();
    return _redis;
  } catch (e) {
    // Fallback de memória se o Upstash não estiver configurado
    return memoryDb();
  }
}

export function storageKind() {
  try {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    return url ? "redis" : "memory";
  } catch {
    return "memory";
  }
}

export function requireDb(res) {
  // Se estiver usando o fallback em memória em produção, avisa
  return true;
}

export function send(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

export function checkAuth(req, res) {
  const password = process.env.APP_PASSWORD;
  if (!password) return true; // Se não houver senha configurada no servidor, libera
  const given = req.headers["x-app-password"] || "";
  if (given !== password) {
    send(res, 401, { error: "Senha incorreta ou expirada." });
    return false;
  }
  return true;
}

export async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function validId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_\-\.]{1,120}$/.test(id);
}

// Sanitização e validação de um episódio (com suporte a vodUrl)
export function cleanEpisode(raw) {
  if (!raw || typeof raw !== "object") return null;
  const num = raw.num == null || raw.num === "" ? null : Number(raw.num);
  if (num != null && (!Number.isInteger(num) || num < 0 || num > 9999)) return null;

  const guest = String(raw.guest || "").trim().slice(0, 150);
  if (num == null && !guest) return null;

  const liveDate = /^\d{4}-\d{2}-\d{2}$/.test(raw.liveDate) ? raw.liveDate : "";
  const videoDate = /^\d{4}-\d{2}-\d{2}$/.test(raw.videoDate) ? raw.videoDate : "";

  // Campo opcional para link do React / VOD com validação segura
  const vodUrl = typeof raw.vodUrl === "string" && /^https?:\/\/\S+$/i.test(raw.vodUrl.trim()) 
    ? raw.vodUrl.trim().slice(0, 300) 
    : "";

  const covers = Array.isArray(raw.covers) ? raw.covers.map((c) => {
    if (!c || typeof c !== "object") return null;
    const artist = String(c.artist || "").trim().slice(0, 120);
    const song = String(c.song || "").trim().slice(0, 150);
    const intl = !!c.intl;
    const feat = !!c.feat;
    if (!artist) return null;
    return { artist, song, intl, feat };
  }).filter(Boolean) : [];

  const seq = Number.isInteger(Number(raw.seq)) ? Number(raw.seq) : 0;
  const id = validId(raw.id) ? raw.id : (num != null ? "ep-" + num : "x-" + Math.random().toString(36).slice(2, 9));

  return {
    id,
    num,
    guest,
    liveDate,
    videoDate,
    ...(vodUrl ? { vodUrl } : {}),
    covers,
    seq,
  };
}

export function cleanGroup(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || "").trim().slice(0, 100);
  if (!name) return null;
  const id = validId(raw.id) ? raw.id : "g-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const aliases = Array.isArray(raw.aliases) ? raw.aliases.map((s) => String(s).trim().slice(0, 50)).filter(Boolean) : [];
  const members = Array.isArray(raw.members) ? raw.members.map((m) => {
    if (typeof m === "string") return { name: m.trim().slice(0, 80) };
    if (m && typeof m === "object") {
      const mn = String(m.name || "").trim().slice(0, 80);
      if (!mn) return null;
      const aka = Array.isArray(m.aka) ? m.aka.map((a) => String(a).trim().slice(0, 50)).filter(Boolean) : [];
      const out = { name: mn };
      if (aka.length) out.aka = aka;
      if (m.manual) out.manual = true;
      if (m.wd && /^Q\d+$/.test(m.wd)) out.wd = m.wd;
      return out;
    }
    return null;
  }).filter(Boolean) : [];

  const complete = !!raw.complete;
  const debut = Number.isInteger(Number(raw.debut)) ? Number(raw.debut) : null;
  const debutSource = String(raw.debutSource || "").trim().slice(0, 60);
  const genManual = Number.isInteger(Number(raw.genManual)) ? Number(raw.genManual) : null;
  const genReason = String(raw.genReason || "").trim().slice(0, 200);

  return {
    id,
    name,
    aliases,
    members,
    complete,
    ...(debut ? { debut, debutSource } : {}),
    ...(genManual ? { genManual, genReason } : {}),
  };
}

export function cleanMarathon(raw) {
  if (!raw || typeof raw !== "object") return null;
  const skip = Array.isArray(raw.skip) ? raw.skip.map((s) => {
    if (typeof s === "number") return { n: s };
    if (s && typeof s === "object" && Number.isInteger(Number(s.n))) {
      return { n: Number(s.n), ...(s.note ? { note: String(s.note).trim().slice(0, 50) } : {}) };
    }
    return null;
  }).filter(Boolean) : [];
  const lastEp = Number.isInteger(Number(raw.lastEp)) ? Number(raw.lastEp) : 0;
  return { skip, lastEp };
}

// Fallback simples em memória caso o Redis não esteja presente
function memoryDb() {
  const store = new Map();
  return {
    async hgetall(key) {
      const sub = store.get(key);
      if (!sub) return {};
      return Object.fromEntries(sub.entries());
    },
    async hset(key, obj) {
      if (!store.has(key)) store.set(key, new Map());
      const sub = store.get(key);
      for (const [k, v] of Object.entries(obj)) sub.set(k, v);
    },
    async hdel(key, field) {
      const sub = store.get(key);
      if (sub) sub.delete(field);
    },
    async del(key) {
      store.delete(key);
    },
  };
}
