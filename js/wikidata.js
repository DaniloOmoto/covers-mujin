// ---------- member lookup on Wikidata (web version only) ----------
const WD_SPARQL = "https://query.wikidata.org/sparql";
// timeout: o SPARQL do Wikidata às vezes demora; sem AbortController a UI fica travada
async function sparqlFetch(query, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(WD_SPARQL + "?format=json&query=" + encodeURIComponent(query), { headers: { Accept: "application/sparql-results+json" }, signal: ctrl.signal });
    if (!r.ok) throw new Error("sparql " + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}
// Stage name from Wikidata: the label is often the full name ("Lee Seok-min"); the aliases carry the stage name ("DK").
function stageName(label, aliases, pseud) {
  const latin = (x) => /^[\p{Script=Latin}\d.'’-]+$/u.test(x);
  const one = (x) => String(x || "").replace(/\.\s+/g, ".").trim();
  if (latin(label.replace(/[\s-]/g, "")) && !/[\s]/.test(label.trim())) return label;
  const cands = [...aliases, ...String(pseud || "").split(/[\/|]/)].map(one).filter((x) => x && !/\s/.test(x) && latin(x) && x.length >= 2);
  const lab = gsq(label);
  const inside = cands.filter((x) => lab.includes(gsq(x))).sort((a, b) => a.length - b.length);
  if (inside.length) return inside[0];
  const short = [...cands].sort((a, b) => a.length - b.length);
  return short[0] || label;
}
// Find K-pop groups by name. Wikidata's search API (www.wikidata.org/w/api.php) stopped answering
// browsers, so this asks the query service for items whose name or other name is exactly the term.
const WD_GROUP_TYPES = ["Q215380", "Q641066", "Q216337", "Q5741069", "Q2088357", "Q9212979", "Q56816954", "Q1144915"];
async function wdFindGroups(term) {
  const t = String(term || "").trim(); if (!t) return [];
  const title = t.toLowerCase().replace(/(^|[\s(_-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const variants = [...new Set([t, t.toUpperCase(), t.toLowerCase(), title])];
  const vals = variants.flatMap((v) => ["en", "ko", "mul"].map((l) => `${JSON.stringify(v)}@${l}`)).join(" ");
  // debut year: start of the work period (P2031) or, without it, the founding date (P571)
  const q = `SELECT ?item ?itemLabel ?itemDescription (GROUP_CONCAT(DISTINCT STRAFTER(STR(?type), "entity/"); separator="|") AS ?types) (SAMPLE(?c) AS ?country) (MIN(YEAR(?ws)) AS ?wsY) (MIN(YEAR(?inc)) AS ?incY) WHERE {
    VALUES ?name { ${vals} }
    { ?item rdfs:label ?name } UNION { ?item skos:altLabel ?name }
    OPTIONAL { ?item wdt:P31 ?type } OPTIONAL { ?item wdt:P495 ?c } OPTIONAL { ?item wdt:P2031 ?ws } OPTIONAL { ?item wdt:P571 ?inc }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,ko". }
  } GROUP BY ?item ?itemLabel ?itemDescription LIMIT 60`;
  const j = await sparqlFetch(q);
  return j.results.bindings.map((b) => {
    const description = b.itemDescription ? b.itemDescription.value : "";
    const types = b.types ? b.types.value.split("|") : [];
    const isGroup = types.some((x) => WD_GROUP_TYPES.includes(x)) || /(group|band|unit|duo|trio|grupo|banda)/i.test(description);
    const korean = (b.country && /Q884$/.test(b.country.value)) || /(south korean|korean|k-pop|coreano|coreana)/i.test(description);
    const ws = b.wsY ? Number(b.wsY.value) : null, inc = b.incY ? Number(b.incY.value) : null;
    const debut = ws ? { year: ws, prop: "P2031" } : inc ? { year: inc, prop: "P571" } : null;
    return { id: b.item.value.split("/").pop(), label: b.itemLabel ? b.itemLabel.value : t, description, isGroup: isGroup && !/discogra/i.test(description), korean, debut };
  }).filter((c) => c.isGroup).sort((a, b) => b.korean - a.korean);
}
async function lookupMembers(name, qid) {
  const groups = await wdFindGroups(name);
  const pick = qid ? groups.find((g) => g.id === qid) || { id: qid, label: name } : groups.find((g) => g.korean) || groups[0];
  if (!pick) return { found: false };
  const q = `SELECT ?m ?mLabel ?end (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) (SAMPLE(?ps) AS ?pseud) WHERE {
    { wd:${pick.id} p:P527 ?st . ?st ps:P527 ?m . OPTIONAL { ?st pq:P582 ?end } }
    UNION { ?m p:P463 ?st2 . ?st2 ps:P463 wd:${pick.id} . OPTIONAL { ?st2 pq:P582 ?end } }
    OPTIONAL { ?m skos:altLabel ?alt FILTER(LANG(?alt) = "en") }
    OPTIONAL { ?m wdt:P742 ?ps }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,ko". } } GROUP BY ?m ?mLabel ?end`;
  const r = await sparqlFetch(q);
  const byId = new Map();
  for (const b of r.results.bindings) {
    const id = b.m.value; let e = byId.get(id);
    if (!e) { e = { label: b.mLabel.value, wd: id.split("/").pop(), aliases: new Set(), pseud: "", open: false, ended: false }; byId.set(id, e); }
    if (b.alts && b.alts.value) b.alts.value.split("|").map((a) => a.replace(/\s*\([^)]*\)\s*/g, " ").replace(/[,/]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean).forEach((a) => e.aliases.add(a));
    if (b.pseud && b.pseud.value) e.pseud = b.pseud.value;
    if (b.end) e.ended = true; else e.open = true;
  }
  const all = [...byId.values()].filter((e) => !/^Q\d+$/.test(e.label)).map((e) => {
    const aliases = [...e.aliases];
    const name = stageName(e.label, aliases, e.pseud);
    const aka = [e.label, ...aliases].filter((x) => x && gsq(x) !== gsq(name)).filter((x, i, arr) => arr.findIndex((y) => gsq(y) === gsq(x)) === i).slice(0, 3);
    return { ...e, member: { name, ...(aka.length ? { aka } : {}), ...(/^Q\d+$/.test(e.wd) ? { wd: e.wd } : {}) } };
  });
  return {
    found: true,
    entity: { id: pick.id, label: pick.label || name, description: pick.description || "", url: "https://www.wikidata.org/wiki/" + pick.id, debut: pick.debut || null },
    current: all.filter((e) => e.open && !e.ended).map((e) => e.member),
    unsure: all.filter((e) => e.open && e.ended).map((e) => e.member),
    former: all.filter((e) => !e.open && e.ended).map((e) => e.member),
    others: groups.filter((g) => g.id !== pick.id).slice(0, 6),
  };
}
