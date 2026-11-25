// ---------------------------------------------------------------- Debut with friends (2 to 10 players)
// One browser, the host (who created the room), runs the game exactly as in a solo game: the auction with its timer,
// the bots, the years. The other players only send what they do (a bid, a pass, their formation, their choices for
// the year, "ready") and receive the game as it is after each change. The messages go through Ably's realtime
// channels (free plan), with a token from /api/settings?ably=1 (the key stays on the server). For tests and for
// playing in tabs of one browser, localStorage "mujin_dbnet_local" = "1" uses a BroadcastChannel instead.
//
// Messages on "debut:<room>": hello {name} (a player arrives) · lobby {host, setup, players, started} · state {seq, z}
// (the whole game, gzip + base64, in parts if big) · lot {seq, lot} (a bid: only the lot) · act {a, …} (a player's
// action, to the host) · deny {to, why} · closed (the host ended the room). Every message has from (the player id)
// and the host's have now (its clock, for the lot's timer).
// Ably's client for browsers (accounts on the new per-user pricing refuse the old "ably" 2.x package, error 40168)
const DBN_ABLY_SRC = "https://cdn.jsdelivr.net/npm/@ably/pubsub-device@3.1.0/dist/cdn/ably.min.js";
const DBN_ROOM = "mujin_debut_room", DBN_PID = "mujin_debut_pid", DBN_MAX = 10, DBN_PART = 45000;
const dbn = { t: null, lobby: null, here: new Set(), conn: "", err: "", seq: 0, applied: 0, parts: {}, q: Promise.resolve(), pushT: 0, paintT: 0, joinCode: "", hostSeen: 0 };
const DBN_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// the player's id and room, kept in this browser (in local mode, in this tab: each tab is a player)
const dbnLocalMode = () => lsGet("mujin_dbnet_local", "") === "1";
function dbnGet(k) { try { return (dbnLocalMode() ? sessionStorage.getItem(k) : localStorage.getItem(k)) || ""; } catch (e) { return ""; } }
function dbnSet(k, v) { try { if (dbnLocalMode()) sessionStorage.setItem(k, v); else localStorage.setItem(k, v); } catch (e) {} }
function dbnPid() {
  let p = dbnGet(DBN_PID);
  if (!/^[a-z0-9]{6,32}$/.test(p)) { p = Array.from({ length: 14 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join(""); dbnSet(DBN_PID, p); }
  return p;
}
const dbnCode = () => Array.from({ length: 5 }, () => DBN_ABC[Math.floor(Math.random() * DBN_ABC.length)]).join("");
const dbnSaved = () => { try { return JSON.parse(dbnGet(DBN_ROOM) || "null"); } catch (e) { return null; } };
function dbnRemember() { if (!dbNet.on) return; dbnSet(DBN_ROOM, JSON.stringify({ room: dbNet.room, host: dbNet.host, name: dbn.name, pd: dbn.pd, lobby: dbNet.host ? dbn.lobby : null })); }
const dbnLink = () => location.origin + "/#debut/" + dbNet.room;

// ---------- transports
async function dbnAblyLoad() {
  if (window.AblyPubSub) return;
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = DBN_ABLY_SRC; s.onload = ok; s.onerror = () => no(new Error("Não foi possível carregar o Ably.")); document.head.appendChild(s); });
}
async function dbnToken(pid) {
  const r = await fetch("/api/settings?ably=1&cid=" + encodeURIComponent(pid), { cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Não foi possível entrar no multiplayer agora.");
  return j;
}
async function dbnAbly(room, pid, on) {
  await dbnToken(pid); // a clear message now if the server has no key
  await dbnAblyLoad();
  const client = AblyPubSub.createClient({ clientId: pid, echoMessages: false,
    authCallback: (params, cb) => { dbnToken(pid).then((t) => cb(null, t), (e) => cb(e.message, null)); } });
  const ch = client.channels.get("debut:" + room);
  const pres = () => ch.presence.get().then((list) => on.presence(list.map((m) => ({ pid: m.clientId, data: m.data })))).catch(() => {});
  client.connection.on((c) => on.conn(c.current, c.reason && (c.reason.message || "") + (c.reason.code ? ` (código ${c.reason.code})` : "")));
  // a connection that doesn't open in 15 s is given up, with Ably's own reason and a test of the key on the server
  const wait = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 15000))]);
  try {
    await wait(ch.subscribe((m) => on.msg(m.name, m.data, m.clientId)));
    await wait(ch.presence.subscribe(pres));
  } catch (e) {
    const why = client.connection.errorReason ? client.connection.errorReason.message + (client.connection.errorReason.code ? ` (código ${client.connection.errorReason.code})` : "") : (e && e.message !== "timeout" ? e.message : "");
    try { client.close(); } catch (x) {}
    let check = null; try { check = await (await fetch("/api/settings?ably=1&cid=check", { cache: "no-store" })).json(); } catch (x) {}
    throw new Error(check && !check.ok ? check.error : `Não deu para conectar à sala${why ? `: ${why}` : " (a conexão demorou demais)"}.${check && check.ok ? " A chave do Ably está funcionando; pode ser a rede deste aparelho (Wi-Fi da empresa, VPN, bloqueador). Tente de novo ou em outra rede." : ""}`);
  }
  return { send: (name, data) => ch.publish(name, data).catch((e) => on.conn("failed", e && e.message)),
    enter: (data) => ch.presence.enter(data).then(pres).catch(() => {}),
    close: () => { try { ch.presence.leave(); } catch (e) {} setTimeout(() => client.close(), 300); } };
}
function dbnLocalT(room, pid, on) {
  const bc = new BroadcastChannel("debut:" + room), here = new Map(); let mine = null;
  const pres = () => on.presence([...here.entries()].map(([p, v]) => ({ pid: p, data: v.data })).concat(mine ? [{ pid, data: mine }] : []));
  bc.onmessage = (e) => {
    const m = e.data || {}; if (m.from === pid) return;
    if (m.name === "_here") { const had = here.has(m.from); here.set(m.from, { data: m.data, at: Date.now() }); if (!had) pres(); return; }
    if (m.name === "_bye") { here.delete(m.from); pres(); return; }
    on.msg(m.name, m.data, m.from);
  };
  const beat = setInterval(() => {
    if (mine) bc.postMessage({ name: "_here", data: mine, from: pid });
    let gone = false; for (const [p, v] of here) if (Date.now() - v.at > 5000) { here.delete(p); gone = true; }
    if (gone) pres();
  }, 1200);
  setTimeout(() => on.conn("connected"), 0);
  return { send: (name, data) => bc.postMessage({ name, data, from: pid }),
    enter: (data) => { mine = data; bc.postMessage({ name: "_here", data, from: pid }); pres(); },
    close: () => { bc.postMessage({ name: "_bye", from: pid }); clearInterval(beat); bc.close(); } };
}

// ---------- packing the game (gzip, base64)
function dbnB64(buf) { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); }
async function dbnZip(obj) {
  const s = JSON.stringify(obj);
  if (!window.CompressionStream) return "J" + s;
  return "Z" + dbnB64(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
}
async function dbnUnzip(z) {
  if (z[0] === "J") return JSON.parse(z.slice(1));
  const bin = atob(z.slice(1)), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
// what the others see of the game: everything but what the bots would pay
function dbnPublic() { const g = { ...DB, timer: null }; if (g.lot) { g.lot = { ...g.lot }; delete g.lot.val; } return g; }

// ---------- sending (in order)
function dbnSend(name, data) { const t = dbn.t; if (!t) return; const msg = { ...data, from: dbNet.pid, ...(dbNet.host ? { now: Date.now() } : {}) }; dbn.q = dbn.q.then(() => t.send(name, msg)).catch(() => {}); }
// host: the whole game, a moment after it changes (several changes go together)
function dbNetPush() {
  if (!dbNet.on || !dbNet.host || !DB) return;
  clearTimeout(dbn.pushT);
  dbn.pushT = setTimeout(() => {
    const seq = ++dbn.seq, pub = dbnPublic();
    dbn.q = dbn.q.then(async () => {
      const z = await dbnZip(pub), n = Math.ceil(z.length / DBN_PART);
      for (let i = 0; i < n; i++) await dbn.t.send("state", { seq, i, n, z: z.slice(i * DBN_PART, (i + 1) * DBN_PART), from: dbNet.pid, now: Date.now() });
    }).catch(() => {});
  }, 40);
}
// host: a bid (only the lot, right away)
function dbNetLot() { if (!DB || !DB.lot) return; const lot = { ...DB.lot }; delete lot.val; dbnSend("lot", { seq: ++dbn.seq, lot }); }
function dbnLobby() { if (dbNet.host) { dbnSend("lobby", { lobby: dbn.lobby }); dbnRemember(); } }
// a player's action, to the host
function dbNetSend(a) { dbnSend("act", a); }

// ---------- receiving
async function dbnOnMsg(name, d, from) {
  d = d || {}; from = from || d.from;
  if (d.to && d.to !== dbNet.pid) return;
  const fromHost = dbn.lobby && from === dbn.lobby.host;
  if (fromHost || (!dbn.lobby && (name === "lobby" || name === "state"))) { dbn.hostSeen = Date.now(); if (d.now) dbNet.skew = d.now - Date.now(); }
  if (dbNet.host) {
    if (name === "hello") return dbnHello(from, d);
    if (name === "lready") { const pl = dbn.lobby && dbn.lobby.players.find((x) => x.pid === from); if (pl && !dbn.lobby.started) { pl.ready = !!d.v; dbnLobby(); dbRender(); } return; }
    if (name === "bye") { if (dbn.lobby && !dbn.lobby.started) { dbn.lobby.players = dbn.lobby.players.filter((p) => p.pid !== from); dbnLobby(); dbRender(); } return; }
    if (name === "act" && DB) { const ti = DB.teams.findIndex((t) => t.pid === from); if (ti >= 0) dbAct(ti, d); return; }
    return;
  }
  if (name === "lobby" && d.lobby) {
    if (dbn.lobby && dbn.lobby.host !== d.lobby.host && from !== d.lobby.host) return;
    dbn.lobby = d.lobby; dbn.err = "";
    if (!d.lobby.players.some((p) => p.pid === dbNet.pid) && !d.lobby.started) dbnSend("hello", { name: dbn.name, pd: dbn.pd }); // the host doesn't know me yet
    dbnRemember(); dbRender(); return;
  }
  if (name === "deny") { dbn.err = d.why === "started" ? "Essa partida já começou sem você." : d.why === "full" ? `A sala está cheia (${d.max || DBN_MAX} jogadores).` : "Não foi possível entrar na sala."; dbnStop(true); dbRender(); return; }
  if (name === "closed") { dbn.err = "O anfitrião encerrou a sala."; dbnStop(true); DB = null; dbRender(); return; }
  if (name === "state") {
    if (d.seq <= dbn.applied) return;
    const p = dbn.parts[d.seq] = dbn.parts[d.seq] || []; p[d.i] = d.z;
    if (p.filter((x) => x != null).length < d.n) return;
    delete dbn.parts[d.seq];
    for (const k of Object.keys(dbn.parts)) if (Number(k) < d.seq) delete dbn.parts[k];
    let g; try { g = await dbnUnzip(p.join("")); } catch (e) { return; }
    if (d.seq <= dbn.applied) return;
    dbn.applied = d.seq;
    const wasPhase = DB && DB.phase; DB = g;
    if (!DB.teams.some((t) => t.pid === dbNet.pid)) { dbn.err = "Essa partida já começou sem você."; dbnStop(true); DB = null; }
    dbRender(); if (DB && wasPhase !== DB.phase) window.scrollTo && window.scrollTo(0, 0);
    return;
  }
  if (name === "lot" && DB && d.lot) {
    if (d.seq <= dbn.applied || !DB.lot || DB.lot.n !== d.lot.n) return;
    dbn.applied = d.seq;
    const mi = DB.teams.findIndex((t) => t.pid === dbNet.pid), was = !!(DB.lot.pass || {})[mi];
    DB.lot = d.lot;
    if (!!(DB.lot.pass || {})[mi] !== was) dbRender(); else dbLotPaint();
  }
}
// host: someone arrives (or comes back)
function dbnHello(pid, d) {
  const L = dbn.lobby; if (!L) return;
  const name = String(d.name || "").trim().slice(0, 24) || "Grupo", pd = String(d.pd || "").trim().slice(0, 28);
  if (L.started) {
    if (DB && DB.teams.some((t) => t.pid === pid)) { dbnLobby(); dbNetPush(); } else dbnSend("deny", { to: pid, why: "started" });
    return;
  }
  if (!L.players.some((p) => p.pid === pid)) {
    if (L.players.length >= dbnMax(L)) return dbnSend("deny", { to: pid, why: "full", max: dbnMax(L) });
    let nm = name, k = 2; while (L.players.some((p) => normText(p.name) === normText(nm))) nm = name.slice(0, 21) + " " + k++;
    L.players.push({ pid, name: nm, pd, at: Date.now() });
  }
  dbnLobby(); dbRender();
}
function dbnPresence(list) {
  dbn.here = new Set(list.map((m) => m.pid)); dbn.here.add(dbNet.pid);
  // before the game, whoever left the room leaves the lobby
  if (dbNet.host && dbn.lobby && !dbn.lobby.started) {
    const before = dbn.lobby.players.length;
    dbn.lobby.players = dbn.lobby.players.filter((p) => p.pid === dbNet.pid || dbn.here.has(p.pid) || Date.now() - (p.at || 0) < 8000);
    if (dbn.lobby.players.length !== before) dbnLobby();
  }
  dbRender();
}
function dbnConn(state, why) {
  dbn.conn = state; dbn.connWhy = why || "";
  if (state === "failed" || state === "suspended") dbn.err = "A conexão com a sala caiu" + (why ? ` (${why})` : "") + ". Recarregue a página para voltar.";
  dbRender();
}

// ---------- entering and leaving
async function dbnConnect(room, host, name, pd) {
  dbnStop(true);
  dbNet = { on: true, host, pid: dbnPid(), room, skew: 0 }; dbn.name = name; dbn.pd = pd || ""; dbn.err = ""; dbn.applied = 0; dbn.parts = {}; dbn.conn = "connecting";
  dbn.seq = Date.now() * 100; // keeps growing even when the host reloads the page, so the players take the new messages
  dbRender();
  try {
    const on = { msg: dbnOnMsg, presence: dbnPresence, conn: dbnConn };
    dbn.t = lsGet("mujin_dbnet_local", "") === "1" ? dbnLocalT(room, dbNet.pid, on) : await dbnAbly(room, dbNet.pid, on);
    dbn.t.enter({ name });
  } catch (e) { dbn.err = e.message || "Não foi possível conectar."; dbn.t = null; dbRender(); return false; }
  clearInterval(dbn.paintT);
  dbn.paintT = setInterval(() => { if (dbNet.on && !dbNet.host && DB && DB.phase === "auction" && DB.lot && !$("#v-debut").hidden) dbLotPaint(); }, 200);
  clearInterval(dbn.awayT); dbn.seen = {}; dbn.since = Date.now();
  if (host) dbn.awayT = setInterval(dbnAwayCheck, 2000);
  dbnRemember();
  return true;
}
// host, during the game: a player out of the room for more than DBN_AWAY is played by a bot (bids, the year's
// choices, ready) until they come back; a quick reload doesn't count
const DBN_AWAY = 25000;
function dbnAwayCheck() {
  if (!dbNet.on || !dbNet.host || !DB || !dbn.lobby || !dbn.lobby.started) return;
  const now = Date.now(); let changed = false;
  for (const t of DB.teams) {
    if (!t.human || t.pid === dbNet.pid) continue;
    if (dbn.here.has(t.pid)) dbn.seen[t.pid] = now;
    const away = !dbn.here.has(t.pid) && now - (dbn.seen[t.pid] || dbn.since) > DBN_AWAY;
    if (!!t.away !== away) { t.away = away; changed = true; if (typeof toast === "function") toast(away ? `${t.name} caiu da sala: um bot joga por ${t.pd || "ele"} até voltar.` : `${t.name} voltou para a sala.`); }
  }
  if (changed) dbCheckRound();
}
// how many players the room takes (the host's slider, 2 to DBN_MAX)
const dbnMax = (L) => Math.max(2, Math.min(DBN_MAX, Number(L && L.max) || DBN_MAX));
const dbnSlider = (name, v, min, attrs = "") => `<span class="dbn-slider"><input type="range" name="${name}" min="${min}" max="${DBN_MAX}" step="1" value="${v}" ${attrs} aria-label="Número de jogadores"><output>${v}</output></span>`;
async function dbnCreate(name, pd, max) {
  const ok = await dbnConnect(dbnCode(), true, name, pd); if (!ok) return;
  DB = null;
  dbn.lobby = { host: dbNet.pid, started: false, max: Math.max(2, Math.min(DBN_MAX, Number(max) || 4)), players: [{ pid: dbNet.pid, name, pd: pd || "" }],
    setup: { kind: "girl", size: 5, rivals: 2, extra: 3, coins: 100, hide: true, years: 8, sim: 20, trade: 120, turn: 60 } };
  dbnLobby(); dbRender();
}
async function dbnJoin(code, name, pd) {
  dbn.lobby = null; DB = null;
  const ok = await dbnConnect(code, false, name, pd); if (!ok) return;
  dbnSend("hello", { name, pd: dbn.pd }); dbRender();
  // say hello again until the host answers (it may have missed the first one); after 30 s, say what may be wrong
  clearInterval(dbn.helloT); const t0 = Date.now();
  dbn.helloT = setInterval(() => {
    if (!dbNet.on || dbNet.host || dbn.lobby || DB) return clearInterval(dbn.helloT);
    if (Date.now() - t0 > 30000) { clearInterval(dbn.helloT); dbn.err = `Ninguém respondeu na sala ${dbNet.room}. Confira o código e se quem criou a sala está com a página do Idol Draft aberta.`; dbRender(); return; }
    dbnSend("hello", { name, pd: dbn.pd });
  }, 3000);
}
function dbnStop(keepErr) {
  clearInterval(dbn.paintT); clearInterval(dbn.awayT); clearInterval(dbn.helloT); clearTimeout(dbn.pushT);
  if (dbn.t) { try { dbn.t.close(); } catch (e) {} }
  dbn.t = null; if (!keepErr) dbn.err = "";
  dbNet = { on: false, host: false, pid: dbNet.pid, room: "", skew: 0 };
  // a game that ended for this player is shown no more: back to the start of the tab
  if (keepErr) dbn.lobby = null;
}
function dbNetLeave() {
  if (dbNet.on) { if (dbNet.host) dbnSend("closed", {}); else dbnSend("bye", {}); }
  const t = dbn.t; dbn.t = null; setTimeout(() => { if (t) try { t.close(); } catch (e) {} }, 600);
  clearInterval(dbn.paintT); dbNet = { on: false, host: false, pid: dbNet.pid, room: "", skew: 0 };
  dbn.lobby = null; dbn.err = ""; DB = null; dbnSet(DBN_ROOM, "");
  try { localStorage.removeItem(DB_SAVE_NET); } catch (e) {}
  try { history.replaceState(null, "", "#debut"); } catch (e) {}
  renderDebut(); window.scrollTo && window.scrollTo(0, 0);
}
// opening the tab: an invitation link (#debut/CODE) or a room this browser was in before the page was reloaded
function dbNetBoot() {
  if (dbNet.on) return true;
  const m = location.hash.match(/^#debut\/([A-Z0-9]{5})$/i), saved = dbnSaved();
  if (m && !(saved && saved.room === m[1].toUpperCase())) { dbn.joinCode = m[1].toUpperCase(); dbRender(); return true; }
  if (!saved || !saved.room) return false;
  if (saved.host) {
    let g = null; try { g = JSON.parse(localStorage.getItem(DB_SAVE_NET) || "null"); } catch (e) {}
    dbnConnect(saved.room, true, saved.name, saved.pd).then((ok) => {
      if (!ok) return;
      dbn.lobby = saved.lobby || { host: dbNet.pid, started: !!g, players: [{ pid: dbNet.pid, name: saved.name, pd: saved.pd || "" }], setup: {} };
      DB = g && g.phase ? g : null;
      dbnLobby(); if (DB) { dbChanged(); dbResume(); } else dbRender();
    });
  } else dbnJoin(saved.room, saved.name, saved.pd);
  return true;
}

// ---------- screens
function dbNetSetupHtml() {
  const saved = dbnSaved();
  return `<section class="st-mode st-mode-net"><div class="st-mode-h"><div><h2>${msym("diversity_3")} Jogar com amigos</h2><small class="sec">2 a ${DBN_MAX} jogadores, ao vivo e sincronizado</small></div><span class="st-mode-tag sec"><i></i>Ao vivo</span></div>
      <p class="st-mode-p">Quem cria a sala escolhe as regras e manda o link (ou o código) para os amigos. Cada um monta o próprio grupo no mesmo leilão, com os bots completando a geração.</p>
      ${dbn.err ? `<p class="db-wait">⚠️ ${esc(dbn.err)}</p>` : ""}
      <div class="st-net2">
        <form class="st-netbox" data-dbn-create><div class="st-netbox-t pri">${msym("add_circle")} Criar sala</div>
<label class="st-fld"><span>Seu nome (produtor)</span><input type="text" name="pd" maxlength="28" required placeholder="Ex.: PD Tohr" value="${esc((saved && saved.pd) || "")}"></label>
          <label class="st-fld"><span>Nome do grupo</span><input type="text" name="name" maxlength="24" required placeholder="Ex.: LUNAVERSE" value="${esc((saved && saved.name) || "")}"></label>
          <label class="st-fld"><span>Jogadores na sala</span>${dbnSlider("max", 4, 2)}</label>
          <p class="st-netbox-n">As regras (integrantes, bots, idols extras, moedas, duração) são escolhidas na sala, antes de começar.</p>
          <button class="st-go sm" type="submit">${msym("cell_tower")} Criar sala &amp; gerar código</button></form>
        <form class="st-netbox" data-dbn-join><div class="st-netbox-t sec">${msym("login")} Entrar na sala</div>
          <label class="st-fld"><span>Código de acesso</span><input class="st-code" type="text" name="code" maxlength="5" required placeholder="EX.: K7M2Q" value="${esc(dbn.joinCode)}" autocapitalize="characters"></label>
<label class="st-fld"><span>Seu nome (produtor)</span><input type="text" name="pd" maxlength="28" required placeholder="Ex.: PD Luna" value="${esc((saved && saved.pd) || "")}"></label>
          <label class="st-fld"><span>Nome do seu grupo</span><input type="text" name="name" maxlength="24" required placeholder="Ex.: STARRY9" value="${esc((saved && saved.name) || "")}"></label>
          <button class="st-go sm ghost" type="submit">${msym("arrow_forward")} Entrar no lobby</button></form>
      </div>
      <div class="st-netinfo"><i></i><div><b>Quem cria a sala roda o jogo</b><small>O anfitrião precisa ficar com a página aberta até o fim da partida.</small></div></div></section>`;
}
const DBN_RULES = [
  ["kind", "Tipo de grupo", DB_KINDS],
  ["size", "Integrantes", [3, 4, 5, 6, 7].map((n) => [n, String(n)])],
  ["rivals", "Grupos de bots", [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n, n ? String(n) : "Nenhum"])],
  ["extra", "Idols extras no leilão", [2, 3, 4, 5].map((n) => [n, `+${n} por grupo`])],
  ["coins", "Moedas iniciais", [50, 100, 150, 200, 300].map((n) => [n, String(n)])],
  ["hide", "Atributos no leilão", [[false, "Visíveis"], [true, "Escondidos até o fim do leilão"]]],
  ["sim", "Tempo de simulação", DB_SIM_OPTS],
  ["trade", "Mercado de trocas", [[0, "Sem trocas"], [60, "1 min"], [120, "2 min"], [180, "3 min"], [300, "5 min"]]],
  ["turn", "Tempo por rodada", [[0, "Sem limite"], [30, "30 s"], [60, "1 min"], [90, "1 min 30 s"], [120, "2 min"], [180, "3 min"]]],
  ["years", "Duração da carreira", DB_YEARS.map((n) => [n, `${n} anos`])],
];
// the room before the game (and while connecting, or after being left out); "" = draw the game itself
function dbNetHtml() {
  if (!dbNet.on) return "";
  if (dbn.err && !DB) return `<section class="panel db-hero"><h2>Sala ${esc(dbNet.room)}</h2><p class="db-wait">⚠️ ${esc(dbn.err)}</p><div class="db-acts"><button class="btn primary" type="button" data-dbn="retry">Tentar de novo</button><button class="btn" type="button" data-dbn="leave">Voltar</button></div></section>`;
  if (DB) return "";
  const L = dbn.lobby;
  if (!L) return `<section class="panel db-hero"><h2>Entrando na sala ${esc(dbNet.room)}…</h2><p class="hint">${dbn.conn === "connected" ? "Conectado. Esperando o anfitrião responder: ele precisa estar com a sala aberta." : `Conectando…${dbn.conn && dbn.conn !== "connecting" && dbn.conn !== "initialized" ? ` (${esc(dbn.conn)}${dbn.connWhy ? `: ${esc(dbn.connWhy)}` : ""})` : ""}`}</p><div class="db-acts"><button class="btn ghost" type="button" data-dbn="leave">Cancelar</button></div></section>`;
  const S = L.setup || {}, host = dbNet.host, n = L.players.length;
  return `<section class="panel db-hero dbn-lobby"><p class="db-kicker">Sala de jogo · ao vivo</p>
      <h2>Sala <span class="dbn-code">${esc(dbNet.room)}</span></h2>
      <p>Mande o link para os amigos: <a href="${esc(dbnLink())}">${esc(dbnLink())}</a> <button class="btn sm ghost" type="button" data-dbn="copy">Copiar link</button></p>
      ${dbn.err ? `<p class="db-wait">⚠️ ${esc(dbn.err)}</p>` : ""}</section>
    <div class="dbn-grid">
      <section class="panel"><div class="panel-head"><h2>Jogadores</h2><span class="pill">${n} de ${dbnMax(L)}</span></div>
        ${host && !L.started ? `<label class="field dbn-maxf"><span>Vagas para jogadores</span>${dbnSlider("max", dbnMax(L), Math.max(2, n), "data-dbn-max")}</label>` : ""}
        <ul class="dbn-players">${L.players.map((p) => `<li><span class="dbn-dot${dbn.here.has(p.pid) ? " on" : ""}" title="${dbn.here.has(p.pid) ? "conectado" : "desconectado"}"></span><b>${esc(p.name)}</b>${p.pd ? ` <small class="dbn-pd">${esc(p.pd)}</small>` : ""}${p.pid === L.host ? ` <small>👑 anfitrião</small>` : ""}${p.pid === dbNet.pid ? ` <small>você</small>` : ""}<span class="dbn-st${p.pid === L.host || p.ready ? " ok" : ""}">${p.pid === L.host ? "cria a sala" : p.ready ? "✓ pronto" : "⏳ não está pronto"}</span></li>`).join("")}</ul>
        <p class="hint">${S.rivals ? `Mais ${plural(Number(S.rivals), "grupo de bots", "grupos de bots")} na geração.` : "Sem bots: só os jogadores."} ${typeof dbLotCalc === "function" ? dbLotCalc(n + Number(S.rivals || 0), Number(S.size) || 5, Number(S.extra) || 3) + "." : ""}</p></section>
      <section class="panel"><div class="panel-head"><h2>Regras</h2></div>
        <div class="db-row dbn-rules">${DBN_RULES.map(([k, l, opts]) => host
          ? k === "years" ? `<label class="field"><span>${l} (anos)</span>${dbYearsSlider("years", Number(S.years) || 8, `data-dbn-rule="years"`)}</label>`
          : `<label class="field"><span>${l}</span><select data-dbn-rule="${k}">${opts.map(([v, t]) => `<option value="${esc(String(v))}"${String(S[k]) === String(v) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`
          : `<div class="field"><span>${l}</span><b>${k === "years" ? `${Number(S.years) || 8} anos` : esc((opts.find(([v]) => String(v) === String(S[k])) || [, "—"])[1])}</b></div>`).join("")}</div>
        <div class="db-acts">${host ? (() => {
          const others = L.players.filter((p) => p.pid !== L.host), ready = others.filter((p) => p.ready).length, all = others.length > 0 && ready === others.length, can = n + Number(S.rivals || 0) >= 2;
          return `<button class="btn primary" type="button" data-dbn="start"${can ? "" : " disabled"}>${all ? "Começar o leilão" : "Forçar o começo"}</button><span class="hint">${!can ? "Chame alguém ou ponha pelo menos 1 grupo de bots." : others.length ? `${ready} de ${others.length} ${others.length === 1 ? "jogador pronto" : "jogadores prontos"}${all ? "" : ": quem não estiver pronto entra assim mesmo"}` : "Ninguém entrou ainda: dá para jogar só contra os bots."}</span>`;
        })() : (() => { const me = L.players.find((p) => p.pid === dbNet.pid), rd = me && me.ready; return `<button class="btn${rd ? "" : " primary"}" type="button" data-dbn="ready">${rd ? "✓ Pronto (desmarcar)" : "Estou pronto"}</button><span class="hint">⏳ Esperando o anfitrião começar.</span>`; })()}
          <button class="btn ghost" type="button" data-dbn="leave">${host ? "Fechar a sala" : "Sair da sala"}</button></div></section>
    </div>`;
}
// the bar on top of the game: the room, who is connected, and a warning when the host is away
function dbNetBarHtml() {
  if (!dbNet.on || !DB) return "";
  const hostOn = dbNet.host || !dbn.lobby || dbn.here.has(dbn.lobby.host);
  // each player and where they are in this step: chose / ready / passed (a green check) or still deciding
  const st = (t, i) => {
    if (DB.phase === "year") return (DB.picks || {})[i] ? ["ok", "✓ escolheu"] : ["", "⏳ escolhendo"];
    if (DB.phase === "reveal" || DB.phase === "year-result") return (DB.ready || {})[i] ? ["ok", "✓ pronto"] : ["", "⏳"];
    if (DB.phase === "auction" && DB.lot) return dbNeed(t) <= 0 ? ["ok", "✓ completo"] : (DB.lot.pass || {})[i] ? ["", "passou"] : DB.lot.lead === i ? ["ok", "na frente"] : ["", ""];
    return ["", ""];
  };
  // who is done in this step (the bots always are), for the count and the progress bar
  const step = DB.phase === "year" ? DB.picks || {} : DB.phase === "reveal" || DB.phase === "year-result" ? DB.ready || {} : null;
  const done = (t, i) => !t.human || t.away || (step ? !!step[i] : dbNeed(t) <= 0);
  const nDone = DB.teams.filter((t, i) => done(t, i)).length, pct = Math.round((nDone / DB.teams.length) * 100);
  const chip = (t, i) => {
    const on = !t.human || dbn.here.has(t.pid), ok = done(t, i), [, l] = st(t, i), me = t.pid === dbNet.pid;
    if (t.away) return `<span class="dbn-chip st-mpc off bot" title="Desconectado: um bot joga por ele até voltar">🤖 <b>${esc(t.name)}</b> <em>(bot no lugar)</em></span>`;
    const cls = !on ? "off" : ok ? "ok" : step ? "wait" : "";
    return `<span class="dbn-chip st-mpc ${cls}" title="${!t.human ? "bot" : on ? "conectado" : "desconectado"}">${!on ? "⌛" : ok ? "" : step ? "⌛" : ""} <b>${esc(t.name)}${me ? " (você)" : ""}</b>${ok ? " ✓" : step && on ? ` <em>(${DB.phase === "year" ? "escolhendo" : "não está pronto"})</em>` : !on ? ` <em>(desconectado)</em>` : l ? ` <em>${l}</em>` : ""}</span>`;
  };
  return `<div class="dbn-bar st-mpbar">
    <div class="st-mp-top"><span class="st-mp-room"><i></i>Sala ${esc(dbNet.room)} ${step ? `(${nDone}/${DB.teams.length} prontos)` : `· ${DB.teams.length} agências`}</span>
      <span class="st-mp-time">${msym("timer")}<span class="db-turn" id="db-turn"></span></span>
      ${step ? `<span class="st-mp-prog"><span><i style="width:${pct}%"></i></span><b>${pct}%</b></span>` : `<span class="st-mp-phase">${DB.phase === "auction" ? `Leilão ao vivo${DB.lot ? ` · lote ${DB.lot.n}` : ""}` : DB.phase === "final" ? "Graduação" : ""}</span>`}</div>
    <div class="st-mp-chips">${DB.teams.map((t, i) => chip(t, i)).join("")}</div>
    <div class="st-mp-acts">${dbNet.host && DB.phase === "auction" && DB.lot ? `<button class="btn sm ghost" type="button" data-db="force" title="Fecha o lote agora: leva quem está na frente">Encerrar o lote</button>` : ""}${dbNet.host && ["year", "reveal", "year-result"].includes(DB.phase) ? `<button class="btn sm ghost" type="button" data-db="force" title="O jogo escolhe por quem falta e segue">Forçar a rodada</button>` : ""}${typeof dbSoundBtn === "function" ? dbSoundBtn() : ""}<button class="btn sm ghost" type="button" data-dbn="copy">Copiar link</button><button class="btn sm ghost" type="button" data-dbn="leave">${dbNet.host ? "Fechar a sala" : "Sair"}</button></div></div>
    ${hostOn ? "" : `<p class="db-wait">⏸️ O anfitrião saiu da sala. A partida continua quando ele voltar (é o navegador dele que roda o jogo).</p>`}
    ${dbn.err ? `<p class="db-wait">⚠️ ${esc(dbn.err)}</p>` : ""}`;
}

// ---------- the clicks
document.addEventListener("submit", (ev) => {
  const c = ev.target.closest && ev.target.closest("[data-dbn-create]"), j = ev.target.closest && ev.target.closest("[data-dbn-join]");
  if (!c && !j) return;
  ev.preventDefault();
  if (c) return dbnCreate(c.name.value.trim().slice(0, 24) || "Meu grupo", c.pd.value.trim().slice(0, 28), Number(c.max.value));
  const code = j.code.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) { toast("O código da sala tem 5 letras ou números."); return; }
  dbn.joinCode = ""; dbnJoin(code, j.name.value.trim().slice(0, 24) || "Grupo", j.pd.value.trim().slice(0, 28));
});
// the sliders show their number while dragged; in the lobby, letting go saves the room's size
document.addEventListener("input", (ev) => { const o = ev.target.closest && ev.target.closest(".dbn-slider"); if (o) o.querySelector("output").textContent = ev.target.value; });
document.addEventListener("change", (ev) => {
  if (ev.target.matches && ev.target.matches("[data-dbn-max]") && dbNet.host && dbn.lobby) { dbn.lobby.max = Math.max(dbn.lobby.players.length, 2, Math.min(DBN_MAX, Number(ev.target.value) || DBN_MAX)); dbnLobby(); dbRender(); return; }
  const s = ev.target.closest && ev.target.closest("[data-dbn-rule]"); if (!s || !dbNet.host || !dbn.lobby) return;
  const k = s.dataset.dbnRule, v = s.value;
  dbn.lobby.setup = { ...dbn.lobby.setup, [k]: k === "hide" ? v === "true" : k === "kind" ? v : Number(v) };
  dbnLobby(); dbRender();
});
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-dbn]"); if (!b) return;
  const act = b.dataset.dbn;
  if (act === "copy") { try { await navigator.clipboard.writeText(dbnLink()); toast("Link da sala copiado."); } catch (e) { toast(dbnLink()); } }
  else if (act === "leave") dbNetLeave();
  else if (act === "retry") { const room = dbNet.room, host = dbNet.host, name = dbn.name; dbn.err = ""; if (host) { const lob = dbn.lobby; dbnConnect(room, true, name).then((ok) => { if (!ok) return; dbn.lobby = lob || { host: dbNet.pid, started: false, players: [{ pid: dbNet.pid, name }], setup: { kind: "girl", size: 5, rivals: 2, lots: 80, coins: 100, hide: false, years: "rand" } }; dbnLobby(); dbRender(); }); } else dbnJoin(room, name); }
  else if (act === "ready" && !dbNet.host && dbn.lobby) { const me = dbn.lobby.players.find((p) => p.pid === dbNet.pid); const v = !(me && me.ready); if (me) me.ready = v; dbnSend("lready", { v }); dbRender(); }
  else if (act === "start" && dbNet.host && dbn.lobby && !dbn.lobby.started) {
    b.disabled = true;
    const L = dbn.lobby, ok = await dbStart({ ...L.setup, name: "" }, L.players.map((p) => ({ pid: p.pid, name: p.name, pd: p.pd })));
    if (!ok) { b.disabled = false; return; }
    L.started = true; dbnLobby(); dbChanged();
  }
});
