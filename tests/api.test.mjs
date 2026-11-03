// Backend validation of groups (runs without a database).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanGroup, cleanMarathon, cleanAgenda } from "../api/_lib.js";
const base = { id: "g-ive", name: "IVE", members: [{ name: "Liz" }] };

test("grupo: ano de estreia e origem são opcionais e validados", () => {
  const g = cleanGroup({ ...base, debut: "2021", debutSource: "wikidata:Q109375061:P2031" });
  assert.equal(g.debut, 2021);
  assert.equal(g.debutSource, "wikidata:Q109375061:P2031");
  assert.equal("debut" in cleanGroup({ ...base, debut: 1800 }), false);
  assert.equal("debut" in cleanGroup({ ...base, debut: "abc" }), false);
  assert.equal("debutSource" in cleanGroup({ ...base, debutSource: "x" }), false); // no year, no source
});

test("grupo: geração manual com justificativa; a calculada nunca é gravada", () => {
  const g = cleanGroup({ ...base, debut: 2021, genManual: 3, genReason: "Teste" });
  assert.deepEqual([g.genManual, g.genReason], [3, "Teste"]);
  assert.equal("genManual" in cleanGroup({ ...base, genManual: 9 }), false);
  assert.equal("gen" in g, false);
});

test("migração: a geração manual da versão anterior (gen) vira genManual sem perder nada", () => {
  const g = cleanGroup({ ...base, gen: 4 });
  assert.equal(g.genManual, 4);
  assert.match(g.genReason, /antes da classificação automática/);
  assert.equal(cleanGroup({ ...base, gen: 4, genManual: 2 }).genManual, 2); // the newer field wins
  const old = cleanGroup(base); // records from before any of this
  assert.deepEqual(Object.keys(old).sort(), ["aliases", "complete", "id", "members", "name"]);
});

test("integrante: id do Wikidata só no formato certo", () => {
  const g = cleanGroup({ ...base, members: [{ name: "Liz", wd: "Q123" }, { name: "Rei", wd: "abc" }] });
  assert.equal(g.members[0].wd, "Q123");
  assert.equal("wd" in g.members[1], false);
});

test("guia de maratona: recaps válidos, sem repetir, em ordem", () => {
  const m = cleanMarathon({ skip: [{ n: 234, note: "  Recap  " }, 12, { n: "x" }, -1, 234, { n: 10.5 }], lastEp: 240 });
  assert.deepEqual(m, { skip: [{ n: 12 }, { n: 234, note: "Recap" }], lastEp: 240 });
  assert.deepEqual(cleanMarathon({ lastEp: 0 }), { skip: [] });
  assert.equal(cleanMarathon(null), null);
});

test("agenda: semana de 7 dias, links só https, conteúdos com status conhecido", () => {
  const day = (date, extra = {}) => ({ date, start: "13:00", end: "00:00", items: ["Os Últimos Lançamentos do Kpop", " ", "Lee Mujin Service"], ...extra });
  const week = ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"].map((d, i) => day(d, i > 4 ? { off: true, start: "25:00" } : {}));
  const a = cleanAgenda({ week, links: [{ label: "Twitch", url: "https://www.twitch.tv/tohr" }, { label: "Ruim", url: "javascript:alert(1)" }],
    contents: [{ id: "hxh", type: "Anime", name: "Hunter x Hunter", status: "watching", progress: "Ep. 93" }, { id: "hxh", name: "dup" }, { id: "x", name: "Filme", status: "??" }] });
  assert.equal(a.week.length, 7);
  assert.deepEqual(a.week[0].items, ["Os Últimos Lançamentos do Kpop", "Lee Mujin Service"]);
  assert.equal(a.week[5].off, true); assert.equal(a.week[5].start, "");
  assert.deepEqual(a.links.map((l) => l.label), ["Twitch"]);
  assert.deepEqual(a.contents.map((c) => c.id + ":" + c.status), ["hxh:watching", "x:todo"]);
  assert.equal(cleanAgenda({ week: week.slice(0, 6) }), null);
});

test("agenda: histórico dos conteúdos (início, fim, último visto, episódios por mês)", () => {
  const week = ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"].map((date) => ({ date, items: [] }));
  const [c] = cleanAgenda({ week, contents: [{ id: "hxh", name: "Hunter x Hunter", status: "watching", progress: "Ep. 93",
    started: "2026-09-01", finished: "ontem", last: "2026-10-28", seen: { "2026-09": 12, "2026-10": 5, "2026-13": 3, "x": 1, "2026-08": -2, "2026-07": 2.5 } }] }).contents;
  assert.equal(c.started, "2026-09-01");
  assert.equal(c.finished, undefined);
  assert.equal(c.last, "2026-10-28");
  assert.deepEqual(c.seen, { "2026-09": 12, "2026-10": 5 });
  const [w] = cleanAgenda({ week, contents: [{ id: "w", name: "W", seenD: { "2026-10-30": 2, "2026-10-31": 0, "2026-13-01": 1, "ontem": 3 } }] }).contents;
  assert.deepEqual(w.seenD, { "2026-10-30": 2 });
  // the last 1000 days with episodes are kept, the oldest go first
  const many = {}; for (let i = 0; i < 1005; i++) many[new Date(Date.UTC(2023, 0, 1) + i * 864e5).toISOString().slice(0, 10)] = 1;
  const kept = Object.keys(cleanAgenda({ week, contents: [{ id: "m", name: "M", seenD: many }] }).contents[0].seenD);
  assert.equal(kept.length, 1000); assert.equal(kept[0], "2023-01-06");
  const [d] = cleanAgenda({ week, contents: [{ id: "a", name: "A", seen: { x: 1 } }] }).contents;
  assert.equal(d.seen, undefined);
});
