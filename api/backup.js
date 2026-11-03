// GET  /api/backup                        -> { configured, backups: [...] }   (password)
// POST /api/backup  { action: "run" }     -> makes a backup now                (password)
// POST /api/backup  { action: "restore", id } -> replaces the episodes         (password; saves a copy first)
import { send, checkAuth, readBody, requireDb } from "./_lib.js";
import { listBackups, createBackup, restoreBackup, blobConfigured } from "./_backup.js";
import { logChange } from "./_log.js";
import { captureError } from "./_sentry.js";

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;
  if (req.method === "POST" && !requireDb(res)) return;
  try {
    if (req.method === "GET") {
      const backups = (await listBackups()).map((x) => x.d);
      return send(res, 200, { configured: blobConfigured(), backups }, { "Cache-Control": "no-store" });
    }
    if (req.method === "POST") {
      const b = (await readBody(req)) || {};
      const offline = !blobConfigured() && process.env.VERCEL;
      if (offline) return send(res, 503, { error: "Crie um Blob em Storage no painel da Vercel para ativar os backups." });
      if (b.action === "run") {
        const r = await createBackup(b.reason === "antes-de-juntar" ? "antes-de-juntar" : "manual");
        if (r.skipped) return send(res, 400, { error: r.reason });
        await logChange(req, { area: "backups", action: "criado", title: "Backup feito agora", details: [`${r.count} episódios`] });
        return send(res, 200, r);
      }
      if (b.action === "restore" && typeof b.id === "string") {
        const r = await restoreBackup(b.id);
        await logChange(req, { area: "backups", action: "restaurado", title: "Backup restaurado", details: [r.from && r.from.createdAt ? "Backup de " + new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(r.from.createdAt)) : "", r.restored != null ? `${r.restored} episódios` : ""].filter(Boolean) });
        return send(res, 200, r);
      }
      return send(res, 400, { error: "Pedido inválido." });
    }
    return send(res, 405, { error: "Método não permitido." });
  } catch (err) {
    if (!(err && err.status && err.status >= 400 && err.status < 500)) await captureError(err);
    console.error(err);
    if (err && err.status) return send(res, err.status, { error: err.message });
    return send(res, 500, { error: blobConfigured() ? "Não foi possível acessar os backups agora." : "O armazenamento de backups (Blob) não está configurado." });
  }
}
