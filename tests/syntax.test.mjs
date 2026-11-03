// Every front-end script must at least parse: one broken file stops the whole site (they share one bundle).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Script } from "node:vm";

test("front-end: todos os arquivos de js/ são JavaScript válido", () => {
  const dir = new URL("../js/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".js"))) {
    assert.doesNotThrow(() => new Script(readFileSync(new URL(f, dir), "utf8"), { filename: "js/" + f }), `js/${f} tem erro de sintaxe`);
  }
});
