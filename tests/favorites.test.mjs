// Favorites of the editor mode, saved on the server (api/settings.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFavs, cleanSpLayout } from "../api/settings.js";

test("favoritos: adicionar e tirar sem desfazer o que outro aparelho salvou", () => {
  assert.deepEqual(applyFavs(null, { add: ["ep-1", "ep-2"] }), ["ep-1", "ep-2"]);
  assert.deepEqual(applyFavs(["ep-1", "ep-2"], { add: ["ep-3"], remove: ["ep-1"] }), ["ep-2", "ep-3"]);
  assert.deepEqual(applyFavs(["ep-1"], { add: ["ep-1", "<script>", 5, "a b"] }), ["ep-1"]); // repeated and invalid ids ignored
  assert.deepEqual(applyFavs(["ep-1", "lixo inválido"], null), ["ep-1"]);
});

test("favoritos: a rota pede a senha e guarda no banco", async () => {
  process.env.APP_PASSWORD = "pw";
  const { default: handler } = await import("../api/settings.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  const pw = { "x-app-password": "pw" };
  assert.equal((await call("GET", "/api/settings?favs=1"))[0], 401);
  assert.equal((await call("PUT", "/api/settings", { favs: { add: ["ep-9"] } }))[0], 401);
  assert.deepEqual((await call("PUT", "/api/settings", { favs: { add: ["ep-9", "ep-10"] } }, pw))[1].favs, ["ep-9", "ep-10"]);
  await call("PUT", "/api/settings", { favs: { remove: ["ep-9"] } }, pw);
  assert.deepEqual((await call("GET", "/api/settings?favs=1", null, pw))[1].favs, ["ep-10"]);
  // the public settings don't carry them
  assert.equal("favs" in (await call("GET", "/api/settings"))[1], false);
});

test("IU's Palette: preencher um episódio, validar o vídeo e não apagar os outros", async () => {
  const { default: handler, cleanPalette } = await import("../api/settings.js");
  assert.deepEqual(cleanPalette({ "21": { iu: " Celebrity ", yt: "https://evil.example/x", guestDuet: true }, lixo: { iu: "x" }, "22": {} }), { "21": { iu: "Celebrity" } });
  assert.deepEqual(cleanPalette({ "32": { iu: "Palette", iuDuet: 1 } }), { "32": { iu: "Palette", iuDuet: true } });
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  const pw = { "x-app-password": "pw" };
  assert.equal((await call("PUT", "/api/settings", { palette: { ep: "21", data: { iu: "Hurt" } } }))[0], 401);
  await call("PUT", "/api/settings", { palette: { ep: "21", data: { iu: "Hurt", guest: "Celebrity", yt: "https://www.youtube.com/watch?v=MSQhnXRdECs" } } }, pw);
  await call("PUT", "/api/settings", { palette: { ep: "31", data: { iu: "ELEVEN" } } }, pw);
  const [, g] = await call("GET", "/api/settings");
  assert.deepEqual(Object.keys(g.palette), ["21", "31"]);
  assert.equal(g.palette["21"].guest, "Celebrity");
  assert.equal((await call("PUT", "/api/settings", { palette: { ep: "../x", data: {} } }, pw))[0], 400);
  // a new episode, then deleted (empty data)
  await call("PUT", "/api/settings", { palette: { ep: "35", data: { name: "Novo convidado", date: "2026-10-01", date2: "x", iu: "Love wins all" } } }, pw);
  assert.deepEqual((await call("GET", "/api/settings"))[1].palette["35"], { iu: "Love wins all", name: "Novo convidado", date: "2026-10-01" });
  await call("PUT", "/api/settings", { palette: { ep: "35", data: {} } }, pw);
  assert.equal("35" in (await call("GET", "/api/settings"))[1].palette, false);
});

test("Programação especial: validar, criar, editar e excluir", async () => {
  const { default: handler, cleanSpecial } = await import("../api/settings.js");
  assert.equal(cleanSpecial({ id: "sp-abc", title: "", date: "2026-11-28" }), null);
  const e = cleanSpecial({ id: "sp-mama1", type: "award", title: " MAMA  2026 ", date: "2026-11-28", start: "18:00", end: "25:00", img: "javascript:x", buttons: [{ label: "Votar", url: "#enquetes/pasta-mama" }, { label: "Mau", url: "javascript:alert(1)" }] });
  assert.deepEqual([e.title, e.start, e.end, e.img, e.buttons.length, e.export, e.showFrom], ["MAMA 2026", "18:00", undefined, undefined, 1, true, 7]);
  assert.equal(cleanSpecial({ id: "sp-fest", title: "Festival", date: "2026-11-28", endDate: "2026-11-30" }).endDate, "2026-11-30");
  assert.equal(cleanSpecial({ id: "sp-fest", title: "Festival", date: "2026-11-28", endDate: "2026-11-27" }).endDate, undefined); // before the start
  assert.equal(cleanSpecial({ id: "sp-fest", title: "Festival", date: "2026-11-28", endDate: "2027-03-01" }).endDate, undefined); // too long
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: {}, headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  const pw = { "x-app-password": "pw" };
  assert.equal((await call("PUT", "/api/settings", { special: { event: e } }))[0], 401);
  await call("PUT", "/api/settings", { special: { event: { id: "sp-gta", type: "game", title: "GTA VI", date: "2027-05-26" } } }, pw);
  await call("PUT", "/api/settings", { special: { event: e } }, pw);
  let [, g] = await call("GET", "/api/settings");
  assert.deepEqual(g.specials.map((x) => x.id), ["sp-mama1", "sp-gta"]); // sorted by date
  await call("PUT", "/api/settings", { special: { event: { ...e, title: "MAMA 2026 ao vivo" } } }, pw);
  await call("PUT", "/api/settings", { special: { del: "sp-gta" } }, pw);
  [, g] = await call("GET", "/api/settings");
  assert.deepEqual(g.specials.map((x) => x.title), ["MAMA 2026 ao vivo"]);
});

test("Programação especial: enviar capa (sem Blob, fica junto do evento)", async () => {
  const { default: handler, cleanSpecial } = await import("../api/settings.js");
  const call = (body, headers = { "x-app-password": "pw" }) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method: "PUT", url: "/api/settings", query: {}, headers, body: JSON.stringify(body) }, res);
  });
  const img = "data:image/jpeg;base64," + "A".repeat(400);
  assert.equal((await call({ upload: { data: img } }, {}))[0], 401);
  assert.equal((await call({ upload: { data: "data:text/html;base64,AAAA" } }))[0], 400);
  const [st, j] = await call({ upload: { data: img } });
  assert.deepEqual([st, j.url, j.stored], [200, img, "inline"]);
  assert.equal(cleanSpecial({ id: "sp-up1", title: "X", date: "2026-12-01", img }).img, img);
});

test("Programação especial: empilhados ou carrossel", async () => {
  assert.deepEqual(cleanSpLayout(null), { mode: "stack", secs: 8 });
  assert.deepEqual(cleanSpLayout({ mode: "carousel", secs: 2 }), { mode: "carousel", secs: 4 });
  assert.deepEqual(cleanSpLayout({ mode: "x", secs: 99 }), { mode: "stack", secs: 30 });
  process.env.APP_PASSWORD = "pw";
  const { default: handler } = await import("../api/settings.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: {}, headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  assert.equal((await call("PUT", "/api/settings", { spLayout: { mode: "carousel" } }))[0], 401);
  assert.deepEqual((await call("PUT", "/api/settings", { spLayout: { mode: "carousel", secs: 6 } }, { "x-app-password": "pw" }))[1].spLayout, { mode: "carousel", secs: 6 });
  assert.deepEqual((await call("GET", "/api/settings"))[1].spLayout, { mode: "carousel", secs: 6 });
});

test("Agenda: arquivo de semanas e semana agendada", async () => {
  process.env.APP_PASSWORD = "pw";
  const { default: handler, brNow } = await import("../api/settings.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  const pw = { "x-app-password": "pw" };
  const wk = (mon, item) => Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.parse(mon + "T12:00:00Z") + i * 864e5).toISOString().slice(0, 10), off: i > 0, start: i ? "" : "20:00", end: "", items: i ? [] : [item] }));
  await call("PUT", "/api/settings", { agenda: { week: wk("2026-11-02", "Gameplay: GTA VI"), links: [], contents: [] } }, pw);
  await call("PUT", "/api/settings", { agenda: { week: wk("2026-11-09", "Anime: Frieren"), links: [], contents: [] } }, pw);
  const arch = (await call("GET", "/api/settings?archive=1"))[1].weeks;
  assert.deepEqual(arch.slice(0, 2).map((w) => w[0].date), ["2026-11-09", "2026-11-02"]);
  assert.equal(arch[1][0].items[0], "Gameplay: GTA VI");
  // schedule: refused in the past, hidden from visitors, published when its time comes
  assert.equal((await call("PUT", "/api/settings", { agSched: { at: "2020-01-01T10:00", week: wk("2026-11-16", "x") } }, pw))[0], 400);
  assert.equal((await call("PUT", "/api/settings", { agSched: { at: "2099-01-01T10:00", week: wk("2026-11-16", "Filme: Duna") } }))[0], 401);
  assert.equal((await call("PUT", "/api/settings", { agSched: { at: "2099-01-01T10:00", week: wk("2026-11-16", "Filme: Duna") } }, pw))[0], 200);
  assert.equal("agSched" in (await call("GET", "/api/settings"))[1], false);
  assert.equal((await call("GET", "/api/settings", null, pw))[1].agSched.at, "2099-01-01T10:00");
  assert.equal((await call("GET", "/api/settings"))[1].agenda.week[0].date, "2026-11-09");
  const { redis, SETTINGS_KEY } = await import("../api/_lib.js");
  await redis().hset(SETTINGS_KEY, { agsched: JSON.stringify({ at: "2020-01-01T10:00", week: wk("2026-11-16", "Filme: Duna") }) }); // its time came
  const g = (await call("GET", "/api/settings"))[1];
  assert.equal(g.agenda.week[0].date, "2026-11-16");
  assert.equal((await call("GET", "/api/settings", null, pw))[1].agSched, null);
  assert.equal((await call("GET", "/api/settings?archive=1"))[1].weeks[0][0].date, "2026-11-16");
  // cancel
  await call("PUT", "/api/settings", { agSched: { at: "2099-01-01T10:00", week: wk("2026-11-23", "x") } }, pw);
  await call("PUT", "/api/settings", { agSched: null }, pw);
  assert.equal((await call("GET", "/api/settings", null, pw))[1].agSched, null);
  // a scheduled banner: only editors see it before its time
  await call("PUT", "/api/settings", { special: { event: { id: "sp-later", type: "game", title: "Depois", date: "2099-02-01", pubAt: "2099-01-01T09:00" } } }, pw);
  assert.equal((await call("GET", "/api/settings"))[1].specials.some((e) => e.id === "sp-later"), false);
  assert.equal((await call("GET", "/api/settings", null, pw))[1].specials.find((e) => e.id === "sp-later").pubAt, "2099-01-01T09:00");
  assert.match(brNow(new Date("2026-11-23T15:30:00Z")), /^2026-11-23T12:30$/);
});

test("Artistas: outros nomes (alias)", async () => {
  process.env.APP_PASSWORD = "pw";
  const { cleanArtistAliases } = await import("../api/_lib.js");
  assert.deepEqual(cleanArtistAliases([{ name: "IU", aliases: ["아이유", "iu", "아이유", " Lee Ji-eun "] }, { name: "Outro", aliases: ["아이유"] }, { name: "Vazio", aliases: [] }]), [{ name: "IU", aliases: ["아이유", "Lee Ji-eun"] }]);
  const { default: handler } = await import("../api/settings.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: {}, headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  const pw = { "x-app-password": "pw" };
  assert.equal((await call("PUT", "/api/settings", { artistAlias: { name: "IU", aliases: ["아이유"] } }))[0], 401);
  assert.deepEqual((await call("PUT", "/api/settings", { artistAlias: { name: "IU", aliases: ["아이유", "Lee Ji-eun"] } }, pw))[1].artistAliases, [{ name: "IU", aliases: ["아이유", "Lee Ji-eun"] }]);
  const [st, j] = await call("PUT", "/api/settings", { artistAlias: { name: "Sunmi", aliases: ["아이유"] } }, pw);
  assert.equal(st, 400); assert.match(j.error, /IU/);
  await call("PUT", "/api/settings", { artistAlias: { name: "iu", aliases: ["아이유"] } }, pw); // same artist, other case: replaces
  assert.deepEqual((await call("GET", "/api/settings"))[1].artistAliases, [{ name: "iu", aliases: ["아이유"] }]);
  await call("PUT", "/api/settings", { artistAlias: { name: "IU", aliases: [] } }, pw);
  assert.deepEqual((await call("GET", "/api/settings"))[1].artistAliases, []);
});

test("Agenda: ordem dos blocos", async () => {
  const { cleanAgLayout, AG_BLOCKS } = await import("../api/settings.js");
  assert.deepEqual(cleanAgLayout(null), { order: AG_BLOCKS, hidden: [] });
  assert.deepEqual(cleanAgLayout({ order: ["week", "links", "week", "x"], hidden: ["videos", "week", "nada"] }), { order: ["week", "links", "status", "videos", "specials", "reacts"], hidden: ["videos"] });
  process.env.APP_PASSWORD = "pw";
  const { default: handler } = await import("../api/settings.js");
  const call = (method, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url: "/api/settings", query: {}, headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  assert.equal((await call("PUT", { agLayout: { order: ["reacts"] } }))[0], 401);
  await call("PUT", { agLayout: { order: ["week", "links"], hidden: ["status"] } }, { "x-app-password": "pw" });
  assert.deepEqual((await call("GET"))[1].agLayout, { order: ["week", "links", "status", "videos", "specials", "reacts"], hidden: ["status"] });
});

test("Reacts: status Dropado e a data", async () => {
  const { cleanAgenda } = await import("../api/_lib.js");
  const week = Array.from({ length: 7 }, (_, i) => ({ date: "2026-11-" + String(16 + i), off: true, items: [] }));
  const a = cleanAgenda({ week, links: [], contents: [{ id: "c1", type: "Anime", name: "X", status: "dropped", progress: "Ep. 4", dropped: "2026-11-20" }, { id: "c2", type: "Anime", name: "Y", status: "nada" }] });
  assert.equal(a.contents[0].status, "dropped"); assert.equal(a.contents[0].dropped, "2026-11-20");
  assert.equal(a.contents[1].status, "todo");
});

test("Visitas: contar sem guardar quem e ler com a senha", async () => {
  process.env.APP_PASSWORD = "pw";
  const { default: handler } = await import("../api/settings.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, b ? JSON.parse(b) : null]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined }, res);
  });
  await call("POST", "/api/settings?hit=1", { v: "agenda", first: true });
  await call("POST", "/api/settings?hit=1", { v: "ranking" });
  await call("POST", "/api/settings?hit=1", { v: "agenda" });
  await call("POST", "/api/settings?hit=1", { v: "<script>" }); // not a section: ignored
  assert.equal((await call("GET", "/api/settings?stats=1"))[0], 401);
  const [, j] = await call("GET", "/api/settings?stats=1&days=7", null, { "x-app-password": "pw" });
  assert.equal(j.days.length, 7);
  const t = j.days[6];
  assert.equal(t.views, 3); assert.equal(t.visitors, 1); assert.deepEqual(t.v, { agenda: 2, ranking: 1 });
});
