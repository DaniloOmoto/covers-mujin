// Daily backup, called by Vercel Cron (see vercel.json).
// If CRON_SECRET is set, Vercel sends it and only that request is accepted.
// Without it, anyone may call this, but it only acts when the last backup is over 20 hours old.
import { send, requireDb } from "./_lib.js";
import { createBackup, lastBackupAge, blobConfigured } from "./_backup.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: "Não autorizado." });
  if (!requireDb(res)) return;
  if (!blobConfigured() && process.env.VERCEL) return send(res, 503, { error: "Crie um Blob em Storage para ativar os backups." });
  try {
    if (!secret && (await lastBackupAge()) < 20 * 3600 * 1000) return send(res, 200, { skipped: true, reason: "Já existe um backup recente." });
    const r = await createBackup("auto");
    return send(res, 200, r);
  } catch (err) {
    console.error(err);
    return send(res, 500, { error: "Falha ao criar o backup." });
  }
}
