// "Vídeos novos nos canais" (api/_ytpromo.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPromo, ytHandle, ytVideoId, isoDur, pickVideos } from "../api/_ytpromo.js";

test("banner de vídeos: configuração", () => {
  assert.equal(ytHandle("https://www.youtube.com/@TohrGameplays/videos"), "@TohrGameplays");
  assert.equal(ytHandle("Tohr"), "@Tohr");
  assert.equal(ytVideoId("https://youtu.be/caCVe6fRPQQ?t=3"), "caCVe6fRPQQ");
  assert.equal(ytVideoId("https://www.youtube.com/shorts/_tzzcovPDNM"), "_tzzcovPDNM");
  const p = cleanPromo({ on: 1, channels: [{ handle: "@Tohr", label: "Cortes" }, "https://www.youtube.com/@tohr", { url: "https://www.youtube.com/@RafaelTohr" }], per: 9, max: 1, pinned: ["x", "https://youtu.be/caCVe6fRPQQ"] });
  assert.deepEqual(p.channels, [{ handle: "@Tohr", label: "Cortes" }, { handle: "@RafaelTohr", label: "@RafaelTohr" }]);
  assert.equal(p.per, 4); assert.equal(p.max, 3); assert.deepEqual(p.pinned, ["caCVe6fRPQQ"]); assert.equal(p.shorts, false);
  assert.equal(cleanPromo(null).on, false);
  assert.equal(isoDur("PT1H2M3S"), 3723); assert.equal(isoDur("PT45S"), 45);
});

test("banner de vídeos: escolher os cards", () => {
  const promo = cleanPromo({ on: true, channels: ["@CanalA", "@CanalB"], per: 2, max: 4, pinned: ["PINNEDvid01"] });
  const v = (id, at, extra = {}) => ({ id, at, title: id, ...extra });
  const by = { "@CanalA": [v("a3xxxxxxxxx", "2026-11-20", { short: true }), v("a2xxxxxxxxx", "2026-11-19"), v("a1xxxxxxxxx", "2026-11-10"), v("a0xxxxxxxxx", "2026-11-01")],
    "@CanalB": [v("b9xxxxxxxxx", "2026-11-25", { status: "upcoming" }), v("b2xxxxxxxxx", "2026-11-21"), v("b1xxxxxxxxx", "2026-11-05")] };
  const got = pickVideos(promo, by, [v("PINNEDvid01", "2026-01-01")]);
  // pinned first; no Shorts, no premieres; 2 per channel; newest first; 4 at most
  assert.deepEqual(got.map((x) => x.id), ["PINNEDvid01", "b2xxxxxxxxx", "a2xxxxxxxxx", "a1xxxxxxxxx"]);
  assert.equal(got[0].pinned, true);
  assert.deepEqual(pickVideos({ ...promo, shorts: true, pinned: [] }, by, []).map((x) => x.id), ["b2xxxxxxxxx", "a3xxxxxxxxx", "a2xxxxxxxxx", "b1xxxxxxxxx"]);
});

test("banner de vídeos: carrossel", () => {
  assert.deepEqual([cleanPromo({}).cols, cleanPromo({}).auto, cleanPromo({}).secs], [4, false, 6]);
  const p = cleanPromo({ cols: 9, auto: 1, secs: 1, max: 50 });
  assert.deepEqual([p.cols, p.auto, p.secs, p.max], [6, true, 4, 20]);
});
