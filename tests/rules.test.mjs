// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import "../js/rules.js";
const R = globalThis.MujinRules;

test("número do episódio: EP1, EP10, Ep. 186, ep-186, especiais", () => {
  assert.equal(R.epNumber({ num: 186 }), 186);
  assert.equal(R.epNumber("EP1"), 1);
  assert.equal(R.epNumber("EP10"), 10);
  assert.equal(R.epNumber("Ep. 186"), 186);
  assert.equal(R.epNumber({ num: null, id: "ep-100" }), 100);
  assert.equal(R.epNumber({ num: null, id: "x-especial" }), null);
  assert.equal(R.epNumber({ num: -3 }), null);
  assert.equal(R.epNumber({ num: "abc" }), null);
});

test("timeline em ordem numérica: EP2 antes de EP10, EP10 antes de EP186", () => {
  const eps = ["EP186", "EP10", "EP2", "EP100", "EP9", "EP1"].map((id, seq) => ({ id, num: null, seq }));
  assert.deepEqual(R.sortEpisodes(eps, "num-asc").map((e) => e.id), ["EP1", "EP2", "EP9", "EP10", "EP100", "EP186"]);
  assert.deepEqual(R.sortEpisodes(eps, "num-desc").map((e) => e.id), ["EP186", "EP100", "EP10", "EP9", "EP2", "EP1"]);
});

test("ordenar mantém cada episódio com os seus dados e põe especiais e datas inválidas no fim", () => {
  const eps = [
    { id: "a", num: 186, seq: 0, videoDate: "2025-10-14", guest: "NMIXX" },
    { id: "b", num: null, seq: 1, videoDate: "", guest: "Especial" },
    { id: "c", num: 2, seq: 2, videoDate: "2023-01-05", guest: "IU" },
    { id: "d", num: 10, seq: 3, videoDate: "data ruim", guest: "IVE" },
  ];
  const byNum = R.sortEpisodes(eps, "num-asc");
  assert.deepEqual(byNum.map((e) => e.id), ["c", "d", "a", "b"]);
  assert.equal(byNum[0].guest, "IU"); // the label travels with its own data
  assert.deepEqual(R.sortEpisodes(eps, "date").map((e) => e.id), ["c", "a", "d", "b"]);
  assert.deepEqual(R.sortEpisodes(eps, "seq").map((e) => e.id), ["a", "b", "c", "d"]);
  assert.equal(eps[0].id, "a"); // the original list is not changed
});

test("grafia: título com erro de digitação do mesmo artista é sugerido", () => {
  const songs = [{ title: "Bohemian Rhapsody", artist: "Queen", count: 2 }];
  const hit = R.similarSongs("Bohemian Rhapsod", "Queen", songs);
  assert.equal(hit.length, 1);
  assert.equal(hit[0].kind, "similar");
  assert.equal(hit[0].title, "Bohemian Rhapsody");
});

test("grafia: pontuação, acento e maiúsculas são a mesma música", () => {
  const songs = [{ title: "Don't Stop Me Now", artist: "Queen" }, { title: "Coração", artist: "IU" }];
  assert.equal(R.similarSongs("Dont stop me now", "QUEEN", songs)[0].kind, "same");
  assert.equal(R.similarSongs("coracao", "IU", songs)[0].kind, "same");
});

test("grafia: artistas diferentes nunca viram a mesma música", () => {
  const songs = [{ title: "Bohemian Rhapsody", artist: "Queen" }];
  assert.deepEqual(R.similarSongs("Bohemian Rhapsod", "Panic! at the Disco", songs), []);
  assert.deepEqual(R.similarSongs("Bohemian Rhapsody", "Panic! at the Disco", songs), []);
});

test("grafia: remix, ao vivo, acústico e partes diferentes ficam separados", () => {
  const songs = [{ title: "Love Dive", artist: "IVE" }, { title: "Butterfly Pt. 1", artist: "BTS" }];
  assert.deepEqual(R.similarSongs("Love Dive (Remix)", "IVE", songs), []);
  assert.deepEqual(R.similarSongs("Love Dive (Live)", "IVE", songs), []);
  assert.deepEqual(R.similarSongs("Love Dive - Acoustic Ver.", "IVE", songs), []);
  assert.deepEqual(R.similarSongs("Butterfly Pt. 2", "BTS", songs), []);
  assert.deepEqual(R.versionTags("Love Dive (Remix)"), ["remix"]);
});

test("grafia: uma letra a mais ou a menos em título curto também é sugerida", () => {
  const songs = [{ title: "Hug Me", artist: "Crush" }];
  assert.equal(R.similarSongs("Hug Mee", "Crush", songs)[0].title, "Hug Me");
  assert.deepEqual(R.similarSongs("Hug Mee", "Outro", songs), []);
});

test("grafia: títulos curtos ou diferentes não são sugeridos", () => {
  const songs = [{ title: "Ego", artist: "Crush" }, { title: "Beautiful", artist: "Crush" }];
  assert.deepEqual(R.similarSongs("Eg", "Crush", songs), []);
  assert.deepEqual(R.similarSongs("Sofa", "Crush", songs), []);
});

test("grafia: o limite de semelhança é ajustável", () => {
  const songs = [{ title: "Bohemian Rhapsody", artist: "Queen" }];
  assert.equal(R.similarSongs("Bohemian Rapsodi", "Queen", songs, 0.95).length, 0);
  assert.equal(R.similarSongs("Bohemian Rapsodi", "Queen", songs, 0.8).length, 1);
});

test("pares de títulos parecidos só dentro do mesmo artista", () => {
  const pairs = R.similarTitlePairs([
    { title: "Bohemian Rhapsody", artist: "Queen" }, { title: "Bohemian Rhapsod", artist: "Queen" },
    { title: "Bohemian Rhapsodyy", artist: "Outro" }, { title: "Love Dive", artist: "IVE" },
  ]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].a.artist, "Queen");
});

test("semelhanças: mesma música, mesmo artista e cantaram juntos são separados", () => {
  const rec = [
    { unit: "liz", ep: 1, artist: "iu", song: "palette" }, { unit: "rei", ep: 2, artist: "iu", song: "palette" },
    { unit: "liz", ep: 1, artist: "crush", song: "ego" }, { unit: "rei", ep: 2, artist: "crush", song: "beautiful" },
    { unit: "liz", ep: 3, artist: "taeyeon", song: "fine" }, { unit: "rei", ep: 3, artist: "taeyeon", song: "fine" },
  ];
  const [p] = R.unitPairs(rec);
  assert.deepEqual(p.sameSong, ["iu|palette"]);
  assert.deepEqual(p.artistOnly, ["crush"]);
  assert.deepEqual(p.together, ["taeyeon|fine"]);
});

test("semelhanças: integrante sem covers não gera par nem erro", () => {
  assert.deepEqual(R.unitPairs([{ unit: "liz", ep: 1, artist: "iu", song: "x" }]), []);
  assert.deepEqual(R.unitPairs([]), []);
  assert.deepEqual(R.unitPairs(null), []);
});

test("geração manual: só números de 1 a 6", () => {
  assert.equal(R.cleanGen(4), 4);
  assert.equal(R.cleanGen("3"), 3);
  assert.equal(R.cleanGen(0), null);
  assert.equal(R.cleanGen(9), null);
  assert.equal(R.cleanGen("quarta"), null);
  assert.equal(R.genLabel(4), "4ª geração");
  assert.equal(R.genLabel(null), "Sem geração");
});

test("explorador: quem cantou as mesmas músicas, com os episódios que provam", () => {
  const rec = [
    { unit: "liz", ep: "ep-1", artist: "iu", song: "palette" }, { unit: "liz", ep: "ep-1", artist: "crush", song: "ego" },
    { unit: "wonhee", ep: "ep-5", artist: "iu", song: "palette" }, { unit: "wonhee", ep: "ep-5", artist: "crush", song: "beautiful" },
    { unit: "rei", ep: "ep-1", artist: "iu", song: "palette" }, // same episode as Liz: they sang together
    { unit: "minju", ep: "ep-9", artist: "taeyeon", song: "fine" },
  ];
  const groupOf = (u) => ({ liz: "ive", rei: "ive", wonhee: "illit", minju: "illit" })[u];
  const x = R.explore(rec, "liz", groupOf);
  assert.equal(x.found, true);
  const w = x.guests.find((g) => g.unit === "wonhee");
  assert.deepEqual(w.songs[0], { song: "iu|palette", mine: ["ep-1"], theirs: ["ep-5"], apart: true });
  const r = x.guests.find((g) => g.unit === "rei");
  assert.equal(r.apart, 0); assert.equal(r.together, 1);
  assert.equal(x.guests.some((g) => g.unit === "minju"), false); // nothing in common
  assert.equal(x.guests[0].unit, "wonhee"); // different episodes count first
});

test("explorador: artistas recorrentes e grupos com mais afinidade", () => {
  const rec = [
    { unit: "liz", ep: "ep-1", artist: "iu", song: "palette" }, { unit: "liz", ep: "ep-1", artist: "crush", song: "ego" },
    { unit: "wonhee", ep: "ep-5", artist: "iu", song: "palette" }, { unit: "wonhee", ep: "ep-5", artist: "crush", song: "beautiful" },
    { unit: "rei", ep: "ep-7", artist: "iu", song: "palette" },
    { unit: "yeji", ep: "ep-8", artist: "crush", song: "sofa" },
  ];
  const groupOf = (u) => ({ liz: "ive", rei: "ive", wonhee: "illit", yeji: "itzy" })[u];
  const x = R.explore(rec, "liz", groupOf);
  const iu = x.artists.find((a) => a.artist === "iu");
  assert.equal(iu.guests, 2);
  assert.deepEqual(iu.others.map((o) => o.ep).sort(), ["ep-5", "ep-7"]);
  assert.equal(x.groups.some((g) => g.group === "ive"), false); // her own group is not "another group"
  assert.equal(x.groups[0].group, "illit"); // same song (2) + same artist (1)
  assert.deepEqual(x.groups[0].songs, ["iu|palette"]);
  assert.deepEqual(x.groups[0].artists, ["crush"]);
  assert.equal(x.groups[1].group, "itzy");
});

test("explorador: convidado sem covers não quebra", () => {
  assert.deepEqual(R.explore([], "ninguem", () => null), { guests: [], artists: [], groups: [], found: false });
});

test("geração pelo ano de estreia: limites de cada intervalo", () => {
  const cases = [[1991, null], [1992, 1], [2002, 1], [2003, 2], [2011, 2], [2012, 3], [2017, 3], [2018, 4], [2022, 4], [2023, 5], [2026, 5], [2040, 5]];
  for (const [y, g] of cases) assert.equal(R.genFromYear(y), g, String(y));
});

test("geração: ano ausente ou inválido fica sem classificação", () => {
  for (const y of [null, undefined, "", "abc", 0, 1800, 2.5]) assert.equal(R.genFromYear(y), null, String(y));
  assert.deepEqual(R.groupGen({ id: "g-x", name: "X" }), { gen: null, source: null, year: null, reason: "", auto: null });
});

test("geração: os intervalos são configuráveis", () => {
  const custom = [{ gen: 4, from: 2019, to: 2023 }, { gen: 5, from: 2024, to: null }];
  assert.equal(R.genFromYear(2023, custom), 4);
  assert.equal(R.genFromYear(2018, custom), null);
  assert.equal(R.groupGen({ debut: 2023 }, custom).gen, 4);
});

test("geração: correção manual vence a automática e guarda a justificativa e a origem", () => {
  const auto = R.groupGen({ debut: 2018 });
  assert.deepEqual([auto.gen, auto.source], [4, "auto"]);
  const man = R.groupGen({ debut: 2018, genManual: 3, genReason: "Estreia contada pelo pré-debut de 2017" });
  assert.deepEqual([man.gen, man.source, man.auto, man.reason], [3, "manual", 4, "Estreia contada pelo pré-debut de 2017"]);
  assert.deepEqual([R.groupGen({ genManual: 2 }).gen, R.groupGen({ genManual: 2 }).source], [2, "manual"]);
  assert.deepEqual([R.groupGen({ gen: 4, debut: 2015 }).gen, R.groupGen({ gen: 4 }).source], [4, "manual"]); // old field still read
});

test("geração: integrante em grupos de gerações diferentes mantém todas (só com o mesmo id do Wikidata)", () => {
  const groups = [
    { id: "g-a", debut: 2016, members: [{ name: "Taeyong", wd: "Q1" }] },
    { id: "g-b", debut: 2018, members: [{ name: "Taeyong", wd: "Q1" }] },
    { id: "g-c", debut: 2020, members: [{ name: "Taeyong" }] }, // same name, no id: another person
  ];
  const gens = R.personGens("g-a", groups[0].members[0], groups);
  assert.deepEqual(gens.map((x) => x.group), ["g-a", "g-b"]);
  assert.deepEqual(R.uniqueGens(gens), [3, 4]);
  assert.deepEqual(R.uniqueGens(R.personGens("g-c", groups[2].members[0], groups)), [4]);
  assert.deepEqual(R.personGens("g-x", null, groups), []);
});

test("mapa de comunidades: artistas ligados por convidados em comum", () => {
  const recs = [
    { unit: "g1", artist: "a" }, { unit: "g1", artist: "b" }, { unit: "g2", artist: "a" }, { unit: "g2", artist: "b" }, { unit: "g2", artist: "b" },
    { unit: "g3", artist: "c" }, { unit: "g3", artist: "d" },
  ];
  const g = R.coGraph(recs, "artist");
  assert.equal(g.nodes.get("a"), 2);
  assert.equal(g.nodes.get("b"), 2); // the same guest twice counts once
  const ab = g.edges.find((e) => e.a === "a" && e.b === "b");
  assert.equal(ab.w, 2); assert.deepEqual(ab.via.sort(), ["g1", "g2"]);
  const u = R.coGraph(recs, "unit");
  assert.equal(u.edges.find((e) => e.a === "g1" && e.b === "g2").w, 2);
});
test("mapa de comunidades: dois grupos densos viram duas comunidades", () => {
  const E = (a, b, w = 1) => ({ a, b, w });
  const ids = ["a1", "a2", "a3", "a4", "b1", "b2", "b3", "x"];
  const edges = [E("a1", "a2", 3), E("a1", "a3", 3), E("a2", "a3", 3), E("a3", "a4", 2), E("a2", "a4", 2),
    E("b1", "b2", 3), E("b2", "b3", 3), E("b1", "b3", 3), E("a4", "b1", 1)];
  const c = R.communities(ids, edges);
  assert.equal(c.get("a1"), c.get("a4"));
  assert.equal(c.get("b1"), c.get("b3"));
  assert.notEqual(c.get("a1"), c.get("b1"));
  assert.equal(c.get("a1"), 0); // the biggest community is number 0
  assert.ok(c.get("x") > c.get("b1")); // isolated point is its own (smallest) community
  assert.deepEqual([...R.communities(ids, edges)], [...c]); // deterministic
});

test("mapa de comunidades: convidados que só foram juntos contam como uma escolha", () => {
  const recs = [];
  for (const u of ["tb1", "tb2", "tb3"]) for (const a of ["x", "y"]) recs.push({ unit: u, ep: "e1", artist: a });
  recs.push({ unit: "solo", ep: "e2", artist: "x" }, { unit: "solo", ep: "e2", artist: "y" });
  const g = R.coGraph(recs, "artist");
  const xy = g.edges.find((e) => e.a === "x" && e.b === "y");
  assert.equal(xy.w, 2); // the trio (one choice) + the solo guest, not 4
  assert.equal(g.nodes.get("x"), 2);
  const trio = xy.via.find((v) => v !== "solo");
  assert.deepEqual(g.members.get(trio).sort(), ["tb1", "tb2", "tb3"]);
  assert.deepEqual(g.members.get("solo"), ["solo"]);
  const u = R.coGraph(recs, "unit");
  assert.equal(u.nodes.size, 2); // trio is one point on the guests map
});
