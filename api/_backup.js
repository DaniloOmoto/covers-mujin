// Backups of the episodes in Vercel Blob (a separate store from Redis), shared by
// /api/backup (list, run now, restore) and /api/cron-backup (daily, from vercel.json).
import { put, list, del, get } from "@vercel/blob";
import { redis, EP_KEY, GROUP_KEY, SETTINGS_KEY, cleanEpisode, cleanGroup, cleanMarathon, cleanAgenda } from "./_lib.js";

const PREFIX = "mujin-backups/";
const KEEP = 30; // newest backups kept; older ones are deleted
export const REASONS = { auto: "Automático", manual: "Manual", "antes-de-restaurar": "Antes de restaurar", "antes-de-juntar": "Antes de juntar nomes" };

export const blobConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

// Local fallback (vercel dev without a Blob store): keeps backups in memory.
const mem = new Map();
const memStore = {
  async put(pathname, body) { mem.set(pathname, { pathname, url: "memory://" + pathname, body, size: body.length, uploadedAt: new Date() }); },
  async list() { return [...mem.values()]; },
  async read(b) { return JSON.parse(mem.get(b.pathname).body); },
  async del(b) { mem.delete(b.pathname); },
};
const blobStore = {
  async put(pathname, body) {
    const opts = { contentType: "application/json", addRandomSuffix: false };
    try { await put(pathname, body, { ...opts, access: "private" }); }
    catch (e) {
      // Stores created as public don't take private blobs: fall back to a public blob with an unguessable name.
      if (!/access|private|public/i.test(String(e && e.message))) throw e;
      await put(pathname, body, { ...opts, access: "public", addRandomSuffix: true });
    }
  },
  async list() {
    const out = []; let cursor;
    do { const r = await list({ prefix: PREFIX, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
    return out;
  },
  async read(b) {
    let res = null;
    try { res = await get(b.url, { access: "private", useCache: false }); } catch (e) { res = null; }
    if (!res || res.statusCode !== 200) res = await get(b.url, { access: "public", useCache: false });
    if (!res || res.statusCode !== 200) throw new Error("Backup não encontrado.");
    return await new Response(res.stream).json();
  },
  async del(b) { await del(b.url); },
};
const store = () => (blobConfigured() ? blobStore : memStore);

function describe(b) {
  // pathname: mujin-backups/2026-10-28T09-00-00-000Z--auto--83eps(-random).json
  const m = String(b.pathname).match(/--([a-z-]+)--(\d+)eps/);
  const reason = m ? m[1] : "auto";
  return { id: b.pathname, createdAt: new Date(b.uploadedAt).toISOString(), reason, reasonLabel: REASONS[reason] || reason, count: m ? Number(m[2]) : null, size: b.size };
}

export async function listBackups() {
  const all = await store().list();
  return all.map((b) => ({ b, d: describe(b) })).sort((x, y) => (x.d.createdAt < y.d.createdAt ? 1 : -1));
}

export async function createBackup(reason = "auto") {
  const raw = (await redis().hgetall(EP_KEY)) || {};
  const episodes = Object.entries(raw).map(([id, v]) => { try { return { ...(typeof v === "string" ? JSON.parse(v) : v), id }; } catch { return null; } }).filter(Boolean);
  if (!episodes.length) return { skipped: true, reason: "Nenhum episódio para guardar." }; // never back up an empty database
  const rawG = (await redis().hgetall(GROUP_KEY)) || {};
  const groups = Object.entries(rawG).map(([id, v]) => { try { return { ...(typeof v === "string" ? JSON.parse(v) : v), id }; } catch { return null; } }).filter(Boolean);
  const rawS = (await redis().hgetall(SETTINGS_KEY)) || {};
  let marathon = null; try { marathon = cleanMarathon(typeof rawS.marathon === "string" ? JSON.parse(rawS.marathon) : rawS.marathon); } catch {}
  let agenda = null; try { agenda = cleanAgenda(typeof rawS.agenda === "string" ? JSON.parse(rawS.agenda) : rawS.agenda); } catch {}
  const createdAt = new Date().toISOString();
  const pathname = `${PREFIX}${createdAt.replace(/[:.]/g, "-")}--${reason}--${episodes.length}eps.json`;
  await store().put(pathname, JSON.stringify({ app: "covers-mujin", version: 2, createdAt, reason, count: episodes.length, episodes, groups, ...(marathon ? { marathon } : {}), ...(agenda ? { agenda } : {}) }));
  // keep only the newest KEEP backups
  const all = await listBackups();
  for (const { b } of all.slice(KEEP)) { try { await store().del(b); } catch (e) { console.error("prune", e); } }
  return { created: describe({ pathname, uploadedAt: createdAt, size: 0 }), count: episodes.length };
}

// one backup's contents (to bring back old weeks of the agenda)
export async function readBackup(b) { return store().read(b); }

export async function lastBackupAge() {
  const all = await listBackups();
  return all.length ? Date.now() - new Date(all[0].d.createdAt).getTime() : Infinity;
}

export async function restoreBackup(id) {
  const found = (await listBackups()).find((x) => x.d.id === id);
  if (!found) { const e = new Error("Backup não encontrado."); e.status = 404; throw e; }
  const data = await store().read(found.b);
  const episodes = (data && Array.isArray(data.episodes) ? data.episodes : []).map(cleanEpisode);
  if (!episodes.length || episodes.some((e) => !e)) { const e = new Error("Este backup está vazio ou corrompido."); e.status = 400; throw e; }
  // safety copy of the current state first, so a restore can be undone
  await createBackup("antes-de-restaurar");
  const db = redis();
  await db.del(EP_KEY);
  for (let i = 0; i < episodes.length; i += 200) {
    await db.hset(EP_KEY, Object.fromEntries(episodes.slice(i, i + 200).map((e) => [e.id, JSON.stringify(e)])));
  }
  // backups made before groups existed have no "groups": keep the current ones then
  if (Array.isArray(data.groups)) {
    const groups = data.groups.map(cleanGroup).filter(Boolean);
    await db.del(GROUP_KEY);
    if (groups.length) await db.hset(GROUP_KEY, Object.fromEntries(groups.map((g) => [g.id, JSON.stringify(g)])));
  }
  const marathon = cleanMarathon(data.marathon);
  if (marathon) await db.hset(SETTINGS_KEY, { marathon: JSON.stringify(marathon) });
  const agenda = cleanAgenda(data.agenda);
  if (agenda) await db.hset(SETTINGS_KEY, { agenda: JSON.stringify(agenda) });
  return { restored: episodes.length, from: found.d };
}
