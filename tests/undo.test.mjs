// "Desfazer" in Modificações: a change can be put back while nothing touched it again afterwards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { redis, EP_KEY } from "../api/_lib.js";
import { LOG_KEY } from "../api/_log.js";

process.env.APP_PASSWORD = "pw";
const pw = { "x-app-password": "pw" };
const route = async (name) => (await import(`../api/${name}.js`)).default;
const call = (handler, method, url, body, headers = pw) => new Promise((ok) => {
  const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
  handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined }, res);
});
const lastEntry = async () => JSON.parse((await redis().lrange(LOG_KEY, 0, 0))[0]);
const ep = (guest) => ({ num: 900, guest, liveDate: "2026-11-01", covers: [{ artist: "IU", song: "Love wins all" }] });

test("desfazer: episódio editado volta como era, e o desfazer também pode ser desfeito", async () => {
  const eps = await route("episodes"), log = await route("log");
  await call(eps, "PUT", "/api/episodes?id=ep-900", { episode: ep("Crush") });
  await call(eps, "PUT", "/api/episodes?id=ep-900", { episode: ep("Sam Kim") });
  const edit = await lastEntry();
  const [, list] = await call(log, "GET", "/api/log?limit=5");
  assert.equal(list.entries.find((e) => e.id === edit.id).canUndo, true);
  assert.equal((await call(log, "POST", "/api/log?undo=" + edit.id))[0], 200);
  assert.equal(JSON.parse(await redis().hget(EP_KEY, "ep-900")).guest, "Crush");
  assert.equal((await call(log, "POST", "/api/log?undo=" + edit.id))[0], 410); // only once
  const undo = await lastEntry();
  assert.equal(undo.action, "desfeito");
  assert.equal((await call(log, "POST", "/api/log?undo=" + undo.id))[0], 200); // redo
  assert.equal(JSON.parse(await redis().hget(EP_KEY, "ep-900")).guest, "Sam Kim");
});

test("desfazer: recusa se o item mudou de novo depois; exclusão volta; sem senha não", async () => {
  const eps = await route("episodes"), log = await route("log");
  await call(eps, "PUT", "/api/episodes?id=ep-901", { episode: { ...ep("A"), num: 901 } });
  const first = await lastEntry();
  await call(eps, "PUT", "/api/episodes?id=ep-901", { episode: { ...ep("B"), num: 901 } });
  assert.equal((await call(log, "POST", "/api/log?undo=" + first.id))[0], 409);
  await call(eps, "DELETE", "/api/episodes?id=ep-901");
  const del = await lastEntry();
  assert.equal((await call(log, "POST", "/api/log?undo=" + del.id, null, {}))[0], 401);
  assert.equal((await call(log, "POST", "/api/log?undo=" + del.id))[0], 200);
  assert.equal(JSON.parse(await redis().hget(EP_KEY, "ep-901")).guest, "B");
});

test("desfazer: enquete excluída volta com os votos; agenda volta", async () => {
  const polls = await route("polls"), log = await route("log"), settings = await route("settings");
  await call(polls, "PUT", "/api/polls?id=enq-u", { poll: { question: "Qual?", options: ["A", "B"] } });
  await call(polls, "POST", "/api/polls?id=enq-u", { vote: "o2", voter: "voter-undo-0000000001" }, { "x-forwarded-for": "9.8.7.6" });
  await call(polls, "DELETE", "/api/polls?id=enq-u");
  assert.equal((await call(log, "POST", "/api/log?undo=" + (await lastEntry()).id))[0], 200);
  const [, g] = await call(polls, "GET", "/api/polls");
  assert.deepEqual(g.polls.find((p) => p.id === "enq-u").options.map((o) => o.votes), [0, 1]);
  const week = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"].map((date) => ({ date, off: false, start: "13:00", end: "00:00", items: ["A"] }));
  await call(settings, "PUT", "/api/settings", { agenda: { week, links: [], contents: [] } });
  await call(settings, "PUT", "/api/settings", { agenda: { week: week.map((d) => ({ ...d, items: ["B"] })), links: [], contents: [] } });
  assert.equal((await call(log, "POST", "/api/log?undo=" + (await lastEntry()).id))[0], 200);
  assert.deepEqual((await call(settings, "GET", "/api/settings"))[1].agenda.week[0].items, ["A"]);
});
