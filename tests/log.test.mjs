// Change log: what each save says it changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { describeEpisode, describeAgenda, describeGroup, describeMarathon, logChange, LOG_KEY } from "../api/_log.js";
import { redis } from "../api/_lib.js";

const ep = { id: "ep-238", num: 238, guest: "Crush", liveDate: "2026-10-27", videoDate: "2026-10-22", covers: [
  { artist: "IU", song: "Ending Scene", intl: false }, { artist: "Sam Kim", song: "With Me", intl: false }, { artist: "CHAI", song: "With Me", feat: true }] };

test("log: episódio criado, editado e excluído", () => {
  const c = describeEpisode(null, ep);
  assert.deepEqual([c.area, c.action, c.title], ["episodios", "criado", "Ep. 238 · Crush"]);
  assert.deepEqual(c.details, ["+ Ending Scene — IU", "+ With Me — Sam Kim feat. CHAI"]);
  const edited = { ...ep, liveDate: "2026-10-28", covers: [ep.covers[0], { artist: "Sam Kim", song: "When You Fall" }, { artist: "CHAI", song: "When You Fall", feat: true }] };
  assert.deepEqual(describeEpisode(ep, edited).details, ["Data da live: 27/10/2026 → 28/10/2026", "− With Me — Sam Kim feat. CHAI", "+ When You Fall — Sam Kim feat. CHAI"]);
  assert.deepEqual(describeEpisode(ep, { ...ep, covers: [ep.covers[1], ep.covers[2], ep.covers[0]] }).details, ["Ordem das músicas alterada"]);
  assert.deepEqual(describeEpisode(ep, { ...ep }).details, ["Salvo sem mudanças"]);
  assert.equal(describeEpisode(ep, null).action, "excluído");
});

test("log: agenda e Reacts", () => {
  const week = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"].map((date) => ({ date, off: false, start: "13:00", end: "00:00", items: ["A"] }));
  const old = { week, links: [{ label: "Twitch", url: "https://twitch.tv/tohr" }], contents: [{ id: "n", type: "Anime", name: "Naruto", status: "watching", progress: "Ep. 18", seen: { "2026-11": 1 } }] };
  // +1 ep.: only the progress shows (the history counters follow it)
  const plus = { ...old, contents: [{ ...old.contents[0], progress: "Ep. 19", seen: { "2026-11": 2 }, last: "2026-11-03" }] };
  assert.deepEqual(describeAgenda(old, plus), { area: "agenda", action: "editado", title: "Reacts do Incentive", details: ["Naruto: Ep. 18 → Ep. 19"] });
  const done = { ...old, contents: [{ ...old.contents[0], status: "done" }, { id: "j", type: "Anime", name: "JJK", status: "todo", progress: "" }] };
  assert.deepEqual(describeAgenda(old, done).details, ["Naruto: Vendo/jogando → Finalizado", "Novo nos Reacts: JJK (Anime)"]);
  const day = { ...old, week: week.map((d, i) => (i === 1 ? { ...d, items: ["A", "B"] } : d)) };
  assert.deepEqual(describeAgenda(old, day), { area: "agenda", action: "editado", title: "Agenda da semana", details: ["ter 03/11: 13:00–00:00 · 2 itens"] });
  const links = { ...old, links: [{ label: "Twitch", url: "https://www.twitch.tv/tohr" }, { label: "X", url: "https://x.com/a" }] };
  assert.deepEqual(describeAgenda(old, links).details, ["Links: + X, Twitch (endereço)"]);
  assert.deepEqual(describeAgenda(null, old).details, ["Agenda salva no site pela primeira vez (1 conteúdos nos Reacts, 1 links)"]);
});

test("log: grupos e guia de maratona", () => {
  const g = { id: "g-ive", name: "IVE", aliases: [], members: [{ name: "Rei" }, { name: "Liz" }] };
  assert.deepEqual(describeGroup(g, { ...g, members: [...g.members, { name: "Leeseo" }], debut: 2021 }).details, ["+ Leeseo", "Estreia: — → 2021"]);
  assert.equal(describeGroup(null, g).details[0], "Integrantes: Rei, Liz");
  assert.deepEqual(describeMarathon({ skip: [{ n: 12 }], lastEp: 238 }, { skip: [{ n: 12 }, { n: 234, note: "Recap" }], lastEp: 239 }).details, ["Ep. 234 não conta (Recap)", "Episódios lançados: 238 → 239"]);
});

test("log: guarda com horário e nome, mais novos primeiro", async () => {
  await logChange({ headers: { "x-editor": encodeURIComponent("Danilo") } }, { area: "episodios", action: "criado", title: "Ep. 1", details: [] });
  await logChange({ headers: {} }, { area: "agenda", action: "editado", title: "Reacts do Incentive", details: ["Naruto: Ep. 18 → Ep. 19"] });
  const [a, b] = (await redis().lrange(LOG_KEY, 0, 1)).map((x) => JSON.parse(x));
  assert.equal(a.title, "Reacts do Incentive"); assert.equal(a.who, "");
  assert.equal(b.who, "Danilo"); assert.match(b.at, /^\d{4}-\d{2}-\d{2}T/);
});
