// api/_sentry.js — Sentry opcional no backend.
// Sem SENTRY_DSN_BACKEND, tudo aqui é no-op (não carrega @sentry/node, não envia nada).
let ready = null;

function load() {
  if (ready) return ready;
  const dsn = process.env.SENTRY_DSN_BACKEND;
  if (!dsn) { ready = Promise.resolve(null); return ready; }
  ready = import("@sentry/node").then((Sentry) => {
    Sentry.init({
      dsn,
      environment: process.env.VERCEL_ENV || "dev",
      tracesSampleRate: 0.1,
      ignoreErrors: [
        "Senha incorreta",
        "O banco de dados não está conectado",
        "rate",
        "deezer 429",
        "itunes 429",
      ],
      beforeSend(event) {
        const h = event.request && event.request.headers;
        if (h) for (const k of Object.keys(h)) if (/^(x-app-password|authorization|cookie)$/i.test(k)) delete h[k];
        const d = event.request && event.request.data;
        if (d && typeof d === "object") {
          if (d.password) delete d.password;
          if (Array.isArray(d.episodes)) d.episodes = "[" + d.episodes.length + " episódios]";
          if (Array.isArray(d.groups)) d.groups = "[" + d.groups.length + " grupos]";
        }
        return event;
      },
    });
    return Sentry;
  }).catch((e) => { console.error("sentry init", e && e.message); return null; });
  return ready;
}

// Chame dentro do catch de cada rota. Nunca lança — falha do Sentry nunca derruba a requisição.
export async function captureError(err) {
  if (!process.env.SENTRY_DSN_BACKEND) return;
  try {
    const Sentry = await load();
    if (!Sentry) return;
    Sentry.captureException(err);
    await Sentry.flush(2000).catch(() => {});
  } catch (e) { /* silencioso */ }
}
