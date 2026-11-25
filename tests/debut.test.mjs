import test from "node:test";
import assert from "node:assert/strict";
import { cleanDebutOff, cleanDebutIdol, cleanDebutIdols, applyDebutIdol, debutKey } from "../api/_debut.js";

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
test("debut idol added by hand", () => {
  let r = applyDebutIdol({}, { add: true, isNew: true, n: " Ana ", g: "LUNA", k: "girl", s: { voc: 80, dan: 70, rap: 60, vis: 90, stg: 75 } });
  assert.deepEqual(r.idols, { "ana|luna": { add: true, n: "Ana", g: "LUNA", k: "girl", s: { voc: 80, dan: 70, rap: 60, vis: 90, stg: 75 } } });
  assert.ok(applyDebutIdol(r.idols, { add: true, isNew: true, n: "ana", g: "luna" }).error); // already there
  assert.deepEqual(applyDebutIdol({}, { add: true, n: "Bo", g: "X", k: "nope" }).idols, { "bo|x": { add: true, n: "Bo", g: "X", k: "" } });
  assert.ok(applyDebutIdol({}, { add: true, n: "", g: "X" }).error);
  assert.deepEqual(applyDebutIdol(r.idols, { key: "ana|luna", reset: true }).idols, {});
  assert.deepEqual(cleanDebutIdols({ "wrong|key": { add: true, n: "Ana", g: "LUNA" } }), {}); // key must match the name
});
import { ablyTokenRequest, okPid } from "../api/_debut.js";
import { createHmac } from "node:crypto";
test("ably token request is signed with the secret", () => {
  const tr = ablyTokenRequest("app.key1:s3cret", "abc123", 1700000000000, "n0nce");
  assert.equal(tr.keyName, "app.key1"); assert.equal(tr.clientId, "abc123"); assert.equal(tr.ttl, 3600000);
  assert.deepEqual(JSON.parse(tr.capability), { "debut:*": ["publish", "subscribe", "presence"] });
  const text = ["app.key1", 3600000, tr.capability, "abc123", 1700000000000, "n0nce", ""].join("\n");
  assert.equal(tr.mac, createHmac("sha256", "s3cret").update(text).digest("base64"));
  assert.equal(JSON.stringify(tr).includes("s3cret"), false);
  assert.equal(ablyTokenRequest("nokey", "abc123"), null);
  assert.equal(okPid("abc123"), true); assert.equal(okPid("x"), false); assert.equal(okPid("abc 12345"), false);
});
import { cleanAblyKey, ablyCheck } from "../api/_debut.js";
test("ably key cleaned and checked", async () => {
  assert.equal(cleanAblyKey(' "app.k:sec"\n'), "app.k:sec");
  let sent = null;
  const ok = await ablyCheck("app.k:sec", async (url, o) => { sent = [url, JSON.parse(o.body)]; return { ok: true, json: async () => ({ token: "t" }) }; });
  assert.deepEqual(ok, { ok: true }); assert.equal(sent[0], "https://rest.ably.io/keys/app.k/requestToken"); assert.equal(sent[1].clientId, "check0000");
  const bad = await ablyCheck("app.k:sec", async () => ({ ok: false, status: 401, json: async () => ({ error: { code: 40101, message: "Invalid credentials" } }) }));
  assert.equal(bad.ok, false); assert.equal(bad.code, 40101); assert.match(bad.error, /Invalid credentials/);
  assert.equal((await ablyCheck("nokey")).ok, false);
});

test("an idol can be taken out of the game and brought back", () => {
  const out = applyDebutIdol({}, { key: "karina|aespa", x: true });
  assert.deepEqual(out.idols["karina|aespa"], { x: true });
  const kept = applyDebutIdol({}, { key: "karina|aespa", x: true, p: "https://upload.wikimedia.org/k.jpg" });
  assert.equal(kept.idols["karina|aespa"].x, true); assert.equal(kept.idols["karina|aespa"].p, "https://upload.wikimedia.org/k.jpg");
  const back = applyDebutIdol(out.idols, { key: "karina|aespa", reset: true });
  assert.equal(back.idols["karina|aespa"], undefined);
  assert.equal(cleanDebutIdol({ x: "yes" }), null); // only a real true
  assert.equal(cleanDebutIdol({ add: true, n: "A", g: "B", x: true }).x, true); // an added idol can be switched off too (and back on)
});
test("whole groups switched off: normalized, no repeats, no separators", () => {
  assert.deepEqual(cleanDebutOff(["  Red   Velvet ", "red velvet", "BIGBANG", "a|b", "", 5]), ["5", "bigbang", "red velvet"]);
  assert.deepEqual(cleanDebutOff("nope"), []);
});
