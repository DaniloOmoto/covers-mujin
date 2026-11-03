// Polls: validation, and voting through the real route (memory database).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPoll, cleanFolder, isOpen, withVotes } from "../api/_polls.js";

test("enquetes: validação e ids das opções", () => {
  assert.equal(cleanPoll({ id: "enq-1", question: "Qual?", options: ["Só uma"] }), null); // two options at least
  assert.equal(cleanPoll({ id: "Enq 1", question: "Qual?", options: ["a", "b"] }), null);
  const p = cleanPoll({ id: "enq-1", question: "  Qual  anime  depois? ", options: ["Naruto", " ", "Bleach", "One Piece"], closesAt: "2026-11-10T23:00:00-03:00" });
  assert.equal(p.question, "Qual anime depois?");
  assert.deepEqual(p.options, [{ id: "o1", text: "Naruto" }, { id: "o2", text: "Bleach" }, { id: "o3", text: "One Piece" }]);
  assert.equal(p.closesAt, "2026-11-11T02:00:00.000Z");
  // editing keeps the ids (and so the votes); a new option gets a new id
  const e = cleanPoll({ id: "enq-1", question: "Qual anime depois?", options: [{ id: "o1", text: "Naruto Shippuden" }, { id: "o3", text: "One Piece" }, "Frieren"] }, p);
  assert.deepEqual(e.options.map((o) => o.id + ":" + o.text), ["o1:Naruto Shippuden", "o3:One Piece", "o4:Frieren"]);
  assert.equal(e.createdAt, p.createdAt);
  // folders, and up to 40 options
  assert.equal(cleanPoll({ id: "enq-2", question: "Qual?", folder: "Pasta com espaço", options: ["a", "b"] }).folder, undefined);
  const f = cleanPoll({ id: "enq-2", question: "Qual?", folder: "pasta-mama", options: Array.from({ length: 50 }, (_, i) => "Opção " + (i + 1)) });
  assert.equal(f.folder, "pasta-mama"); assert.equal(f.options.length, 40); assert.equal(f.options[39].id, "o40");
  assert.equal("folder" in cleanPoll({ id: "enq-3", question: "Qual?", folder: " ", options: ["a", "b"] }), false);
  assert.equal(cleanFolder({ id: "pasta-1", name: " " }), null);
  assert.deepEqual(Object.keys(cleanFolder({ id: "pasta-1", name: " MAMA  2026 ", desc: "Vote em cada categoria" })), ["id", "name", "desc", "createdAt"]);
});

test("enquetes: aberta, encerrada e contagem", () => {
  const p = { id: "x", question: "?", options: [{ id: "o1", text: "a" }, { id: "o2", text: "b" }], createdAt: "2026-11-01T00:00:00Z" };
  assert.equal(isOpen(p), true);
  assert.equal(isOpen({ ...p, closed: true }), false);
  assert.equal(isOpen({ ...p, closesAt: "2026-11-02T00:00:00Z" }, Date.parse("2026-11-03T00:00:00Z")), false);
  const v = withVotes(p, { o1: "3", o2: "1", lixo: "9" });
  assert.deepEqual([v.options.map((o) => o.votes), v.total], [[3, 1], 4]);
});

test("enquetes: votar uma vez por navegador e poucas vezes por rede", async () => {
  process.env.APP_PASSWORD = "pw";
  const { default: handler } = await import("../api/polls.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers: { "x-forwarded-for": "1.2.3.4", ...headers }, body: body ? JSON.stringify(body) : undefined }, res);
  });
  assert.equal((await call("PUT", "/api/polls?id=enq-t", { poll: { question: "Qual?", options: ["A", "B"] } }))[0], 401);
  const [s1, c] = await call("PUT", "/api/polls?id=enq-t", { poll: { question: "Qual?", options: ["A", "B"] } }, { "x-app-password": "pw" });
  assert.equal(s1, 200); assert.equal(c.poll.total, 0);
  const voter = (n) => "voter-" + String(n).padStart(12, "0");
  const [s2, v] = await call("POST", "/api/polls?id=enq-t", { vote: "o1", voter: voter(1) });
  assert.equal(s2, 200); assert.equal(v.poll.options[0].votes, 1);
  assert.equal((await call("POST", "/api/polls?id=enq-t", { vote: "o2", voter: voter(1) }))[0], 409); // same browser
  await call("POST", "/api/polls?id=enq-t", { vote: "o2", voter: voter(2) });
  await call("POST", "/api/polls?id=enq-t", { vote: "o2", voter: voter(3) });
  assert.equal((await call("POST", "/api/polls?id=enq-t", { vote: "o2", voter: voter(4) }))[0], 429); // 4th from the same network
  assert.equal((await call("POST", "/api/polls?id=enq-t", { vote: "o2", voter: voter(5) }, { "x-forwarded-for": "5.6.7.8" }))[0], 200);
  const [, all] = await call("GET", "/api/polls");
  assert.deepEqual(all.polls[0].options.map((o) => o.votes), [1, 3]);
  // closed: no more votes
  await call("PUT", "/api/polls?id=enq-t", { poll: { ...all.polls[0], closed: true } }, { "x-app-password": "pw" });
  assert.equal((await call("POST", "/api/polls?id=enq-t", { vote: "o1", voter: voter(6) }, { "x-forwarded-for": "9.9.9.9" }))[0], 400);
  assert.equal((await call("DELETE", "/api/polls?id=enq-t", null, { "x-app-password": "pw" }))[0], 200);
  assert.equal((await call("GET", "/api/polls"))[1].polls.length, 0);
  // folders: a poll needs an existing folder; deleting the folder deletes its polls
  const pw = { "x-app-password": "pw" };
  assert.equal((await call("PUT", "/api/polls?id=enq-c1", { poll: { question: "Música do ano", folder: "pasta-mama", options: ["A", "B"] } }, pw))[0], 400);
  assert.equal((await call("PUT", "/api/polls?folder=pasta-mama", { folder: { name: "MAMA 2026" } }, pw))[0], 200);
  assert.equal((await call("PUT", "/api/polls?id=enq-c1", { poll: { question: "Música do ano", folder: "pasta-mama", options: ["A", "B"] } }, pw))[0], 200);
  await call("PUT", "/api/polls?id=enq-solta", { poll: { question: "Avulsa", options: ["A", "B"] } }, pw);
  let [, g] = await call("GET", "/api/polls");
  assert.deepEqual([g.folders.map((x) => x.name), g.polls.length], [["MAMA 2026"], 2]);
  assert.deepEqual((await call("DELETE", "/api/polls?folder=pasta-mama", null, pw))[1].removed, ["enq-c1"]);
  [, g] = await call("GET", "/api/polls");
  assert.deepEqual([g.folders.length, g.polls.map((x) => x.id)], [0, ["enq-solta"]]);
  // results hidden from the public: visitors get no counts (not even after voting); editors see them
  await call("PUT", "/api/polls?id=enq-h", { poll: { question: "Secreta", options: ["A", "B"], results: "hidden" } }, pw);
  const [, hv] = await call("POST", "/api/polls?id=enq-h", { vote: "o1", voter: voter(7) }, { "x-forwarded-for": "4.4.4.4" });
  assert.deepEqual([hv.poll.total, hv.poll.options[0].votes, hv.poll.hiddenResults], [null, undefined, true]);
  [, g] = await call("GET", "/api/polls");
  assert.equal(g.polls.find((x) => x.id === "enq-h").total, null);
  [, g] = await call("GET", "/api/polls", null, pw);
  assert.equal(g.polls.find((x) => x.id === "enq-h").total, 1);
  // a card's choice covers its categories
  await call("PUT", "/api/polls?folder=pasta-x", { folder: { name: "X", results: "hidden" } }, pw);
  await call("PUT", "/api/polls?id=enq-x1", { poll: { question: "Cat", folder: "pasta-x", options: ["A", "B"] } }, pw);
  [, g] = await call("GET", "/api/polls");
  assert.deepEqual([g.polls.find((x) => x.id === "enq-x1").hiddenResults, g.folders[0].results], [true, "hidden"]);
});
