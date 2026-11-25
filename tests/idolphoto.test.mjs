import test from "node:test";
import assert from "node:assert/strict";
import { readIdolPhoto } from "../api/artwork.js";
import { cleanDebutIdol } from "../api/_debut.js";

const blob = (bytes) => ({ statusCode: 200, stream: new Response(Buffer.from(bytes)).body });

test("uploaded idol photo: only debut/ pathnames are read, private first then public", async () => {
  const calls = [];
  const get = async (p, o) => { calls.push(o.access); if (o.access === "private") throw new Error("no"); return blob([1, 2, 3]); };
  const r = await readIdolPhoto("debut/idol-Ab12.webp", get);
  assert.deepEqual(calls, ["private", "public"]);
  assert.equal(r.type, "image/webp"); assert.equal(r.buf.length, 3);
  assert.equal(await readIdolPhoto("backups/x.json", get), null);
  assert.equal(await readIdolPhoto("debut/../x", get), null);
  assert.equal(await readIdolPhoto("debut/a.jpg", async () => null), null);
});

test("idol photo address: https or an uploaded photo of this site", () => {
  assert.equal(cleanDebutIdol({ p: "/api/artwork?ph=debut/idol-x1.webp" }).p, "/api/artwork?ph=debut/idol-x1.webp");
  assert.equal(cleanDebutIdol({ p: "https://a.b/c.jpg" }).p, "https://a.b/c.jpg");
  assert.equal(cleanDebutIdol({ p: "/api/artwork?img=https://evil" }), null);
  assert.equal(cleanDebutIdol({ p: "javascript:alert(1)" }), null);
});
