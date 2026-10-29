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
