// GET /api/config -> { sentryDsn: string | null }
import { send } from "./_lib.js";

export default function handler(req, res) {
  return send(res, 200, { sentryDsn: process.env.SENTRY_DSN_FRONTEND || null }, {
    "Cache-Control": "public, max-age=300, s-maxage=3600",
  });
}
