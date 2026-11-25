import test from "node:test";
import assert from "node:assert/strict";
import { cleanDebutIdol, cleanDebutIdols, applyDebutIdol, debutKey } from "../api/_debut.js";

test("debut key is normalized", () => {
  assert.equal(debutKey(" Jisoo ", "BLACKPINK"), "jisoo|blackpink");
  assert.equal(debutKey("Héejin", "ARTMS"), "heejin|artms");
});
test("debut idol: stats clamped, bad photo dropped", () => {
  assert.deepEqual(cleanDebutIdol({ s: { voc: 120, dan: 0, rap: "50", vis: 70.4, stg: 88 }, p: "javascript:alert(1)" }), { s: { voc: 99, dan: 1, rap: 50, vis: 70, stg: 88 } });
  assert.deepEqual(cleanDebutIdol({ p: "https://x.com/a.jpg" }), { p: "https://x.com/a.jpg" });
  assert.equal(cleanDebutIdol({ s: { voc: 1 } }), null); // incomplete stats and no photo
  assert.equal(cleanDebutIdol(null), null);
});
test("debut idols: bad keys removed", () => {
  assert.deepEqual(cleanDebutIdols({ "a|b": { p: "https://x.com/i.png" }, "nope": { p: "https://x.com/i.png" }, "c|d": {} }), { "a|b": { p: "https://x.com/i.png" } });
});
test("debut idol change: set and reset", () => {
  let r = applyDebutIdol({}, { key: "yuqi|i-dle", s: { voc: 80, dan: 75, rap: 70, vis: 90, stg: 85 } });
  assert.deepEqual(r.idols, { "yuqi|i-dle": { s: { voc: 80, dan: 75, rap: 70, vis: 90, stg: 85 } } });
  r = applyDebutIdol(r.idols, { key: "yuqi|i-dle", reset: true });
  assert.deepEqual(r.idols, {});
  assert.ok(applyDebutIdol({}, { key: "bad" }).error);
});
