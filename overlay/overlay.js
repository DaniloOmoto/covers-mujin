// Tela para o OBS: "Agora na live" (the episode being watched) and an alert when the ranking changes.
// Plain script, independent from the site's scripts. Reads /api/episodes every few seconds.
//
// Options in the address (all optional):
//   pos=bl|br|tl|tr     corner of the screen (default bl: bottom left)
//   scale=1.2           size (0.5 to 3)
//   show=both|now|rank  what to show (default both)
//   every=10            seconds between checks (5 to 120)
//   always=1            show the last episode even if it wasn't watched today
//   bg=1                dark background behind it (to look at it in the browser; OBS doesn't need it)
//   demo=1              fake data and an alert every few seconds, to place it in OBS
(function () {
  const q = new URLSearchParams(location.search);
  const POS = ["bl", "br", "tl", "tr"].includes(q.get("pos")) ? q.get("pos") : "bl";
  const SCALE = Math.min(3, Math.max(0.5, Number(q.get("scale")) || 1));
  const SHOW = ["now", "rank"].includes(q.get("show")) ? q.get("show") : "both";
  const EVERY = Math.min(120, Math.max(5, Number(q.get("every")) || 10)) * 1000;
  const ALWAYS = q.get("always") === "1", DEMO = q.get("demo") === "1";
  const root = document.getElementById("ov"), nowEl = document.getElementById("ov-now"), rankEl = document.getElementById("ov-rank");
  root.dataset.pos = POS; root.style.setProperty("--s", SCALE);
  if (q.get("bg") === "1" || DEMO) document.body.classList.add("ov-bg");

  // ---- same counting as the site's ranking: covers including feats, ties share the position
  const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const artistKey = (s) => norm(s).replace(/\s+/g, " ");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function ranks(eps) {
    const tot = new Map(), names = new Map();
    for (const ep of eps) for (const c of ep.covers || []) {
      const k = artistKey(c.artist); if (!k) continue;
      tot.set(k, (tot.get(k) || 0) + 1);
      const n = names.get(k) || new Map(); n.set(c.artist, (n.get(c.artist) || 0) + 1); names.set(k, n);
    }
    const sorted = [...tot.entries()].sort((a, b) => b[1] - a[1]);
    const pos = new Map(); let prev = null, p = 0;
    sorted.forEach(([k, v], i) => { if (v !== prev) { p = i + 1; prev = v; } pos.set(k, p); });
    const name = (k) => { let best = k, bc = -1; for (const [n, c] of names.get(k) || []) if (c > bc) { best = n; bc = c; } return best; };
    return { pos, tot, name };
  }
  // what changed between two lists of episodes: who climbed (best positions first) and who is new
  function moves(before, after) {
    const a = ranks(before), b = ranks(after), out = [];
    for (const [k, n] of b.tot) {
      if ((a.tot.get(k) || 0) === n) continue; // only artists sung in the change
      const was = a.pos.get(k) || null, now = b.pos.get(k);
      out.push({ name: b.name(k), now, was, up: was ? was - now : null, n });
    }
    // climbed first, then new in the ranking, then the rest; best positions first in each
    const group = (m) => (m.up > 0 ? 0 : m.was === null ? 1 : 2);
    return out.sort((x, y) => group(x) - group(y) || x.now - y.now);
  }
  const perfs = (ep) => { const out = []; for (const c of ep.covers || []) { if (c.feat && out.length) out[out.length - 1].feats.push(c.artist); else out.push({ song: c.song, artist: c.artist, feats: [] }); } return out; };
  const epLabel = (ep) => (ep.num != null ? "Ep. " + ep.num : "Especial");
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

  // ---- "Agora na live": the last episode registered (today, unless always=1)
  function renderNow(eps) {
    if (SHOW === "rank") return;
    const last = eps.reduce((m, e) => (!m || (e.seq || 0) > (m.seq || 0) ? e : m), null);
    if (!last || (!ALWAYS && !DEMO && last.liveDate !== today())) { nowEl.hidden = true; return; }
    const ps = perfs(last);
    nowEl.innerHTML = `<p class="ov-kicker"><span class="ov-dot"></span>Agora na live · ${esc(epLabel(last))}</p>
      <h1>${esc(last.guest || "Sem convidado")}</h1>
      ${ps.length ? `<ol>${ps.map((p) => `<li><b>${esc(p.song || "(sem título)")}</b><span>${esc(p.artist)}${p.feats.length ? " feat. " + esc(p.feats.join(", ")) : ""}</span></li>`).join("")}</ol>` : `<p class="ov-wait">As músicas aparecem aqui conforme são cadastradas.</p>`}`;
    nowEl.hidden = false;
  }

  // ---- ranking alert: shows for a few seconds after each change, one at a time
  const queue = []; let showing = false;
  function alertMoves(list) {
    if (SHOW === "now" || !list.length) return;
    queue.push(list.slice(0, 4)); if (!showing) next();
  }
  function next() {
    const list = queue.shift(); if (!list) { showing = false; return; }
    showing = true;
    rankEl.innerHTML = `<p class="ov-kicker">Ranking dos covers</p><ul>${list.map((m) => `<li><b>${esc(m.name)}</b>${m.up > 0 ? `<em class="up">▲${m.up}</em>` : m.was === null ? `<em class="new">novo</em>` : `<em class="same">=</em>`}<span>${m.now}º · ${m.n} ${m.n === 1 ? "cover" : "covers"}</span></li>`).join("")}</ul>`;
    rankEl.hidden = false; rankEl.classList.remove("out"); void rankEl.offsetWidth; rankEl.classList.add("in");
    setTimeout(() => { rankEl.classList.remove("in"); rankEl.classList.add("out"); }, 11000);
    setTimeout(() => { rankEl.hidden = true; next(); }, 12000);
  }

  // ---- polling
  let prev = null;
  const sig = (eps) => eps.map((e) => e.id + ":" + (e.covers || []).map((c) => artistKey(c.artist)).join(",")).sort().join("|");
  async function tick() {
    try {
      const r = await fetch("/api/episodes", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const eps = (await r.json()).episodes || [];
      renderNow(eps);
      if (prev && sig(prev) !== sig(eps)) alertMoves(moves(prev, eps));
      prev = eps;
    } catch (e) { /* keep what is on screen; try again on the next tick */ }
  }

  if (DEMO) {
    // a made-up live, so the overlay can be placed and sized in OBS
    const base = [
      { id: "d1", num: 41, guest: "IVE Rei", seq: 1, covers: [{ artist: "IU", song: "Blueming" }, { artist: "Crush", song: "Beautiful" }, { artist: "Taeyeon", song: "Fine" }] },
      { id: "d2", num: 42, guest: "NMIXX Haewon", seq: 2, covers: [{ artist: "Crush", song: "Rush Hour" }, { artist: "AKMU", song: "Love Lee" }] },
    ];
    const extra = [{ artist: "IU", song: "Good Day" }, { artist: "AKMU", song: "Dinosaur" }, { artist: "Younha", song: "Event Horizon" }, { artist: "Taeyeon", song: "INVU" }];
    let eps = base, i = 0;
    renderNow(eps); prev = eps;
    setInterval(() => {
      const c = extra[i++ % extra.length], last = eps[eps.length - 1];
      const next = eps.slice(0, -1).concat({ ...last, covers: last.covers.concat(c) });
      alertMoves(moves(eps, next)); eps = next; renderNow(eps);
      if (last.covers.length > 6) eps = base;
    }, 15000);
    return;
  }
  tick(); setInterval(tick, EVERY);
  // opened in a normal browser (not OBS): a short note on how to use it
  if (!/OBS/i.test(navigator.userAgent) && q.get("bg") !== "1" && !location.search) {
    const h = document.getElementById("ov-help");
    h.innerHTML = `Esta é a tela para o OBS. Adicione uma fonte <b>Navegador</b> com este endereço (1920×1080). Opções: <code>?pos=br</code>, <code>?scale=1.3</code>, <code>?show=now</code>, <code>?demo=1</code> para testar.`;
    h.hidden = false;
  }
})();
