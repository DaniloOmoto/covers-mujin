// ---- App ----
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// an artist's other names (editor-defined, "아이유" for IU) count as the artist: the key is the main name's
const artistKey0 = (a) => normText(a).replace(/\s+/g, " ");
const artistKey = (a) => { const k = artistKey0(a); return (state.aliasOf && state.aliasOf.get(k)) || k; };
function setArtistAliases(list) {
  state.artistAliases = Array.isArray(list) ? list : [];
  state.aliasOf = new Map(); state.aliasNames = new Map();
  for (const e of state.artistAliases) {
    const k = artistKey0(e.name); state.aliasNames.set(k, e);
    for (const a of e.aliases) { const ak = artistKey0(a); if (ak && ak !== k) state.aliasOf.set(ak, k); }
  }
}
const songKey = (s) => normText(s).replace(/[^\p{L}\p{N}]+/gu, "");
const fmtDate = (iso) => { if (!iso) return "—"; const [y, m, d] = iso.split("-"); return d + "/" + m + "/" + y; };
const nf = new Intl.NumberFormat("pt-BR");
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
// The spreadsheet library (SheetJS, ~900 KB) is only needed to import or export: load it on first use.
let xlsxLoading = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxLoading) xlsxLoading = new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    s.onload = () => (window.XLSX ? ok(window.XLSX) : fail(new Error("xlsx")));
    s.onerror = () => { xlsxLoading = null; fail(new Error("xlsx")); };
    document.head.appendChild(s);
  });
  return xlsxLoading;
}
// localStorage that never throws (private windows, blocked storage)
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let toastT;
function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2800); }

const state = {
  eps: new Map(),        // id -> episode
  loaded: false,
  aliasOf: new Map(), aliasNames: new Map(), artistAliases: [], // artists' other names (setArtistAliases)
  db: null, col: null,
  kind: "artists", filter: "all", period: "all", page: 1, rSort: "count", listMode: "pages", scrollCount: 20, listKey: "", countFeat: true, rSearch: "", rLimit: 40, openKey: null,
  eSearch: "", eSort: "seq-desc", editing: null, confirmDel: null,
  importData: null, importing: false,
  pw: "", canEdit: false, playing: null,
  groups: new Map(), groupsLoaded: false, gEdit: null, gDraft: null, gSearch: "", gSort: "progress", gFilter: "all", gOpen: null,
};
try { state.pw = localStorage.getItem("mujin_pw") || ""; state.canEdit = !!state.pw; } catch (e) {}

// ---------- storage ----------
// Older rows have no `feat` flag: a row repeating the song right above it is a feat.
function withFeat(covers) {
  return (covers || []).map((c, i, arr) => {
    if (typeof c.feat === "boolean") return c;
    const prev = arr[i - 1];
    return { ...c, feat: !!(prev && songKey(c.song) && songKey(c.song) === songKey(prev.song)) };
  });
}
function sanitizeEp(ep) {
  const vodUrl = String(ep.vodUrl || "").trim();
  return {
    num: ep.num == null || ep.num === "" ? null : Number(ep.num),
    guest: String(ep.guest || "").trim(),
    liveDate: ep.liveDate || "",
    videoDate: ep.videoDate || "",
    ...(vodUrl ? { vodUrl } : {}),
    covers: withFeat(ep.covers).map((c) => ({ artist: String(c.artist || "").trim(), song: String(c.song || "").trim(), intl: !!c.intl, feat: !!c.feat })).filter((c) => c.artist),
    seq: Number(ep.seq) || 0,
  };
}
const edUrl = (u) => (state.pw && !/[?&]ed=1(&|$)/.test(u) ? u + (u.includes("?") ? "&" : "?") + "ed=1" : u);
async function api(path, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  if (state.pw) headers["x-app-password"] = state.pw;
  // the name shown in "Modificações" (encoded: headers only take plain characters)
  if (state.pw && typeof editorName === "function" && editorName()) headers["x-editor"] = encodeURIComponent(editorName());
  // an editor's reads skip Vercel's cache (see readCache in api/_lib.js)
  if (state.pw && (!opts.method || opts.method === "GET")) path = edUrl(path);
  const r = await fetch(path, { ...opts, headers });
  let body = null; try { body = await r.json(); } catch (e) {}
  if (!r.ok) {
    const err = new Error((body && body.error) || "Erro " + r.status); err.status = r.status;
    if (r.status === 401) setAuth("");
    throw err;
  }
  return body;
}
async function writeEp(id, ep, oldId) {
  const data = sanitizeEp(ep);
  const res = await api("/api/episodes?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ episode: data, oldId }) });
  if (oldId && oldId !== id) state.eps.delete(oldId);
  state.eps.set(id, { ...res.episode, id, covers: withFeat(res.episode.covers) });
  render();
}
async function deleteEp(id) {
  await api("/api/episodes?id=" + encodeURIComponent(id), { method: "DELETE" });
  state.eps.delete(id); render();
}
function errMsg(e) {
  if (e && e.status === 401) return "Senha incorreta ou expirada. Entre de novo para editar.";
  if (e && (e.status === 400 || e.status === 503)) return e.message;
  return "Não foi possível salvar agora. Confira sua conexão e tente de novo.";
}
async function loadEpisodes(boot = !state.loaded) {
  try {
    const res = await api(boot ? "/api/episodes?boot=1" : "/api/episodes");
    const m = new Map();
    for (const e of res.episodes || []) m.set(e.id, { ...e, covers: withFeat(e.covers) });
    state.eps = m; state.loaded = true; state.loadError = false;
    if (res.groups) {
      state.groups = new Map((res.groups || []).map((g) => [g.id, g]));
      state.groupsLoaded = true;
    }
    if (res.artistAliases) setArtistAliases(res.artistAliases);
    if (res.marathon) {
      state.mara = { skip: new Map((res.marathon.skip || []).map((s) => [s.n, s.note || ""])), lastEp: res.marathon.lastEp || 0 };
    }
    const n = $("#store-notice");
    if (res.storage === "memory") {
      n.hidden = false; n.className = "notice warn";
      n.innerHTML = "<b>O banco de dados não está conectado.</b> O que aparece aqui fica só na memória temporária do servidor e some sozinho. Na Vercel, conecte o Redis (Upstash) ao projeto em Storage e faça um Redeploy. Depois, carregue os episódios de novo.";
    } else if (!state.loadError) n.hidden = true;
  } catch (e) {
    state.loaded = true; state.loadError = true;
    const n = $("#store-notice"); n.hidden = false; n.className = "notice warn";
    n.textContent = "Não consegui carregar os episódios. Confira a conexão com o banco (veja o README) e recarregue a página.";
  }
  render();
}
async function loadGroups(force = false) {
  if (!force && state.groupsLoaded && state.groups.size > 0) return;
  try {
    const res = await api("/api/groups");
    state.groups = new Map((res.groups || []).map((g) => [g.id, g]));
  } catch (e) { /* keep what we have */ }
  state.groupsLoaded = true;
  renderGroups(); renderDups();
  if (!$("#v-artista").hidden) { renderArtist(); hydrateArt(); }
  if (!$("#v-conexoes").hidden) { renderConnections(); hydrateArt(); }
}
async function saveGroup(id, g) {
  const res = await api("/api/groups?id=" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ group: g }) });
  state.groups.set(id, res.group);
}
async function removeGroup(id) {
  await api("/api/groups?id=" + encodeURIComponent(id), { method: "DELETE" });
  state.groups.delete(id);
}
async function seedGroups() {
  const r = await fetch("/data/seed-groups.json"); if (!r.ok) throw new Error("Não encontrei a lista sugerida.");
  const list = await r.json();
  await api("/api/groups", { method: "POST", body: JSON.stringify({ groups: list }) });
  await loadGroups(true);
  toast(`${list.length} grupos carregados. Confira as listas de integrantes.`);
}
function setAuth(pw) {
  state.pw = pw; state.canEdit = !!pw;
  try { if (pw) localStorage.setItem("mujin_pw", pw); else localStorage.removeItem("mujin_pw"); } catch (e) {}
  renderAuth(); render();
  if (typeof renderPolls === "function") renderPolls();
  if (pw && typeof favSync === "function") favSync(); // the editor mode's favorites live on the server
  if (typeof loadAgenda === "function" && state.agLoaded) loadAgenda(); // editors also get the scheduled week and banners
  try { if (window.Sentry) window.Sentry.setUser({ id: state.canEdit ? "editor" : "viewer" }); } catch (e) {}
  if (pw && !$("#v-planilha").hidden) loadBackups();
}
function renderAuth() {
  document.body.classList.toggle("can-edit", state.canEdit);
  const el = $("#auth");
  if (state.canEdit) el.innerHTML = `<span class="auth-state on">Editando</span><button class="btn sm ghost" type="button" data-act="logout" title="Sair do modo editor">Sair</button>`;
  else if (state.loginOpen) el.innerHTML = `<form id="login-form" class="login"><input type="password" id="login-pw" placeholder="Senha" aria-label="Senha para editar" autocomplete="current-password"><button class="btn sm primary" type="submit">Entrar</button><button class="btn sm ghost" type="button" data-act="login-cancel">Cancelar</button><span class="err" id="login-err"></span></form>`;
  else el.innerHTML = `<span class="auth-state">Somente leitura</span><button class="btn sm" type="button" data-act="login" title="Entrar para editar"><svg class="i auth-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span class="auth-long">Entrar para editar</span><span class="auth-short">Entrar</span></button>`;
}
async function doLogin(pw) {
  const prev = state.pw; state.pw = pw;
  try { await api("/api/login", { method: "POST" }); state.loginOpen = false; setAuth(pw); toast("Pronto, você pode editar."); }
  catch (e) { state.pw = prev; const er = $("#login-err"); if (er) er.textContent = e.status === 401 ? "Senha incorreta." : e.message; }
}

// ---------- derived ----------
function allEpisodes() { return [...state.eps.values()]; }
function pickSpelling(map) { let best = null, bc = -1; for (const [n, c] of map) if (c > bc) { best = n; bc = c; } return best; }
const bySeqDesc = (x, y) => (y.ep.seq || 0) - (x.ep.seq || 0);

// One "performance" = a song sung in an episode: the main artist row plus its feat rows.
function performances(ep) {
  const out = [];
  for (const c of ep.covers || []) {
    const last = out[out.length - 1];
    if (c.feat && last) { last.feats.push(c); continue; }
    out.push({ ep, song: c.song, main: c, feats: [] });
  }
  return out;
}

function aggregateArtists(eps = allEpisodes()) {
  const m = new Map();
  for (const ep of eps) {
    for (const c of ep.covers || []) {
      const k = artistKey(c.artist); if (!k) continue;
      let a = m.get(k);
      if (!a) { a = { key: k, spellings: new Map(), main: 0, feat: 0, intl: false, items: [], epIds: new Set() }; m.set(k, a); }
      a.spellings.set(c.artist, (a.spellings.get(c.artist) || 0) + 1);
      if (c.feat) a.feat++; else a.main++;
      a.intl = a.intl || !!c.intl; a.epIds.add(ep.id);
      a.items.push({ song: c.song, ep, feat: !!c.feat });
    }
  }
  for (const a of m.values()) {
    const al = state.aliasNames && state.aliasNames.get(a.key);
    a.name = al ? al.name : pickSpelling(a.spellings); a.aliases = al ? al.aliases : [];
    a.items.sort(bySeqDesc);
  }
  return [...m.values()];
}

function aggregateSongs(eps = allEpisodes()) {
  const m = new Map();
  for (const ep of eps) {
    for (const p of performances(ep)) {
      const sk = songKey(p.song); if (!sk) continue;
      const k = sk + "|" + artistKey(p.main.artist);
      let s = m.get(k);
      if (!s) { s = { key: k, titles: new Map(), artists: new Map(), featNames: new Map(), count: 0, intl: false, items: [] }; m.set(k, s); }
      s.titles.set(p.song, (s.titles.get(p.song) || 0) + 1);
      s.artists.set(p.main.artist, (s.artists.get(p.main.artist) || 0) + 1);
      for (const f of p.feats) { const fk = artistKey(f.artist); if (!s.featNames.has(fk)) s.featNames.set(fk, f.artist); }
      s.count++; s.intl = s.intl || !!p.main.intl;
      s.items.push({ ep });
    }
  }
  for (const s of m.values()) { s.title = pickSpelling(s.titles); s.artist = pickSpelling(s.artists); s.feats = [...s.featNames.values()]; s.items.sort(bySeqDesc); }
  return [...m.values()];
}
function epLabel(ep) { return ep.num != null ? "Ep. " + ep.num : "Especial"; }
const byName = (x, y) => x.localeCompare(y, "pt", { sensitivity: "base" });
