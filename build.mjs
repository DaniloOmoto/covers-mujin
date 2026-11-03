// Publishing build (run by Vercel before each deploy: "npm run build" -> dist/).
//
// The source stays as it is: index.html loads css/*.css and js/*.js one by one, which is what you edit and
// what works when the folder is served as is. For visitors, this script:
//   1. joins the stylesheets and the scripts, in the order index.html lists them, into one file each;
//   2. minifies both with esbuild (top-level names are kept: the scripts share them as globals);
//   3. names them after their content (build/app.<hash>.js), so they can be cached for a year
//      (see "headers" in vercel.json): a new version gets a new name and is downloaded again;
//   4. writes dist/: the rewritten index.html, the bundles, assets/, data/ and overlay/ (the OBS page, used as is).
// The /api functions are not part of dist/; Vercel builds them from api/ as before.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "dist");
const html = readFileSync(join(root, "index.html"), "utf8");

// local files only (https://… stays as it is), in document order
const cssTags = [...html.matchAll(/<link rel="stylesheet" href="\/(css\/[\w-]+\.css)">\n?/g)];
const jsTags = [...html.matchAll(/<script src="\/(js\/[\w-]+\.js)"><\/script>\n?/g)];
if (!cssTags.length || !jsTags.length) throw new Error("index.html: no local stylesheets or scripts found");

const read = (p) => readFileSync(join(root, p), "utf8");
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 10);

const css = (await transform(cssTags.map((m) => `/* ${m[1]} */\n` + read(m[1])).join("\n"), { loader: "css", minify: true, target: ["chrome100", "firefox100", "safari15"] })).code;
// each file ends with ";" and a newline, so one file's last line can't run into the next file's first
const jsSrc = jsTags.map((m) => `// ${m[1]}\n` + read(m[1]) + "\n;").join("\n");
const js = (await transform(jsSrc, { loader: "js", minify: true, target: "es2020", legalComments: "none" })).code;

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "build"), { recursive: true });
const cssName = `build/app.${hash(css)}.css`, jsName = `build/app.${hash(js)}.js`;
writeFileSync(join(out, cssName), css);
writeFileSync(join(out, jsName), js);

// first tag of each kind becomes the bundle, the others go away (comments and external tags stay)
let page = html;
cssTags.forEach((m, i) => { page = page.replace(m[0], i === 0 ? `<link rel="stylesheet" href="/${cssName}">\n` : ""); });
jsTags.forEach((m, i) => { page = page.replace(m[0], i === 0 ? `<script src="/${jsName}"></script>\n` : ""); });
page = page.replace(/<!-- App: scripts clássicos[^>]*-->\n/, "");
writeFileSync(join(out, "index.html"), page);

for (const dir of ["assets", "data", "overlay"]) if (existsSync(join(root, dir))) cpSync(join(root, dir), join(out, dir), { recursive: true });

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0) + " KB";
const srcJs = jsTags.reduce((n, m) => n + Buffer.byteLength(read(m[1])), 0), srcCss = cssTags.reduce((n, m) => n + Buffer.byteLength(read(m[1])), 0);
console.log(`css: ${cssTags.length} files, ${(srcCss / 1024).toFixed(0)} KB -> ${cssName} ${kb(css)}`);
console.log(`js:  ${jsTags.length} files, ${(srcJs / 1024).toFixed(0)} KB -> ${jsName} ${kb(js)}`);
