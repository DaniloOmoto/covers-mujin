import test from "node:test";
import assert from "node:assert/strict";
import { imgProxyOk, proxyImage } from "../api/artwork.js";

test("image proxy accepts only public http(s) hosts", () => {
  assert.ok(imgProxyOk("https://example.com/a.jpg"));
  assert.ok(imgProxyOk("http://cdn.site.org/x/y.png?w=2"));
  for (const u of ["ftp://example.com/a.jpg", "https://localhost/a.png", "http://127.0.0.1/a.png", "http://[::1]/a.png", "http://10.0.0.5/a.png", "https://intranet/a.png", "https://box.internal/a.png", "https://user:pw@example.com/a.png", "https://example.com:8080/a.png", "javascript:alert(1)", ""])
    assert.equal(imgProxyOk(u), false, u);
});

const fake = (status, type, body = "x", url) => async () => ({ ok: status < 400, status, url, headers: new Map([["content-type", type], ["content-length", String(body.length)]]), arrayBuffer: async () => new TextEncoder().encode(body).buffer });

test("image proxy returns images and refuses the rest", async () => {
  const ok = await proxyImage("https://example.com/a.png", fake(200, "image/png", "PNG"));
  assert.equal(ok.status, 200); assert.equal(ok.type, "image/png"); assert.equal(ok.buf.toString(), "PNG");
  assert.equal((await proxyImage("https://example.com/a", fake(200, "text/html"))).status, 415);
  assert.equal((await proxyImage("https://example.com/a.png", fake(403, "text/html"))).status, 502);
  assert.equal((await proxyImage("https://example.com/a.png", fake(200, "image/png", "x", "http://127.0.0.1/a.png"))).status, 400);
  assert.equal((await proxyImage("http://127.0.0.1/a.png", fake(200, "image/png"))).status, 400);
});
