// Vercel Web Analytics (enable it in the Vercel dashboard: project → Analytics → Enable). The site uses #tabs, so
// "/#agenda" is reported as "/agenda" and switching tabs counts as a page view.
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
window.va("beforeSend", function (event) {
  try { var u = new URL(event.url); if (u.hash.length > 1 && u.pathname === "/") { u.pathname = "/" + u.hash.slice(1).split("?")[0]; u.hash = ""; event.url = u.toString(); } } catch (e) {}
  return event;
});

// Sentry: só é carregado se /api/config devolver um DSN.
(async () => {
  try {
    const r = await fetch("/api/config");
    if (!r.ok) return;
    const j = await r.json();
    const key = j.sentryDsn && String(j.sentryDsn).match(/^https?:\/\/([^@]+)@/);
    if (!key) return;
    window.__SENTRY_DSN__ = j.sentryDsn;
    const s = document.createElement("script");
    s.src = "https://js.sentry-cdn.com/" + encodeURIComponent(key[1]) + ".min.js";
    s.crossOrigin = "anonymous";
    s.onload = () => {
      if (!window.Sentry) return;
      window.Sentry.init({
        dsn: j.sentryDsn,
        environment: location.hostname === "localhost" ? "dev" : "prod",
        tracesSampleRate: 0.05,
        ignoreErrors: ["Senha incorreta", "no_db"],
        beforeSend(event) {
          const h = event.request && event.request.headers;
          if (h) for (const k of Object.keys(h)) if (/^(x-app-password|authorization|cookie)$/i.test(k)) delete h[k];
          const d = event.request && event.request.data;
          if (d && typeof d === "object") {
            if (d.password) delete d.password;
            if (Array.isArray(d.episodes)) d.episodes = "[" + d.episodes.length + " episódios]";
          }
          return event;
        },
      });
    };
    document.head.appendChild(s);
  } catch (e) { /* silencioso */ }
})();
