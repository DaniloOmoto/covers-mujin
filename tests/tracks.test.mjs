// Official titles for songs not sung yet: Deezer first, only from the right artist (runs without a database).
import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/artwork.js";

const call = (query) => new Promise((resolve) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
  handler({ method: "GET", url: "/api/artwork?" + new URLSearchParams(query), query, headers: {} }, res);
});

test("títulos oficiais: só faixas do artista certo, sem repetir versões", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("api.deezer.com/search")) return new Response(JSON.stringify({ data: [
      { title: "Love wins all", artist: { name: "IU" }, album: { title: "Love wins all" } },
      { title: "Love wins all", artist: { name: "IU" }, album: { title: "The Winning" } },
      { title: "Love wins all (Cover)", artist: { name: "Some Tribute Band" }, album: { title: "x" } },
      { title: "Love poem", artist: { name: "IU" }, album: { title: "Love poem" } },
      { title: "Shopper", artist: { name: "IU" }, album: { title: "The Winning" } },
      { title: "Love wins all (Instrumental)", artist: { name: "IU" }, album: { title: "x" } },
    ] }), { status: 200 });
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  };
  try {
    const r = await call({ tracks: "1", artist: "IU", q: "love" });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.tracks.map((t) => t.title), ["Love wins all", "Love poem"]);
    assert.ok(r.body.tracks.every((t) => t.artist === "IU" && t.source === "Deezer"));
    // other songs of the artist that don't match what was typed stay out; one typo is fine
    const w = await call({ tracks: "1", artist: "IU", q: "love wnis" });
    assert.deepEqual(w.body.tracks.map((t) => t.title), ["Love wins all"]);
    const bad = await call({ tracks: "1", artist: "IU", q: "l" });
    assert.equal(bad.status, 400);
  } finally { globalThis.fetch = real; }
});
