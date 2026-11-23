// Formulários (api/_forms.js and /api/polls?form=)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanForm, cleanAnswers, summarize } from "../api/_forms.js";

const F = { id: "f-1", title: " Pesquisa da live ", questions: [
  { type: "short", text: "Seu nome", required: true },
  { type: "single", text: "Melhor quadro", options: ["Lee Mujin", "Gameplay", ""] },
  { type: "multi", text: "O que você assiste", options: [{ text: "Anime" }, { text: "Dorama" }, { text: "Filme" }] },
  { type: "scale", text: "Nota", max: 7, lo: "ruim", hi: "ótima" },
  { type: "single", text: "Só uma opção", options: ["a"] }, // dropped: a choice needs two
  { type: "long", text: "" }, // dropped: no text
] };

test("formulário: validar perguntas e manter ids ao editar", () => {
  const f = cleanForm(F);
  assert.equal(f.title, "Pesquisa da live");
  assert.deepEqual(f.questions.map((q) => [q.id, q.type]), [["q1", "short"], ["q2", "single"], ["q3", "multi"], ["q4", "scale"]]);
  assert.equal(f.questions[3].max, 5); // 5 or 10
  assert.deepEqual(f.questions[1].options.map((o) => o.id), ["o1", "o2"]);
  assert.equal(f.results, "editors"); assert.equal(f.edit, true);
  // editing: a renamed option keeps its id, a new question gets the next one
  const g = cleanForm({ ...f, questions: [...f.questions.slice(0, 1), { ...f.questions[1], options: [{ id: "o1", text: "Lee Mujin Service" }, { id: "o2", text: "Gameplay" }, "React"] }, { type: "long", text: "Sugestões" }] }, f);
  assert.deepEqual(g.questions.map((q) => q.id), ["q1", "q2", "q5"]);
  assert.deepEqual(g.questions[1].options.map((o) => o.id + ":" + o.text), ["o1:Lee Mujin Service", "o2:Gameplay", "o3:React"]);
  assert.equal(g.createdAt, f.createdAt);
  assert.equal(cleanForm({ id: "f-2", title: "Sem perguntas", questions: [] }), null);
});

test("formulário: respostas e resumo", () => {
  const f = cleanForm(F);
  assert.match(cleanAnswers(f, { q2: "o1" }).error, /Seu nome/);
  const r = cleanAnswers(f, { q1: "  Ana ", q2: "o9", q3: ["o1", "o3", "o1", "x"], q4: 6, extra: 1 });
  assert.deepEqual(r.a, { q1: "Ana", q3: ["o1", "o3"] }); // invalid option and out-of-scale value dropped
  const s = summarize(f, [{ a: { q1: "Ana", q2: "o1", q3: ["o1"], q4: 5 } }, { a: { q1: "Bia", q2: "o1", q3: ["o1", "o2"], q4: 3 } }, { a: { q1: "Caio", q2: "o2" } }]);
  assert.equal(s.total, 3);
  assert.deepEqual(s.questions.q2.counts, { o1: 2, o2: 1 });
  assert.deepEqual(s.questions.q3.counts, { o1: 2, o2: 1, o3: 0 });
  assert.equal(s.questions.q4.avg, 4); assert.equal(s.questions.q4.answered, 2);
  assert.equal("texts" in s.questions.q1, false); // no texts in the public summary
});

test("formulário: rota (criar, responder, mudar a resposta, painel, excluir)", async () => {
  process.env.APP_PASSWORD = "pw";
  const { default: handler } = await import("../api/polls.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined, socket: { remoteAddress: "1.2.3.4" } }, res);
  });
  const pw = { "x-app-password": "pw" };
  assert.equal((await call("PUT", "/api/polls?form=f-live", { form: F }))[0], 401);
  assert.equal((await call("PUT", "/api/polls?form=f-live", { form: F }, pw))[0], 200);
  const v1 = "a".repeat(20), v2 = "b".repeat(20);
  assert.equal((await call("POST", "/api/polls?form=f-live", { voter: v1, answers: { q2: "o1" } }))[0], 400); // name is required
  assert.equal((await call("POST", "/api/polls?form=f-live", { voter: v1, answers: { q1: "Ana", q2: "o1" } }))[0], 200);
  const [, again] = await call("POST", "/api/polls?form=f-live", { voter: v1, answers: { q1: "Ana", q2: "o2" } });
  assert.equal(again.edited, true);
  await call("POST", "/api/polls?form=f-live", { voter: v2, answers: { q1: "Bia", q2: "o2" } });
  // visitors: no answers (results for editors only); editors: every answer
  const [, pub] = await call("GET", "/api/polls?form=f-live");
  assert.equal(pub.form.count, 2); assert.equal("responses" in pub, false); assert.equal("summary" in pub, false);
  const [, ed] = await call("GET", "/api/polls?form=f-live", null, pw);
  assert.deepEqual(ed.responses.map((r) => r.a.q2).sort(), ["o2", "o2"]);
  assert.equal(JSON.stringify(ed).includes(v1), false); // the browser id never goes out
  // public summary
  await call("PUT", "/api/polls?form=f-live", { form: { ...ed.form, results: "public" } }, pw);
  const [, pub2] = await call("GET", "/api/polls?form=f-live");
  assert.deepEqual(pub2.summary.questions.q2.counts, { o1: 0, o2: 2 });
  // in the list of the Enquetes tab
  assert.equal((await call("GET", "/api/polls"))[1].forms.find((f) => f.id === "f-live").count, 2);
  // one answer out, then the whole form
  const [, d1] = await call("DELETE", "/api/polls?form=f-live&resp=" + ed.responses[0].rid, null, pw);
  assert.equal(d1.responses.length, 1);
  await call("PUT", "/api/polls?form=f-live", { form: { ...ed.form, closed: true } }, pw);
  assert.equal((await call("POST", "/api/polls?form=f-live", { voter: "c".repeat(20), answers: { q1: "Caio" } }))[0], 400);
  await call("DELETE", "/api/polls?form=f-live", null, pw);
  assert.equal((await call("GET", "/api/polls?form=f-live"))[0], 404);
});

test("formulário: lista suspensa e opção Outro", () => {
  const f = cleanForm({ id: "f-o", title: "Outro", questions: [
    { type: "select", text: "Estado", options: ["SP", "RJ"], required: true },
    { type: "single", text: "Quadro", options: ["Lee Mujin"], other: true }, // one option + Outro: still a choice
    { type: "multi", text: "Gêneros", options: ["Terror", "RPG"], other: true },
    { type: "single", text: "Só uma", options: ["a"] } ] }); // dropped
  assert.deepEqual(f.questions.map((q) => q.type + (q.other ? "+outro" : "")), ["select", "single+outro", "multi+outro"]);
  const r = cleanAnswers(f, { q1: "o2", q2: "__other:  Gameplay de terror ", q3: ["o1", "__other:Visual novel", "__other:outra", "zz"] });
  assert.deepEqual(r.a, { q1: "o2", q2: "__other:Gameplay de terror", q3: ["o1", "__other:Visual novel"] });
  assert.deepEqual(cleanAnswers(f, { q1: "__other:MG" }).error, "Responda: “Estado”."); // the list has no Outro
  assert.equal(cleanAnswers(f, { q1: "o1", q2: "__other:   " }).a.q2, undefined); // Outro with nothing written
  const s = summarize(f, [r, { a: { q1: "o1", q2: "o1", q3: ["__other:VN"] } }]);
  assert.deepEqual(s.questions.q2.counts, { o1: 1, __other: 1 });
  assert.deepEqual(s.questions.q3.counts, { o1: 1, o2: 0, __other: 2 });
});

test("formulário: ajustes do painel guardados no servidor", async () => {
  process.env.APP_PASSWORD = "pw";
  const { cleanView } = await import("../api/_forms.js");
  assert.deepEqual(cleanView({ q: { q1: { off: 1, split: ["kai", "kai", ""], merge: [["a", "b"], ["x"]], ignore: ["a|b"], rename: { "g": "Kai (TXT)", "h": "" } }, zz: { off: true }, q2: {} } }),
    { q: { q1: { off: true, split: ["kai"], merge: [["a", "b"]], ignore: ["a|b"], rename: { g: "Kai (TXT)" } } } });
  const { default: handler } = await import("../api/polls.js");
  const call = (method, url, body, headers = {}) => new Promise((ok) => {
    const res = { statusCode: 200, setHeader() {}, end(b) { ok([this.statusCode, JSON.parse(b)]); } };
    handler({ method, url, query: Object.fromEntries(new URL(url, "http://x").searchParams), headers, body: body ? JSON.stringify(body) : undefined, socket: { remoteAddress: "1.2.3.9" } }, res);
  });
  const pw = { "x-app-password": "pw" };
  await call("PUT", "/api/polls?form=f-view", { form: F }, pw);
  assert.equal((await call("PUT", "/api/polls?form=f-view&view=1", { view: { q: { q1: { off: true } } } }))[0], 401);
  assert.deepEqual((await call("PUT", "/api/polls?form=f-view&view=1", { view: { q: { q1: { rename: { kai: "Kai" } } } } }, pw))[1].view, { q: { q1: { rename: { kai: "Kai" } } } });
  assert.deepEqual((await call("GET", "/api/polls?form=f-view", null, pw))[1].view, { q: { q1: { rename: { kai: "Kai" } } } });
  assert.equal("view" in (await call("GET", "/api/polls?form=f-view"))[1], false); // visitors don't get it
  await call("DELETE", "/api/polls?form=f-view", null, pw);
});
