import test from "node:test";
import assert from "node:assert/strict";
import { findPoster, posterKind, splitYear, okPoster } from "../api/artwork.js";
import { cleanAgenda } from "../api/_lib.js";

const realFetch = globalThis.fetch;
function mock(routes) {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    for (const [re, body] of routes) if (re.test(u)) return new Response(JSON.stringify(typeof body === "function" ? body(u, init) : body), { status: 200 });
    return new Response("{}", { status: 404 });
  };
}
test.after(() => { globalThis.fetch = realFetch; });

test("poster kinds and years", () => {
  assert.equal(posterKind("Anime"), "anime");
  assert.equal(posterKind("K-drama"), "tv");
  assert.equal(posterKind("Série"), "tv");
  assert.equal(posterKind("Filme"), "movie");
  assert.equal(posterKind("Jogo"), "game");
  assert.equal(posterKind("Outro"), "");
  assert.deepEqual(splitYear("Hunter x Hunter (2011)"), { q: "Hunter x Hunter", year: 2011 });
  assert.deepEqual(splitYear("Naruto"), { q: "Naruto", year: 0 });
});

test("anime: AniList picks the year asked for", async () => {
  let sent;
  mock([[/anilist/, (u, init) => { sent = JSON.parse(init.body); return { data: { Page: { media: [
    { title: { romaji: "Hunter x Hunter", english: "Hunter x Hunter" }, seasonYear: 1999, episodes: 62, format: "TV", coverImage: { large: "https://s4.anilist.co/old.jpg" }, siteUrl: "https://anilist.co/anime/136" },
    { title: { romaji: "HUNTER×HUNTER (2011)", english: "Hunter x Hunter (2011)" }, seasonYear: 2011, episodes: 148, format: "TV", coverImage: { extraLarge: "https://s4.anilist.co/new.jpg" }, siteUrl: "https://anilist.co/anime/11061" },
  ] } } }; }]]);
  const p = await findPoster("anime", "Hunter x Hunter (2011)");
  assert.equal(sent.variables.s, "Hunter x Hunter");
  assert.equal(p.url, "https://s4.anilist.co/new.jpg");
  assert.equal(p.total, 148);
  assert.ok(okPoster(p));
});

test("K-drama: TVmaze with episode count", async () => {
  mock([
    [/search\/shows/, [{ show: { id: 64033, name: "Weak Hero: Class 1", premiered: "2022-11-18", language: "Korean", image: { medium: "https://static.tvmaze.com/m.jpg", original: "https://static.tvmaze.com/o.jpg" }, url: "https://www.tvmaze.com/shows/64033" } }]],
    [/shows\/64033\/episodes/, new Array(8).fill({})],
  ]);
  const p = await findPoster("tv", "Weak Hero Class");
  assert.equal(p.url, "https://static.tvmaze.com/o.jpg");
  assert.equal(p.total, 8);
});

test("movie: iTunes, then AniList for anime films", async () => {
  mock([[/itunes/, { results: [{ trackName: "Thor", releaseDate: "2011-04-29T07:00:00Z", artworkUrl100: "https://is1-ssl.mzstatic.com/a/100x100bb.jpg", trackViewUrl: "https://itunes.apple.com/movie/thor" }] }]]);
  const p = await findPoster("movie", "Thor (2011)");
  assert.equal(p.url, "https://is1-ssl.mzstatic.com/a/600x900bb.jpg");
  mock([[/itunes/, { results: [] }], [/anilist/, { data: { Page: { media: [{ title: { romaji: "Trapezium", english: "Trapezium" }, seasonYear: 2024, episodes: 1, format: "MOVIE", coverImage: { large: "https://s4.anilist.co/t.jpg" }, siteUrl: "https://anilist.co/anime/1" }] } } }]]);
  assert.equal((await findPoster("movie", "Trapezium (2024)")).url, "https://s4.anilist.co/t.jpg");
});

test("game: Steam exact name, not a similar one, with the real header address", async () => {
  mock([[/storesearch/, { items: [{ type: "app", name: "Idol Manager: Virtual Venture", id: 4654270 }, { type: "app", name: "Idol Manager", id: 821880 }] }],
    [/appdetails/, { 821880: { success: true, data: { header_image: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/821880/abc123/header.jpg?t=1" } } }]]);
  const p = await findPoster("game", "Idol Manager");
  assert.match(p.url, /apps\/821880\/library_600x900\.jpg$/);
  assert.equal(p.alt, "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/821880/abc123/header.jpg?t=1");
});

test("game outside Steam: Wikipedia cover art, only when the title matches", async () => {
  let term;
  const wiki = (pages) => [/wikipedia/, (u) => { term = new URL(u).searchParams.get("gsrsearch"); return { query: { pages } }; }];
  mock([[/storesearch/, { items: [] }], wiki([
    { index: 2, title: "Pokémon Sword and Shield", fullurl: "https://en.wikipedia.org/wiki/Pok%C3%A9mon_Sword_and_Shield", thumbnail: { source: "https://upload.wikimedia.org/wikipedia/en/sword.png" } },
    { index: 1, title: "Nintendo Switch", thumbnail: { source: "https://upload.wikimedia.org/switch.png" } },
  ])]);
  const p = await findPoster("game", "Pokémon Sword e Shield");
  assert.equal(term, "Pokémon Sword e Shield video game");
  assert.equal(p.url, "https://upload.wikimedia.org/wikipedia/en/sword.png");
  assert.ok(okPoster(p));
  mock([[/storesearch/, { items: [] }], wiki([{ index: 1, title: "Nintendo Switch", thumbnail: { source: "https://upload.wikimedia.org/switch.png" } }])]);
  assert.equal(await findPoster("game", "Pokémon Sword e Shield"), null);
});

test("agenda keeps a hand-picked poster and episode total", () => {
  const week = Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-0${i + 2}`, off: true, items: [] }));
  const a = cleanAgenda({ week, links: [], contents: [
    { id: "naruto", type: "Anime", name: "Naruto", status: "watching", progress: "Ep. 18", img: "https://example.com/n.jpg", total: 220 },
    { id: "x", type: "Anime", name: "X", status: "todo", progress: "", img: "javascript:alert(1)", total: -3 },
  ] });
  assert.equal(a.contents[0].img, "https://example.com/n.jpg");
  assert.equal(a.contents[0].total, 220);
  assert.ok(!("img" in a.contents[1]) && !("total" in a.contents[1]));
});
