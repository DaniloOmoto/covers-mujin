// POST /api/login with header x-app-password -> 200 if the password is right.
import { send, checkAuth } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Método não permitido." });
  if (!checkAuth(req, res)) return;
  return send(res, 200, { ok: true });
}
