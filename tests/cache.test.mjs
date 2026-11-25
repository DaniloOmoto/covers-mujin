import test from "node:test";
import assert from "node:assert/strict";
import { readCache } from "../api/_lib.js";

test("public reads are cached a minute; editors' reads never", () => {
  assert.match(readCache({ url: "/api/groups", headers: {} })["Cache-Control"], /s-maxage=60/);
  assert.match(readCache({ url: "/api/polls", headers: {} }, 20)["Cache-Control"], /s-maxage=20/);
  assert.equal(readCache({ url: "/api/groups?ed=1", headers: {} })["Cache-Control"], "no-store");
  assert.equal(readCache({ url: "/api/episodes?boot=1&ed=1", headers: {} })["Cache-Control"], "no-store");
  assert.equal(readCache({ url: "/api/groups", headers: { "x-app-password": "x" } })["Cache-Control"], "no-store");
  assert.equal(readCache({ url: "/api/groups", query: { ed: "1" }, headers: {} })["Cache-Control"], "no-store");
});
