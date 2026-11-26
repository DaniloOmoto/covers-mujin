// ---------------------------------------------------------------- Debut: draft de idols e a carreira de um grupo
// A game, played alone against bots, all in the browser (saved in localStorage, nothing on the server):
// 1. Montar: the group's name, how many members, how many rival groups (bots) and how long the career lasts.
// 2. Leilão: the idols of the site's Grupos (and the suggested list) come up one at a time, with a timer; everyone has
//    100 moedas, the highest bid takes the idol. The bots bid by what each idol is worth to them.
// 3. Carreira: 5 to 20 years (chosen), debut to graduation. Every year you choose the comeback's genre, concept and
//    choreography (the rivals choose too); only then the game draws the year's trends (the genre, the concept and the
//    choreography in fashion, a saturated genre and an event of the year), and the year is simulated: charts, music show wins, battles
//    against the rivals, fandom, events, and the year-end awards.
// 4. Graduação: the career summary, a title (Lenda, Ícone…), the best careers of this browser and an image to share.
// The idols' attributes are made up for the game, the same every time for the same name (a seed from the name).

const DB_SAVE = "mujin_debut_save", DB_HALL = "mujin_debut_hall";
// the career lengths to choose from
const DB_YEARS = [5, 8, 10, 13, 15]; // the career: 8 years by default, 15 at most (a slider, any year in between)
const DB_YEARS_MIN = 5, DB_YEARS_MAX = 15;
const dbYearsSlider = (name, v, attrs = "") => `<span class="dbn-slider"><input type="range" name="${name}" min="${DB_YEARS_MIN}" max="${DB_YEARS_MAX}" step="1" value="${v}" ${attrs} aria-label="Duração da carreira em anos"><output>${v}</output></span>`;
const DB_STATS = [["voc", "Vocal"], ["dan", "Dança"], ["rap", "Rap"], ["vis", "Visual"], ["stg", "Palco"]];
// what each choice asks of the group: weights over the five attributes
const DB_GENRES = [
  ["pop", "Pop", { voc: 1, dan: 1, rap: .6, vis: 1, stg: 1 }], ["ballad", "Balada", { voc: 2.2, vis: .6, stg: .7 }], ["rock", "Rock", { voc: 1.5, stg: 1.6, rap: .4 }],
  ["hiphop", "Hip-hop", { rap: 2, dan: 1.2, stg: 1 }], ["edm", "EDM", { dan: 1.8, stg: 1.3, vis: .6 }], ["rnb", "R&B", { voc: 1.7, vis: 1, dan: .6 }],
  ["citypop", "City pop", { voc: 1.3, vis: 1.3, stg: .5 }], ["latin", "Latin pop", { dan: 1.5, vis: 1, voc: .8 }], ["trap", "Trap", { rap: 1.8, stg: 1.3, dan: .7 }], ["retro", "Jazz retrô", { voc: 1.6, stg: 1, vis: .8 }],
];
const DB_CONCEPTS = [
  ["cute", "Fofo", { vis: 1.6, stg: .8 }], ["crush", "Crush (poderoso)", { stg: 1.6, rap: .8, dan: .8 }], ["dark", "Dark", { stg: 1.4, voc: .8, dan: .8 }],
  ["fresh", "Teen fresh", { vis: 1.2, dan: 1 }], ["elegant", "Elegante", { vis: 1.4, voc: 1 }], ["retro", "Retrô", { voc: 1, vis: 1, stg: .6 }],
  ["sexy", "Sexy", { vis: 1.3, dan: 1.2 }], ["fantasy", "Fantasia", { stg: 1.2, vis: 1.2 }], ["street", "Street", { rap: 1.3, dan: 1.1 }], ["emotional", "Emotivo", { voc: 1.6, stg: .6 }],
];
const DB_CHOREOS = [
  ["power", "Poderosa", { dan: 1.8, stg: 1 }], ["sync", "Sincronizada", { dan: 1.6, vis: .4 }], ["point", "Point dance (viral)", { dan: 1, vis: 1, stg: .6 }],
  ["flow", "Fluida / contemporânea", { dan: 1.4, voc: .6 }], ["swag", "Swag / freestyle", { rap: 1, dan: 1, stg: .8 }], ["minimal", "Minimalista (foco no vocal)", { voc: 1.6 }],
];
const DB_EVENTS = [
  ["viral", "Desafio viral nas redes", "Point dance vale mais este ano."], ["global", "Boom internacional", "Os fandoms crescem mais rápido."],
  ["crowded", "Ano lotado de comebacks", "A disputa nas paradas fica mais difícil."], ["survival", "Febre de reality de sobrevivência", "Grupos com muito carisma de palco se destacam."],
  ["ost", "Ano dos OSTs de dorama", "Vocais fortes ganham espaço."], ["festival", "Temporada de festivais", "Performances ao vivo contam mais."], ["calm", "Ano tranquilo", "Nada fora do normal."],
  ["y2k", "Febre da nostalgia Y2K", "Conceito retrô, jazz retrô e city pop ganham +5."], ["girlcrush", "Era do girl crush", "Conceitos crush, dark e street ganham +4."],
  ["variety", "Boom dos programas de variedades", "Visual e carisma de palco pesam mais."], ["dance", "Ano da dança de performance", "Grupos com muita dança se destacam."],
  ["rapshow", "Programa de rap em alta", "Hip-hop e trap ganham +4; rap forte pesa mais."], ["mvwar", "Guerra de MVs no YouTube", "Clipe de alto orçamento vale +4 a mais."],
  ["tours", "Ano das turnês mundiais", "Turnê antes do lançamento vale +4 a mais e o fandom cresce mais."], ["friends", "Ano das amizades no palco", "A química de ex-colegas vale o dobro."],
  ["pressure", "Pressão das agências", "Elencos cansados (fadiga acima de 40%) perdem 3 pontos."],
  ["ballads", "Inverno das baladas", "Balada, R&B e o conceito emotivo ganham +4."], ["cf", "Ano dos comerciais (CF)", "Grupos com visual médio de 80 ou mais ganham +4."],
  ["vocals", "Febre dos covers vocais", "Grupos com vocal médio de 80 ou mais ganham +4."], ["rookies", "Ano dos novatos", "Nos 3 primeiros anos de carreira, +4 na nota."],
  ["veterans", "Volta dos veteranos", "A partir do 5º ano de carreira, +4 na nota."], ["fanmeet", "Ano dos fanmeetings", "O fandom de todos cresce 10% a mais."],
  ["scandals", "Onda de escândalos na indústria", "Elencos muito cansados (fadiga acima de 55%) perdem 4 pontos."], ["latin", "Febre latina", "Latin pop e EDM ganham +4."],
];
const DB_TITLES_A = ["Love", "Dream", "Fire", "Moon", "Butterfly", "Runaway", "Crush", "Gold", "Siren", "Bloom", "Echo", "Ice", "Paradise", "Thunder", "Candy", "Galaxy", "Rush", "Mirage", "Pulse", "Blossom", "Venom", "Halo", "Rewind", "Shine", "Wild", "Velvet", "Spark", "Eclipse", "Daydream", "Overdrive"];
const DB_TITLES_B = ["", "", "", " Night", " Dive", " Shot", " Light", " Wave", " Rain", " Code", " Game", " Mode", " Tonight", " (Remix)", " Forever"];
// the bots' producers (made-up names); the players type their own
// the year's show: how long (the setup and the room rules)
const DB_SIM_OPTS = [[0, "Sem animação (direto ao resultado)"], [10, "10 s"], [20, "20 s (padrão)"], [30, "30 s"]];
const DB_BOT_PDS = ["PD Kang", "PD Yoon", "PD Han", "PD Seo", "PD Jang", "PD Lim", "PD Baek", "PD Moon", "PD Shin", "PD Oh", "PD Kwon", "PD Hwang", "PD Song", "PD Ryu", "PD Nam", "PD Choi"];
// a team's producer (games from before the producers have none)
const dbPd = (t) => (t && t.pd) || "";
const DB_BOT_NAMES = ["NEOVA", "LUMINA", "PRISM8", "VIVIDE", "ECLIPS", "AURAZ", "ORBITT", "MUSEUM", "ZENITH", "BLAZE9", "STARRY", "VERSA", "NOCTIS", "HALOS", "KAIROS", "SOLARE"];

// ---------- randomness: seeded (so an idol is always the same) and per game
const dbHash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function dbRng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let dbR = Math.random;
const dbPick = (list) => list[Math.floor(dbR() * list.length)];
const dbShuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(dbR() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- the idols: from the site's groups and the suggested list
let dbSeedGroups = null;
// girl group, boy group or co-ed, by the group's name (the Grupos tab doesn't say). A group missing from these lists
// only enters a "Misto" game.
const DB_GIRL = ["2ne1", "miss a", "newjeans", "gfriend", "mamamoo", "red velvet", "i-dle", "(g)i-dle", "gidle", "ive", "sistar", "le sserafim", "fromis_9", "viviz", "itzy", "stayc", "purple kiss", "nmixx", "babymonster", "meovv",
  "baby don't cry", "kiiikiii", "kiss of life", "triples", "atheart", "young posse", "wjsn", "rescene", "snsd", "girls' generation", "izna", "illit", "twice", "blackpink",
  "aespa", "newjeans", "njz", "red velvet", "mamamoo", "apink", "gfriend", "kep1er", "loona", "artms", "dreamcatcher", "everglow", "weeekly", "billlie", "h1-key", "hearts2hearts",
  "qwer", "unis", "fifty fifty", "vcha", "2ne1", "wonder girls", "f(x)", "t-ara", "aoa", "exid", "oh my girl", "lovelyz", "clc", "brave girls", "secret", "miss a", "4minute",
  "rainbow", "kara", "after school", "girl's day", "nature", "cignature", "lightsum", "xg", "badvillain", "say my name", "ifeye", "izone", "iz*one", "everglow", "woo!ah!", "tri.be"];
const DB_BOY = ["shinee", "pentagon", "zerobaseone", "zb1", "bigbang", "2pm", "nct", "stray kids", "txt", "tomorrow x together", "exo", "monsta x", "seventeen", "wayv", "enhypen", "highlight", "beast", "ateez", "btob", "boynextdoor", "nexz",
  "day6", "cortis", "p1harmony", "kickflip", "tws", "alpha drive one", "got7", "riize", "idntt", "xdinary heroes", "nct 127", "nct dream", "nct", "nct wish", "tunexx",
  "xikers", "bts", "shinee", "big bang", "bigbang", "super junior", "zerobaseone", "zb1", "the boyz", "treasure", "ikon", "winner", "astro", "vixx", "infinite", "2pm",
  "b.a.p", "sf9", "pentagon", "cravity", "oneus", "verivery", "tempest", "evnne", "&team", "8turn", "the wind", "ampers&one", "younite", "n.flying", "the rose", "lucy",
  "cnblue", "ftisland", "teen top", "b1a4", "u-kiss", "shownu x hyungwon", "wanna one", "x1", "ab6ix", "golden child", "dkz", "onewe", "bdc", "drippin", "just b", "mcnd", "trendz"];
const DB_COED = ["kard", "jaurim", "akmu", "akdong musician", "cool", "koyote", "roo'ra", "all day project", "allday project"];
function dbGroupKind(name) { const n = normText(name); const has = (l) => l.some((x) => normText(x) === n); return has(DB_GIRL) ? "girl" : has(DB_BOY) ? "boy" : has(DB_COED) ? "coed" : ""; }
const DB_KINDS = [["mixed", "Misto (todos os idols)"], ["girl", "Girl group"], ["boy", "Boy group"]];
// the editors' adjustments (the hidden "Idols do Debut" tab): { "<idol>|<group>": { s, p } }
let dbAdj = null, dbOffGroups = new Set(); // the groups switched off in the game (Idols tab), normalized
const dbAdjKey = (name, group) => normText(name).replace(/\s+/g, " ") + "|" + normText(group).replace(/\s+/g, " ");
async function dbAdjLoad(force) {
  if (dbAdj && !force) return dbAdj;
  try { const r = await fetch(edUrl("/api/settings?debut=1"), { cache: "no-store" }); const j = r.ok ? await r.json() : {}; dbAdj = j.debutIdols || {}; dbOffGroups = new Set(j.debutOff || []); } catch (e) { dbAdj = dbAdj || {}; }
  return dbAdj;
}
// an idol with the editors' numbers and photo, when there are any
function dbAdjusted(x) {
  const o = (dbAdj || {})[dbAdjKey(x.name, x.group)]; if (!o) return x;
  const y = { ...x, s: o.s ? { ...o.s } : { ...x.s } };
  if (o.s) { y.ovr = dbOvr(y.s); y.main = DB_STATS.map(([k]) => k).sort((a, b) => y.s[b] - y.s[a])[0]; }
  if (o.p) y.photo = o.p;
  return y;
}
// the attributes researched for the idols of the site's groups (data/debut-stats.json: the positions in each
// group's profile on kprofiles.com, how big the group is, and what fans agree about the best-known names)
let dbStatsSeed = null, dbPhotos = {};
async function dbStatsLoad() {
  if (dbStatsSeed) return;
  // the game's own idol photos (data/debut-photos.json: "<idol>|<group>" -> /assets/idols/<group>/<idol>.webp, 360×480)
  const ph = fetch("/data/debut-photos.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  try { const r = await fetch("/data/debut-stats.json"); dbStatsSeed = r.ok ? (await r.json()).stats || {} : {}; } catch (e) { dbStatsSeed = {}; }
  dbPhotos = (await ph) || {};
}
// idols of the game who are not in a group of the Grupos tab: IU (soloist) and two icon groups, BLACKPINK and BTS
const DB_EXTRA = [
  { name: "IU", group: "Solista", kind: "girl", solo: true },
  ...["Jisoo", "Jennie", "Rosé", "Lisa"].map((name) => ({ name, group: "BLACKPINK", kind: "girl" })),
  ...["RM", "Jin", "Suga", "J-Hope", "Jimin", "V", "Jungkook"].map((name) => ({ name, group: "BTS", kind: "boy" })),
  ...["Karina", "Giselle", "Winter", "Ningning"].map((name) => ({ name, group: "aespa", kind: "girl" })),
  ...["Nayeon", "Jeongyeon", "Momo", "Sana", "Jihyo", "Mina", "Dahyun", "Chaeyoung", "Tzuyu"].map((name) => ({ name, group: "TWICE", kind: "girl" })),
  ...["Jiwoo", "Carmen", "Yuha", "Stella", "Juun", "A-na", "Ian", "Ye-on"].map((name) => ({ name, group: "Hearts2Hearts", kind: "girl" })),
  ...["Irene", "Seulgi", "Wendy", "Joy", "Yeri"].map((name) => ({ name, group: "Red Velvet", kind: "girl" })),
  ...["Onew", "Key", "Minho", "Taemin"].map((name) => ({ name, group: "SHINee", kind: "boy" })),
  ...["CL", "Bom", "Dara", "Minzy"].map((name) => ({ name, group: "2NE1", kind: "girl" })),
  ...["Hui",  "Jinho",  "Hongseok",  "Shinwon",  "Yeo One",  "Yan An",  "Yuto",  "Kino",  "Wooseok"].map((name) => ({ name, group: "PENTAGON", kind: "boy" })),
  ...["Minji",  "Hanni",  "Danielle",  "Haerin",  "Hyein"].map((name) => ({ name, group: "NewJeans", kind: "girl" })),
  ...["Sung Hanbin",  "Kim Jiwoong",  "Seok Matthew",  "Kim Taerae",  "Park Gunwook"].map((name) => ({ name, group: "ZEROBASEONE", kind: "boy" })),
  ...["G-Dragon",  "Taeyang",  "Daesung"].map((name) => ({ name, group: "BIGBANG", kind: "boy" })),
  ...["Sowon",  "Yerin",  "Yuju"].map((name) => ({ name, group: "GFRIEND", kind: "girl" })),
  ...["Fei",  "Jia",  "Min",  "Suzy"].map((name) => ({ name, group: "miss A", kind: "girl" })),
  ...["Jun. K",  "Nichkhun",  "Taecyeon",  "Wooyoung",  "Junho",  "Chansung"].map((name) => ({ name, group: "2PM", kind: "boy" })),
  ...["Solar",  "Moonbyul",  "Wheein",  "Hwasa"].map((name) => ({ name, group: "MAMAMOO", kind: "girl" })),
];
// the stars (Estrela and Lenda, geral 82 or more) are a bit above the average in everything: +2 in each attribute
function dbStarBoost(x) {
  if (x.ovr < 82) return x;
  const s = Object.fromEntries(DB_STATS.map(([k]) => [k, Math.min(99, x.s[k] + 2)]));
  return { ...x, s, ovr: dbOvr(s) };
}
// an idol the editors switched off, or one of a group switched off
const dbOut = (k) => !!(dbAdj && dbAdj[k] && dbAdj[k].x);
const dbGroupOff = (g) => dbOffGroups.has(normText(g).replace(/\s+/g, " "));
// in the game, NCT's units are one group, "NCT" (the Grupos tab keeps NCT 127, NCT DREAM and WayV): a member of two
// units (Mark, Haechan) is one idol
const DB_GROUP_MERGE = { "nct 127": "NCT", "nct dream": "NCT", "wayv": "NCT", "nct u": "NCT", "nct wish": "NCT" };
// the same idol written two ways (in the Grupos tab or the seed): one idol in the game
const DB_NAME_ALIAS = { "mark lee|nct": "Mark", "seo dahyun|triples": "Dahyun", "an xin|alpha drive one": "Anxin" };
const dbGameGroup = (g) => DB_GROUP_MERGE[normText(g).replace(/\s+/g, " ")] || g;
const dbGameName = (n, g) => { const name = String(n || "").trim(); return DB_NAME_ALIAS[dbAdjKey(name, g)] || name; };
async function dbPool() {
  await Promise.all([dbAdjLoad(), dbStatsLoad()]);
  if (!dbSeedGroups) { try { const r = await fetch("/data/seed-groups.json"); dbSeedGroups = r.ok ? await r.json() : []; } catch (e) { dbSeedGroups = []; } }
  const seen = new Map();
  for (const g of [...state.groups.values(), ...dbSeedGroups]) for (const m of g.members || []) {
    const gn = dbGameGroup(g.name), name = dbGameName(m.name, gn), k = dbAdjKey(name, gn); if (!name || seen.has(k) || dbOut(k) || dbGroupOff(gn)) continue;
    seen.set(k, dbStarBoost({ ...dbAdjusted(dbIdol(name, gn)), kind: dbGroupKind(gn) }));
  }
  for (const e of DB_EXTRA) { const k = dbAdjKey(e.name, e.group); if (!seen.has(k) && !dbOut(k) && !dbGroupOff(e.group)) seen.set(k, dbStarBoost({ ...dbAdjusted(dbIdol(e.name, e.group)), kind: e.kind, solo: e.solo })); }
  // the idols the editors added by hand (Idols do Debut)
  for (const [k, o] of Object.entries(dbAdj || {})) if (o.add && !o.x && !seen.has(k) && !dbGroupOff(o.g)) seen.set(k, dbStarBoost({ ...dbAdjusted(dbIdol(o.n, o.g)), kind: o.k || dbGroupKind(o.g) }));
  return [...seen.values()];
}
const dbOvr = (s) => Math.min(99, Math.round((s.voc + s.dan + s.rap + s.vis + s.stg) / 5 + Math.max(s.voc, s.dan, s.rap, s.vis, s.stg) / 10));
// an idol: the researched attributes when there are some, otherwise made up from the name (always the same)
function dbIdol(name, group) {
  const x = dbIdolBase(name, group), ph = dbPhotos[dbAdjKey(name, group)];
  return ph ? { ...x, photo: ph } : x;
}
function dbIdolBase(name, group) {
  const real = dbStatsSeed && dbStatsSeed[dbAdjKey(name, group)];
  if (real) {
    const s = { ...real }, main = DB_STATS.map(([k]) => k).sort((a, b) => s[b] - s[a])[0];
    return { id: dbHash(name + "|" + group).toString(36), name, group, s, ovr: dbOvr(s), main };
  }
  const r = dbRng(dbHash(name + "|" + group)), base = 48 + r() * 22, s = {};
  // one or two strong points, like a group's main vocal or main dancer
  const main = DB_STATS[Math.floor(r() * 5)][0], second = DB_STATS[Math.floor(r() * 5)][0];
  for (const [k] of DB_STATS) s[k] = Math.round(Math.min(98, base + (r() - .5) * 26 + (k === main ? 22 : 0) + (k === second ? 9 : 0)));
  const ovr = dbOvr(s);
  return { id: dbHash(name + "|" + group).toString(36), name, group, s, ovr, main };
}
// the formation: like a football line-up, each member takes a position in the group, and a position asks for some
// attributes. The main positions (Main Vocal, Main Dancer…) lead their attribute in the group's power, so the right
// person in the right place counts; a group of n members fills the first n positions.
const DB_POSITIONS = [
  ["leader", "Líder", { stg: .6, vis: .2, voc: .2 }, "Segura o grupo: no palco e nas crises"],
  ["mvoc", "Main Vocal", { voc: 1 }, "As notas altas e os refrões"],
  ["mdan", "Main Dancer", { dan: 1 }, "Puxa a coreografia"],
  ["mrap", "Main Rapper", { rap: 1 }, "Os versos de rap"],
  ["vis", "Visual", { vis: 1 }, "O rosto do grupo nas fotos e capas"],
  ["center", "Center", { vis: .5, stg: .5 }, "O meio da formação no palco"],
  ["lvoc", "Lead Vocal", { voc: .7, stg: .3 }, "Divide os vocais com a Main Vocal"],
];
const DB_POS_MAIN = { voc: "mvoc", dan: "mdan", rap: "mrap", vis: "vis", stg: "center" };
const dbSlots = () => DB_POSITIONS.slice(0, Math.min(DB_POSITIONS.length, DB.setup.size));
const dbPosFit = (id, pos) => dbFit(DB.idols[id].s, pos[2]);
// the best line-up the game finds: the strongest fits first (bots, "Montar automaticamente" and old saves)
function dbAutoForm(t) {
  const pairs = [];
  for (const pos of dbSlots()) for (const id of t.members) pairs.push([dbPosFit(id, pos), pos[0], id]);
  pairs.sort((a, b) => b[0] - a[0]);
  const form = {}, used = new Set();
  for (const [, k, id] of pairs) if (!form[k] && !used.has(id)) { form[k] = id; used.add(id); }
  return form;
}
// the formation, always valid: each slot a member of the group, nobody twice
function dbForm(t) {
  const f = t.form || {}, used = new Set(), out = {};
  for (const [k] of dbSlots()) if (t.members.includes(f[k]) && !used.has(f[k])) { out[k] = f[k]; used.add(f[k]); }
  if (Object.keys(out).length < dbSlots().length) { const auto = dbAutoForm(t); for (const [k] of dbSlots()) if (!out[k]) { const id = auto[k] && !used.has(auto[k]) ? auto[k] : t.members.find((m) => !used.has(m)); out[k] = id; used.add(id); } }
  return out;
}
// how well the line-up fits, 0–100 (the average of each member's fit in their position)
function dbFormFit(t) { const f = dbForm(t), sl = dbSlots(); return sl.reduce((s, pos) => s + dbPosFit(f[pos[0]], pos), 0) / sl.length; }
const dbPos = (idol) => ({ voc: "Vocal", dan: "Dança", rap: "Rap", vis: "Visual", stg: "Palco" })[idol.main];

// ---------- the game state
let DB = null; // { phase, setup, teams, pool, lot, log, year, years, history, trends, result, picks, ready }
// the multiplayer room (js/debut-net.js): on, host (this browser runs the game), pid (this player), room code
let dbNet = { on: false, host: false, pid: "", room: "", skew: 0 };
// what this browser is choosing and hasn't sent yet (not part of the game, which the host may replace)
const dbLocal = { pick: {}, formOpen: false };
const DB_SAVE_NET = "mujin_debut_net";
const dbSaveKey = () => (dbNet.on ? DB_SAVE_NET : DB_SAVE);
function dbSave() { if (dbNet.on && !dbNet.host) return; try { if (DB) localStorage.setItem(dbSaveKey(), JSON.stringify({ ...DB, timer: null })); else localStorage.removeItem(dbSaveKey()); } catch (e) {} }
function dbLoad() { try { const j = JSON.parse(localStorage.getItem(DB_SAVE) || "null"); return j && j.phase ? j : null; } catch (e) { return null; } }
// the players' groups: in a solo game the first; with friends, one per person (pid), the rest are bots
const dbHuman = (t) => !!(t && (t.me || t.human));
const dbHumans = () => DB.teams.map((t, i) => (dbHuman(t) ? i : -1)).filter((i) => i >= 0);
// a player who is playing right now: with friends, whoever dropped out of the room (t.away) is played by a bot until
// they come back
const dbPlays = (t) => dbHuman(t) && !t.away;
const dbWaiting = () => dbHumans().filter((i) => dbPlays(DB.teams[i]));
// ---------- the bots' personalities (drawn at random for each bot): how they value an idol and pace their coins.
// early / late: how much of its fair share per open slot the bot is willing to go over, at the start and at the end of
// the auction; star: weight for the stars (82+) vs the rest; keep: part of the starting coins it doesn't spend (cash for
// the years); act: how eager it is to raise; snipe: raises at the last seconds
const DB_BOT_P = {
  gastador: { name: "Gastador", desc: "vai com tudo nos primeiros lotes", early: 1.7, late: 1.05, star: 1.15, keep: 0, act: .6, snipe: .3 },
  poupador: { name: "Poupador", desc: "guarda moedas e uma vaga para o fim do leilão", hold: true, early: .75, late: 1.8, star: 1, keep: .15, act: .4, snipe: .5 },
  estrelas: { name: "Caçador de estrelas", desc: "paga caro só pelas estrelas e guarda uma vaga para uma Lenda", hold: true, early: 1.3, late: 1.3, star: 1.6, low: .55, keep: .05, act: .5, snipe: .4 },
  equilibrado: { name: "Equilibrado", desc: "divide o orçamento pelas vagas", early: 1.1, late: 1.3, star: 1.05, keep: .08, act: .5, snipe: .4 },
  oportunista: { name: "Oportunista", desc: "espera, ataca no fim do cronômetro e guarda uma vaga para uma Lenda", hold: true, early: .8, late: 1.6, star: 1, keep: .1, act: .25, snipe: .9 },
  estrategista: { name: "Estrategista", desc: "procura quem completa a formação", early: 1, late: 1.4, star: 1, fit: 1.35, keep: .06, act: .5, snipe: .5 },
};
const dbBotP = (t) => DB_BOT_P[(t && t.style && t.style.p) || "equilibrado"] || DB_BOT_P.equilibrado;
// what a bot (or a bot playing for someone who dropped out) would pay for an idol
function dbBotVal(t, idol) {
  const need = dbNeed(t); if (need <= 0) return 0;
  const P = dbBotP(t), K = dbK(), coins = DB.setup.coins || 100;
  // the idol's worth: its strength, the personality's taste, a bit of chance
  let v = Math.max(1, (idol.ovr - 56) * 1.05 * K) * (.8 + dbR() * .45) * (idol.ovr >= 82 ? P.star : P.low || 1);
  if (P.fit && t.members.length) { const weak = DB_STATS.map(([k]) => k).sort((a, b) => dbAvg(t, a) - dbAvg(t, b))[0]; if (idol.s[weak] >= 80) v *= P.fit; }
  // the pace: how far into the auction, and how scarce the lots still are for everyone who still needs idols
  const left = DB.pool.length + 1, progress = Math.max(0, Math.min(1, 1 - left / Math.max(1, DB.lots)));
  const want = DB.teams.reduce((a, x) => a + Math.max(0, dbNeed(x)), 0), scarce = Math.max(0, Math.min(1, (want / left - .55) / .45));
  // the personalities that "hold" keep their last open slot for a legend (geral 90+): while lots are plenty, coins are
  // kept for it, and a legend that shows up (even in the last lots) gets almost everything they have left, so nobody
  // takes one for free. The others just fill their group at their own pace
  const legend = idol.ovr >= (P.star > 1.3 ? 87 : 90), plenty = left > want * 1.4 + 2;
  if (P.hold && legend) return Math.max(0, Math.min(dbMax(t), Math.round(t.budget * (need === 1 ? .97 : .55 + .1 * dbR()))));
  if (P.hold && need === 1 && plenty) return 0;
  const hold = P.hold && need >= 2 ? Math.min(t.budget * .4, coins * (.18 + .06 * (P.late - 1))) : 0;
  const spendable = Math.max(0, t.budget - hold - P.keep * coins * (1 - .45 * progress) - (need - 1)), fair = spendable / need; // part of the reserve stays to the end
  const pace = P.early + (P.late - P.early) * progress;
  // its pace of buying: a bot ahead of it (more members than this point of the auction calls for) waits, unless the idol
  // is a big star it really wants, so it still has open slots and coins to fight for the last lots
  const ahead = t.members.length - DB.setup.size * Math.min(1, progress * 1.08 + .1);
  if (ahead >= 1 && scarce < .5 && !(idol.ovr >= 88 && P.star > 1.1)) v *= ahead >= 2 ? .2 : .4;
  // near the end, with few lots left for the slots still open, it fights for any idol it can still afford
  const floor = scarce > 0 ? fair * (.55 + .5 * scarce) : 0;
  v = Math.max(v * (1 + scarce * .6), floor);
  return Math.max(0, Math.round(Math.min(v, fair * pace * 1.35 + 1, dbMax(t))));
}
// after someone drops out (or comes back): the round goes on without waiting for them
function dbCheckRound() {
  if (!DB || !dbAuth()) return;
  if (DB.phase === "auction" && DB.lot) {
    DB.teams.forEach((t, i) => { if (dbHuman(t) && t.away && !DB.lot.val[i]) DB.lot.val[i] = dbBotVal(t, DB.idols[DB.lot.id]); });
    dbUpdPassed(); dbTick();
  } else if (DB.phase === "year" && dbWaiting().every((i) => (DB.picks || {})[i])) return dbRunYear(DB.picks || {});
  else if ((DB.phase === "reveal" || DB.phase === "year-result") && dbWaiting().every((i) => (DB.ready || {})[i])) { if (DB.phase === "reveal") DB.year = 0; return dbNextYear(); }
  dbChanged();
}
const dbMeI = () => (dbNet.on ? DB.teams.findIndex((t) => t.pid === dbNet.pid) : 0);
const dbMe = () => DB.teams[Math.max(0, dbMeI())];
const dbIsMe = (t) => t === dbMe();
const dbAuth = () => !dbNet.on || dbNet.host; // this browser runs the game
// after a change: saved, drawn, and sent to the other players
function dbChanged() { dbSave(); dbRender(); if (dbNet.on && dbNet.host && typeof dbNetPush === "function") dbNetPush(); }

// humans: the players' groups in a game with friends ([{ pid, name }]); solo: none (setup.name is the player's group)
async function dbStart(setup, humans) {
  dbR = dbRng(Date.now() & 0xffffffff);
  const people = humans && humans.length ? humans : null;
  const kind = setup.kind || "mixed", pool = dbShuffle((await dbPool()).filter((x) => kind === "mixed" || x.kind === kind));
  const nTeams = (people ? people.length : 1) + setup.rivals;
  const extra = Math.max(2, Math.min(5, Number(setup.extra) || 3));
  if (pool.length < nTeams * (setup.size + 2)) { toast(`Ainda não há idols suficientes${kind === "mixed" ? "" : kind === "girl" ? " de girl groups" : " de boy groups"} nos Grupos para esta partida. Tente menos rivais ou um grupo menor.`); return; }
  const taken = new Set((people || []).map((h) => normText(h.name)));
  const bots = dbShuffle(DB_BOT_NAMES.filter((n) => !taken.has(normText(n)))).slice(0, setup.rivals);
  // each bot a different personality (while there are enough of them), at least one that holds a slot for a legend
  const botPs = dbShuffle(Object.keys(DB_BOT_P)), nb = setup.rivals;
  if (nb && !botPs.slice(0, nb).some((k) => DB_BOT_P[k].hold)) { const j = botPs.findIndex((k) => DB_BOT_P[k].hold); [botPs[0], botPs[j]] = [botPs[j], botPs[0]]; }
  const pdTaken = new Set((people || []).map((h) => normText(h.pd || "")).concat(normText(setup.pd || ""))), dbBotPds = dbShuffle(DB_BOT_PDS.filter((n) => !pdTaken.has(normText(n))));
  const need = nTeams * setup.size, coins = setup.coins || 100;
  // the lots: each group's line-up plus a few extra idols per group (2 to 5), so nobody is left without a choice
  const lots = Math.min(pool.length, setup.lots != null && setup.extra == null ? Math.max(need + 4, setup.lots === "all" ? pool.length : Number(setup.lots) || 160) : nTeams * (setup.size + extra));
  DB = {
    phase: "auction", setup, years: setup.years === "rand" ? 13 + Math.floor(dbR() * 3) : Math.max(3, Math.min(15, Number(setup.years) || 8)), year: 0, startYear: new Date().getFullYear(),
    gid: Date.now().toString(36) + Math.floor(dbR() * 1e6).toString(36), picks: {}, ready: {},
    teams: [...(people ? people.map((h) => ({ name: h.name, pd: h.pd || "", human: true, pid: h.pid, budget: coins, members: [], fandom: 1000, hist: [], awards: [] }))
      : [{ name: setup.name || "Meu grupo", pd: setup.pd || "", me: true, budget: coins, members: [], fandom: 1000, hist: [], awards: [] }]),
      ...bots.map((n, k) => ({ name: n, pd: dbBotPds[k], budget: coins, members: [], fandom: 1000, hist: [], awards: [], style: { risk: .3 + dbR() * .6, trend: .3 + dbR() * .6, p: botPs[k % botPs.length] } }))],
    // the lots go on sale; a few more wait in reserve for whoever is still short of members at the end
    pool: pool.slice(0, lots).map((x) => x.id), reserve: pool.slice(lots, lots + 40).map((x) => x.id),
    idols: Object.fromEntries(pool.slice(0, lots + 40).map((x) => [x.id, x])), lotN: 0, lots, log: [],
    introUntil: Date.now() + DB_INTRO_MS, // the opening animation, then the first lot
  };
  dbChanged(); clearTimeout(dbTimer); dbTimer = setTimeout(dbNextLot, DB_INTRO_MS);
  return true;
}

// ---------- the auction
// a lot runs 9 s; a bid in the last seconds brings the clock back to 3 s, so nobody wins by sniping
const DB_LOT_MS = 9000, DB_BID_GRACE = 3000;
const dbK = () => (DB.setup.coins || 100) / 100; // prices follow the starting coins (100 is the base)
const dbSteps = () => (dbK() >= 2 ? [1, 5, 10] : [1, 3, 5]);
const dbWorth = (idol) => Math.max(1, Math.round((idol.ovr - 58) * .9 * dbK()));
function dbNeed(t) { return DB.setup.size - t.members.length; }
const dbMax = (t) => Math.max(0, t.budget - Math.max(0, dbNeed(t) - 1)); // keep 1 for each slot still open
function dbNextLot() {
  if (!DB || DB.phase !== "auction" || DB.lot) return; // the game was left meanwhile, or a lot is already on
  const open = DB.teams.filter((t) => dbNeed(t) > 0);
  if (!open.length || !DB.pool.length) return dbEndAuction();
  const id = DB.pool.shift(), idol = DB.idols[id];
  DB.lot = { id, bid: 0, lead: -1, ends: Date.now() + DB_LOT_MS, pass: {}, n: ++DB.lotN };
  dbUpdPassed();
  // what each bot (and each player a bot stands in for) would pay for this idol
  DB.lot.val = DB.teams.map((t) => (dbPlays(t) ? 0 : dbBotVal(t, idol)));
  dbChanged(); dbTick();
}
// every player is out of this lot (passed or with a full group): the bots finish it quickly
function dbUpdPassed() { const L = DB.lot; if (L) L.passed = dbWaiting().every((i) => (L.pass || {})[i] || dbNeed(DB.teams[i]) <= 0); }
const dbIPassed = () => !!(DB.lot && ((DB.lot.pass || {})[dbMeI()] || (!dbNet.on && DB.lot.passed && !DB.lot.pass)));
function dbBid(ti, amount) {
  const L = DB.lot, t = DB.teams[ti]; if (!L || dbNeed(t) <= 0) return false;
  const v = Math.max(L.bid + 1, amount); if (v > dbMax(t)) return false;
  L.bid = v; L.lead = ti; L.ends = Math.max(L.ends, Date.now() + DB_BID_GRACE);
  if (dbNet.on && dbNet.host && typeof dbNetLot === "function") dbNetLot();
  return true;
}
let dbTimer = null;
function dbTick() {
  clearTimeout(dbTimer); if (!DB || DB.phase !== "auction" || !DB.lot) return;
  const L = DB.lot, now = Date.now();
  // the bots: each may raise when it isn't leading and the price is under what it would pay
  for (let i = 0; i < DB.teams.length; i++) {
    if (L.lead === i || dbPlays(DB.teams[i])) continue;
    const t = DB.teams[i], cap = Math.min(L.val[i] || 0, dbMax(t)), P = dbBotP(t), end = L.ends - now < 2500;
    // a bot jumps part of the way to what it would pay, so a lot doesn't drag one coin at a time; some wait for the
    // last seconds of the timer
    if (cap > L.bid && dbR() < (L.passed ? .8 : end ? Math.max(P.act, P.snipe) : P.act)) { dbBid(i, L.bid + Math.max(1, Math.round((cap - L.bid) * (.15 + dbR() * .35)))); DB.log.unshift(`${t.name} deu ${L.bid}`); DB.log = DB.log.slice(0, 8); break; }
  }
  // everyone else is out: the lot ends sooner
  const anyLeft = DB.teams.some((t, i) => i !== L.lead && !dbPlays(t) && Math.min(L.val[i] || 0, dbMax(t)) > L.bid);
  if (L.passed && !anyLeft) L.ends = Math.min(L.ends, now + 400);
  if (now >= L.ends) return dbCloseLot();
  dbLotPaint(); dbTimer = setTimeout(dbTick, L.passed ? 140 : 380);
}
function dbCloseLot() {
  const L = DB.lot, idol = DB.idols[L.id];
  if (L.lead >= 0) { const t = DB.teams[L.lead]; t.budget -= L.bid; t.members.push(L.id); DB.log.unshift(`${t.name} levou ${idol.name} por ${L.bid}`); }
  else { DB.log.unshift(`${idol.name} ficou sem lance`); (DB.reserve = DB.reserve || []).push(L.id); }
  DB.sold = { id: L.id, ti: L.lead, price: L.bid };
  DB.log = DB.log.slice(0, 8); DB.lot = null; setTimeout(dbNextLot, L.lead >= 0 && dbHuman(DB.teams[L.lead]) ? 1400 : 900);
  dbChanged();
}
// the rest of a player's group, picked by the game: the best idols still in line that fit the budget (with the
// attributes hidden, at random). The lot on sale stays on sale.
function dbAutofill(ti) {
  const me = DB.teams[ti], cur = DB.lot && DB.lot.id;
  const line = DB.pool.filter((id) => id !== cur).map((id) => DB.idols[id]);
  const left = DB.setup.hide ? dbShuffle(line) : line.sort((x, y) => y.ovr - x.ovr);
  while (dbNeed(me) > 0 && left.length) {
    const per = Math.max(1, Math.floor(me.budget / dbNeed(me))), x = left.find((i) => dbWorth(i) <= per) || left[left.length - 1];
    const price = Math.min(me.budget - (dbNeed(me) - 1), dbWorth(x));
    me.budget -= Math.max(0, price); me.members.push(x.id); DB.pool = DB.pool.filter((id) => id !== x.id); left.splice(left.indexOf(x), 1);
    DB.log.unshift(`${me.name} levou ${x.name} por ${price}`);
  }
  DB.log = DB.log.slice(0, 8);
  if (DB.lot && DB.lot.lead === ti && dbNeed(me) <= 0) { DB.lot.lead = -1; DB.lot.bid = 0; } // a full group can't win the lot
  dbUpdPassed();
}
function dbEndAuction() {
  // anyone short of members gets the cheapest left, for 0
  const left = DB.pool.concat(DB.reserve || []).map((id) => DB.idols[id]).filter(Boolean).sort((a, b) => a.ovr - b.ovr);
  for (const t of DB.teams) while (dbNeed(t) > 0 && left.length) t.members.push(left.shift().id);
  for (const t of DB.teams) t.form = dbHuman(t) ? dbForm({ ...t, form: dbDraftForm(t) }) : dbAutoForm(t); // the players keep how they arranged it
  for (const t of DB.teams) t.cash = t.budget; // the coins left become the agency's cash
  // the trade market: open for the room's time (lobby rule), or without a clock (solo); -1: no market in this game
  const trs = DB.setup.trade; DB.tradeUntil = trs == null || trs === "" ? null : Number(trs) > 0 ? Date.now() + Number(trs) * 1000 : -1;
  DB.deadline = dbTurnMs() ? Math.max(Date.now() + dbTurnMs(), DB.tradeUntil > 0 ? DB.tradeUntil + 15000 : 0) : 0;
  DB.phase = "reveal"; DB.lot = null; DB.ready = {}; clearTimeout(dbTimer); dbChanged();
}

// ---------- the career
const dbAvg = (t, k) => t.members.reduce((s, id) => s + DB.idols[id].s[k], 0) / t.members.length;
const dbTop = (t, k) => Math.max(...t.members.map((id) => DB.idols[id].s[k]));
// the group's power: the average of the members plus whoever holds the main position of each attribute (with no such
// position in a small group, the best at it)
function dbPower(t) {
  const p = {}, f = dbForm(t);
  for (const [k] of DB_STATS) { const h = f[DB_POS_MAIN[k]]; p[k] = .55 * dbAvg(t, k) + .45 * (h ? DB.idols[h].s[k] : dbTop(t, k)); }
  return p;
}
const dbFit = (p, w) => { let s = 0, n = 0; for (const [k, x] of Object.entries(w)) { s += p[k] * x; n += x; } return s / n; };
// the two options next to one on its roulette wheel (the wheel goes around: the last one is next to the first)
const dbNear = (list, id) => { const k = list.findIndex((x) => x[0] === id), n = list.length; return k < 0 ? [] : [list[(k + n - 1) % n][0], list[(k + 1) % n][0]]; };
function dbDrawTrends() {
  const g = dbShuffle(DB_GENRES);
  return { genre: g[0][0], cold: g[g.length - 1][0], concept: dbPick(DB_CONCEPTS)[0], choreo: dbPick(DB_CHOREOS)[0], event: dbPick(DB_EVENTS)[0] };
}
// the career's phase: rookies still growing, the prime, then the long tail before the graduation
function dbPhase(y, n) { if (y === 1) return .9; if (y <= 3) return .96 + y * .02; if (y <= n - 4) return 1.04; return 1.04 - (y - (n - 4)) * .035; }
// the year's training: the whole group works on one attribute. Who is weaker there gains more (+1 to +6), up to 99.
// Past the prime (the last 4 years) the other attributes slowly wear down a little.
// ---------- the agency's cash: what was left from the auction, plus what each year's sales bring; spent before a
// comeback on a stronger training, an expensive music video or a tour (prices follow the starting coins)
const DB_BUYS = [
  ["train", "🏋️ Treino intensivo", 15, "O treino do ano rende o dobro"],
  ["mv", "🎬 Clipe de alto orçamento", 25, "+5 na nota do comeback"],
  ["tour", "✈️ Turnê antes do lançamento", 40, "Fandom +8% e +1 na nota"],
];
const dbBuyCost = (id) => Math.round(((DB_BUYS.find((b) => b[0] === id) || [, , 0])[2]) * dbK());
// sabotage: pay to hurt one rival's comeback this year, with a chance of it coming back on you (backfire: the hit
// falls on your own score, and 5% of your fandom leaves). [id, name, cost, points, backfire chance]
const DB_SAB = [["leve", "Boato nas redes", 12, 6, .25], ["forte", "Escândalo plantado", 25, 12, .4]];
const dbSabCost = (lv) => Math.round(((DB_SAB.find((x) => x[0] === lv) || [, , 0])[2]) * dbK());
const dbCash = (t) => (t.cash != null ? t.cash : t.budget || 0);
const dbIncome = (sales) => Math.round((8 + Math.sqrt(Math.max(0, sales)) / 40) * dbK());
// what's left unchosen, drawn at random (the round's time ran out, or a player never answered)
function dbRandChoice(t, part) {
  const P = part || {}, off = (DB.offers || {})[DB.teams.indexOf(t)];
  return { genre: P.genre || dbPick(DB_GENRES)[0], concept: P.concept || dbPick(DB_CONCEPTS)[0], choreo: P.choreo || dbPick(DB_CHOREOS)[0], train: P.train || dbPick(DB_STATS)[0],
    offer: off ? P.offer || (dbR() < .5 ? "yes" : "no") : undefined, buy: P.buy || [], auto: true };
}
// ---------- fatigue: the intensive training and the tour wear the members out; a year without them is a rest.
// Tired members learn less, sing worse, and past 60% they can get hurt.
const DB_FAT_LOAD = { base: 8, train: 16, tour: 10, mv: 3 }, DB_FAT_REST = 22, DB_FAT_DECAY = 6;
const dbFat = (id) => Math.round((DB.idols[id] || {}).fat || 0);
const dbFatAvg = (t) => (t.members.length ? t.members.reduce((a, id) => a + dbFat(id), 0) / t.members.length : 0);
const dbFatLoad = (buys) => DB_FAT_LOAD.base + (buys || []).reduce((a, b) => a + (DB_FAT_LOAD[b] || 0), 0) - ((buys || []).some((b) => b === "train" || b === "tour") ? DB_FAT_DECAY : DB_FAT_REST);
const dbFatLabel = (f) => (f >= 60 ? ["rose", "Exausta"] : f >= 35 ? ["gold", "Cansada"] : ["green", "Descansada"]);
function dbFatigue(t, buys) {
  const d = dbFatLoad(buys);
  for (const id of t.members) { const x = DB.idols[id]; x.fat = Math.max(0, Math.min(100, (x.fat || 0) + d + dbR() * 4)); }
}
function dbTrain(t, k, mult = 1) {
  const late = DB.year > DB.years - dbLateN(), out = [];
  for (const id of t.members) {
    // the young ones grow faster, in the first 4 years only: a Promessa (geral under 74) gains 60% more, a Destaque
    // (under 82) 20% more
    const early = DB.year <= dbEarlyN(), x = DB.idols[id], from = x.s[k], young = !early ? 1 : x.ovr < 74 ? 1.6 : x.ovr < 82 ? 1.2 : 1, gain = Math.max(1, Math.round(((100 - from) * .1 + dbR() * 2) * mult * young * (1 - (x.fat || 0) / 160)));
    x.s[k] = Math.min(99, from + gain);
    if (late) for (const [o] of DB_STATS) if (o !== k && dbR() < .5) x.s[o] = Math.max(30, x.s[o] - 1);
    out.push({ id, from, to: x.s[k], young: young > 1.3 }); x.ovr = dbOvr(x.s);
  }
  return out;
}
// what a bot trains: often its weakest attribute, sometimes what was in fashion
function dbBotTrain(t, tr) {
  const p = dbPower(t), weak = DB_STATS.map(([k]) => k).sort((a, b) => p[a] - p[b]);
  if (tr && dbR() < .3) { const w = DB_GENRES.find((g) => g[0] === tr.genre); if (w) return Object.entries(w[2]).sort((a, b) => b[1] - a[1])[0][0]; }
  return weak[dbR() < .7 ? 0 : 1];
}
function dbBotChoice(t, tr, prev) { // tr: LAST year's trends (this year's are drawn only after everyone chose)
  const p = dbPower(t), pick = (list, hot) => {
    if (hot && dbR() < t.style.trend * .5) return hot;
    return list.map(([id, , w]) => [id, dbFit(p, w) + dbR() * 8 - (prev && (prev.genre === id || prev.concept === id) ? 6 : 0)]).sort((a, b) => b[1] - a[1])[0][0];
  };
  tr = tr || {};
  // a bot spends some of its cash, more often when it has a lot
  let cash = dbCash(t); const buy = [];
  for (const [id] of DB_BUYS) if (cash >= dbBuyCost(id) && dbR() < .35) { buy.push(id); cash -= dbBuyCost(id); }
  let sab = null; const me = DB.teams.indexOf(t);
  if (DB.year > 1 && dbR() < .08 + (t.style ? t.style.risk : .5) * .08) {
    const top = DB.teams.map((x, j) => [j, (x.hist[x.hist.length - 1] || {}).rank || 99]).filter(([j]) => j !== me).sort((a, b) => a[1] - b[1])[0];
    const lv = dbR() < .3 ? "forte" : "leve"; if (top && cash >= dbSabCost(lv)) sab = { to: top[0], lv };
  }
  return { genre: pick(DB_GENRES, tr.genre), concept: pick(DB_CONCEPTS, tr.concept), choreo: pick(DB_CHOREOS, tr.choreo), train: dbBotTrain(t, tr.genre ? tr : null), buy, ...(sab ? { sab } : {}) };
}
function dbSong() { return dbPick(DB_TITLES_A) + dbPick(DB_TITLES_B); }
// ---------- chemistry and rivalries: idols who were in the same group work better together (+2,5 per ex-colleague,
// up to +8); two generation groups with idols from the same original group are rivals, and their yearly duel moves fans
function dbChem(t) {
  const by = {}; for (const id of t.members) { const g = DB.idols[id].group; by[g] = (by[g] || 0) + 1; }
  const list = Object.entries(by).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  return { list, bonus: Math.min(8, list.reduce((s, [, n]) => s + (n - 1) * 2.5, 0)) };
}
function dbRivals(ti) {
  const mine = new Set(DB.teams[ti].members.map((id) => DB.idols[id].group)), out = [];
  DB.teams.forEach((o, j) => { if (j === ti) return; const g = [...new Set(o.members.map((id) => DB.idols[id].group))].filter((x) => mine.has(x)); if (g.length) out.push({ j, groups: g }); });
  return out;
}
// ---------- the offers of the year: from the 2nd year, a group may get one; the players accept or not, the bots by taste
// [id, title, what it is, effect(team, power) -> { score, fandom (multiplier), text, good }]
const DB_OFFERS = [
  ["reality", "📺 Convite para um reality de sobrevivência", "Exposição enorme, mas a edição pode não ajudar. Grupos com muito Palco se saem melhor.",
    (t, p) => (dbR() < .35 + (p.stg - 60) / 80 ? { score: 10, fandom: 1.12, text: "O reality foi um sucesso", good: true } : { score: -6, fandom: .97, text: "A edição do reality não ajudou", good: false })],
  ["unit", "👥 Lançar um subgrupo (unit)", "Mais músicas no ano. Dá certo se a formação estiver bem encaixada (encaixe 76 ou mais).",
    (t) => (dbFormFit(t) >= 76 ? { score: 7, fandom: 1.05, text: "O subgrupo bombou", good: true } : { score: -4, fandom: 1, text: "O subgrupo dividiu as atenções", good: false })],
  ["tour", "✈️ Turnê mundial antes do comeback", "O fandom cresce bastante, mas o grupo chega cansado ao comeback.",
    () => ({ score: -4, fandom: 1.18, text: "A turnê lotou, mas o grupo chegou cansado", good: true })],
  ["variety", "🎬 Programa de variedades fixo", "Mais gente conhece o grupo; sobra menos tempo para ensaiar.",
    () => ({ score: -2, fandom: 1.1, text: "O programa de variedades trouxe novos fãs", good: true })],
  ["ost", "🎼 OST de um dorama grande", "Vale muito a pena com vocal forte (Vocal 78 ou mais).",
    (t, p) => (p.voc >= 78 ? { score: 6, fandom: 1.06, text: "O OST virou hit", good: true } : { score: 1, fandom: 1, text: "O OST passou despercebido", good: false })],
  ["collab", "🌎 Collab com um artista estrangeiro", "Pode abrir novos mercados… ou dividir os fãs.",
    () => (dbR() < .55 ? { score: 8, fandom: 1.1, text: "A collab abriu novos mercados", good: true } : { score: -5, fandom: .98, text: "A collab dividiu os fãs", good: false })],
];
// the odds of a year's offer for a team, by running it many times (the outcomes are drawn with dbR):
// { chance (0-100), good: outcome, bad: outcome, ev: what it's worth on average }
function dbOfferOdds(t, id) {
  const o = DB_OFFERS.find((x) => x[0] === id); if (!o) return null;
  const p = dbPower(t), saved = dbR; let ok = 0, good = null, bad = null; const N = 300;
  dbR = Math.random;
  try { for (let k = 0; k < N; k++) { const r = o[3](t, p); if (r.good) { ok++; good = good || r; } else bad = bad || r; } } finally { dbR = saved; }
  const worth = (r) => (r ? r.score + (r.fandom - 1) * 40 : 0), chance = Math.round((ok / N) * 100);
  return { chance, good, bad, ev: (chance / 100) * worth(good) + (1 - chance / 100) * worth(bad) };
}
const dbOutcomeTxt = (r) => r ? `${r.score > 0 ? "+" : ""}${r.score} na nota${r.fandom !== 1 ? `, fandom ${r.fandom > 1 ? "+" : "−"}${Math.round(Math.abs(r.fandom - 1) * 100)}%` : ""}` : "";
// picks: { team index: choice } of the players (a player missing, when the host didn't wait, is chosen by the game)
function dbRunYear(picks) {
  // 1. every group chooses (the rivals only know last year's trends, like you); 2. the year's trends are drawn; 3. the year
  const choices = DB.teams.map((t, i) => (picks[i] && picks[i].train ? picks[i] : dbPlays(t) ? dbRandChoice(t) : dbBotChoice(t, DB.lastTrends, t.hist[t.hist.length - 1])));
  // the investments: paid now, if the cash allows, in the order of the list
  const bought = DB.teams.map((t, i) => { let cash = dbCash(t); const got = []; for (const [id] of DB_BUYS) if ((choices[i].buy || []).includes(id) && cash >= dbBuyCost(id)) { cash -= dbBuyCost(id); got.push(id); } t.cash = cash; return got; });
  DB.teams.forEach((t, i) => dbFatigue(t, bought[i]));
  // the sabotages: paid now too (if the cash still allows); success or backfire is drawn here
  const sabs = [];
  DB.teams.forEach((t, i) => {
    const sb = choices[i].sab, d = sb && DB_SAB.find((x) => x[0] === sb.lv), to = sb ? Number(sb.to) : -1;
    if (!d || !(to >= 0 && to < DB.teams.length) || to === i) return;
    const cost = dbSabCost(d[0]); if (dbCash(t) < cost) return;
    t.cash = dbCash(t) - cost; sabs.push({ by: i, to, lv: d[0], pts: d[3], cost, ok: dbR() >= d[4] });
  });
  // the training happens before the comeback, so it already counts this year
  const trained = DB.teams.map((t, i) => (choices[i].train ? dbTrain(t, choices[i].train, bought[i].includes("train") ? 2 : 1) : []));
  DB.trends = dbDrawTrends();
  const tr = DB.trends, y = DB.year, ev = tr.event, rows = [];
  DB.teams.forEach((t, i) => {
    const prev = t.hist[t.hist.length - 1], c = choices[i], p = dbPower(t);
    const g = DB_GENRES.find((x) => x[0] === c.genre), co = DB_CONCEPTS.find((x) => x[0] === c.concept), ch = DB_CHOREOS.find((x) => x[0] === c.choreo);
    let score = dbFit(p, g[2]) * .45 + dbFit(p, co[2]) * .3 + dbFit(p, ch[2]) * .25;
    const notes = [];
    if (c.genre === tr.genre) { score += 9; notes.push("gênero em alta"); }
    if (c.genre === tr.cold) { score -= 7; notes.push("gênero saturado"); }
    if (c.concept === tr.concept) { score += 6; notes.push("conceito em alta"); }
    if (c.choreo === tr.choreo) { score += 5; notes.push("coreografia em alta"); }
    // the two slices next to the one the roulette stopped on get a smaller bonus
    if (dbNear(DB_GENRES, tr.genre).includes(c.genre) && c.genre !== tr.cold) { score += 3; notes.push("gênero vizinho da tendência"); }
    if (dbNear(DB_CONCEPTS, tr.concept).includes(c.concept)) { score += 2; notes.push("conceito vizinho da tendência"); }
    if (dbNear(DB_CHOREOS, tr.choreo).includes(c.choreo)) { score += 2; notes.push("coreografia vizinha da tendência"); }
    if (ev === "viral" && c.choreo === "point") score += 6;
    if (ev === "ost" && (c.genre === "ballad" || c.genre === "rnb")) score += 5;
    if (ev === "survival") score += (p.stg - 70) * .15;
    if (ev === "festival") score += (dbFit(p, { voc: 1, stg: 1 }) - 70) * .15;
    if (ev === "y2k" && (c.concept === "retro" || c.genre === "retro" || c.genre === "citypop")) { score += 5; notes.push("nostalgia Y2K"); }
    if (ev === "girlcrush" && ["crush", "dark", "street"].includes(c.concept)) { score += 4; notes.push("era do girl crush"); }
    if (ev === "variety") score += (dbFit(p, { vis: 1, stg: .5 }) - 70) * .15;
    if (ev === "dance") score += (p.dan - 70) * .15;
    if (ev === "rapshow") { if (c.genre === "hiphop" || c.genre === "trap") { score += 4; notes.push("programa de rap em alta"); } score += (p.rap - 70) * .1; }
    if (ev === "mvwar" && bought[i].includes("mv")) { score += 4; notes.push("guerra de MVs"); }
    if (ev === "tours" && bought[i].includes("tour")) { score += 4; notes.push("ano das turnês"); }
    if (ev === "pressure" && dbFatAvg(t) > 40) { score -= 3; notes.push("pressão com elenco cansado"); }
    if (ev === "ballads" && (c.genre === "ballad" || c.genre === "rnb" || c.concept === "emotional")) { score += 4; notes.push("inverno das baladas"); }
    if (ev === "cf" && dbAvg(t, "vis") >= 80) { score += 4; notes.push("ano dos comerciais"); }
    if (ev === "vocals" && dbAvg(t, "voc") >= 80) { score += 4; notes.push("febre dos covers vocais"); }
    if (ev === "rookies" && y <= 3) { score += 4; notes.push("ano dos novatos"); }
    if (ev === "veterans" && y >= 5) { score += 4; notes.push("volta dos veteranos"); }
    if (ev === "scandals" && dbFatAvg(t) > 55) { score -= 4; notes.push("escândalos com elenco esgotado"); }
    if (ev === "latin" && (c.genre === "latin" || c.genre === "edm")) { score += 4; notes.push("febre latina"); }
    const ff = dbFormFit(t), lead = dbPosFit(dbForm(t).leader, DB_POSITIONS[0]);
    score += (ff - 72) * .2 + (lead - 70) * .06;
    if (ff >= 82) notes.push("formação encaixada"); else if (ff < 66) notes.push("formação fora de posição");
    if (prev && prev.c.genre === c.genre) { score -= 4; notes.push("repetiu o gênero"); }
    if (prev && prev.c.concept === c.concept) { score -= 3; notes.push("repetiu o conceito"); }
    if (bought[i].includes("mv")) { score += 5; notes.push("clipe de alto orçamento"); }
    if (bought[i].includes("tour")) { score += 1; notes.push("turnê antes do lançamento"); }
    const fatAvg = dbFatAvg(t), inj = t.members.filter((id) => dbFat(id) > 60 && dbR() < (dbFat(id) - 55) / 100);
    if (fatAvg > 25) { score -= (fatAvg - 25) * .15; if (fatAvg >= 45) notes.push("elenco cansado"); }
    if (inj.length) { score -= 5 * inj.length; for (const id of inj) { DB.idols[id].fat = Math.max(30, DB.idols[id].fat - 25); DB.idols[id].inj = y; } notes.push(`${plural(inj.length, "lesão", "lesões")} no elenco`); }
    const chem = dbChem(t); if (chem.bonus) { score += chem.bonus * (ev === "friends" ? 2 : 1); notes.push(`química de ex-colegas (${chem.list.map(([g, n]) => `${n}× ${g}`).join(", ")})`); }
    score = score * dbPhase(y, DB.years) + Math.log10(t.fandom) * 2.2 + (dbR() - .5) * 14;
    // something that happened to the group this year
    let happen = "", r = dbR();
    if (r < .06) { score += 12; happen = "Um vídeo de fancam viralizou"; }
    else if (r < .1) { score -= 10; happen = "Uma integrante entrou em hiato por saúde"; }
    else if (r < .13 && y > 2) { score -= 14; happen = "Polêmica na internet atrapalhou a divulgação"; }
    else if (r < .18 && y > 3) { score += 6; t.fandom = Math.round(t.fandom * 1.25); happen = "Turnê mundial esgotada"; }
    // the offer of the year, if the group got one
    const off = DB.offers && DB.offers[i]; let offer = null, fmul = 1;
    if (off) {
      const o = DB_OFFERS.find((x) => x[0] === off), yes = c.offer ? c.offer === "yes" : dbR() < ((t.style && t.style.risk) || .5);
      offer = { id: off, yes };
      if (o && yes) { const e = o[3](t, p); score += e.score; fmul = e.fandom || 1; offer.text = e.text; offer.good = e.good; notes.push(e.text); }
    }
    if (bought[i].includes("tour")) fmul *= ev === "tours" ? 1.14 : 1.08;
    rows.push({ i, t, c, score, notes, happen, song: dbSong(), offer, fmul, buys: bought[i], fat: Math.round(fatAvg), inj });
  });
  for (const sb of sabs) {
    const hit = rows.find((r) => r.i === (sb.ok ? sb.to : sb.by)); if (!hit) continue;
    hit.score -= sb.pts; hit.notes.push(sb.ok ? "alvo de sabotagem" : "sabotagem descoberta");
    if (!sb.ok) DB.teams[sb.by].fandom = Math.round(DB.teams[sb.by].fandom * .95);
  }
  // things that happen DURING the charts (shown live in the simulation): they move the score of who they hit
  const liveEv = dbLiveEvents(rows);
  rows.sort((a, b) => b.score - a.score);
  // the year's #1 by a wide margin: a Perfect All-Kill (#1 on every chart, realtime and daily, at the same time) for some
  // weeks, or, by a smaller one, an All-Kill; more fans and more sales
  const lead = rows.length > 1 ? rows[0].score - rows[1].score : 0;
  const pak = lead >= DB_PAK_GAP ? { i: rows[0].i, kind: "pak", weeks: Math.max(1, Math.min(6, 1 + Math.floor((lead - DB_PAK_GAP) / 2))) }
    : lead >= DB_AK_GAP ? { i: rows[0].i, kind: "ak", weeks: 0 } : null;
  if (pak) { rows[0].fmul *= pak.kind === "pak" ? 1.06 : 1.03; rows[0].pak = pak.kind; rows[0].notes.push(pak.kind === "pak" ? `Perfect All-Kill por ${plural(pak.weeks, "semana", "semanas")}` : "All-Kill nas paradas"); }
  const crowd = ev === "crowded" ? 1.25 : 1;
  rows.forEach((r, k) => {
    r.rank = k + 1;
    r.peak = Math.max(1, Math.min(100, Math.round((1 + k * 6 + (95 - r.score) * 1.4 * crowd) * (.7 + dbR() * .5))));
    r.wins = Math.max(0, Math.round((r.score - 62) / 3.2 - k * 1.3 + dbR() * 2));
    r.sales = Math.round((r.t.fandom * (1.4 + dbR()) + Math.max(0, r.score - 50) * 900) * (r.pak === "pak" ? 1.1 : 1) / 100) * 100;
    r.income = dbIncome(r.sales); r.t.cash = dbCash(r.t) + r.income;
    // the fandom grows with a good year and slows down as it gets huge; in the last years it shrinks a little
    const rate = (.1 + Math.max(0, r.score - 58) / 130) * (ev === "global" ? 1.3 : 1) * (k === 0 ? 1.15 : 1) * Math.max(.05, 1 - r.t.fandom / 3e7);
    r.t.fandom = Math.max(500, Math.round(r.t.fandom * (1 + rate) + r.wins * 600 + Math.max(0, 70 - r.peak) * 120 - (y > DB.years - 3 ? r.t.fandom * .04 : 0)));
    if (r.fmul !== 1) r.t.fandom = Math.max(500, Math.round(r.t.fandom * r.fmul));
    r.battle = rows.filter((o) => o !== r).filter((o) => r.score + (dbR() - .5) * 8 > o.score).length; // stage battles won against the others
  });
  // the rivalries: groups with idols from the same original group face off; the winner takes a few fans
  const duels = [];
  rows.forEach((ra) => dbRivals(ra.i).forEach(({ j, groups }) => {
    if (j < ra.i) return; const rb = rows.find((x) => x.i === j); if (!rb) return;
    const w = ra.score >= rb.score ? ra : rb, l = w === ra ? rb : ra;
    w.t.fandom = Math.round(w.t.fandom * 1.03); l.t.fandom = Math.round(l.t.fandom * .98);
    duels.push({ a: ra.i, b: j, win: w.i, groups });
  }));
  // the year-end awards
  const aw = [];
  const give = (row, name) => { row.t.awards.push({ y, name }); aw.push({ who: row.t.name, ti: row.i, name }); };
  if (y === 1) give(rows.slice().sort((a, b) => b.score + b.t.fandom / 9e4 - (a.score + a.t.fandom / 9e4))[0], "Revelação do ano");
  give(rows[0], "Daesang: Artista do ano");
  give(rows.slice().sort((a, b) => b.peak === a.peak ? b.score - a.score : a.peak - b.peak)[0], "Daesang: Música do ano");
  // the performance award looks at this year's stage (the choreography chosen and the score), not only the members
  const perf = (r) => r.score + dbFit(dbPower(r.t), DB_CHOREOS.find((x) => x[0] === r.c.choreo)[2]) * .25 + dbR() * 12;
  give(rows.map((r) => [r, perf(r)]).sort((a, b) => b[1] - a[1])[0][0], "Melhor performance");
  rows.slice(0, rows.length <= 4 ? 2 : 3).forEach((r) => give(r, "Bonsang"));
  for (const r of rows) r.t.hist.push({ y, pak: r.pak || "", c: r.c, song: r.song, rank: r.rank, peak: r.peak, wins: r.wins, sales: r.sales, fandom: r.t.fandom, battle: r.battle, happen: r.happen, notes: r.notes });
  DB.lastTrends = tr;
  DB.result = { live: liveEv, trains: Object.fromEntries(dbHumans().map((i) => [i, { k: choices[i].train, gains: trained[i] }])), trends: tr, rows: rows.map((r) => ({ i: r.i, pak: r.pak || "", rank: r.rank, score: Math.round(r.score), song: r.song, c: r.c, peak: r.peak, wins: r.wins, battle: r.battle, sales: r.sales, happen: r.happen, notes: r.notes, offer: r.offer, buys: r.buys, fat: r.fat, inj: r.inj, income: r.income, cash: r.t.cash, auto: !!r.c.auto })), awards: aw, duels, sabs, pak };
  DB.phase = "year-result"; DB.picks = {}; DB.ready = {};
  DB.deadline = dbTurnMs() ? Date.now() + 42000 + dbTurnMs() : 0; // the roulette, the chart and the awards first
  dbChanged(); window.scrollTo && window.scrollTo(0, 0);
}
function dbNextYear() {
  if (DB.year >= DB.years) return dbFinish();
  DB.year++; DB.trends = null; DB.result = null; DB.phase = "year"; DB.picks = {}; DB.ready = {};
  DB.deadline = dbTurnMs() ? Date.now() + dbTurnMs() : 0;
  DB.offers = {}; if (DB.year >= 2) DB.teams.forEach((t, i) => { if (dbR() < .4) DB.offers[i] = dbPick(DB_OFFERS)[0]; });
  dbChanged(); window.scrollTo && window.scrollTo(0, 0);
}
// what a player does, run by the browser that runs the game (solo: this one; with friends: the host's, which gets
// the others' actions through the room)
function dbAct(ti, a) {
  const t = DB.teams[ti]; if (!t || !dbHuman(t)) return;
  if (t.away) t.away = false; // an action: the player is back
  const L = DB.lot;
  if (a.a === "bid" && DB.phase === "auction" && L && L.n === a.n) { if (dbBid(ti, L.bid + Math.max(1, Number(a.v) || 1))) { DB.log.unshift(`${t.name} deu ${L.bid}`); DB.log = DB.log.slice(0, 8); dbSave(); dbLotPaint(); } return; }
  if (a.a === "pass" && DB.phase === "auction" && L && L.n === a.n) { L.pass = { ...(L.pass || {}), [ti]: true }; dbUpdPassed(); dbChanged(); dbTick(); return; }
  if (a.a === "autofill" && DB.phase === "auction" && !dbNet.on) { /* solo only: with friends everyone bids */ dbAutofill(ti); dbChanged(); if (!DB.teams.some((x) => dbNeed(x) > 0)) { clearTimeout(dbTimer); if (DB.lot) DB.pool.unshift(DB.lot.id); DB.lot = null; dbEndAuction(); } else dbTick(); return; }
  if (a.a === "form" && a.form && typeof a.form === "object") {
    const f = {}, used = new Set(); for (const [k] of dbSlots()) { const id = a.form[k]; if (id && t.members.includes(id) && !used.has(id)) { f[k] = id; used.add(id); } }
    t.form = DB.phase === "auction" ? f : dbForm({ ...t, form: f }); dbChanged(); return;
  }
  if (a.a === "pick" && DB.phase === "year" && a.c && a.c.genre && a.c.concept && a.c.choreo && a.c.train) {
    DB.picks = { ...(DB.picks || {}), [ti]: a.c };
    if (dbWaiting().every((i) => DB.picks[i])) dbRunYear(DB.picks); else dbChanged();
    return;
  }
  if (a.a === "trade" && DB.phase === "reveal") return dbTradePropose(ti, a);
  if (a.a === "tradeans" && DB.phase === "reveal") return dbTradeAnswer(ti, a);
  if (a.a === "ready" && (DB.phase === "reveal" || DB.phase === "year-result")) {
    DB.ready = { ...(DB.ready || {}), [ti]: true };
    if (dbWaiting().every((i) => DB.ready[i])) { if (DB.phase === "reveal") DB.year = 0; dbNextYear(); } else dbChanged();
    return;
  }
  if (a.a === "force" && dbAuth()) { // the host doesn't wait for whoever is missing
    if (DB.phase === "auction" && L) { L.ends = Date.now(); dbTick(); return; }
    if (DB.phase === "year") dbRunYear(DB.picks || {});
    else if (DB.phase === "reveal" || DB.phase === "year-result") { if (DB.phase === "reveal") DB.year = 0; dbNextYear(); }
  }
}
// ---------- the round's time (with friends, chosen when the room is made): when it runs out, each player's missing
// choices are drawn at random and sent, the ones not ready are made ready, and the host goes on
const dbTurnMs = () => (dbNet.on && DB && DB.setup && Number(DB.setup.turn) ? Number(DB.setup.turn) * 1000 : 0);
// the round's clock, floating in the corner while the page scrolls (only with the round's time on)
const DB_TURN_WHAT = { year: "Escolhas do ano", reveal: "Formação para o debut", "year-result": "Próximo ano" };
function dbTurnFloat(left, key) {
  const box = document.getElementById("v-debut"); let f = document.getElementById("db-turnfloat");
  if (left == null || !box || !box.offsetParent) { if (f) f.remove(); return; }
  if (!f) { f = document.createElement("div"); f.id = "db-turnfloat"; f.className = "st-turnf"; f.setAttribute("role", "timer"); f.setAttribute("aria-live", "off"); box.appendChild(f); }
  const tot = (dbLocal.turnTot = dbLocal.turnTot && dbLocal.turnTot.key === key ? dbLocal.turnTot : { key, ms: 0 }); tot.ms = Math.max(tot.ms, left, 1);
  const sec = Math.max(0, Math.ceil(left / 1000)), frac = Math.max(0, Math.min(1, left / tot.ms)), mi = dbMeI();
  const done = DB.phase === "year" ? !!(DB.picks || {})[mi] : !!(DB.ready || {})[mi];
  f.className = "st-turnf" + (left < 10000 ? " crit" : "") + (left <= 0 ? " out" : "");
  f.innerHTML = `<span class="st-turnf-r"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><circle class="v" cx="24" cy="24" r="20" stroke-dasharray="125.66" stroke-dashoffset="${(125.66 * (1 - frac)).toFixed(1)}"/></svg><b>${left > 0 ? (sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : sec) : "0"}</b></span>
    <span class="st-turnf-t"><small>Tempo da rodada</small><b>${left > 0 ? esc(DB_TURN_WHAT[DB.phase] || "Rodada") : "Tempo esgotado"}</b><em>${done ? "✓ Você já confirmou" : left > 0 ? "O que faltar será sorteado" : "Sorteando o que faltou…"}</em></span>`;
}
function dbTurnTick() {
  if (DB && DB.phase === "reveal" && DB.tradeUntil > 0) {
    const c = $("#st-trtime"); if (c) c.textContent = dbTradeClock();
    const k = `${DB.gid}:trade`; if (!dbTradeOpen() && dbLocal.trClosed !== k) { dbLocal.trClosed = k; dbRender(); }
  }
  const el = $("#db-turn");
  if (!DB || !DB.deadline || !dbNet.on || !["year", "reveal", "year-result"].includes(DB.phase)) { if (el) el.textContent = ""; dbTurnFloat(null); return; }
  const left = DB.deadline - (Date.now() + (dbNet.host ? 0 : dbNet.skew)), mi = dbMeI(), key = `${DB.gid}:${DB.phase}:${DB.year}`;
  dbTurnFloat(left, key);
  if (el) { const sec = Math.max(0, Math.ceil(left / 1000)); el.textContent = left > 0 ? `Tempo restante: ${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}` : "Tempo esgotado"; el.className = "db-turn" + (left < 10000 ? " crit" : ""); }
  if (left > 0) return;
  if (dbLocal.autoKey !== key && mi >= 0) {
    if (DB.phase === "year" && !(DB.picks || {})[mi]) { dbLocal.autoKey = key; const c = dbRandChoice(dbMe(), dbLocal.pick); dbLocal.pick = {}; toast("O tempo acabou: o que faltava escolher foi sorteado."); dbDo({ a: "pick", c }); }
    else if (DB.phase !== "year" && !(DB.ready || {})[mi]) { dbLocal.autoKey = key; dbDo({ a: "ready" }); }
  }
  if (dbAuth() && left < -2500 && dbLocal.forceKey !== key) { dbLocal.forceKey = key; dbAct(Math.max(0, mi), { a: "force" }); }
}
setInterval(dbTurnTick, 250);
// this player's action: run here, or sent to the host
function dbDo(a) { if (dbAuth()) dbAct(dbMeI(), a); else if (typeof dbNetSend === "function") dbNetSend(a); }
// the growth years (Promessas grow faster) and the last years (the attributes wear a little) follow the career's length
const dbEarlyN = () => (DB.years >= 10 ? 4 : DB.years >= 8 ? 3 : 2);
const dbLateN = () => (DB.years >= 13 ? 4 : DB.years >= 8 ? 3 : 1);
function dbLegacy(t) {
  const h = t.hist, aw = t.awards;
  return Math.round(aw.filter((a) => a.name.startsWith("Daesang")).length * 60 + aw.filter((a) => a.name === "Bonsang").length * 12 + aw.filter((a) => a.name === "Melhor performance").length * 20
    + h.reduce((s, x) => s + x.wins * 2 + (x.peak === 1 ? 15 : x.peak <= 10 ? 5 : 0), 0) + Math.log10(Math.max(10, t.fandom)) * 12);
}
const dbTitle = (l) => (l >= 1450 ? "Lenda do K-pop" : l >= 1000 ? "Ícone de uma geração" : l >= 640 ? "Grupo de primeira linha" : l >= 380 ? "Favorito dos fãs" : l >= 220 ? "Grupo cult" : "Um sonho que valeu");
function dbFinish() {
  DB.phase = "final"; dbChanged(); window.scrollTo && window.scrollTo(0, 0);
}
// the career goes to this browser's best careers, once per game (each player keeps their own)
function dbHallAdd() {
  if (!DB || DB.phase !== "final") return;
  const me = dbMe(), l = dbLegacy(me), id = (DB.gid || "") + "|" + (dbNet.on ? dbNet.pid : "solo");
  try {
    const done = JSON.parse(localStorage.getItem(DB_HALL + "_ids") || "[]"); if (done.includes(id)) return;
    localStorage.setItem(DB_HALL + "_ids", JSON.stringify([...done, id].slice(-50)));
    const hall = JSON.parse(localStorage.getItem(DB_HALL) || "[]");
    hall.push({ name: me.name, legacy: l, title: dbTitle(l), years: DB.years, daesang: me.awards.filter((a) => a.name.startsWith("Daesang")).length, at: new Date().toISOString().slice(0, 10), members: me.members.map((id) => DB.idols[id].name) });
    hall.sort((a, b) => b.legacy - a.legacy); localStorage.setItem(DB_HALL, JSON.stringify(hall.slice(0, 10)));
  } catch (e) {}
}

// ---------- the screens
// ---------- the visuals
const DB_ICON = {
  genre: { pop: "🎤", ballad: "🎹", rock: "🎸", hiphop: "🧢", edm: "🎛️", rnb: "🎷", citypop: "🌃", latin: "💃", trap: "🔥", retro: "🎺" },
  concept: { cute: "🍭", crush: "⚡", dark: "🖤", fresh: "🌱", elegant: "💎", retro: "📻", sexy: "🌹", fantasy: "🦄", street: "🛹", emotional: "💧" },
  choreo: { power: "💥", sync: "🤖", point: "👆", flow: "🌊", swag: "😎", minimal: "🎙️" },
  train: { voc: "🎤", dan: "💃", rap: "🎧", vis: "✨", stg: "🌟" },
};
const dbIco = (kind, id) => (DB_ICON[kind] || {})[id] || "";
// the idol's level, like a player card: Lenda, Estrela, Destaque, Promessa
const dbTier = (ovr) => (ovr >= 90 ? ["lenda", "Lenda"] : ovr >= 82 ? ["estrela", "Estrela"] : ovr >= 74 ? ["destaque", "Destaque"] : ["promessa", "Promessa"]);
// the five attributes as a pentagon (one shape, values 0–100; the numbers are in the label and on hover)
function dbRadar(s, size = 170, label = "", pad = 26) {
  const c = size / 2, R = size / 2 - pad, n = DB_STATS.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v]; };
  const ring = (v) => DB_STATS.map((_, i) => pt(i, v).map((x) => x.toFixed(1)).join(",")).join(" ");
  const shape = DB_STATS.map(([k], i) => pt(i, Math.max(.04, (s[k] || 0) / 100)).map((x) => x.toFixed(1)).join(",")).join(" ");
  const aria = DB_STATS.map(([k, l]) => `${l} ${Math.round(s[k])}`).join(", ");
  return `<svg class="db-radar" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc((label ? label + ": " : "") + aria)}">
    ${[.25, .5, .75, 1].map((v) => `<polygon class="db-rg" points="${ring(v)}"/>`).join("")}
    ${DB_STATS.map((_, i) => { const [x, y] = pt(i, 1); return `<line class="db-rg" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("")}
    <polygon class="db-rshape" points="${shape}"><title>${esc(aria)}</title></polygon>
    ${DB_STATS.map(([k], i) => { const [x, y] = pt(i, Math.max(.04, (s[k] || 0) / 100)); return `<circle class="db-rdot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"><title>${DB_STATS[i][1]}: ${Math.round(s[k])}</title></circle>`; }).join("")}
    ${DB_STATS.map(([k, l], i) => { const [x, y] = pt(i, 1.2); return `<text class="db-rl" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${l.slice(0, 3).toUpperCase()} <tspan class="db-rv">${Math.round(s[k])}</tspan></text>`; }).join("")}
  </svg>`;
}
// a group's place in the year's ranking, year after year (1st on top); one line, a point per year with the details
function dbCareerChart(t, title) {
  const h = t.hist; if (h.length < 2) return "";
  const W = 640, H = 200, L = 34, Rr = 12, T = 14, B = 26, n = DB.teams.length, xs = (i) => L + (i * (W - L - Rr)) / Math.max(1, DB.years - 1), ys = (rk) => T + ((rk - 1) * (H - T - B)) / Math.max(1, n - 1);
  const pts = h.map((x, i) => [xs(i), ys(x.rank)]);
  const ticks = h.map((x, i) => i).filter((i) => i === 0 || i === h.length - 1 || i % Math.ceil(h.length / 6) === 0);
  return `<figure class="db-chart"><figcaption>${esc(title || "Posição no ranking do ano")}</figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title || "Posição no ranking do ano")}: ${h.map((x) => `${DB.startYear + x.y - 1} ${x.rank}º`).join(", ")}">
      ${[1, Math.ceil(n / 2), n].map((rk) => `<line class="db-cg" x1="${L}" x2="${W - Rr}" y1="${ys(rk)}" y2="${ys(rk)}"/><text class="db-ct" x="${L - 6}" y="${ys(rk) + 4}" text-anchor="end">${rk}º</text>`).join("")}
      ${ticks.map((i) => `<text class="db-ct" x="${xs(i)}" y="${H - 6}" text-anchor="middle">${DB.startYear + h[i].y - 1}</text>`).join("")}
      <polyline class="db-cline" points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")}"/>
      ${h.map((x, i) => `<g class="db-cpt"><circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="${x.rank === 1 ? 6 : 4.5}" class="${x.rank === 1 ? "top" : ""}"/><circle class="db-chit" cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="12"><title>${DB.startYear + x.y - 1}: “${esc(x.song)}” · ${x.rank}º do ano · pico #${x.peak} · ${x.wins} vitórias</title></circle></g>`).join("")}
    </svg></figure>`;
}
const DB_AWARD_ICO = (n) => (n.startsWith("Daesang") ? "🏆" : n === "Bonsang" ? "🏅" : n === "Melhor performance" ? "💃" : n.startsWith("Revelação") ? "✨" : "🎖️");
const dbStatBars = (s) => `<span class="db-stats">${DB_STATS.map(([k, l]) => `<span class="db-st" title="${l}: ${s[k]}"><small>${l}</small><i><b style="width:${s[k]}%"></b></i><em>${s[k]}</em></span>`).join("")}</span>`;
// "Esconder os atributos": during the auction you only see names, groups and photos (the bots still know)
const dbHidden = () => !!(DB && DB.setup.hide && DB.phase === "auction");
// the idol's photo: the site's own picture search for a person of a group ("IVE Rei"), which falls back to the
// group's photo; the initials while it loads or when there is none
const dbAv = (x, big) => `<span class="db-pic${big ? " big" : ""}">${x.photo ? `<span class="av"><img src="${esc(x.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>` : typeof avatarHtml === "function" ? avatarHtml(x.solo ? { type: "artist", name: x.name, label: x.name } : { type: "guest", name: x.group + " " + x.name, label: x.name }) : `<span class="db-av" style="--h:${dbHash(x.name) % 360}">${esc(initials(x.name))}</span>`}</span>`;
const dbIdolChip = (id, extra = "") => { const x = DB.idols[id]; return `<li class="db-mem" data-db-idol="${esc(id)}" title="Ver atributos">${dbAv(x)}<span><b>${esc(x.name)}</b><small>${esc(x.group)}${dbHidden() ? "" : ` · ${dbPos(x)} · ${x.ovr}`}</small></span>${extra}</li>`; };
function debutHtml() {
  if (dbNet.on && typeof dbNetHtml === "function") { const h = dbNetHtml(); if (h) return h; } // the room: lobby, waiting, the host away
  if (!dbNet.on && typeof dbn !== "undefined" && dbn.joinCode) return dbSetupHtml(); // an invitation: the room first
  if (!DB && !dbNet.on) DB = dbLoad();
  if (!DB || DB.phase === "setup") return dbSetupHtml();
  if (DB.phase === "auction" && !DB.lot && !DB.lotN && DB.introUntil && Date.now() + (dbNet.on && !dbNet.host ? dbNet.skew || 0 : 0) < DB.introUntil) return dbIntroHtml();
  if (DB.phase === "auction") return dbAuctionHtml();
  if (DB.phase === "reveal") return dbRevealHtml();
  if (DB.phase === "year") return dbYearHtml();
  if (DB.phase === "year-result") return dbYearResultHtml();
  return dbFinalHtml();
}
// ---------- the trade market (after the auction, before the debut): an idol for an idol, plus coins if you want.
// A bot answers at once (by its personality); another player gets the offer and accepts or declines it
const DB_TRADE_MAX = 6; // proposals per agency
const dbTradeLeft = () => (DB.tradeUntil == null ? Infinity : DB.tradeUntil < 0 ? 0 : DB.tradeUntil - (Date.now() + (dbNet.on && !dbNet.host ? dbNet.skew || 0 : 0)));
const dbTradeOpen = () => DB.phase === "reveal" && dbTradeLeft() > 0;
const dbTradeClock = () => { const l = dbTradeLeft(); if (!isFinite(l)) return ""; const sec = Math.max(0, Math.ceil(l / 1000)); return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`; };
const dbTradeCoinsMax = (t) => Math.max(0, Math.min(dbCash(t), Math.round(40 * dbK())));
const dbTradeLabel = (id) => { const x = DB.idols[id]; return x ? `${x.name} (${x.ovr})` : "?"; };
function dbTradeOk(from, to, give, get, coins) {
  const A = DB.teams[from], B = DB.teams[to];
  return !!(A && B && from !== to && A.members.includes(give) && B.members.includes(get) && coins >= 0 && coins <= dbTradeCoinsMax(A));
}
// would this bot take it? what it gets, what it gives, the coins, and its personality
function dbBotTradeWants(to, give, get, coins, probe) {
  const B = DB.teams[to], P = dbBotP(B), mine = DB.idols[get], theirs = DB.idols[give];
  const weak = DB_STATS.map(([k]) => k).sort((a, b) => dbAvg(B, a) - dbAvg(B, b))[0];
  const worth = (x) => x.ovr + (P.fit && x.s[weak] >= 80 ? 3 : 0) + (x.ovr >= 88 ? (P.star - 1) * 10 : 0);
  const coinW = P.keep > .1 ? 1.4 : 2; // coins per point of overall (the savers like coins more)
  const gain = worth(theirs) - worth(mine) + coins / (coinW * dbK());
  const need = (mine.ovr >= 90 ? 5 : 1) + (P.act < .4 ? 1.5 : 0) - (P.early > 1.5 ? .8 : 0);
  return probe ? gain - need : gain >= need + dbR() * 1.5;
}
// how likely a bot is to take an offer, in words (the same math, without the dice)
function dbTradeChance(to, give, get, coins) {
  const m = dbBotTradeWants(to, give, get, coins, true);
  return m >= 1.5 ? ["alta", "Alta"] : m >= 0 ? ["media", "Média"] : m >= -4 ? ["baixa", "Baixa"] : ["nula", "Quase nenhuma"];
}
function dbTradeDo(from, to, give, get, coins) {
  const A = DB.teams[from], B = DB.teams[to];
  A.members = A.members.map((id) => (id === give ? get : id)); B.members = B.members.map((id) => (id === get ? give : id));
  const swap = (t, out, inn) => { if (t.form) for (const k of Object.keys(t.form)) if (t.form[k] === out) t.form[k] = inn; };
  swap(A, give, get); swap(B, get, give);
  if (!dbHuman(A)) A.form = dbAutoForm(A); if (!dbHuman(B)) B.form = dbAutoForm(B);
  if (coins) { A.cash = dbCash(A) - coins; A.budget = A.cash; B.cash = dbCash(B) + coins; B.budget = B.cash; }
  DB.ready = { ...(DB.ready || {}) }; delete DB.ready[from]; delete DB.ready[to]; // a new line-up: ready again
}
function dbTradePropose(ti, a) {
  const to = Number(a.to), give = String(a.give || ""), get = String(a.get || ""), coins = Math.max(0, Math.round(Number(a.coins) || 0));
  DB.tradeN = DB.tradeN || {}; DB.tradeLog = DB.tradeLog || []; DB.tradeQ = DB.tradeQ || [];
  if (!dbTradeOpen() || !dbTradeOk(ti, to, give, get, coins) || (DB.tradeN[ti] || 0) >= DB_TRADE_MAX) return;
  DB.tradeN[ti] = (DB.tradeN[ti] || 0) + 1;
  const B = DB.teams[to], entry = { id: Date.now().toString(36) + Math.floor(dbR() * 1e4), from: ti, to, give, get, coins };
  if (dbPlays(B)) { DB.tradeQ.push(entry); dbChanged(); return; } // another player decides
  const ok = dbBotTradeWants(to, give, get, coins);
  if (ok) dbTradeDo(ti, to, give, get, coins);
  DB.tradeLog.unshift({ ...entry, ok, at: Date.now() }); DB.tradeLog = DB.tradeLog.slice(0, 20); dbChanged();
}
function dbTradeAnswer(ti, a) {
  const q = DB.tradeQ || [], k = q.findIndex((x) => x.id === a.id && x.to === ti); if (k < 0) return;
  const e = q.splice(k, 1)[0], ok = !!a.ok && dbTradeOpen() && dbTradeOk(e.from, e.to, e.give, e.get, e.coins);
  if (ok) dbTradeDo(e.from, e.to, e.give, e.get, e.coins);
  DB.tradeLog = [{ ...e, ok, at: Date.now() }, ...(DB.tradeLog || [])].slice(0, 20); dbChanged();
}
// the market's box on the "groups are formed" page (the Stitch "Mercado de Trocas Pré-Debut" screen)
const dbTradeLog = (list) => list.length ? `<ul class="st-tr-log">${list.map((e) => `<li class="${e.ok ? "ok" : "no"}">${msym(e.ok ? "check_circle" : "cancel")}<span><b>${esc(DB.teams[e.from].name)}</b> → <b>${esc(DB.teams[e.to].name)}</b>: ${esc(dbTradeLabel(e.give))}${e.coins ? ` + ${e.coins} moedas` : ""} por ${esc(dbTradeLabel(e.get))} · ${e.ok ? "aceita" : "recusada"}</span></li>`).join("")}</ul>` : "";
function dbTradeHtml() {
  if (DB.tradeUntil === -1) return ""; // a room without a market
  const open = dbTradeOpen(), clock = dbTradeClock(), log = (DB.tradeLog || []).slice(0, 6);
  const head = (extra) => `<div class="st-tm-top"><span class="st-tm-ic">${msym("swap_horiz")}</span><div><p><b>Mercado de trocas</b>${clock && open ? `<span class="st-tm-clock">${msym("schedule")} fecha em <em id="st-trtime">${clock}</em></span>` : ""}</p><small>Janela especial de transferências pré-debut · Ano 1</small></div>${extra || ""}</div>`;
  if (!open) return `<section class="st-tm closed">${head()}<h2 class="st-tm-t">Mercado fechado</h2><p class="st-tm-d">O tempo de trocas acabou. Os elencos estão definidos para a estreia.</p>${dbTradeLog(log)}</section>`;
  const mi = dbMeI(), me = DB.teams[mi], T = dbLocal.trade || {}, to = T.to != null && T.to !== "" && Number(T.to) !== mi ? Number(T.to) : null, B = to != null ? DB.teams[to] : null;
  const left = DB_TRADE_MAX - ((DB.tradeN || {})[mi] || 0), maxC = dbTradeCoinsMax(me), coins = Math.min(maxC, Math.max(0, Number(T.coins) || 0));
  const give = me.members.includes(T.give) ? T.give : null, get = B && B.members.includes(T.get) ? T.get : null;
  const slotOf = (t, id) => { const f = t.form || {}, k = Object.keys(f).find((x) => f[x] === id); return k ? dbName(DB_POSITIONS, k) : ""; };
  const card = (t, id, side) => {
    const x = DB.idols[id], on = (side === "give" ? give : get) === id, pos = slotOf(t, id), tr = dbTier(x.ovr);
    const hint = side === "get" && give && !dbPlays(t) ? dbTradeChance(to, give, id, coins) : null;
    return `<button type="button" class="st-tm-c ${side}${on ? " on" : ""}" data-db="trsel" data-k="${side}" data-v="${esc(id)}" aria-pressed="${on}">${on ? `<i class="st-tm-pill">${side === "give" ? "Selecionado" : "Alvo escolhido"}</i>` : ""}
      <span class="st-tm-ph">${x.photo ? `<img src="${esc(x.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : dbAv(x, true)}<em>${x.ovr}</em></span>
      <span class="st-tm-b"><span class="st-tm-n"><b>${esc(x.name)}</b><i>${esc(pos || dbName(DB_STATS, x.main))}</i></span>
        <small>Geral <strong>${x.ovr}</strong> · ${esc(tr[1])} · Ponto forte: <strong>${esc(dbName(DB_STATS, x.main))} ${x.s[x.main]}</strong>${hint ? ` · Chance de aceite: <strong class="ch-${hint[0]}">${hint[1]}</strong>` : ""}</small></span></button>`;
  };
  const inbox = (DB.tradeQ || []).filter((e) => e.to === mi), mine = (DB.tradeQ || []).filter((e) => e.from === mi);
  const ok = B && give && get && left > 0, diff = give && get ? DB.idols[get].ovr - DB.idols[give].ovr : null;
  return `<section class="st-tm">${head(`<span class="st-tm-left"><i></i>Restam <b>${left}</b> ${left === 1 ? "proposta" : "propostas"}</span>`)}
    <h2 class="st-tm-t">Proponha uma troca antes da estreia</h2>
    <p class="st-tm-d">Um idol seu por um idol de outra agência, com moedas extras se quiser convencer. Os bots respondem na hora, cada um pela sua personalidade; outro jogador recebe a proposta e decide.</p>
    ${inbox.map((e) => `<div class="st-tm-offer"><span class="st-tm-oic">${msym("mail")}</span><div><p><span class="st-tm-otag">Oferta recebida</span> ${esc(DB.teams[e.from].name)} enviou uma solicitação de troca</p>
      <h3><span class="c">${esc(DB.teams[e.from].name)}</span> oferece <u class="g" data-db-idol="${esc(e.give)}" role="button" tabindex="0" title="Ver a carta">${esc(dbTradeLabel(e.give))}</u> por <u class="p" data-db-idol="${esc(e.get)}" role="button" tabindex="0" title="Ver a carta">${esc(dbTradeLabel(e.get))}</u>${e.coins ? `<span class="st-tm-coins">+${e.coins} moedas inclusas</span>` : ""}</h3></div>
      <div class="st-tm-oa"><button class="btn sm ghost" type="button" data-db="trans" data-id="${esc(e.id)}" data-v="">Recusar</button><button class="btn sm st-tm-acc" type="button" data-db="trans" data-id="${esc(e.id)}" data-v="1">Aceitar troca</button></div></div>`).join("")}
    <div class="st-tm-sel"><label for="st-trto">${msym("apartment")} Com quem negociar:</label><select id="st-trto" data-db-trto><option value="">Escolha uma agência</option>${DB.teams.map((t, i) => i === mi ? "" : `<option value="${i}"${to === i ? " selected" : ""}>${esc(t.name)} · ${dbHuman(t) ? esc(dbPd(t) || "Jogador") : `bot ${esc(dbBotP(t).name.toLowerCase())}`} (${t.members.length} idols)</option>`).join("")}</select></div>
    <div class="st-tm-ws">
      <div class="st-tm-col give"><div class="st-tm-ch"><div><small>Origem</small><h3>Você oferece</h3></div><span>Seu elenco (${me.members.length})</span></div>
        <div class="st-tm-list">${me.members.map((id) => card(me, id, "give")).join("")}</div>
        <div class="st-tm-inc"><div><span>${msym("paid")} Adicionar moedas de incentivo:</span><small>Saldo: ${fmtN(dbCash(me), 0)} moedas · até ${maxC}</small></div>
          <div class="st-tm-incb">${[5, 10, 20].map((v) => `<button type="button" data-db="trcoin" data-v="${v}"${coins + 1 > maxC ? " disabled" : ""}>+${v}</button>`).join("")}<label><span>Qtd:</span><input type="number" min="0" max="${maxC}" step="1" value="${coins}" data-db-trcoins aria-label="Moedas de incentivo"></label>${coins ? `<button type="button" class="zero" data-db="trcoin" data-v="0" title="Zerar">${msym("close")}</button>` : ""}</div></div></div>
      <div class="st-tm-mid"><span class="st-tm-swap">${msym("swap_horiz")}</span><small>Barganha tática</small>
        ${diff != null ? `<div class="st-tm-bal"><span>Balanço de geral</span><b class="${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${diff > 0 ? "+" : ""}${diff} pts</b>${coins ? `<em>−${coins} moedas</em>` : ""}</div>` : ""}</div>
      <div class="st-tm-col get"><div class="st-tm-ch"><div><small>Destino</small><h3>Você recebe</h3></div><span>${B ? `Elenco ${esc(B.name)}` : "Escolha a agência"}</span></div>
        <div class="st-tm-list">${B ? B.members.map((id) => card(B, id, "get")).join("") : `<p class="st-tm-empty">Escolha com quem negociar para ver o elenco.</p>`}</div>
        <button class="st-tm-send" type="button" data-db="trgo"${ok ? "" : " disabled"}>${msym("send")} Enviar proposta</button></div></div>
    ${mine.length ? `<p class="st-tr-wait">${msym("hourglass_top")} Esperando resposta: ${mine.map((e) => `${esc(DB.teams[e.to].name)} (${esc(dbTradeLabel(e.give))} por ${esc(dbTradeLabel(e.get))})`).join(" · ")}</p>` : ""}
    ${dbTradeLog(log)}</section>`;
}
document.addEventListener("change", (ev) => {
  const t = ev.target; if (!t.matches || !DB || DB.phase !== "reveal") return;
  if (t.matches("[data-db-trto]")) { dbLocal.trade = { to: t.value === "" ? null : Number(t.value), give: (dbLocal.trade || {}).give, coins: (dbLocal.trade || {}).coins }; dbRender(); }
  else if (t.matches("[data-db-trcoins]")) { const mx = dbTradeCoinsMax(dbMe()); dbLocal.trade = { ...(dbLocal.trade || {}), coins: Math.max(0, Math.min(mx, Math.round(Number(t.value) || 0))) }; dbRender(); }
});
// ---------- the opening of the auction: the agencies come on stage, the lot count, 3-2-1, the hammer is free
const DB_INTRO_MS = 4800;
function dbIntroHtml() {
  const mi = dbMeI();
  return `<section class="st-intro" aria-live="polite"><span class="st-intro-glow"></span><span class="st-intro-beam b1"></span><span class="st-intro-beam b2"></span>
    <p class="st-intro-k">${msym("gavel")} Idol Draft · ${esc(String(DB.startYear))}</p>
    <h1 class="st-intro-t">O leilão vai começar</h1>
    <p class="st-intro-s">${plural(DB.lots, "idol", "idols")} no palco · ${DB.setup.size} vagas por grupo · ${DB.setup.coins || 100} moedas para cada agência${DB.setup.hide ? " · atributos escondidos" : ""}</p>
    <div class="st-intro-ags">${DB.teams.map((t, i) => `<span class="st-intro-ag${i === mi ? " me" : ""}" style="--k:${i}"><b>${esc(t.name)}</b><small>${i === mi ? "Você" : dbHuman(t) ? esc(dbPd(t) || "Jogador") : esc(dbBotP(t).name)}</small></span>`).join("")}</div>
    <div class="st-intro-cd" aria-hidden="true"><i style="--k:0">3</i><i style="--k:1">2</i><i style="--k:2">1</i><i class="go" style="--k:3">Valendo!</i></div></section>`;
}
// the auction's size, in words: "6 grupos × (5 + 3) = 48 idols no leilão"
const dbLotCalc = (teams, size, extra) => `${plural(teams, "grupo", "grupos")} × (${size} + ${extra}) = <b>${teams * (size + extra)} idols</b> no leilão`;
const DB_STEPS = [["gavel", "O leilão", "Dispute lances rápidos por cada idol sorteado. As moedas são finitas: paciência e timing batem lances impulsivos."],
  ["group_work", "Formação & cargos", "Escale Líder, Main Vocal, Main Dancer, Visual e Center. Ex-colegas de grupo dão química no palco."],
  ["album", "Comebacks anuais", "A cada ano escolha gênero, conceito, coreografia, treino e investimentos, e case com as tendências sorteadas. Cuidado com a fadiga."],
  ["emoji_events", "Daesangs & graduação", "No fim da carreira, apure troféus, vitórias em programas musicais e o legado contra os amigos e os bots."]];
function dbSetupHtml() {
  let hall = []; try { hall = JSON.parse(localStorage.getItem(DB_HALL) || "[]"); } catch (e) {}
  const sel = (name, label, opts, cls) => `<label class="st-fld${cls ? " " + cls : ""}"><span>${label}</span><select name="${name}">${opts.map(([v, l, on]) => `<option value="${v}"${on ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
  return `<section class="st-home-hero"><span class="st-hh-g1"></span><span class="st-hh-g2"></span>
      <div class="st-hh-top"><div class="st-hh-k"><span>${msym("stars", 1)}</span>K-pop fantasy manager</div>
        <div class="st-hh-chips"><span class="sec"><i></i>5 a 15 anos de carreira</span><span class="ter"><i class="pulse"></i>Leilão em tempo real</span><span>2 a ${typeof DBN_MAX === "number" ? DBN_MAX : 10} jogadores ou solo</span></div></div>
      <h1>Monte um grupo de K-pop e viva a carreira dele</h1>
      <p>Você começa com as moedas escolhidas (100, por padrão). Os idols entram em leilão um por um contra agências rivais: quem der o maior lance leva. Com o grupo fechado, defina a formação tática (Líder, Main Vocal, Main Dancer, Visual, Center). Depois, atravesse de 5 a 15 anos de comebacks, tendências sorteadas e premiações em busca do Daesang.</p>
      <div class="st-hh-info">${msym("info")}<span>Os atributos dos idols são inventados para o jogo (sempre os mesmos para cada nome) e os idols vêm da aba Grupos.</span></div></section>
    <div class="st-home-modes">
      ${typeof dbNetSetupHtml === "function" ? dbNetSetupHtml() : ""}
      <form class="st-mode" data-db-setup><div class="st-mode-h"><div><h2>${msym("smart_toy")} Jogar sozinho, contra bots</h2><small>Simulação local com bots que dão lances e escolhem comebacks</small></div><span class="st-mode-tag pri">Partida rápida</span></div>
        <label class="st-fld st-fld-name"><span>Seu nome (produtor) <em>*</em></span><span class="st-inp">${msym("person")}<input type="text" name="pd" maxlength="28" placeholder="Ex.: PD Tohr" required></span></label>
        <label class="st-fld st-fld-name"><span>Nome do seu grupo <em>*</em></span><span class="st-inp">${msym("badge")}<input type="text" name="name" maxlength="24" placeholder="Ex.: LUNAVERSE" required></span></label>
        <div class="st-fgrid">
          ${sel("kind", "Tipo de grupo", DB_KINDS.map(([v, l]) => [v, l + (v === "girl" ? " (padrão)" : ""), v === "girl"]))}
          ${sel("size", "Integrantes", [3, 4, 5, 6, 7].map((n) => [n, `${n} integrantes${n === 5 ? " (padrão)" : ""}`, n === 5]))}
          ${sel("rivals", "Grupos rivais (bots)", [3, 5, 7].map((n) => [n, `${n} rivais (${n + 1} no total)`, n === 5]))}
          ${sel("extra", "Idols extras no leilão", [2, 3, 4, 5].map((n) => [n, `+${n} por grupo`, n === 3]))}
          ${sel("coins", "Moedas iniciais", [[50, "50 moedas (hardcore)"], [100, "100 moedas (padrão)", 1], [150, "150 moedas (farto)"], [200, "200 moedas"], [300, "300 moedas (whale)"]])}
          ${sel("hide", "Atributos no leilão", [["", "Visíveis"], ["1", "Escondidos (padrão)", 1]])}
          <label class="st-fld"><span>Duração da carreira (anos)</span>${dbYearsSlider("years", 8)}</label>
          ${sel("sim", "Tempo de simulação", DB_SIM_OPTS.map(([v, l]) => [v, l, v === 20]))}
        </div>
        <button class="st-go" type="submit">${msym("gavel")} Começar o leilão</button>
      </form>
    </div>
    <section class="st-steps"><div class="st-steps-h"><span>Guia rápido</span><h3>Como funciona a jornada no Idol Draft</h3></div>
      <div class="st-steps-g">${DB_STEPS.map(([ic, t, d], k) => `<div class="st-step"><div><b>${k + 1}</b>${msym(ic)}</div><span>${t}</span><p>${d}</p></div>`).join("")}</div></section>
    ${hall.length ? `<section class="panel db-hall"><div class="panel-head"><h2>Melhores carreiras neste navegador</h2></div><ol>${hall.map((h) => `<li><b>${esc(h.name)}</b><span>${esc(h.title)} · ${h.legacy} pontos de legado · ${h.years} anos${h.daesang ? ` · ${plural(h.daesang, "Daesang", "Daesangs")}` : ""}</span><small>${esc(h.members.join(", "))} · ${fmtDate(h.at)}</small></li>`).join("")}</ol></section>` : ""}`;
}
// ---------- the auction, laid out like the Stitch "Leilão ao vivo" screen
const DB_POS_ICON = { leader: "psychology", mvoc: "music_note", mdan: "sports_kabaddi", mrap: "mic", vis: "auto_awesome", center: "star", lvoc: "graphic_eq" };
const DB_POS_NOTE = { leader: "Requer Palco alto", mvoc: "Harmonia principal de palco", mdan: "Centro da coreografia", mrap: "Flow e versos de rap", vis: "Engajamento de câmera", center: "O meio da formação", lvoc: "Divide os vocais" };
const DB_STAT_LONG = { voc: "Vocal / Afinação", dan: "Dança / Coreografia", rap: "Flow & Dicção Rap", vis: "Visual / Câmera", stg: "Carisma / Presença de Palco" };
const DB_TIER_TAG = { lenda: "Lenda · SSR", estrela: "Estrela · SR+", destaque: "Destaque · SR", promessa: "Promessa · R", oculto: "Atributos ocultos" };
const msym = (n, fill) => `<span class="msym${fill ? " fill" : ""}" aria-hidden="true">${n}</span>`;
const dbCover = () => (dbK() >= 2 ? 20 : 10); // "Cobrir": a big jump that puts pressure on the others
function dbAuctionHtml() {
  const me = dbMe(), L = DB.lot, idol = L && DB.idols[L.id], hide = dbHidden(), mi = dbMeI();
  const lead = L && L.lead >= 0 ? DB.teams[L.lead] : null, canBid = L && dbNeed(me) > 0 && !dbIPassed();
  const status = !L ? "Aguardando o próximo lote" : dbNeed(me) <= 0 ? "Elenco completo" : dbIPassed() ? "Passou este lote" : L.lead === mi ? "Na frente do lote" : "Disputando lote";
  const rivals = DB.teams.map((t, i) => ({ t, i })).filter((x) => x.i !== mi);
  const top = idol && !hide ? DB_STATS.map(([k]) => k).sort((a, b) => idol.s[b] - idol.s[a]).slice(0, 2) : [];
  const tr = idol ? (hide ? ["oculto", "Atributos escondidos"] : dbTier(idol.ovr)) : null;
  return `<section class="panel st-bar"><span class="st-glow st-g1"></span><span class="st-glow st-g2"></span>
      <div class="st-bar-l"><span class="st-chip st-chip-live"><span class="st-live"></span>Leilão ao vivo</span>
        <div><p class="st-bar-t">${L ? `Lote ${L.n}${DB.lots ? ` de ${DB.lots}` : ""}` : "Leilão"} <span class="st-dot">·</span> <span class="st-bar-s">${DB.pool.length} idols ainda na fila de leilão</span></p>
          <p class="st-bar-sub">${dbNet.on ? `Sala ${esc(dbNet.room)} · ${dbHumans().length} produtores` : "Partida solo"} · ${DB.setup.hide ? "Atributos escondidos" : "Draft sincronizado"}</p></div></div>
      <div class="st-bar-r"><span class="st-wallet"><span class="st-wico">${msym("account_balance_wallet")}</span><span><small>${dbPd(me) ? `${esc(dbPd(me))} · ` : ""}${esc(me.name)}</small><b>${me.budget} <i>moedas</i> · <em>${me.members.length}/${DB.setup.size} vagas</em></b></span></span>
        ${dbNeed(me) > 0 && !dbNet.on ? `<button class="btn st-auto" type="button" data-db="autofill" title="O jogo escolhe os melhores idols que cabem no seu orçamento">${msym("smart_toy")} Completar grupo auto</button>` : ""}</div></section>
    <div class="st-auction">
      <section class="panel st-lot">${idol ? `
        <div class="st-hammer"><div class="st-hammer-l"><span class="db-clock st-ring" id="db-clock"><svg viewBox="0 0 48 48" aria-hidden="true"><circle class="db-ck-bg" cx="24" cy="24" r="20"/><circle class="db-ck-fg" id="db-ring" cx="24" cy="24" r="20" pathLength="100"/></svg><span><b id="db-secs">9</b><small>seg</small></span></span>
            <div><p class="st-k">Cronômetro de batida <span class="st-live sm"></span></p><p class="st-hammer-m db-call" id="db-call" aria-live="polite">O martelo bate em instantes se nenhum lance cobrir!</p></div></div>
          <span class="st-chip st-curbid">${msym("gavel")} Lance atual: <b id="db-bid2">${L.bid || "—"}</b> moedas <small id="db-lead2">${lead ? `(${esc(lead.name)})` : ""}</small></span></div>
        <span class="db-timer st-tension"><i id="db-timer"></i></span>
        <div id="db-leadbox">${dbLeadBoxHtml(L)}</div>
        <div class="st-show">
          <div class="st-photo t-${tr[0]}">${dbAv(idol, true)}<span class="st-photo-fade"></span>
            <span class="st-badges"><span class="st-b1">${msym("star", true)} ${hide ? "Mistério" : esc(tr[1])}</span><span class="st-b2">${DB_TIER_TAG[tr[0]]}</span></span>
            <span class="st-score"><small>Geral</small><b>${hide ? "?" : idol.ovr}</b></span>
            <span class="st-name"><b>${esc(idol.name)}</b><small>${esc(idol.group)}${hide ? "" : ` · <em>${msym(DB_POS_ICON[DB_POS_MAIN[idol.main]] || "star")} ${dbPos(idol)}</em>`}</small></span></div>
          <div class="st-anal"><div class="st-anal-h"><span class="st-k">Análise pentagonal de atributos</span>${hide ? "" : `<span class="st-chip st-strong">Ponto forte: ${top.map((k) => `${dbName(DB_STATS, k)} (${idol.s[k]})`).join(" & ")}</span>`}</div>
            <div class="st-radar">${hide ? `<p class="db-secret">🙈 Atributos escondidos até o fim do leilão. Escolha pelo nome e pelo grupo; os lances dos rivais dão pistas.</p>` : dbRadar(idol.s, 230, idol.name, 40)}</div>
            ${hide ? "" : `<div class="st-minis">${top.map((k, n) => `<div class="st-mini"><span>${DB_STAT_LONG[k]}:</span><b class="${n ? "pink" : "cyan"}">${idol.s[k]}/100</b></div>`).join("")}</div>`}</div></div>
        <div class="st-cockpit"><div class="st-cock-h"><div><p class="st-k">Lance atual de martelo</p><p class="st-bigbid"><b id="db-bid">${L.bid || "—"}</b> <span>moedas</span> <span class="st-chip st-by" id="db-lead">${lead ? `${esc(lead.name)}${dbPd(lead) ? ` · ${esc(dbPd(lead))}` : ""}` : "ninguém ainda"}</span></p></div>
            <div class="st-cap"><p class="st-k">Teto máximo permitido</p><b>${dbMax(me)} moedas</b><small>(reserva obrigatória de 1 moeda por vaga restante)</small></div></div>
          ${canBid ? `<div class="st-bids">${dbSteps().map((v) => `<button class="st-bidb" type="button" data-db="bid" data-v="${v}"><b>+${v} ${v === 1 ? "Moeda" : "Moedas"}</b><small data-tot="${v}">(${(L.bid || 0) + v} total)</small></button>`).join("")}
              <button class="st-bidb st-press" type="button" data-db="bid" data-v="${dbCover()}"><b>Cobrir c/ <span data-cov="${dbCover()}">${(L.bid || 0) + dbCover()}</span></b><small>Pressão</small></button>
              <button class="st-bidb st-pass" type="button" data-db="pass"><b>${msym("close")} Passar</b><small>Desistir do lote</small></button></div>`
            : `<p class="st-note">${dbNeed(me) <= 0 ? "Seu grupo está completo. Os rivais terminam o leilão." : "Você passou este lote. Espere o próximo."}</p>`}</div>`
        : DB.sold && DB.idols[DB.sold.id] ? dbSoldHtml(DB.sold) : `<p class="hint">Preparando o próximo lote…</p>`}
      </section>
      <aside class="st-side">
        <section class="panel st-me"><div class="st-me-h"><span class="st-k"><span class="st-live cyan"></span> ${dbPd(me) ? `Produtor: ${esc(dbPd(me))}` : "Seu grupo"}</span><span class="st-you">Você</span></div>
          <div class="st-me-m"><div><b class="st-me-n">${esc(me.name)}</b><small>Encaixe da formação: ${(() => { if (hide) return "?"; const df = dbDraftForm(me), on = dbSlots().filter(([k]) => df[k]); return on.length ? Math.round(on.reduce((n, p) => n + dbPosFit(df[p[0]], p), 0) / on.length) : "—"; })()}</small></div><div class="st-me-c"><b>${me.budget}</b><small>Moedas em caixa</small></div></div>
          <div class="st-me-f"><span>Elenco: <strong>${me.members.length} / ${DB.setup.size} vagas</strong></span><span class="st-status">Status: ${status}</span></div>
          ${me.members.length ? `<ul class="db-mems st-mems">${me.members.map((id) => dbIdolChip(id)).join("")}</ul>` : ""}</section>
        <section class="panel st-rivals"><div class="st-me-h"><span class="st-k">Rivais na sala (${rivals.length} concorrentes)</span><span class="st-room">${dbNet.on ? "Sala " + esc(dbNet.room) : "Solo"}</span></div>
          <ul class="st-rlist">${rivals.map(({ t, i }) => { const full = dbNeed(t) <= 0, leading = L && L.lead === i, passed = L && (L.pass || {})[i];
            return `<li class="${leading ? "lead" : ""}${full ? " full" : ""}" data-ti="${i}"${dbHuman(t) ? "" : ` title="Bot ${esc(dbBotP(t).name)}: ${esc(dbBotP(t).desc)}"`}><span class="st-ava">${esc((t.name || "?")[0])}</span><span class="st-rn"><b>${dbHuman(t) ? "👤 " : ""}${esc(t.name)}${leading ? ` ${msym("local_fire_department")}` : full ? ` ${msym("lock")}` : ""}${dbHuman(t) ? "" : `<i class="st-pers">${esc(dbBotP(t).name)}</i>`}</b><small>${full ? "Elenco completo" : leading ? `Dando lance atual (${L.bid} m)` : passed ? "Passou este lote" : "Aguardando contra-lance"}</small></span><span class="st-rc"><b>${t.budget}</b><small>${t.members.length}/${DB.setup.size} idols</small></span></li>`; }).join("")}</ul>
          <p class="st-k st-logh">Histórico do martelo</p>
          <ul class="st-log">${(DB.log || []).slice(0, 6).map((x, n) => { const m = String(x).match(/^(.*?) (levou|deu) (.*)$/); return `<li><span>${m ? `<strong>${esc(m[1])}</strong> ${m[2] === "deu" ? "deu lance de" : "levou"} <strong>${esc(m[3])}</strong>${m[2] === "deu" ? " moedas" : ""}` : esc(x)}</span><em>${n ? `#${n + 1}` : "agora"}</em></li>`; }).join("") || `<li><span>Nenhum lance ainda.</span></li>`}</ul></section>
      </aside>
    </div>
    ${dbDraftStageHtml()}`;
}

let dbClockLast = { n: -1, ends: 0, left: 1e9 };
// the lot just closed: a "sold" stamp for a moment before the next one
function dbSoldHtml(S) {
  const x = DB.idols[S.id], t = S.ti >= 0 ? DB.teams[S.ti] : null, mine = t && dbIsMe(t);
  return `<div class="db-sold${mine ? " mine" : ""}${t ? "" : " none"}">${dbAv(x, true)}<div><span class="db-stamp">${t ? "Vendido!" : "Sem lance"}</span>
    <h2>${esc(x.name)}</h2><p>${t ? `${mine ? "Para o seu grupo" : `Para ${esc(t.name)}`} por <b>${S.price}</b> ${S.price === 1 ? "moeda" : "moedas"}` : "Volta para a reserva"}</p></div></div>`;
}
function dbLeadBoxHtml(L) {
  const i = L ? L.lead : -1, t = i >= 0 ? DB.teams[i] : null, me = i === dbMeI();
  if (!t) return `<div class="st-leadbox none">${msym("gavel")}<div><small>Ninguém deu lance ainda</small><b>O lote está aberto</b></div></div>`;
  return `<div class="st-leadbox${me ? " me" : ""}" data-lead="${i}"><span class="st-leadbox-av">${esc((t.name || "?")[0])}</span><div><small>${me ? "Você está na frente" : "Na frente agora"}</small><b>${me ? `${esc(t.name)} (você)` : esc(t.name)}</b>${dbPd(t) ? `<em>${esc(dbPd(t))}</em>` : ""}</div><span class="st-leadbox-bid"><b>${L.bid}</b><small>moedas</small></span></div>`;
}
function dbLotPaint() {
  const L = DB.lot; if (!L) return; const b = $("#db-bid"), b2 = $("#db-bid2"), l = $("#db-lead"), l2 = $("#db-lead2"), t = $("#db-timer");
  const lead = L.lead >= 0 ? DB.teams[L.lead] : null;
  if (b && b.textContent !== String(L.bid || "—")) { b.textContent = L.bid || "—"; b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); }
  if (b2) b2.textContent = L.bid || "—";
  if (l) l.textContent = !lead ? "ninguém ainda" : L.lead === dbMeI() ? "É seu!" : lead.name + (dbPd(lead) ? ` · ${dbPd(lead)}` : "");
  if (l2) l2.textContent = lead ? `(${lead.name})` : "";
  const lb = $("#db-leadbox"), lk = `${L.lead}:${L.bid}`;
  if (lb && lb.dataset.k !== lk) { const flash = lb.dataset.k && lb.dataset.k.split(":")[0] !== String(L.lead); lb.dataset.k = lk; lb.innerHTML = dbLeadBoxHtml(L); if (flash) { const x = lb.firstElementChild; x.classList.add("flash"); } }
  for (const el of document.querySelectorAll("[data-tot]")) el.textContent = `(${(L.bid || 0) + Number(el.dataset.tot)} total)`;
  for (const el of document.querySelectorAll("[data-cov]")) el.textContent = (L.bid || 0) + Number(el.dataset.cov);
  for (const li of document.querySelectorAll(".st-rlist li")) {
    const i = Number(li.dataset.ti), t = DB.teams[i], on = i === L.lead, sm = li.querySelector(".st-rn small"); li.classList.toggle("lead", on);
    if (sm && t && dbNeed(t) > 0) sm.textContent = on ? `Dando lance atual (${L.bid} m)` : (L.pass || {})[i] ? "Passou este lote" : "Aguardando contra-lance";
  }
  const now = Date.now() + (dbNet.on && !dbNet.host ? dbNet.skew : 0); // the host's clock
  const left = Math.max(0, L.ends - now), f = Math.min(1, left / DB_LOT_MS), secs = Math.ceil(left / 1000), lvl = left <= 3000 ? " crit" : left <= 5000 ? " warn" : "";
  if (t) { t.style.width = Math.max(4, f * 100) + "%"; t.parentElement.className = "db-timer st-tension" + lvl; }
  const ring = $("#db-ring"), sx = $("#db-secs"), clock = $("#db-clock"), call = $("#db-call");
  if (ring) ring.style.strokeDashoffset = String(100 - f * 100);
  if (sx) sx.textContent = secs;
  if (clock) {
    clock.className = "db-clock st-ring" + lvl;
    // the clock went back up (a bid in the last seconds): show it
    if (dbClockLast.n === L.n && L.ends > dbClockLast.ends + 400 && dbClockLast.left < 3000) { clock.classList.remove("bump"); void clock.offsetWidth; clock.classList.add("bump"); if (call) call.dataset.bump = "1"; }
  }
  if (call) {
    const txt = !L.bid ? (left <= 3000 ? "Ninguém? Último aviso antes de o lote ficar sem lance…" : "Dê o primeiro lance!") : left <= 1000 ? "Dou-lhe três…" : left <= 2000 ? "Dou-lhe duas…" : left <= 3000 ? "Dou-lhe uma…" : "O martelo bate em instantes se nenhum lance cobrir!";
    const bump = call.dataset.bump === "1" && left > 2500; if (!bump) delete call.dataset.bump;
    call.textContent = bump ? "Lance no fim: o relógio volta para 3 s!" : txt; call.className = "st-hammer-m db-call" + (bump ? " bump" : left <= 3000 ? " on" : "");
  }
  dbClockLast = { n: L.n, ends: L.ends, left };
}

function dbTeamCard(t) {
  const p = dbPower(t), f = dbForm(t), sl = dbSlots();
  return `<section class="panel db-team${dbIsMe(t) ? " is-me" : ""}"><h3>${esc(t.name)}${dbIsMe(t) ? " <small>seu grupo</small>" : dbHuman(t) ? " <small>👤 jogador</small>" : ""}<span class="db-ff" title="Encaixe da formação">encaixe ${Math.round(dbFormFit(t))}</span></h3>${(() => { const c = dbChem(t); return `<p class="db-chem${c.bonus ? "" : " none"}" title="Ex-colegas de grupo têm química no palco">${c.bonus ? `🧪 Química +${Math.round(c.bonus)} · ${c.list.map(([g, n]) => `${n}× ${esc(g)}`).join(", ")}` : "Sem química de ex-colegas"}</p>`; })()}<div class="db-team-b"><ul class="db-mems">${sl.map((pos) => dbIdolChip(f[pos[0]], `<span class="db-postag" data-p="${pos[0]}">${pos[1]}</span>`)).join("")}</ul>${dbRadar(Object.fromEntries(DB_STATS.map(([k]) => [k, Math.round(p[k])])), 170, "Poder do grupo " + t.name)}</div></section>`;
}
// the line-up editor: the positions laid out like a stage (the Center in front), each with who holds it and how well
// that person fits
const DB_STAGE = ["center", "mvoc", "leader", "mdan", "vis", "mrap", "lvoc"];
// the stage: the Center (or the first position) in front, then three, then the rest
function dbStageHtml(slot) {
  const keys = DB_STAGE.filter((k) => dbSlots().some((p) => p[0] === k)), rows = [keys.slice(0, 1), keys.slice(1, 4), keys.slice(4)].filter((x) => x.length);
  return `<div class="db-stage">${rows.map((row) => `<div class="db-srow">${row.map(slot).join("")}</div>`).join("")}<span class="db-front">frente do palco</span></div>`;
}
// during the draft: the line-up so far (who would go where), the open places waiting. With the attributes hidden,
// in the order they were won.
// the line-up while the group is still being bought: where the player put each one (by dragging), and the new ones
// in the free positions that fit them best (with the attributes hidden, in order)
function dbDraftForm(t) {
  const f = {}, used = new Set(), sl = dbSlots();
  for (const [k] of sl) { const id = (t.form || {})[k]; if (id && t.members.includes(id) && !used.has(id)) { f[k] = id; used.add(id); } }
  const rest = t.members.filter((id) => !used.has(id));
  if (DB.setup.hide) { for (const id of rest) { const k = sl.find(([kk]) => !f[kk]); if (k) f[k[0]] = id; } return f; }
  const pairs = []; for (const id of rest) for (const pos of sl) if (!f[pos[0]]) pairs.push([dbPosFit(id, pos), pos[0], id]);
  pairs.sort((a, b) => b[0] - a[0]);
  for (const [, k, id] of pairs) if (!f[k] && !used.has(id)) { f[k] = id; used.add(id); }
  return f;
}
function dbDraftStageHtml() {
  const me = dbMe(), f = dbDraftForm(me), L = DB.lot, idol = L && DB.idols[L.id];
  const slot = (k) => {
    const pos = DB_POSITIONS.find((p) => p[0] === k), id = f[k], x = id && DB.idols[id];
    if (!x) return `<div class="db-slot empty st-slot" data-db-drag="${k}" data-p="${k}"><small>${pos[1]}</small><span class="st-sico">${msym(DB_POS_ICON[k])}</span><b>?</b><span class="st-open">Vaga aberta</span><p>${esc(DB_POS_NOTE[k] || pos[3])}</p></div>`;
    const fit = Math.round(dbPosFit(id, pos));
    return `<div class="db-slot st-slot${dbHidden() ? "" : fit >= 82 ? " good" : fit < 66 ? " bad" : ""}" data-db-drag="${k}" data-db-idol="${esc(id)}" data-p="${k}"><small>${pos[1]}</small><span class="db-grip">${dbAv(x)}</span><b>${esc(x.name)}</b>${dbHidden() ? `<p>${esc(x.group)}</p>` : `<span class="db-fit"><i style="width:${fit}%"></i></span><em>${fit}</em>`}</div>`;
  };
  // the synergy preview: where the idol on sale would go in this line-up
  let syn = "";
  if (idol && !dbHidden() && dbNeed(me) > 0) {
    const free = dbSlots().filter(([k]) => !f[k]), best = free.map((p) => [p, Math.round(dbPosFit(idol.id, p))]).sort((a, b) => b[1] - a[1])[0];
    if (best) syn = `<div class="st-syn">${msym("bolt")}<div><span class="st-k pink">Sinergia em análise</span><p>${esc(idol.name)} preencheria <strong class="cyan">${esc(best[0][1])}</strong> com <strong class="pink">${best[1]}%</strong> de encaixe!</p></div></div>`;
  }
  return `<section class="panel db-form db-draftform st-formation"><div class="st-form-h"><div><h2>Formação tática de ${esc(me.name)} <span class="st-chip st-vagas">${me.members.length} / ${DB.setup.size} vagas</span></h2>
      <p class="hint">${DB.setup.hide ? "Quem você leva entra nas posições na ordem do leilão." : "A formação provisória calcula em tempo real o melhor lugar para cada idol arrematado."} Arraste as cartas para reposicionar o elenco; toque numa carta para ver os atributos.</p></div>${syn}</div>${dbStageHtml(slot)}</section>`;
}

function dbFormHtml() {
  const me = dbMe(), f = dbForm(me);
  const slot = (k) => {
    const pos = DB_POSITIONS.find((p) => p[0] === k), id = f[k], x = DB.idols[id], fit = Math.round(dbPosFit(id, pos));
    return `<div class="db-slot${fit >= 82 ? " good" : fit < 66 ? " bad" : ""}" data-db-drag="${k}" data-db-idol="${esc(id)}" tabindex="0" role="button" aria-label="${esc(pos[1])}: ${esc(x.name)}, encaixe ${fit}. Ver atributos"><small>${pos[1]}</small><span class="db-grip" title="Arraste para outra posição">${dbAv(x)}</span>
      <b class="db-sname">${esc(x.name)}</b><span class="db-fit" title="Encaixe nesta posição"><i style="width:${fit}%"></i></span><em>${fit}</em><p>${pos[3]}</p></div>`;
  };
  return `<div class="db-formhead"><p class="hint">Como na escalação de um time: escolha quem fica em cada posição. Cada posição pede atributos (o número ao lado de cada nome é o encaixe dela ali), e quem está na posição principal de um atributo (Main Vocal, Main Dancer, Main Rapper, Visual, Center) puxa esse atributo do grupo. Arraste uma pessoa para outra posição e as duas trocam de lugar; toque numa carta para ver os atributos e o encaixe dela em cada posição.</p>
      <span class="pill db-ffbig">Encaixe ${Math.round(dbFormFit(me))}</span></div>
    ${dbStageHtml(slot)}
    <div class="db-acts"><button class="btn ghost" type="button" data-db="autoform">Montar automaticamente</button></div>`;
}
// who the game is waiting for (with friends): "Aguardando: A, B" and, for the host, a button not to wait
// what is still missing in the year's choices: [[key, label]]
const dbPickMissing = (P, offer) => [["genre", "ritmo"], ["concept", "conceito"], ["choreo", "coreografia"], ["train", "treino"], ...(offer ? [["offer", "a proposta do ano (no topo da página)"]] : [])].filter(([k]) => !P[k])
  .concat(P.sab && P.sab.lv && (P.sab.to == null || P.sab.to === "") ? [["sab", "o alvo da sabotagem (ou desmarque a sabotagem)"]] : []);
document.addEventListener("change", (ev) => {
  const t = ev.target; if (!t.matches || !t.matches("[data-db-sabto]") || !DB) return;
  const cur = (dbLocal.pick || {}).sab || {}; dbLocal.pick = { ...(dbLocal.pick || {}), sab: { ...cur, to: t.value === "" ? null : Number(t.value) } }; dbRender();
});
// what can happen this year, with the effects and the chances (the trends, the year's event, the live events)
function dbOddsHtml(P) {
  const me = dbMe(), mi = dbMeI(), pct = (v) => `${v < 10 ? v.toFixed(1).replace(".", ",") : Math.round(v)}%`;
  const fake = { i: mi, c: { genre: P.genre || "", concept: P.concept || "", choreo: P.choreo || "" } };
  const live = DB_LIVE_EV.filter((e) => e[0] !== "server").map((e) => { let d = 0; try { d = e[3](fake); } catch (x) {} return [e, d]; }).sort((a, b) => b[1] - a[1]);
  const lc = dbLiveEvChance(), yc = dbYearEvChance();
  return `<details class="st-odds2"><summary>${msym("casino")} O que pode acontecer neste ano: efeitos e chances</summary>
    <div class="st-odds2-g">
      <section><h4>${msym("local_fire_department")} Tendências (sorteadas depois das escolhas)</h4><ul>
        <li><span>Gênero em alta</span><b class="up">+9</b><em>${pct(100 / DB_GENRES.length)}</em></li>
        <li><span>Gênero vizinho da tendência</span><b class="up">+3</b><em>${pct(200 / DB_GENRES.length)}</em></li>
        <li><span>Conceito em alta</span><b class="up">+6</b><em>${pct(100 / DB_CONCEPTS.length)}</em></li>
        <li><span>Coreografia em alta</span><b class="up">+5</b><em>${pct(100 / DB_CHOREOS.length)}</em></li>
        <li><span>Gênero saturado</span><b class="down">−7</b><em>${pct(100 / DB_GENRES.length)}</em></li></ul>
        <h4 class="st-odds2-pak">${msym("workspace_premium")} Perfect All-Kill (PAK)</h4><ul>
        <li><span>PAK: fechar o ano em #1 com ${DB_PAK_GAP}+ pontos de folga sobre o 2º<small>#1 em todas as paradas ao mesmo tempo, por 1 a 6 semanas</small></span><b class="up">fandom +6%</b><em>vendas +10%</em></li>
        <li><span>All-Kill: #1 com ${DB_AK_GAP} a ${DB_PAK_GAP - 1} pontos de folga<small>#1 em todas as paradas diárias</small></span><b class="up">fandom +3%</b><em></em></li></ul>
        <p>Chance de cada uma bater com o que você escolher.</p></section>
      <section><h4>${msym("campaign")} Evento do ano (um por ano)</h4><ul>${DB_EVENTS.map((e) => `<li><span>${esc(e[1])}<small>${esc(e[2])}</small></span><em>${pct(yc)}</em></li>`).join("")}</ul></section>
      <section><h4>${msym("bolt")} Eventos ao vivo (3 a 7 por ano, em grupos sorteados)</h4><ul>${live.map(([e, d]) => `<li><span>${esc(e[2])}</span><b class="${d > 0 ? "up" : d < 0 ? "down" : ""}">${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d)}</b><em>${pct(lc)}</em></li>`).join("")}<li><span>Servidor do MelOn cai (congela as paradas)</span><b>0</b><em>${pct(lc)}</em></li></ul>
        <p>Efeito na nota para o seu grupo com as escolhas atuais; a chance é de o evento aparecer no ano (em algum grupo).</p></section>
    </div></details>`;
}
// sabotage (optional): a rival and how hard; paid from the cash, with a chance of backfire
function dbSabHtml(P, cash, spent) {
  const mi = dbMeI(), sb = P.sab || {}, rivals = DB.teams.map((t, i) => [t, i]).filter(([, i]) => i !== mi);
  return `<section class="st-sab"><div class="st-lab2"><h3>${msym("theater_comedy")}<span class="rose"></span>Sabotagem (opcional)</h3><span>Pode sair pela culatra</span></div>
    <div class="st-sab-b"><label class="st-sab-t"><span>Alvo</span><select data-db-sabto><option value="">Ninguém</option>${rivals.map(([t, i]) => `<option value="${i}"${String(sb.to) === String(i) ? " selected" : ""}>${esc(t.name)}${dbPd(t) ? ` · ${esc(dbPd(t))}` : ""}${t.hist.length ? ` (#${t.hist[t.hist.length - 1].rank} em ${DB.startYear + DB.year - 2})` : ""}</option>`).join("")}</select></label>
      <div class="st-sab-lv">${DB_SAB.map(([id, name, , pts, bf]) => { const cost = dbSabCost(id), on = sb.lv === id, can = on || cash - spent >= cost; return `<button type="button" role="radio" aria-checked="${on}" class="st-sab-o${on ? " on" : ""}" data-db="sab" data-v="${id}"${can ? "" : " disabled"}><b>${esc(name)}</b><em>${cost} ${msym("paid")}</em><small>−${pts} na nota do alvo · ${Math.round(bf * 100)}% de chance de voltar contra você</small></button>`; }).join("")}</div></div>
    <p class="st-sab-n">${msym("info")} Se der errado (backfire), o golpe cai na <b>sua</b> nota e 5% do seu fandom vai embora. O dinheiro é gasto de qualquer jeito. ${sb.lv && (sb.to == null || sb.to === "") ? "<b>Escolha o alvo.</b>" : ""}</p></section>`;
}
function dbWaitHtml(done, label) {
  if (!dbNet.on) return "";
  const missing = dbWaiting().filter((i) => !(done || {})[i]).map((i) => DB.teams[i].name);
  if (!missing.length) return "";
  return `<div class="db-wait st-mpwait"><span>⏳</span><p>${label || "Aguardando"}: <b>${missing.map(esc).join(", ")}</b> <em>(aguardando ${missing.length > 1 ? "os outros jogadores" : "o outro jogador"}…)</em></p>${dbNet.host ? `<button class="btn sm ghost" type="button" data-db="force">${msym("fast_forward")} Seguir sem esperar</button>` : ""}</div>`;
}
const dbReadyBtn = (label) => { const done = dbNet.on && (DB.ready || {})[dbMeI()]; return done ? `<button class="btn primary" type="button" disabled>✓ Pronto</button>` : `<button class="btn primary" type="button" data-db="ready">${label}</button>`; };
function dbRevealHtml() {
  const me = dbMe(), mi = dbMeI(), yr = DB.startYear, P = dbPower(me), n = DB.teams.length;
  const powers = DB.teams.map((t) => dbPower(t)), rankOf = (k) => powers.filter((p) => p[k] > P[k]).length + 1;
  const best = DB_STATS.map(([k]) => k).sort((a, b) => P[b] - P[a]), f = dbForm(me);
  const star = me.members.map((id) => DB.idols[id]).sort((a, b) => b.s[best[0]] - a.s[best[0]])[0];
  const genre = DB_GENRES.map((g) => [g, dbFit(P, g[2])]).sort((a, b) => b[1] - a[1])[0][0];
  const rivals = new Set(dbRivals(mi).map((x) => x.j));
  const order = [mi, ...DB.teams.map((t, i) => i).filter((i) => i !== mi).sort((a, b) => dbFormFit(DB.teams[b]) - dbFormFit(DB.teams[a]))];
  const synLbl = (v) => (v >= 82 ? "Excelente sinergia" : v >= 76 ? "Alta sinergia" : v >= 68 ? "Sinergia moderada" : "Sinergia baixa");
  const card = (i, k) => {
    const t = DB.teams[i], p = powers[i], fit = Math.round(dbFormFit(t)), c = dbChem(t), fm = dbForm(t), top = DB_STATS.map(([s]) => s).sort((a, b) => p[b] - p[a])[0], isMe = i === mi, isRv = rivals.has(i);
    return `<div class="st-gc${isMe ? " me" : ""}${isRv ? " rv" : ""}">${isMe ? `<span class="st-gc-flag">Seu grupo</span>` : isRv ? `<span class="st-gc-flag rv">${msym("swords")} Rival histórico</span>` : ""}
      <div class="st-gc-h"><div><b>${dbHuman(t) && dbNet.on && !isMe ? "👤 " : ""}${esc(t.name)}</b><small>${dbPd(t) ? `${esc(dbPd(t))} · ` : ""}${isMe ? "Você · Rookie" : isRv ? `Duelo de geração (${esc(dbRivals(mi).find((x) => x.j === i).groups.join(" / "))})` : dbHuman(t) && dbNet.on ? "Outro jogador" : `Bot ${dbBotP(t).name.toLowerCase()} · ${dbBotP(t).desc}`}</small></div>
        <div class="st-gc-fit"><b>${fit}<small>/100</small></b><em>${synLbl(fit)}</em></div></div>
      <div class="st-gc-radar">${dbRadar(Object.fromEntries(DB_STATS.map(([s]) => [s, Math.round(p[s])])), 190, "Poder de " + t.name)}</div>
      <div class="st-gc-chem">${msym(c.bonus ? "hub" : "sentiment_neutral")}<span>${c.bonus ? `Química +${Math.round(c.bonus)}: ${c.list.map(([g, m]) => `${m}× ${esc(g)}`).join(", ")}` : "Sem química de ex-colegas"}</span></div>
      <ul class="st-gc-m">${dbSlots().map((pos) => { const x = DB.idols[fm[pos[0]]]; return x ? `<li><span>${esc(x.name)}</span><em data-p="${pos[0]}">${esc(pos[1])}</em></li>` : ""; }).join("")}</ul>
      <p class="st-gc-f">${isMe ? `${msym("stars")} Escalação pronta para a estreia` : `Poder de fogo: ${esc(DB_STAT_LONG[top] || top)} (${Math.round(p[top])})`}</p></div>`;
  };
  const ready = dbNet.on && (DB.ready || {})[mi];
  return `<section class="st-rvhero"><span class="st-hh-g1"></span><span class="st-hh-g2"></span>
      <div class="st-rvhero-top"><div class="st-rv-chips"><span class="pri"><i></i>Draft concluído</span><span class="ter">Temporada ${yr} · Ano 01</span><span>${plural(n, "grupo inscrito", "grupos inscritos")}</span></div>
        <div class="st-ycash"><span>${msym("account_balance_wallet")}</span><div><small>Caixa inicial de carreira</small><b>${fmtN(dbCash(me), 0)} <em>moedas</em></b></div></div></div>
      <h1>Os grupos estão formados! Hora do debut</h1>
      <p>Agora começa a trajetória oficial: <strong>${DB.years} anos</strong> de carreira, do showcase de estreia até a graduação. Seu grupo e ${plural(n - 1, "rival", "rivais")}${dbNet.on ? ` (${plural(dbHumans().length - 1, "de outro jogador", "de outros jogadores")})` : ""} vão disputar as paradas (<span class="pri">MelOn</span>, <span class="ter">Circle Chart</span>), os troféus dos programas musicais e as premiações de fim de ano. As moedas que sobraram do leilão viram o caixa da agência, para investir a cada ano.</p>
      ${DB.setup.hide ? `<p class="db-secret">🎭 Os atributos estavam escondidos no leilão: agora eles foram revelados. Veja quem você levou!</p>` : ""}
      <div class="st-rvhero-f"><div><span>${msym("verified")} ${DB.setup.size} vagas preenchidas por agência</span><span>${msym("sync_alt")} Posições flexíveis até o debut</span></div>
        <div class="st-rv-go">${dbReadyBtn("Fazer o debut oficial →")}</div></div></section>
    ${dbTacticalHtml(true)}
    <section class="st-rvsplit">
      <div class="st-rvreg"><div class="st-rvreg-h"><small>Pentágono do grupo</small><span>Draft #${yr}-${(DB.gid || "S").slice(-2).toUpperCase()}</span></div>
        ${dbRadar(Object.fromEntries(DB_STATS.map(([k]) => [k, Math.round(P[k])])), 230, "Poder do grupo " + me.name)}
        <p>${plural(me.members.length, "contratação", "contratações")} no leilão · ${fmtN(dbCash(me), 0)} moedas em caixa. Todos os ${n} grupos completaram ${plural(DB.setup.size, "vaga", "vagas")}.</p></div>
      <div class="st-rvmet"><div class="st-rvmet-h"><div><small>Análise de balanço da geração</small><h3>Métricas comparativas do seu grupo (${esc(me.name)})</h3></div><span>Foco: ${esc(dbName(DB_STATS, best[0]))} &amp; ${esc(dbName(DB_STATS, best[1]))}</span></div>
        <div class="st-rvmet-g">${DB_STATS.map(([k, l]) => { const r = rankOf(k); return `<div class="${r === 1 ? "top" : r >= n - 1 ? "low" : ""}"><small>${esc(l)} (${k === "stg" ? "PAL" : k.toUpperCase()})</small><b>${Math.round(P[k])}</b><em>${r}º na temporada</em></div>`; }).join("")}</div>
        <div class="st-rvtip">${msym("lightbulb")}<p><strong>Dica do manager:</strong> seu ponto mais forte é ${esc(dbName(DB_STATS, best[0]).toLowerCase())}, puxado por ${esc(star.name)} (${star.s[best[0]]}). Um comeback de <b>${esc(genre[1])}</b> aproveita melhor o seu elenco nos primeiros anos; o ponto fraco é ${esc(dbName(DB_STATS, best[4]).toLowerCase())} (${rankOf(best[4])}º na temporada), bom alvo para o treino.</p></div></div>
    </section>
    <section class="st-rvall"><div class="st-rvall-h"><div><p class="st-rv-k">${msym("groups")} Panorama de grupos da temporada</p><h2>Os ${n} grupos formados · encaixe &amp; pentágonos rivais</h2><p>Compare a química, os atributos médios e a escalação de cada agência antes da estreia nas paradas.</p></div><span>Ordenação: <b>maior encaixe</b></span></div>
      <div class="st-gcs">${order.map((i, k) => card(i, k)).join("")}</div></section>
    ${dbTradeHtml()}
    <div class="st-dock"><div class="st-dock-l"><span>${msym("rocket_launch")}</span><div><b>Tudo pronto para o debut oficial?</b><small>${ready ? "Você já confirmou: esperando os outros jogadores." : "Ao confirmar, a escalação inicial entra nos registros e o primeiro ano começa."}</small></div></div>
      <div class="st-dock-r">${dbReadyBtn(`Estrear o grupo (ano 1) →`)}</div>${dbWaitHtml(DB.ready, "Esperando a formação de")}</div>`;
}
const dbName = (list, id) => (list.find((x) => x[0] === id) || [, id])[1];
function dbChoices(kind, list, hot, cold) {
  const cur = (dbLocal.pick || {})[kind];
  return `<div class="db-choice" role="radiogroup" aria-label="${kind}">${list.map(([id, label]) => `<button type="button" role="radio" aria-checked="${cur === id}" class="db-opt${cur === id ? " on" : ""}${id === hot ? " hot" : ""}${id === cold ? " cold" : ""}" data-db="pick" data-k="${kind}" data-v="${id}">${dbIco(kind, id) ? `<span class="db-oi" aria-hidden="true">${dbIco(kind, id)}</span>` : ""}${esc(label)}${id === hot ? " <small>em alta</small>" : id === cold ? " <small>saturado</small>" : ""}</button>`).join("")}</div>`;
}
function dbTrendsHtml(tr, label) {
  const ev = DB_EVENTS.find((e) => e[0] === tr.event);
  return `<div class="db-trends">${label ? `<span class="db-tr-l">${label}</span>` : ""}<span class="db-tr up">Gênero em alta: <b>${dbName(DB_GENRES, tr.genre)}</b></span><span class="db-tr up">Conceito em alta: <b>${dbName(DB_CONCEPTS, tr.concept)}</b></span><span class="db-tr up">Coreografia em alta: <b>${dbName(DB_CHOREOS, tr.choreo)}</b></span><span class="db-tr down">Saturado: <b>${dbName(DB_GENRES, tr.cold)}</b></span></div>
    <p class="db-event"><b>${esc(ev[1])}.</b> ${esc(ev[2])}</p>`;
}
// the genre buttons carry an icon (Material Symbols); the rest keep their emoji
const DB_GENRE_MSYM = { pop: ["auto_awesome", "pri"], ballad: ["cloud", "ter"], rock: ["local_fire_department", "rose"], hiphop: ["sensors", "gold"], edm: ["bolt", "green"], rnb: ["headphones", "sec"], citypop: ["location_city", "pri"], latin: ["sunny", "orange"], trap: ["trip_origin", "rose"], retro: ["piano", "gold"] };
// the year's stage card: colour, the attribute it shows, per position
const DB_TAC = { mrap: ["sec", "Química de palco"], leader: ["indigo", "Moral de grupo"], mdan: ["green", "Sincronia rítmica"], vis: ["pink", "Fator estrela"], mvoc: ["cyan", "Alcance vocal"], center: ["gold", "Presença central"], lvoc: ["ter", "Harmonia"] };
// the stage seen from above: the back (rap), the middle three, the front (vocals and the Center)
function dbTacticalHtml(reveal) {
  const me = dbMe(), f = dbForm(me), have = new Set(dbSlots().map((p) => p[0])), hid = dbHidden();
  const rows = [["mrap", "lvoc"], ["leader", "mdan", "vis"], ["mvoc", "center"]].map((r) => r.filter((k) => have.has(k))).filter((r) => r.length);
  const core = rows.length > 1 ? rows[1][Math.floor((rows[1].length - 1) / 2)] : "";
  const card = (k) => {
    const pos = DB_POSITIONS.find((p) => p[0] === k), id = f[k], x = DB.idols[id], fit = Math.round(dbPosFit(id, pos)), [c, lab] = DB_TAC[k];
    const stats = dbLocal.tacStats && !hid ? `<div class="st-tac-st">${DB_STATS.map(([s, l]) => `<span><em>${l.slice(0, 3)}</em><b>${x.s[s]}</b></span>`).join("")}</div>` : "";
    return `<div class="st-tac ${c}${k === core ? " core" : ""}" data-db-drag="${k}" data-db-idol="${esc(id)}" tabindex="0" role="button" aria-label="${esc(pos[1])}: ${esc(x.name)}${hid ? "" : `, encaixe ${fit}`}. Ver atributos">
      <div class="st-tac-top"><span class="st-tac-av db-grip" title="Arraste para outra posição">${dbAv(x)}${hid ? "" : `<i>${x.ovr}</i>`}</span>
        <div><span class="st-tac-pos">${esc(pos[1] === "Visual" ? "Visual / Face" : pos[1])}${k === core ? " <em>CORE</em>" : ""}</span><h3>${esc(x.name)}</h3><p>${esc(pos[3])}</p>${(() => { const fv = dbFat(id), fl = dbFatLabel(fv); return DB.year > 1 || fv ? `<span class="st-fat ${fl[0]}" title="Fadiga: treino intensivo e turnê cansam; um ano sem eles é descanso">${msym("monitor_heart")} ${fl[1]} · ${fv}%</span>` : ""; })()}</div></div>
      ${hid ? "" : `<div class="st-tac-m"><span>${lab}</span><b>${fit}%</b></div><span class="st-tac-bar"><i style="width:${fit}%"></i></span>`}${stats}</div>`;
  };
  const fitAll = Math.round(dbFormFit(me)), rv = reveal ? dbRivals(dbMeI()) : [];
  const head = reveal ? `<div class="st-tac-h st-rvh"><div><p class="st-rv-k"><i class="st-live"></i> Live stage blueprint</p><h2>Formação tática do seu grupo: <span>${esc(me.name)}</span></h2><p>Como numa escalação esportiva: cada posição no palco aciona os atributos certos do idol. Arraste as cartas para trocar as posições.</p></div>
      <div class="st-rv-syn"><div class="st-rv-syn-t"><small>Sinergia tática geral</small><b>${fitAll}/100 · ${fitAll >= 82 ? "Excelente encaixe" : fitAll >= 72 ? "Bom encaixe" : fitAll >= 64 ? "Encaixe moderado" : "Fora de posição"}</b></div>
        <span class="st-rv-ring" style="--p:${fitAll}"><b>${fitAll}%</b></span>
        <button class="st-sbtn pri" type="button" data-db="autoform">${msym("auto_fix_high")} Otimizar com IA tática</button><button class="st-sbtn" type="button" data-db="tacstats" aria-pressed="${!!dbLocal.tacStats}">${dbLocal.tacStats ? "Esconder atributos" : "Ver atributos"}</button></div></div>` : "";
  return `<section class="panel st-tactical${reveal ? " st-rvtac" : ""}">${reveal ? head : `<div class="st-tac-h"><div class="st-cfg-t"><span class="st-cfg-ic sec">${msym("groups")}</span><div><h2>Formação tática de palco ${hid ? "" : `<span class="st-fitchip">Encaixe tático: ${Math.round(dbFormFit(me))} / 100</span>`}</h2>
      <p>Como na escalação de um time: posicione cada integrante para maximizar o atributo-chave do palco. Arraste uma carta para outra posição e as duas trocam de lugar.</p>
      <div class="st-tac-btns"><button class="st-sbtn pri" type="button" data-db="autoform">${msym("magic_button")} Montar automaticamente</button>${hid ? "" : `<button class="st-sbtn" type="button" data-db="tacstats" aria-pressed="${!!dbLocal.tacStats}">${dbLocal.tacStats ? "Esconder atributos" : "Ver atributos"}</button>`}</div></div></div>${hid ? "" : (() => { const p = dbPower(me), c = dbChem(me); return `<div class="st-tac-radar">${dbRadar(Object.fromEntries(DB_STATS.map(([k]) => [k, Math.round(p[k])])), 170, "Poder do grupo " + me.name)}<span>Poder do grupo</span>${c.bonus ? `<em>🧪 Química +${Math.round(c.bonus)}</em>` : ""}</div>`; })()}</div>`}
    <div class="st-arena">${rows.map((r) => `<div class="st-arow n${r.length}">${r.map(card).join("")}</div>`).join("")}
      <div class="st-front">${msym("expand_more")}<span>Frente do palco / câmera central</span>${msym("expand_more")}</div></div>
    ${reveal && rv.length ? `<div class="st-rv-clash"><span>${msym("swords")}</span><div><b>Clássico da geração declarado!</b><p>Rivalidades ativas: ${rv.map((x) => `<strong>${esc(DB.teams[x.j].name)}</strong> (${esc(x.groups.join(" / "))})`).join(" e ")}. Ex-colegas em grupos diferentes duelam todo ano: o melhor do duelo ganha fãs do outro.</p></div></div>` : ""}</section>`;
}
// the formation inside the release panel (Stitch "Formação tática no palco"): the stage seen from the audience, the
// cards dragged to swap places, the stage bonus of the chosen genre and the passive synergies
const DB_SIZE_WORD = { 3: "trio", 4: "quarteto", 5: "quinteto", 6: "sexteto", 7: "septeto" };
const DB_STAT_SHORT = { voc: "Vocal", dan: "Dança", rap: "Rap", vis: "Visual", stg: "Palco" };
function dbStageCfgHtml(P) {
  const me = dbMe(), f = dbForm(me), have = new Set(dbSlots().map((p) => p[0])), fit = Math.round(dbFormFit(me));
  const rows = [["mrap", "lvoc"], ["leader", "mdan", "vis"], ["mvoc", "center"]].map((r) => r.filter((k) => have.has(k))).filter((r) => r.length);
  const core = rows.length > 1 ? rows[1][Math.floor((rows[1].length - 1) / 2)] : "", front = rows.length > 2 ? rows[rows.length - 1][0] : "";
  const fitLbl = (v) => (v >= 95 ? "Perfeito" : v >= 90 ? "Excepcional" : v >= 75 ? "compatível" : v >= 62 ? "aceitável" : "fora de posição");
  const card = (k) => {
    const pos = DB_POSITIONS.find((p) => p[0] === k), id = f[k], x = DB.idols[id], v = Math.round(dbPosFit(id, pos)), st = (DB_CAM[k] || [, , "stg"])[2], c = (DB_TAC[k] || ["pri"])[0], fv = dbFat(id), fl = dbFatLabel(fv);
    const flag = k === core ? `<span class="st-sc2-flag ter">Destaque coreográfico</span>` : k === front ? `<span class="st-sc2-flag pri">Frente de palco • solos &amp; clímax</span>` : "";
    const stats = dbLocal.tacStats ? `<div class="st-tac-st">${DB_STATS.map(([s2, l]) => `<span><em>${l.slice(0, 3)}</em><b>${x.s[s2]}</b></span>`).join("")}</div>` : "";
    return `<div class="st-sc2 ${c}${k === core ? " core" : ""}${k === front ? " front" : ""}" data-db-drag="${k}" data-db-idol="${esc(id)}" tabindex="0" role="button" aria-label="${esc(pos[1])}: ${esc(x.name)}, encaixe ${v}. Ver atributos">${flag}
      <span class="st-sc2-av db-grip" title="Arraste para outra posição">${dbAv(x)}<i>${DB_STAT_SHORT[st]} ${x.s[st]}</i></span>
      <b>${esc(x.name)} <small>${esc(pos[1])}</small></b><p>${esc(pos[3])}</p>${DB.year > 1 || fv ? `<span class="st-fat ${fl[0]}">${msym("monitor_heart")} ${fl[1]} · ${fv}%</span>` : ""}${stats}
      <div class="st-sc2-f"><span>Encaixe${k === front && P.genre ? " " + esc(dbName(DB_GENRES, P.genre)) : ""}</span><em class="${v >= 90 ? "top" : v < 62 ? "low" : ""}">${v}% ${fitLbl(v)}</em></div></div>`;
  };
  // the stage bonus: who holds the main position of what the chosen genre asks most
  let bonus = "";
  if (P.genre) { const w = DB_GENRES.find((g) => g[0] === P.genre)[2], k = Object.entries(w).sort((a, b) => b[1] - a[1])[0][0], pk = DB_POS_MAIN[k], x = DB.idols[f[pk]]; if (x) bonus = `Bônus de palco: <strong>${esc(DB_STAT_SHORT[k])} ${x.s[k]}</strong> (${esc(x.name)})`; }
  const L = DB.idols[f.leader], D = DB.idols[f.mdan], ch = P.choreo && DB_CHOREOS.find((c) => c[0] === P.choreo), chem = dbChem(me), pw = dbPower(me);
  const syn = [
    L && [L.s.stg >= 75 ? "gold" : "rose", "verified", L.s.stg >= 75 ? "Liderança ativa" : "Liderança fraca", L.s.stg >= 75 ? `${esc(L.name)} (Palco ${L.s.stg}) segura o grupo no palco e nas crises.` : `${esc(L.name)} tem Palco ${L.s.stg}: uma líder com mais Palco rende mais.`],
    D && [D.s.dan >= 80 ? "ter" : "gold", "bolt", "Sinergia coreográfica", ch ? `${esc(D.name)} (Dança ${D.s.dan}) puxa a coreografia ${esc(ch[1].toLowerCase())}: encaixe ${Math.round(dbFit(pw, ch[2]))}/100.` : `${esc(D.name)} (Dança ${D.s.dan}) puxa a coreografia do grupo.`],
    chem.bonus && ["green", "hub", `Química +${Math.round(chem.bonus)}`, `Ex-colegas no grupo: ${chem.list.map(([g, n]) => `${n}× ${esc(g)}`).join(", ")}.`],
  ].filter(Boolean);
  return `<section class="st-stage2"><div class="st-stage2-h"><div><h3>${msym("groups")} Formação tática no palco</h3><span>• Pode mudar a cada comeback</span>
        <span class="st-stage2-chip ${fit >= 75 ? "" : "warn"}"><i></i>Encaixe do ${DB_SIZE_WORD[me.members.length] || "grupo"}: <strong>${fit}/100</strong> (${fit >= 82 ? "excelente" : fit >= 72 ? "bom" : fit >= 64 ? "moderado" : "fraco"})</span></div>
      <div class="st-stage2-b"><button class="st-sbtn" type="button" data-db="tacstats" aria-pressed="${!!dbLocal.tacStats}">${dbLocal.tacStats ? "Esconder atributos" : "Ver atributos"}</button><button class="st-sbtn pri" type="button" data-db="autoform">${msym("auto_fix_high")} Montar automaticamente / otimizar com IA</button></div></div>
    <div class="st-stage2-hint"><span>${msym("touch_app")} Arraste os idols para trocar posições${P.genre || P.choreo ? ` e maximizar o rendimento conforme ${[P.genre && `o gênero (${esc(dbName(DB_GENRES, P.genre))})`, P.choreo && `a coreografia (${esc(dbName(DB_CHOREOS, P.choreo))})`].filter(Boolean).join(" e ")}` : "; toque numa carta para ver os atributos"}.</span>${bonus ? `<span>${msym("military_tech")} ${bonus}</span>` : ""}</div>
    <div class="st-stage2-a"><span class="st-stage2-k">• Fundo do palco / background •</span>
      ${rows.map((r) => `<div class="st-stage2-r n${r.length}">${r.map(card).join("")}</div>`).join("")}
      <span class="st-stage2-lip"></span><span class="st-stage2-k front"><i></i> Frente do palco / ribalta &amp; câmera principal <i></i></span></div>
    <div class="st-stage2-syn">${syn.map(([c, ic, t, d]) => `<div class="${c}"><span>${msym(ic)}</span><div><b>${t}</b><small>${d}</small></div></div>`).join("")}
      <div class="st-stage2-radar">${dbRadar(Object.fromEntries(DB_STATS.map(([k]) => [k, Math.round(pw[k])])), 150, "Poder do grupo " + me.name)}<small>Poder do grupo</small></div></div></section>`;
}
function dbYearHtml() {
  const me = dbMe(), last = me.hist[me.hist.length - 1], prev = me.hist[me.hist.length - 2], P = dbLocal.pick || {}, lt = DB.lastTrends, sent = dbNet.on && (DB.picks || {})[dbMeI()];
  const yr = DB.startYear + DB.year - 1, cash = dbCash(me);
  // the hype: how much the fandom grew last year; the overall ranking: the legacy so far, against everyone
  const g = last ? (prev ? last.fandom / Math.max(1, prev.fandom) - 1 : null) : null;
  const hype = !last ? ["Expectativa de debut", "pri"] : g == null ? [`Estreia: #${last.rank} do ano`, "green"] : g >= .25 ? [`Hype: alto (+${Math.round(g * 100)}%)`, "green"] : g >= .08 ? [`Hype: em alta (+${Math.round(g * 100)}%)`, "green"] : g >= 0 ? [`Hype: estável (+${Math.round(g * 100)}%)`, "gold"] : [`Hype: em queda (${Math.round(g * 100)}%)`, "rose"];
  const rank = DB.teams.map((t, i) => [dbLegacy(t), i]).sort((a, b) => b[0] - a[0]).findIndex((x) => x[1] === dbMeI()) + 1;
  const head = `<section class="panel st-yhead"><div class="st-yhead-in"><div><div class="st-ychips"><span class="st-ych pri">${msym("auto_awesome")} Ano ${DB.year} de ${DB.years} · ${yr}${DB.year === 1 ? " · ano do debut" : DB.year === DB.years ? " · último ano" : ""}</span><span class="st-ych ${hype[1]}">${msym("trending_up")} ${hype[0]}</span>${last ? `<span class="st-ych sec">${msym("emoji_events")} Ranking geral: #${rank}</span>` : ""}</div>
      <h1>${esc(me.name)}: o comeback de ${yr}</h1><p>Planeje o novo lançamento da temporada, gerencie os investimentos da agência e posicione as integrantes para maximizar o impacto nas paradas.</p>
      ${last ? `<p class="st-ylast">Ano passado: “${esc(last.song)}” (${dbName(DB_GENRES, last.c.genre)}, ${dbName(DB_CONCEPTS, last.c.concept)}) · ${last.rank}º do ano · pico #${last.peak} · fandom ${fmtN(me.fandom, 0)}</p>` : ""}</div>
      <div class="st-ycash"><span>${msym("savings")}</span><div><small>Caixa da agência</small><b>${fmtN(cash, 0)} <em>moedas</em></b></div></div></div>
    <div class="st-hidden">${msym("casino")}<p><strong>Tendências ocultas:</strong> as tendências deste ano ainda não saíram. Elas são sorteadas <b>depois</b> que todas as agências confirmam as escolhas, e só então o ano é simulado. Aposte no que o seu grupo faz melhor${lt ? " ou no que estava em alta no ano passado" : ""}.</p></div>
    ${lt ? dbTrendsHtml(lt, `Tendências de ${yr - 1}:`) : ""}</section>`;
  const career = me.hist.length >= 2 ? `<section class="panel">${dbCareerChart(me, `${me.name}: a carreira até agora`)}</section>` : "";
  if (sent) return `${head}<section class="panel st-cfg"><div class="st-cfg-h"><div class="st-cfg-t"><span class="st-cfg-ic green">${msym("check")}</span><div><h2>Escolhas enviadas</h2><p>${dbName(DB_GENRES, sent.genre)} · ${dbName(DB_CONCEPTS, sent.concept)} · ${dbName(DB_CHOREOS, sent.choreo)} · treino de ${dbName(DB_STATS, sent.train)}${(sent.buy || []).length ? ` · ${sent.buy.map((b) => DB_BUYS.find((x) => x[0] === b)[1]).join(", ")}` : ""}${sent.auto ? " (o que faltava foi sorteado)" : ""}. O ano é simulado quando todos escolherem.</p></div></div></div>${dbWaitHtml(DB.picks, "Esperando as escolhas de")}</section>${career}${dbTacticalHtml()}`;
  const off = (DB.offers || {})[dbMeI()], o = off && DB_OFFERS.find((x) => x[0] === off);
  const odds = o ? dbOfferOdds(me, o[0]) : null;
  const offer = o ? `<section class="panel db-offer"><p class="db-kicker">Proposta do ano</p><h3>${esc(o[1])}</h3><p>${esc(o[2])}</p>
        <div class="st-odds"><div class="st-odds-p ${odds.chance >= 60 ? "good" : odds.chance >= 35 ? "mid" : "bad"}"><b>${odds.chance}%</b><small>de chance de dar certo para o seu grupo</small></div>
          <ul>${odds.good ? `<li class="good">${msym("trending_up")}<span><b>Se der certo:</b> ${esc(dbOutcomeTxt(odds.good))} · ${esc(odds.good.text)}</span></li>` : ""}${odds.bad ? `<li class="bad">${msym("trending_down")}<span><b>Se der errado:</b> ${esc(dbOutcomeTxt(odds.bad))} · ${esc(odds.bad.text)}</span></li>` : ""}<li>${msym("block")}<span><b>Recusar:</b> nada muda este ano.</span></li></ul></div>
        <div class="db-choice" role="radiogroup" aria-label="Proposta"><button type="button" role="radio" aria-checked="${P.offer === "yes"}" class="db-opt${P.offer === "yes" ? " on" : ""}" data-db="pick" data-k="offer" data-v="yes">✅ Aceitar</button><button type="button" role="radio" aria-checked="${P.offer === "no"}" class="db-opt${P.offer === "no" ? " on" : ""}" data-db="pick" data-k="offer" data-v="no">✋ Recusar</button></div></section>` : "";
  const tag = (kind, id) => (lt && lt[kind] === id ? " <small class=\"st-was\">em alta em " + (yr - 1) + "</small>" : "") + (last && kind !== "choreo" && last.c[kind] === id ? " <small class=\"st-rep\">repetido</small>" : "");
  const opt = (kind, id, inner, cls) => `<button type="button" role="radio" aria-checked="${P[kind] === id}" class="st-opt ${cls}${P[kind] === id ? " on" : ""}" data-db="pick" data-k="${kind}" data-v="${id}">${inner}</button>`;
  const lab = (ic, c, t, sel) => `<div class="st-lab"><label>${msym(ic)}<span class="${c}"></span>${t}</label>${sel ? `<span>Selecionado: <b class="${c}">${esc(sel)}</b></span>` : ""}</div>`;
  const sel = P.buy || [], sabOn = P.sab && P.sab.lv && P.sab.to != null && P.sab.to !== "", spent = sel.reduce((a, id) => a + dbBuyCost(id), 0) + (sabOn ? dbSabCost(P.sab.lv) : 0), BC = { train: "gold", mv: "sec", tour: "cyan" };
  const ok = P.genre && P.concept && P.choreo && P.train && (!o || P.offer);
  const miss = dbPickMissing(P, !!o).map(([, l]) => l);
  // fatigue forecast and the expected training gain, for the header, the training and the condition box
  const fNow = Math.round(dbFatAvg(me)), fNext = Math.max(0, Math.min(100, Math.round(fNow + dbFatLoad(sel) + 2))), fLbl = dbFatLabel(fNext);
  const risk = me.members.filter((id) => Math.min(100, dbFat(id) + dbFatLoad(sel) + 2) > 60).length;
  const riskLbl = risk >= 3 || fNext >= 80 ? ["rose", "Crítico"] : risk ? ["orange", "Alto"] : fNext >= 35 ? ["gold", "Moderado"] : ["green", "Baixo"];
  const gainAvg = P.train ? me.members.reduce((acc, id) => { const x = DB.idols[id], from = x.s[P.train], young = DB.year <= dbEarlyN() ? (x.ovr < 74 ? 1.6 : x.ovr < 82 ? 1.2 : 1) : 1; return acc + Math.min(99 - from, Math.max(1, ((100 - from) * .1 + 1) * (sel.includes("train") ? 2 : 1) * young * (1 - Math.min(100, dbFat(id) + dbFatLoad(sel)) / 160))); }, 0) / Math.max(1, me.members.length) : 0;
  const badge = (kind, id) => (lt && lt[kind] === id ? `<span class="st-bdg was">Em alta ${yr - 1}</span>` : "") + (last && (kind === "genre" || kind === "concept") && last.c[kind] === id ? `<span class="st-bdg rep">Repetido</span>` : "");
  const tile = (kind, id, inner, cls) => `<button type="button" role="radio" aria-checked="${P[kind] === id}" class="st-tile ${cls}${P[kind] === id ? " on" : ""}" data-db="pick" data-k="${kind}" data-v="${id}">${badge(kind, id)}${inner}</button>`;
  const lab2 = (ic, c, t, sel2) => `<div class="st-lab2"><h3>${msym(ic)}<span class="${c}"></span>${t}</h3>${sel2 ? `<span>Selecionado: <b>${esc(sel2)}</b></span>` : ""}</div>`;
  const TR_IC = { voc: "mic", dan: "sports_kabaddi", rap: "headphones", vis: "auto_awesome", stg: "star" };
  const cfg = `<section class="panel st-cfg st-cfg2"><div class="st-cfg2-h"><span class="st-cfg2-ic">${msym("album")}</span>
      <div class="st-cfg2-t"><h2>Configuração do lançamento <span class="st-cfg2-chip">Fase 1 / escolha criativa</span></h2><span class="st-cfg2-cyc">Ciclo anual: ${yr} (ano ${DB.year} de ${DB.years})</span><p>Defina o tom sonoro, a estética visual, o arranjo coreográfico e o treino antes de colocar o single nas paradas.</p></div>
      <div class="st-cfg2-boxes"><div class="st-cfg2-box gold"><small>Saldo em caixa</small><b>${msym("paid")} ${fmtN(cash - spent, 0)}</b><em>moedas</em></div><div class="st-cfg2-box ${riskLbl[0]}"><small>Risco geral</small><b>${msym("warning")} ${riskLbl[1]}${risk ? ` (${risk})` : ""}</b></div></div></div>
    <div class="st-blk">${lab2("music_note", "sec", "Ritmo &amp; gênero musical", P.genre && dbName(DB_GENRES, P.genre))}
      <div class="st-genres2" role="radiogroup" aria-label="Ritmo">${DB_GENRES.map(([id, l]) => tile("genre", id, `<span class="msym ${DB_GENRE_MSYM[id][1]}" aria-hidden="true">${DB_GENRE_MSYM[id][0]}</span><b>${esc(l)}</b>`, "g")).join("")}</div></div>
    <div class="st-blk">${lab2("palette", "ter", "Conceito visual &amp; estética", P.concept && dbName(DB_CONCEPTS, P.concept))}
      <div class="st-concepts2" role="radiogroup" aria-label="Conceito">${DB_CONCEPTS.map(([id, l]) => tile("concept", id, `<span class="st-emo" aria-hidden="true">${dbIco("concept", id)}</span><b>${esc(l)}</b>`, "c")).join("")}</div></div>
    <div class="st-blk">${lab2("directions_run", "ter", "Estilo de coreografia", P.choreo && dbName(DB_CHOREOS, P.choreo))}
      <div class="st-choreos2" role="radiogroup" aria-label="Coreografia">${DB_CHOREOS.map(([id, l]) => tile("choreo", id, `<span class="st-emo" aria-hidden="true">${dbIco("choreo", id)}</span><b>${esc(l)}</b>`, "h")).join("")}</div></div>
    <div class="st-g2c2">
      <div class="st-trbox">${lab2("fitness_center", "green", "Treino pré-comeback")}
        <div class="st-trains2" role="radiogroup" aria-label="Treino">${DB_STATS.map(([id, l]) => tile("train", id, `${msym(TR_IC[id])}<b>${l}</b>`, "t")).join("")}</div>
        <div class="st-trnote"><div>${msym("lightbulb")}<p>O grupo inteiro foca neste atributo antes do comeback. Cada integrante ganha de <strong class="green">+1 a +6</strong> (quem está mais fraco ganha mais; nos ${dbEarlyN()} primeiros anos as promessas, com geral abaixo de 74, ganham 60% a mais e os destaques 20%), até 99.<small>* Nos últimos ${plural(dbLateN(), "ano", "anos")} de contrato os outros atributos caem um pouco. Fadiga alta diminui o treino.</small></p></div>
          <div class="st-trnote-f"><span>Efeito esperado no elenco</span><b>${P.train ? `+${gainAvg.toFixed(1)} ${esc(dbName(DB_STATS, P.train))} médio` : "Escolha um treino"}</b></div></div></div>
      <div class="st-invbox"><div class="st-lab2"><h3>${msym("savings")}<span class="gold"></span>Investimentos opcionais da agência</h3><span>Custos abatidos na confirmação</span></div>
        <div class="st-buys2">${DB_BUYS.map(([id, label, , desc]) => { const on = sel.includes(id), cost = dbBuyCost(id), can = on || cash - spent >= cost; return `<button type="button" role="checkbox" aria-checked="${on}" class="st-buy2 ${BC[id]}${on ? " on" : ""}" data-db="buy" data-v="${id}"${can ? "" : " disabled"}><span class="st-buy2-h"><b>${({ train: "Treino intensivo", mv: "Clipe premium", tour: "Turnê prévia" })[id] || esc(label.replace(/^\S+\s/, ""))}</b><em>${cost} ${msym("paid")}</em></span><small>${esc(desc)}.</small><span class="st-buy2-f"><span>${msym("trending_up")} +${DB_FAT_LOAD[id] || 0} fadiga</span><i class="msym${on ? " fill" : ""}" aria-hidden="true">${on ? "check_circle" : "radio_button_unchecked"}</i></span></button>`; }).join("")}</div>
        <div class="st-cond ${fLbl[0]}"><div class="st-cond-h">${msym("monitor_heart")}<b>Condição do elenco: ${fNow}% de fadiga → ${fNext}% neste ano</b>${risk ? `<span>Risco de lesão</span>` : ""}</div>
          <span class="st-cond-bar"><i style="width:${fNext}%"></i></span>
          <p>${sel.some((b) => b === "train" || b === "tour") ? "Treino intensivo e turnê cansam o elenco." : "Sem treino intensivo nem turnê, o elenco descansa."} A exaustão reduz a nota do single${risk ? ` e <u>${plural(risk, "integrante corre", "integrantes correm")} risco direto de lesão</u> (acima de 60%)` : "; acima de 60% há risco de lesão"}.</p>
          <div class="st-cond-f"><small>Opcional. ${spent ? `Após os investimentos sobram <b>${cash - spent} moedas</b>.` : `Caixa: <b>${cash} moedas</b>.`}</small><small class="ter">As vendas do single rendem mais moedas no fim do ano.</small></div></div></div></div>
    ${dbSabHtml(P, cash, spent)}
    ${dbOddsHtml(P)}
    ${dbStageCfgHtml(P)}
    <div class="st-cfg-f st-cfg2-f"><p>${msym("warning")}<span><b>Atenção:</b> repetir o mesmo gênero ou conceito de ${last ? yr - 1 : "um ano para o outro"} cansa o público e a crítica. Os rivais também escolhem sem saber as tendências.</span></p>
      <div class="st-cfg2-b"><button class="st-sbtn" type="button" data-db="auto">Escolher por mim (IA)</button>${dbNet.on ? "" : `<button class="st-sbtn" type="button" data-db="skip" title="O jogo escolhe por você até a graduação">Simular até o fim</button>`}<button class="st-launch" type="button" data-db="release"${ok ? "" : ` aria-disabled="true" title="Falta escolher: ${esc(miss.join(", "))}"`}>${msym("play_arrow", 1)} Lançar o comeback e sortear</button>${ok ? "" : `<small class="st-miss">${msym("info")} Falta escolher: <b>${esc(miss.join(", "))}</b></small>`}</div></div>
    ${dbWaitHtml(DB.picks, "Ainda escolhendo")}</section>`;
  return `${head}${offer}${cfg}${career}`;
}
// ---------- the draw of the year's trends, as roulette wheels (gênero, conceito, coreografia) that stop on what came out
const dbSpinKey = () => (DB.gid || "solo") + ":" + DB.year;
function dbWheel(kind, list, id, i) {
  const n = list.length, A = 360 / n, R = 86, c = 100, k = Math.max(0, list.findIndex((x) => x[0] === id));
  const arc = (a) => [c + R * Math.sin((a * Math.PI) / 180), c - R * Math.cos((a * Math.PI) / 180)];
  const segs = list.map(([sid, label], j) => {
    const [x1, y1] = arc(j * A), [x2, y2] = arc((j + 1) * A), [tx, ty] = [c + R * .66 * Math.sin(((j + .5) * A * Math.PI) / 180), c - R * .66 * Math.cos(((j + .5) * A * Math.PI) / 180)];
    const near = j === (k + n - 1) % n || j === (k + 1) % n;
    return `<path class="db-ws s${j % 3}${j === k ? " win" : near ? " near" : ""}" d="M${c},${c} L${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z"><title>${esc(label)}</title></path><text class="db-wi" x="${tx.toFixed(1)}" y="${(ty + 7).toFixed(1)}" text-anchor="middle">${dbIco(kind, sid) || "•"}</text>`;
  }).join("");
  const final = 360 * (5 + i) - (k + .5) * A; // whole turns, then the drawn slice under the pointer at the top
  return `<div class="db-wheel" style="--d:${(2.6 + i * .7).toFixed(1)}s"><span class="db-wptr" aria-hidden="true">▼</span>
    <svg viewBox="0 0 200 200" aria-hidden="true"><g class="db-wg" data-rot="${final.toFixed(1)}">${segs}</g><circle cx="100" cy="100" r="16" class="db-whub"/></svg>
    <span class="db-wl">${esc(kind === "genre" ? "Gênero em alta" : kind === "concept" ? "Conceito em alta" : "Coreografia em alta")}</span><b class="db-wv">${dbIco(kind, id)} ${esc(dbName(list, id))}</b><small class="db-wn">bônus menor: ${dbNear(list, id).map((x) => `${dbIco(kind, x)} ${esc(dbName(list, x))}`).join(" · ")}</small></div>`;
}
function dbRouletteHtml(tr) {
  return `<div class="st-rmodal" role="dialog" aria-modal="true" aria-label="Roleta de tendências"><section class="panel db-roulette st-roul" data-db-roulette>
    <div class="st-roul-h"><div class="st-roul-t"><span class="st-sq">${msym("casino")}</span><div><h2>Roleta holográfica de tendências</h2><small>Ano ${DB.year} de ${DB.years} · ${DB.startYear + DB.year - 1} · sorteadas depois que todos escolheram</small></div></div>
      <span class="st-chip st-lock"><span class="st-live cyan"></span><span class="st-lock-a">Girando…</span><span class="st-lock-b">Roleta travada · tendências sorteadas</span></span></div>
    <div class="db-wheels">${dbWheel("genre", DB_GENRES, tr.genre, 0)}${dbWheel("concept", DB_CONCEPTS, tr.concept, 1)}${dbWheel("choreo", DB_CHOREOS, tr.choreo, 2)}</div>
    <div class="db-acts"><button class="btn ghost" type="button" data-db="spinskip">Pular a roleta</button></div></section></div>`;
}
// the drawn trends, on the simulation's page (Stitch "Roleta holográfica de tendências RNG")
function dbTrendCardsHtml(tr) {
  const R = DB.result, mi = dbMeI(), me = R && R.rows.find((r) => r.i === mi), t = dbMe(), pw = dbPower(t), ev = DB_EVENTS.find((e) => e[0] === tr.event) || ["", "", ""];
  const hit = (k, id) => me && me.c[k] === id, near = (list, k, id) => me && dbNear(list, id).includes(me.c[k]);
  const w = (list, id) => (list.find((x) => x[0] === id) || [, , {}])[2];
  const card = (cls, ic, label, badge, name, sub, big, fl, fr) => `<div class="st-trc ${cls}"><div class="st-trc-h"><span>${msym(ic)} ${label}</span><em>${badge}</em></div>
    <div class="st-trc-m"><div><b>${name}</b><small>${sub}</small></div>${msym(big)}</div><div class="st-trc-f"><span>${fl}</span><b>${fr}</b></div></div>`;
  const badge = (k, list, id, base, nb) => (hit(k, id) ? "Match perfeito" : near(list, k, id) ? `Vizinho ${nb}` : base);
  const sub = (k, list, id, txt) => (hit(k, id) ? `Você acertou com “${esc(me.song)}”` : near(list, k, id) ? "Sua escolha é vizinha na roleta" : txt);
  return `<section class="st-trsec"><div class="st-trsec-h"><div>${msym("casino")}<h2>Roleta holográfica de tendências</h2><small>• Sorteio do meta da temporada</small></div></div>
    <div class="st-trc4">
      ${card("c1", "music_note", "Gênero do meta", badge("genre", DB_GENRES, tr.genre, "+9 boost", "+3"), `${dbIco("genre", tr.genre)} ${esc(dbName(DB_GENRES, tr.genre))}`, sub("genre", DB_GENRES, tr.genre, `Saturado: ${esc(dbName(DB_GENRES, tr.cold))}`), DB_GENRE_MSYM[tr.genre] ? DB_GENRE_MSYM[tr.genre][0] : "radio", "Sinergia c/ elenco:", `${Math.round(dbFit(pw, w(DB_GENRES, tr.genre)))}/100`)}
      ${card("c2", "palette", "Conceito vencedor", badge("concept", DB_CONCEPTS, tr.concept, "+6", "+2"), `${dbIco("concept", tr.concept)} ${esc(dbName(DB_CONCEPTS, tr.concept))}`, sub("concept", DB_CONCEPTS, tr.concept, "Vizinhos na roleta ganham +2"), "auto_awesome", "Multiplicador visual:", `${(1 + dbFit(pw, w(DB_CONCEPTS, tr.concept)) / 100).toFixed(2)}x`)}
      ${card("c3", "smartphone", "TikTok challenge", badge("choreo", DB_CHOREOS, tr.choreo, "Viral tier-S", "+2"), `${dbIco("choreo", tr.choreo)} ${esc(dbName(DB_CHOREOS, tr.choreo))}`, sub("choreo", DB_CHOREOS, tr.choreo, `#${esc(dbName(DB_CHOREOS, tr.choreo).replace(/\W+/g, ""))}Challenge`), "bolt", "Engajamento Z:", `+${(dbHash(DB.gid + DB.year) % 300) + 80}K vídeos`)}
      ${card("c4", "shuffle", "Evento aleatório K-pop", "Acontecimento", esc(ev[1]), esc(ev[2]), "campaign", "Gênero saturado:", esc(dbName(DB_GENRES, tr.cold)))}
    </div></section>`;
}
// after drawing: turn the wheels, then show the year
let dbSpinT = 0;
function dbSpin() {
  const box = $("[data-db-roulette]"); if (!box || box.dataset.go) return;
  box.dataset.go = "1"; dbLocal.spinning = dbSpinKey();
  requestAnimationFrame(() => requestAnimationFrame(() => { for (const g of box.querySelectorAll(".db-wg")) g.style.transform = `rotate(${g.dataset.rot}deg)`; box.classList.add("go"); }));
  clearTimeout(dbSpinT); dbSpinT = setTimeout(dbSpinDone, 4400);
}
function dbSpinDone(fast) {
  clearTimeout(dbSpinT); const box = $("[data-db-roulette]");
  dbLocal.spun = DB && dbSpinKey();
  if (box) { box.classList.add("done"); const sk = box.querySelector("[data-db=spinskip]"); if (sk) sk.remove(); for (const g of box.querySelectorAll(".db-wg")) { g.style.transition = "none"; g.style.transform = `rotate(${g.dataset.rot}deg)`; } }
  const go = () => {
    const m = $(".st-rmodal"); if (m) { m.classList.add("out"); setTimeout(() => m.remove(), 450); }
    const cnt = $("[data-db-count]"); if (cnt) { cnt.hidden = false; dbCountStart(); }
    // the draw is over: straight to the live chart (with the show on; without it, the result takes the page)
    const ch = $("#v-debut .st-chartp");
    if (ch && dbSimSecs() > 0 && dbLocal.chartSeen !== dbSpinKey()) { dbLocal.chartSeen = dbSpinKey(); const bar = ($(".topbar") || {}).offsetHeight || 64; window.scrollTo({ top: Math.max(0, ch.getBoundingClientRect().top + scrollY - bar - 12), behavior: "smooth" }); }
  };
  clearTimeout(dbSpinGo); if (fast) go(); else dbSpinGo = setTimeout(go, 1300);
}
let dbSpinGo = 0;
// ---------- the year's chart, live: for about 20 s the songs climb and fall (▲▼) as the "weeks" go by, the noise
// getting smaller, until they stop on the year's final ranking and the 1st place gets the crown
let dbCountT = 0;
const DB_LIVE_STEPS = 14, DB_LIVE_ROW = 64;
// how long the year's show lasts: the game's "Tempo de simulação" (0 = straight to the result; older games: 30 s)
const dbSimSecs = () => { const v = DB && DB.setup ? DB.setup.sim : undefined; return v == null || v === "" ? 30 : Math.max(0, Math.min(30, Number(v) || 0)); };
const dbLiveLead = () => Math.min(1500, dbSimSecs() * 50);
const dbLiveMs = () => Math.max(100, (dbSimSecs() * 1000 - dbLiveLead()) / DB_LIVE_STEPS);
// the chart's moves are drawn once per year (dbLocal.live) and follow the clock, so drawing the page again (another
// player got ready, for example) goes on from the same moment instead of jumping to the end
// the show's page (the numbers are filled by dbLivePaint)
const DB_CAM = { center: ["CENTER", "Carisma S+", "stg", "Palco"], mvoc: ["VOCAL", "High note OK", "voc", "Estabilidade"], lvoc: ["VOCAL", "Harmonia OK", "voc", "Vocal"], mdan: ["DANCE", "Point hit!", "dan", "Stamina"], vis: ["VISUAL", "Viral pose", "vis", "Presença"], mrap: ["RAP", "Flow rápido", "rap", "Ritmo"], leader: ["LÍDER", "Liderança S", "stg", "Comando"] };
function dbOnAirHtml(R, counting) {
  const tot = ((dbLiveLead() + DB_LIVE_STEPS * dbLiveMs()) / 1000).toFixed(1);
  return `<section class="panel st-simh"><span class="st-glow st-g1"></span><span class="st-glow st-g2"></span>
    <div class="st-simh-l"><div class="st-simh-c"><span class="st-oachip${counting ? "" : " off"}"><i></i>${counting ? "On air" : "Encerrado"} • Promoção do comeback</span><span class="st-simc2">Ano ${DB.year}/${DB.years} • Ciclo ${DB.startYear + DB.year - 1}</span><span class="st-simc2 ter">${msym("cell_tower")} K-charts seed #${dbHash(DB.gid + ":" + DB.year) % 9000 + 1000}</span></div>
      <div class="st-simh-t"><h1>Simulação de charts &amp; tendências</h1><span>${dbNet.on ? `SALA_${esc(dbNet.room)}` : "PARTIDA_SOLO"} · ${R.rows.length} agências</span></div></div>
    <div class="st-simh-r"><div class="st-simring"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><circle id="st-ring" cx="24" cy="24" r="20" stroke-dasharray="125.66" stroke-dashoffset="0"/></svg><b id="st-time">${counting ? tot : "0.0"}</b></div>
      <div class="st-simh-tm"><div><span>Tempo de charts</span><em id="st-elapsed">${counting ? "0.0" : tot}s / ${tot}s</em></div><span class="st-simh-bar"><i id="st-tbar"${counting ? "" : ` style="width:100%"`}></i></span><small>Ouvintes simultâneos: <b id="st-listen">—</b></small></div></div></section>`;
}
function dbShowHtml(R, counting, spin) {
  const me = dbMe(), f = dbForm(me), fit = Math.round(dbFormFit(me)), mi = dbMeI(), row = R.rows.find((r) => r.i === mi) || R.rows[0];
  const star = DB.idols[f.center || f.vis || f.mvoc] || DB.idols[me.members[0]];
  const cam = dbSlots().map((pos) => { const x = DB.idols[f[pos[0]]], c = DB_CAM[pos[0]] || ["", "", "stg", ""]; return x ? `<div class="st-cc"><span class="st-cc-b" data-p="${pos[0]}">${c[0]}</span>${dbAv(x)}<b>${esc(x.name)}</b><small data-p="${pos[0]}">${c[1]}</small></div>` : ""; }).join("");
  return `<div class="st-showwrap" data-db-count${spin ? " hidden" : ""}>
    <div class="st-simg st-simg2">
        <section class="panel st-chartp"><div class="st-cp-h"><div><h3>${msym("ssid_chart")} Simulador de charts coreanos (tempo real)</h3><p>Oscilação de ouvintes únicos (ULs) nos 4 grandes agregadores coreanos</p></div>
            <div class="st-tabs" role="tablist">${["MelOn 24Hits", "Genie", "Bugs", "Spotify KR"].map((n, k) => `<button type="button" role="tab" class="${(dbLocal.chartTab || 0) === k ? "on" : ""}" aria-selected="${(dbLocal.chartTab || 0) === k}" data-db="charttab" data-v="${k}">${n}</button>`).join("")}</div></div>
          <div class="st-cbox"><div class="st-cb-top"><span>#1 Topo do chart (RAK / PAK threshold)</span><span class="cyan"><i class="st-live cyan sm"></i> <b id="st-status">—</b></span></div><div class="st-grid"><i></i><i></i><i></i><i></i></div>
            <span class="st-ann l" id="st-ann-me"></span><span class="st-ann r" id="st-ann-rv"></span>
            <div class="st-plot"><svg class="st-svg" viewBox="0 0 500 120" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="stgP" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbabff" stop-opacity=".45"/><stop offset="1" stop-color="#fbabff" stop-opacity="0"/></linearGradient><linearGradient id="stgC" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2fd9f4" stop-opacity=".25"/><stop offset="1" stop-color="#2fd9f4" stop-opacity="0"/></linearGradient></defs>
              <g id="st-oth"></g><path id="st-arv" fill="url(#stgC)"/><path id="st-prv" fill="none" stroke="#2fd9f4" stroke-width="2.5" stroke-dasharray="4 2" opacity=".8" vector-effect="non-scaling-stroke"/>
              <path id="st-ame" fill="url(#stgP)"/><path id="st-pme" class="st-pme" fill="none" stroke="#fbabff" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><span class="st-headdot" id="st-headdot"></span><div class="st-evms" id="st-evms"></div></div><div class="st-evban" id="st-evban" aria-live="polite"></div>
            <div class="st-xax"><span>00:00 (Debut drop)</span><span>+10s (Viral wave)</span><span>+20s (Music core boost)</span><span class="pink">+30s (Lockdown)</span></div></div>
          <div class="st-legend" id="st-legend"></div><div class="st-strip" id="st-strip"></div></section>
        <div class="st-simrow">
        <div class="st-col">
        <div class="st-stats3">
          <div class="panel st-stat pri"><span class="st-stat-ic">${msym("play_circle")}</span><div><small>Streams globais 24h</small><b id="st-streams">0</b><em class="ter">${msym("trending_up")} <span id="st-srate">+0/seg</span></em></div></div>
          <div class="panel st-stat ter"><span class="st-stat-ic">${msym("album")}</span><div><small>Vendas Hanteo 1ª semana</small><b id="st-sales">0</b><em class="ter">${msym("verified")} <span id="st-cert">Contando…</span></em></div></div>
          <div class="panel st-stat sec" id="st-race-me"><span class="st-stat-ic">${msym("military_tech")}</span><div><small>Music show trophies</small><b id="st-wtot">0</b><em class="sec" id="st-wnote">Corrida de troféus da sala</em><div class="st-mschips" id="st-mschips"></div></div></div>
        </div>
        <section class="panel st-chatp"><div class="st-race-h"><h4>${msym("forum")} Chat da live &amp; fanchants</h4><span class="st-k" id="st-mps">0 msgs/s</span></div>
          <ul class="st-chat" id="st-chat"></ul>
          <div class="st-tags"><span class="cyan">#${esc((row.song || "").replace(/\W+/g, ""))}_AllKill</span><span class="pink">#${esc(dbName(DB_GENRES, R.trends.genre).replace(/\W+/g, ""))}</span><span>#${esc(me.name.replace(/\W+/g, ""))}</span></div></section>
        </div>
        <section class="panel st-scam"><div class="st-scam-h"><h4>${msym("videocam")} Stage cam preview</h4><span>4K 60FPS</span></div>
          <div class="st-scam-ph">${star && star.photo ? `<img src="${esc(star.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : star ? dbAv(star, true) : ""}<span class="st-scam-sh"></span>
            <div class="st-scam-f"><span><i class="st-live rose sm"></i> ${esc(me.name)} broadcast booth</span><em id="st-rec">REC [00:00:00]</em></div></div>
          <div class="st-cam">${cam}</div>
          <div class="st-scam-k"><span>Índice de carisma da line-up</span><b>${fit} / 100</b></div><span class="st-scam-bar"><i style="width:${fit}%"></i></span></section>
        </div>
    </div>
    ${counting ? `<div class="panel st-ctlbar"><div class="st-ctl-l"><button class="st-cb" type="button" data-db="livepause" title="Pausar / retomar">${msym("pause")}</button><button class="st-cb st-spd" type="button" data-db="livespeed" title="Velocidade: 1x, 2x ou 4x">${msym("fast_forward")}<span>${(dbLocal.live && dbLocal.live.speed) || 1}x</span></button>
      <div class="st-ctl-s"><small>Status do ciclo</small><b id="st-cyc">Abrindo as paradas…</b></div></div>
      <button class="st-ctl-go" type="button" data-db="countskip">Pular para o resultado ${msym("skip_next")}</button></div>` : ""}</div>`;
}
// ---------- the year's show, live (Stitch "Comeback Showdown"): 30 s in which the songs' streams climb, the places
// change, the music show wins come one by one, the room's chat reacts; it stops on the year's final ranking
// ---------- live events: [id, icon, title, score effect (fn of the row), chat message]
const DB_LIVE_EV = [
  ["fancam", "videocam", "Fancam viraliza nas redes", () => 6, (n) => `A fancam de ${n} passou de 10 milhões de views 😭`],
  ["tiktok", "smartphone", "Desafio no TikTok explode", (r) => (r.c.choreo === "point" ? 8 : 5), (n) => `Todo mundo fazendo o desafio de ${n} no TikTok!!`],
  ["collab", "group_add", "Participação surpresa de um artista famoso", () => 4, (n) => `QUE FEAT É ESSE?? ${n} trouxe convidado surpresa`],
  ["party", "headphones", "Fandom faz uma streaming party", () => 3, (n) => `Streaming party do fandom de ${n} rolando agora 🎧`],
  ["rumor", "visibility", "Rumor de namoro em site de fofoca", () => -5, (n) => `Fotos de ${n}?? A agência ainda não se pronunciou…`],
  ["plagio", "gavel", "Acusação de plágio no refrão", () => -6, (n) => `Estão dizendo que o refrão de ${n} é plágio 😬`],
  ["mic", "mic_off", "Microfone falha no programa ao vivo", () => -3, (n) => `O microfone de ${n} falhou no palco ao vivo…`],
  ["server", "cloud_off", "Servidor do MelOn cai por alguns minutos", () => 0, () => `MelOn fora do ar!! As paradas congelaram 🥶`],
  ["pak", "workspace_premium", "Perfect All-Kill por uma hora", () => 5, (n) => `PAK!!! ${n} no topo de todas as paradas ao mesmo tempo 👑`],
  ["variety", "live_tv", "Participação em programa de variedades viraliza", () => 4, (n) => `O episódio de ${n} no programa de variedades está em todo lugar 😂`],
  ["concert", "stadium", "Show surpresa esgota em minutos", () => 3, (n) => `Ingressos do show surpresa de ${n} acabaram em 2 minutos`],
  ["leak", "lock_open", "O MV vazou antes da hora", () => -4, (n) => `Vazaram o MV de ${n}?? A agência mandou derrubar tudo…`],
  ["boycott", "block", "Fãs organizam boicote por causa de um contrato", () => -4, (n) => `Parte do fandom de ${n} está boicotando o comeback 😢`],
  ["billboard", "public", "Música entra na Billboard Global 200", () => 6, (n) => `${n} NA BILLBOARD!!! 🇺🇸🔥`],
  ["brand", "diamond", "Integrante vira embaixadora de marca de luxo", (r) => (dbAvg(DB.teams[r.i], "vis") >= 80 ? 5 : 3), (n) => `Campanha da grife com ${n} está em todos os outdoors ✨`],
  ["djremix", "album", "Remix com DJ famoso viraliza", (r) => (r.c.genre === "edm" ? 6 : 4), (n) => `O remix de ${n} está tocando em todas as baladas 🎧`],
  ["cover", "music_note", "Cover viraliza no exterior", () => 3, (n) => `Um cover da música de ${n} explodiu lá fora 🌎`],
  ["sick", "sick", "Integrante passa mal no palco", (r) => (dbFatAvg(DB.teams[r.i]) > 50 ? -6 : -3), (n) => `Torcendo pela integrante de ${n} que passou mal no palco 🙏`],
  ["sasaeng", "no_photography", "Sasaeng invade o dormitório", () => -3, (n) => `Isso é crime!! Sasaeng no dormitório de ${n} 😡`],
  ["lyrics", "edit_off", "Polêmica com um verso da letra", () => -4, (n) => `Um verso da música de ${n} está dando o que falar…`],
  ["manip", "manage_search", "Suspeita de manipulação de ranking", () => -6, (n) => `Estão investigando os números de ${n} nas paradas 👀`],
];
// the Perfect All-Kill: how far ahead of the 2nd place (score points) the year's #1 has to finish
const DB_PAK_GAP = 14, DB_AK_GAP = 9; // about 12% and 18% of the years
// how likely things are, in percent (for the "what can happen" panel): the year's event is one of the list; a live
// event appears at least once in a year (3 to 7 draws, each one of the list)
const dbYearEvChance = () => 100 / DB_EVENTS.length;
const dbLiveEvChance = () => { const E = DB_LIVE_EV.length; let p = 0; for (let n = 3; n <= 7; n++) p += 1 - Math.pow(1 - 1 / E, n); return (p / 5) * 100; };
function dbLiveEvents(rows) {
  // 3 to 7 per year, each at its own moment; a group can be hit more than once, never by the same thing twice
  const n = 3 + Math.floor(dbR() * 5), out = [], used = new Set(), steps = new Set();
  for (let tries = 0; out.length < n && tries < 60; tries++) {
    const e = DB_LIVE_EV[Math.floor(dbR() * DB_LIVE_EV.length)];
    if (e[0] === "server" && out.some((x) => x.id === "server")) continue;
    const r = e[0] === "server" ? null : rows[Math.floor(dbR() * rows.length)];
    if (r && (used.has(r.i + ":" + e[0]) || out.filter((x) => x.ti === r.i).length >= 2)) continue;
    let t = 2 + Math.floor(dbR() * (DB_LIVE_STEPS - 4)); for (let k = 0; k < DB_LIVE_STEPS && steps.has(t); k++) t = 2 + ((t - 1) % (DB_LIVE_STEPS - 4));
    const d = r ? e[3](r) : 0; if (r) { r.score += d; used.add(r.i + ":" + e[0]); }
    steps.add(t); out.push({ id: e[0], ti: r ? r.i : -1, d, t });
  }
  return out.sort((a, b) => a.t - b.t);
}
function dbLiveGen(R) {
  const rows = R.rows.slice().sort((a, b) => a.rank - b.rank), N = rows.length, T = DB_LIVE_STEPS;
  const pakFrom = R.pak && R.pak.kind === "pak" ? Math.max(1, T - R.pak.weeks + 1) : 0; // the last weeks of the show
  // the final streams follow the ranking; each song has its own shape (some start strong, some grow late)
  const base = Math.max(250000, (rows[0].sales || 0) * 3);
  let prev = Infinity; const fin = {};
  rows.forEach((r, k) => { let v = Math.round(base * Math.pow(.88, k) * (.97 + Math.random() * .06)); if (v >= prev) v = Math.round(prev * .97); fin[r.i] = v; prev = v; });
  const cum = [], pos = [], wins = [], shape = {};
  rows.forEach((r) => { shape[r.i] = { front: Math.random(), noise: Array.from({ length: T + 1 }, () => Math.random()) }; });
  const evs = R.live || [], mul = (i, u) => evs.reduce((m, e) => (e.ti === -1 ? (u === e.t + 1 ? m * .2 : m) : e.ti === i && u > e.t ? m * (e.d > 0 ? 1 + e.d * .09 : Math.max(.25, 1 + e.d * .1)) : m), 1);
  const C = {}; rows.forEach((r) => { let c = 0; C[r.i] = [0]; for (let u = 1; u <= T; u++) { const sh = shape[r.i]; c += ((1 - sh.front) * u + sh.front * (T - u + 1) + sh.noise[u] * T * .6) * mul(r.i, u); C[r.i].push(c); } });
  for (let t = 0; t <= T; t++) {
    const st = {}; rows.forEach((r) => (st[r.i] = Math.round(fin[r.i] * C[r.i][t] / C[r.i][T]))); cum.push(st);
    let order = t === 0 ? dbShuffle(rows.map((r) => r.i)) : t === T ? rows.map((r) => r.i) : rows.map((r) => r.i).sort((a, b) => st[b] - st[a]);
    if (pakFrom && t >= pakFrom) order = [rows[0].i, ...order.filter((i) => i !== rows[0].i)]; // the Perfect All-Kill weeks
    const p = {}; order.forEach((i, k) => (p[i] = k)); pos.push(p);
  }
  const got = {}; rows.forEach((r) => (got[r.i] = 0));
  for (let t = 0; t <= T; t++) {
    rows.forEach((r) => { const left = r.wins - got[r.i]; if (t > 0 && left > 0 && (t === T || Math.random() < left / (T - t + 1) * 1.1)) got[r.i] += t === T ? left : Math.min(left, 1 + (Math.random() < .25 ? 1 : 0)); });
    wins.push({ ...got });
  }
  const fans = DB.teams.reduce((n, t) => n + t.fandom, 0);
  return { key: dbSpinKey(), vt: 0, last: Date.now(), speed: 1, paused: false, cum, pos, wins, fin, win: rows[0].i, pakFrom, listen: Math.round(200000 + fans * .05), chat: [], shownT: -1 };
}
const dbFmtSt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2).replace(".", ",") + "M" : n >= 1e3 ? Math.round(n / 1e3) + "K" : String(n));
const DB_FANS = ["@KpopLover_SP", "@SeoulChartDaily", "@MelOnTracker", "@DaebakNews", "@TikViralTrends", "@GlobalFandomKR", "@KPopRookieWatcher", "@StanBR", "@MusicShowAlerts", "@AllKillWatch"];
function dbLiveChat(L, t) {
  const R = DB.result, P = L.pos[t], Q = t > 0 ? L.pos[t - 1] : P, tr = R.trends, me = dbMe(), mi = dbMeI(), msgs = [];
  const nm = (i) => DB.teams[i].name, song = (i) => (R.rows.find((r) => r.i === i) || {}).song;
  const ids = Object.keys(P).map(Number);
  for (const i of ids) if (P[i] < Q[i] && P[i] <= 2) { const passed = ids.find((j) => Q[j] === P[i]); if (passed != null) msgs.push(`“${song(i)}” de ${nm(i)} passou ${nm(passed)} e subiu para #${P[i] + 1}!`); }
  for (const i of ids) if (L.wins[t][i] > (t ? L.wins[t - 1][i] : 0)) msgs.push(`Mais uma vitória em programa musical para ${nm(i)}! 🏆`);
  if (t === 3) msgs.push(`${dbName(DB_GENRES, tr.genre)} está dominando as paradas este ano 🔥`);
  if (t === 6 && me.members.length) { const f = dbForm(me), v = DB.idols[f.mvoc || me.members[0]]; if (v) msgs.push(`O high note da ${v.name} no palco de ${me.name} foi absurdo!! 💀`); }
  if (t === 9) msgs.push(`A ${dbName(DB_CHOREOS, tr.choreo).toLowerCase()} virou desafio com +200k vídeos!`);
  if (L.pakFrom && t === L.pakFrom) msgs.unshift(`PERFECT ALL-KILL!!! ${nm(L.win)} é #1 no MelOn, Genie, Bugs e Spotify KR ao mesmo tempo 👑👑👑`);
  if (t === DB_LIVE_STEPS) msgs.push(P[mi] === 0 ? `ALL-KILL CONFIRMADO! ${me.name} é o #1 do ano 👑` : `${nm(L.win)} fecha o ano em #1 👑`);
  for (const e of (R.live || []).filter((x) => x.t === t)) { const d = DB_LIVE_EV.find((x) => x[0] === e.id); if (!d) continue; msgs.unshift(d[4](e.ti >= 0 ? nm(e.ti) : "")); L.evShow = { e, at: L.vt }; }
  for (const m of msgs.slice(0, 3)) L.chat.unshift({ u: DB_FANS[Math.floor(Math.random() * DB_FANS.length)], m, c: ["pink", "cyan", "vio"][Math.floor(Math.random() * 3)] });
  L.chat = L.chat.slice(0, 8);
}
function dbCountStart() {
  const key = dbSpinKey();
  const box = $("[data-db-count]"); if (!box) return dbCountDone();
  if (dbSimSecs() === 0 && dbLocal.counted !== key) return dbCountDone(); // no show: straight to the result
  let L = dbLocal.live;
  if (!L || L.key !== key) L = dbLocal.live = dbLiveGen(DB.result);
  if (dbLocal.counted === key) { dbLivePaint(L, DB_LIVE_STEPS, true); return dbCountDone(); }
  dbLocal.counting = key; L.last = Date.now(); L.shownT = -1;
  const total = dbLiveLead() + DB_LIVE_STEPS * dbLiveMs();
  const tick = () => {
    const now = Date.now(); if (!L.paused) L.vt += (now - L.last) * L.speed; L.last = now;
    const t = Math.max(0, Math.min(DB_LIVE_STEPS, Math.floor((L.vt - dbLiveLead()) / dbLiveMs()) + 1));
    if (t !== L.shownT) { for (let u = L.shownT + 1; u <= t; u++) if (u > 0) dbLiveChat(L, u); L.shownT = t; }
    dbLivePaint(L, t, false, Math.min(total, L.vt));
    if (L.vt >= total + 2600) { clearInterval(dbCountT); dbCountDone(); }
  };
  clearInterval(dbCountT); clearTimeout(dbCountT);
  tick(); dbCountT = setInterval(tick, 100);
}
// draws the show at step t (vt: the show's own clock, for the smooth parts)
const DB_LINE_C = ["#ddb8ff", "#fbbf24", "#34d399", "#fb7185", "#818cf8", "#fb923c", "#a3e635", "#f472b6", "#94a3b8", "#67e8f9", "#c4b5fd"];
function dbLivePaint(L, t, done, vt) {
  const total = dbLiveLead() + DB_LIVE_STEPS * dbLiveMs(); if (vt == null) vt = total;
  const R = DB.result, mi = dbMeI(), P = L.pos[t], N = R.rows.length, T = DB_LIVE_STEPS;
  const $id = (x) => document.getElementById(x);
  const left = Math.max(0, total - vt);
  if ($id("st-time")) $id("st-time").textContent = (left / 1000).toFixed(1);
  if ($id("st-elapsed")) $id("st-elapsed").textContent = `${((total - left) / 1000).toFixed(1)}s / ${(total / 1000).toFixed(1)}s`;
  if ($id("st-tbar")) $id("st-tbar").style.width = ((total - left) / total) * 100 + "%";
  if ($id("st-ring")) $id("st-ring").setAttribute("stroke-dashoffset", (125.66 * (1 - left / total)).toFixed(2));
  if ($id("st-rec")) { const ms = Math.min(total, vt); $id("st-rec").textContent = `REC [00:${String(Math.floor(ms / 1000)).padStart(2, "0")}:${String(Math.floor((ms % 1000) / 10)).padStart(2, "0")}]`; }
  if ($id("st-cyc")) $id("st-cyc").textContent = done || t >= T ? "Calculando premiações de final de temporada…" : t ? `Semana ${t} de ${T} nas paradas` : "Abrindo as paradas…";
  L.listen += Math.floor((Math.random() * 800 + 400) * (L.paused ? 0 : L.speed));
  if ($id("st-listen")) $id("st-listen").textContent = L.listen.toLocaleString("pt-BR");
  const tot = (u) => Object.values(L.cum[u]).reduce((a, b) => a + b, 0), rate = t > 0 ? Math.round((tot(t) - tot(t - 1)) / (dbLiveMs() / 1000) * (.9 + Math.random() * .2)) : 0;
  if ($id("st-rate")) $id("st-rate").textContent = "+" + rate.toLocaleString("pt-BR") + "/seg";
  const myP = P[mi], st = $id("st-status");
  if (!done) { if (L.myPos != null && myP < L.myPos) dbSfx("up"); L.myPos = myP; }
  const pakNow = L.pakFrom && t >= L.pakFrom, R0 = DB.result.pak;
  if (st) { st.textContent = pakNow && P[mi] === 0 ? "👑 PERFECT ALL-KILL!" : pakNow ? `👑 PAK de ${DB.teams[L.win].name} · você em #${myP + 1}` : done || t >= T ? (myP === 0 ? (R0 && R0.i === mi ? (R0.kind === "pak" ? "👑 Perfect All-Kill!" : "🏆 All-Kill nas paradas!") : "🏆 #1 do ano!") : `Finalizado em #${myP + 1}`) : myP === 0 ? "Você em #1 disputando all-kill!" : `Você em #${myP + 1}`; st.className = "st-status-b" + (myP === 0 ? " win" : "") + (done || t >= T ? " end" : ""); }
  // the line chart: my song against the leader (or the 2nd, when I lead)
  const rv = Object.keys(P).map(Number).filter((i) => i !== mi).sort((a, b) => P[a] - P[b])[0];
  const maxY = Math.max(...Object.values(L.fin)) || 1, tf = Math.max(0, Math.min(T, (vt - dbLiveLead()) / dbLiveMs() + 1));
  const pts = (i) => { const out = []; for (let u = 0; u <= Math.floor(tf); u++) out.push([u, L.cum[u][i]]); if (tf % 1 && tf < T) { const a = L.cum[Math.floor(tf)][i], b = L.cum[Math.ceil(tf)][i]; out.push([tf, a + (b - a) * (tf % 1)]); } return out.map(([u, v]) => [(u / T) * 500, 116 - (v / maxY) * 104]); };
  const path = (p) => p.map(([x, y], k) => (k ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join(" ");
  const pm = pts(mi), pr = rv != null ? pts(rv) : [];
  const set = (id, d) => { const el = $id(id); if (el) el.setAttribute("d", d); };
  set("st-pme", path(pm)); set("st-ame", pm.length ? path(pm) + ` L${pm[pm.length - 1][0].toFixed(1)} 120 L0 120 Z` : "");
  // every other competitor: a thin line of its own colour (the closest rival keeps the dashed cyan one)
  const oth = Object.keys(P).map(Number).filter((i) => i !== mi && i !== rv).sort((a, b) => a - b);
  if ($id("st-oth")) $id("st-oth").innerHTML = oth.map((i) => `<path d="${path(pts(i))}" fill="none" stroke="${DB_LINE_C[i % DB_LINE_C.length]}" stroke-width="1.6" opacity=".7" vector-effect="non-scaling-stroke"/>`).join("");
  if ($id("st-legend")) $id("st-legend").innerHTML = Object.keys(P).map(Number).sort((a, b) => P[a] - P[b]).map((i) => `<span class="${i === mi ? "me" : ""}" data-db-song="${i}" role="button" tabindex="0"><i style="background:${i === mi ? "#fbabff" : i === rv ? "#2fd9f4" : DB_LINE_C[i % DB_LINE_C.length]}"></i>${esc(DB.teams[i].name)}${i === mi ? " (você)" : ""}</span>`).join("");
  set("st-prv", path(pr)); set("st-arv", pr.length ? path(pr) + ` L${pr[pr.length - 1][0].toFixed(1)} 120 L0 120 Z` : "");
  const head = $id("st-headdot"); if (head && pm.length) { const [x, y] = pm[pm.length - 1]; head.style.left = (x / 5) + "%"; head.style.top = (y / 120) * 100 + "%"; }
  // the live events: a mark on the chart where each happened, and a banner while it is news
  const evs = R.live || [];
  if ($id("st-evms")) { const html = evs.filter((e) => done || tf >= e.t).map((e) => { const d = DB_LIVE_EV.find((x) => x[0] === e.id) || []; return `<span class="st-evm ${e.d > 0 ? "up" : e.d < 0 ? "down" : "frz"}${e.ti === mi ? " me" : ""}" style="left:${(e.t / T) * 100}%" title="${esc(d[2] || "")}${e.ti >= 0 ? " · " + esc(DB.teams[e.ti].name) : ""}">${msym(d[1] || "bolt")}</span>`; }).join(""); if ($id("st-evms").dataset.h !== html) { $id("st-evms").innerHTML = html; $id("st-evms").dataset.h = html; } }
  const ban = $id("st-evban");
  if (ban) {
    const sh = !done && L.evShow && vt - L.evShow.at < 3000 ? L.evShow.e : null, k = sh ? `${sh.id}:${sh.ti}:${sh.t}` : "";
    if (ban.dataset.k !== k) {
      ban.dataset.k = k;
      if (!sh) { ban.className = "st-evban"; ban.innerHTML = ""; }
      else { const d = DB_LIVE_EV.find((x) => x[0] === sh.id) || []; ban.className = `st-evban on ${sh.d > 0 ? "up" : sh.d < 0 ? "down" : "frz"}${sh.ti === mi ? " me" : ""}`;
        ban.innerHTML = `<span>${msym(d[1] || "bolt")}</span><div><small>Evento ao vivo${sh.ti === mi ? " · seu grupo" : ""}</small><b>${esc(d[2] || "")}</b><em>${sh.ti >= 0 ? `${esc(DB.teams[sh.ti].name)} · ${sh.d > 0 ? "+" : ""}${sh.d} na nota do comeback` : "As paradas congelaram para todos"}</em></div>`; }
    }
  }
  const cnow = (i) => { const a = L.cum[Math.floor(tf)][i], b = L.cum[Math.min(T, Math.ceil(tf))][i]; return Math.round(a + (b - a) * (tf % 1)); };
  if ($id("st-ann-me")) $id("st-ann-me").innerHTML = `<i class="dotp"></i><b>${esc(dbMe().name)} · “${esc((R.rows.find((r) => r.i === mi) || {}).song || "")}” (Você)</b><em>${cnow(mi).toLocaleString("pt-BR")} st</em>`;
  if ($id("st-ann-rv") && rv != null) $id("st-ann-rv").innerHTML = `<i class="dotc"></i><b>${esc(DB.teams[rv].name)} · “${esc((R.rows.find((r) => r.i === rv) || {}).song || "")}”</b><em>${cnow(rv).toLocaleString("pt-BR")} st</em>`;
  if (t === L.paintedT && !done) return;
  L.paintedT = t;
  // the standings strip
  const order = Object.keys(P).map(Number).sort((a, b) => P[a] - P[b]), Q = t > 0 ? L.pos[t - 1] : P;
  if ($id("st-strip")) $id("st-strip").innerHTML = order.map((i, k) => { const d = Q[i] - P[i]; return `<div class="st-sc${i === mi ? " me" : ""}${k === 0 ? " top" : ""}" data-db-song="${i}" role="button" tabindex="0" title="Ver as estatísticas da música"><span class="st-sc-n">${k + 1}</span><div><b>${esc(DB.teams[i].name)}${i === mi ? " (você)" : ""}</b><small>${L.cum[t][i].toLocaleString("pt-BR")} ULs</small></div>${d > 0 ? `<i class="up">▲${d}</i>` : d < 0 ? `<i class="down">▼${-d}</i>` : ""}</div>`; }).join("");
  // the numbers under the chart: my streams, my first-week sales, my music show trophies
  const W = L.wins[t], byW = Object.keys(W).map(Number).sort((a, b) => W[b] - W[a] || P[a] - P[b]), myRank = byW.indexOf(mi) + 1, prevW = t > 0 ? L.wins[t - 1][mi] : 0;
  const row = R.rows.find((r) => r.i === mi) || {}, frac = t / T;
  if ($id("st-streams")) $id("st-streams").textContent = (L.cum[t][mi] * 12).toLocaleString("pt-BR");
  if ($id("st-srate")) $id("st-srate").textContent = "+" + dbFmtSt(Math.round(((L.cum[t][mi] - (t ? L.cum[t - 1][mi] : 0)) * 12) / (dbLiveMs() / 1000))) + "/segundo";
  const sales = Math.round((row.sales || 0) * frac);
  if ($id("st-sales")) $id("st-sales").textContent = sales.toLocaleString("pt-BR");
  if ($id("st-cert")) $id("st-cert").textContent = sales >= 1e6 ? "Million seller" : sales >= 250000 ? "Certificação platina" : sales >= 100000 ? "Certificação ouro" : sales >= 30000 ? "Certificação prata" : "Contando as vendas…";
  if ($id("st-mschips")) { const per = [0, 0, 0, 0]; for (let k = 0; k < W[mi]; k++) per[(dbHash(row.song || "") + k) % 4]++; const h = DB_MSHOWS.map((n, k) => `<span class="${per[k] ? "" : "off"}"><i>${esc(n)}</i><strong>${per[k] ? `🏆 ${per[k]}` : "—"}</strong></span>`).join(""); if ($id("st-mschips").innerHTML !== h) $id("st-mschips").innerHTML = h; }
  if ($id("st-wtot")) $id("st-wtot").textContent = String(W[mi]);
  if ($id("st-wnote")) $id("st-wnote").textContent = `${W[mi] === 1 ? "vitória" : "vitórias"} · #${myRank} na corrida da sala`;
  if (W[mi] > prevW && !done) { const box = $id("st-race-me"); if (box) { const f = document.createElement("span"); f.className = "db-wfly"; f.textContent = "🏆"; box.appendChild(f); setTimeout(() => f.remove(), 1500); } }
  if ($id("st-mps")) $id("st-mps").textContent = `${(L.listen / 900).toFixed(0)} msgs/s`;
  if ($id("st-chat")) $id("st-chat").innerHTML = L.chat.map((c, k) => `<li class="${k === 0 && !done ? "new" : ""}"><div><b class="${c.c}">${c.u}</b><em>${k ? k + "s" : "agora"}</em></div><p>${esc(c.m)}</p></li>`).join("") || `<li><p>A sala está esperando o chart abrir…</p></li>`;
}

function dbCountDone() {
  clearTimeout(dbCountT); clearInterval(dbCountT); if (!DB) return;
  const key = dbSpinKey();
  if (dbLocal.counted !== key) { // drawn again: the final ranking, standing still
    dbLocal.counted = key; const mine = DB.result && DB.result.rows.find((r) => r.i === dbMeI());
    if (mine && mine.rank === 1) dbSfx("trophy");
    dbRender(); return;
  }
  const rest = $(".db-yr-rest"); if (rest) rest.hidden = false;
  // the awards come right after the chart, one at a time (only the first time they are shown)
  const awp = $(".db-awp.anim"); if (awp && dbLocal.awardsShown !== key) { awp.scrollIntoView({ behavior: "smooth", block: "start" }); }
  dbLocal.awardsShown = key;
}
// each member's growth this year: the trained attribute, from → to
const DB_EVO_C = { leader: "indigo", mvoc: "cyan", lvoc: "ter", mdan: "pink", mrap: "sec", vis: "gold", center: "green" };
function dbEvoHtml(t, TR) {
  const f = dbForm(t), k = TR && TR.k, gains = Object.fromEntries(((TR && TR.gains) || []).map((g) => [g.id, g])), young = Object.values(gains).some((g) => g.young);
  const cards = dbSlots().map((pos, n) => {
    const id = f[pos[0]], x = DB.idols[id]; if (!x) return "";
    const g = gains[id], c = DB_CAM[pos[0]] || ["", "", "stg", ""], st = k || c[2], to = g ? g.to : x.s[st], from = g ? g.from : to, d = to - from;
    const fv = dbFat(id), fl = dbFatLabel(fv), hurt = x.inj === DB.year;
    const note = hurt ? ["healing", "Lesionada: fadiga alta"] : g && g.young ? ["rocket_launch", "Promessa: XP acelerado"] : d >= 5 ? ["trending_up", "Salto no treino do ano"] : d > 0 ? ["fitness_center", `Treino de ${dbName(DB_STATS, st)} rendeu`] : DB.year > DB.years - dbLateN() ? ["hourglass_bottom", "Fase de veterana"] : ["check_circle", "Atributo no limite do treino"];
    return `<div class="st-evo ${DB_EVO_C[pos[0]] || "pri"}" style="--k:${n}"><div class="st-evo-ph">${x.photo ? `<img src="${esc(x.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : dbAv(x, true)}<span class="st-evo-tag">${esc(pos[1])}</span>
        <div class="st-evo-n"><b>${esc(x.name)}</b><small>${esc(c[1] || pos[3])}</small></div></div>
      <div class="st-evo-s"><span data-n="${esc(x.name)} (${esc(pos[1])})">${esc(dbName(DB_STATS, st))}</span><b>${from}${d ? ` → <em>${to}</em>` : ""}${d ? ` <i>(+${d} XP)</i>` : ""}</b></div>
      <span class="st-evo-bar"><i class="was" style="width:${from}%"></i><i class="now" style="width:${to}%"></i></span>
      <div class="st-evo-f ${fl[0]}"><span>Fadiga</span><span class="st-fatbar sm"><i style="width:${fv}%"></i></span><b>${fv}%</b></div>
      <p class="${hurt ? "hurt" : ""}">${msym(note[0])} ${esc(note[1])}</p></div>`;
  }).join("");
  return `<section class="st-rc-sec"><div class="st-rc-h"><div><i class="sec"></i><div><h2>Evolução individual das integrantes (${esc(t.name)})</h2><small>Ganhos do treino do ano${k ? ` (${dbName(DB_STATS, k)})` : ""}, posição no palco e o que mudou para cada uma</small></div></div>
      ${young && DB.year <= dbEarlyN() ? `<span class="st-rc-pill">${msym("rocket_launch")} Bônus de debut ativo: +60% XP das promessas</span>` : k ? `<span class="st-rc-pill">${msym("fitness_center")} Treino de ${dbName(DB_STATS, k)}</span>` : ""}</div>
    <div class="st-evos">${cards}</div></section>`;
}
// the comeback's analysis: a critic's grade (music, visual, stage) and what moved the score this year
const DB_NOTE_BAD = /saturado|repetiu|fora de posição|cansado|lesão|lesões|pressão|não ajudou|dividiu|atrapalhou|plágio|rumor|sabotagem/i;
function dbAnalysisHtml(R, me, t, mi) {
  const p = dbPower(t), w = (list, id) => (list.find((x) => x[0] === id) || [, , {}])[2];
  const music = Math.round(dbFit(p, w(DB_GENRES, me.c.genre))), visual = Math.round(dbFit(p, w(DB_CONCEPTS, me.c.concept))), stage = Math.round((dbFit(p, w(DB_CHOREOS, me.c.choreo)) + dbFormFit(t)) / 2);
  const pts = Math.round(me.score), rank = pts >= 95 ? "S+" : pts >= 85 ? "S" : pts >= 75 ? "A" : pts >= 65 ? "B" : pts >= 55 ? "C" : "D", pct = Math.max(0, Math.min(100, pts));
  const bar = (l, v, c) => `<div class="st-an-b ${c}"><div><span>${l}</span><b>${v} / 100</b></div><span class="st-an-t"><i style="width:${Math.max(3, Math.min(100, v))}%"></i></span></div>`;
  const ev = R.trends && DB_EVENTS.find((e) => e[0] === R.trends.event);
  const notes = [...new Set(me.notes || [])].filter((n) => n !== me.happen);
  const live = (R.live || []).filter((e) => e.ti === mi);
  return `<section class="st-rc-sec"><div class="st-rc-h"><div><i class="ter"></i><div><h2>Análise do comeback</h2><small>“${esc(me.song)}” · ${dbName(DB_GENRES, me.c.genre)}, ${dbName(DB_CONCEPTS, me.c.concept)}, ${dbName(DB_CHOREOS, me.c.choreo)}</small></div></div></div>
    <div class="st-an">
      <div class="st-an-crit"><div class="st-an-h"><div><small>Desempenho crítico</small><p><b class="r${rank.replace("+", "p")}">Rank ${rank}</b> · ${pts} pts</p></div><span class="st-an-ring" style="--p:${pct}"><b>${pct}%</b></span></div>
        ${bar("Qualidade musical", music, "pri")}${bar("Impacto visual", visual, "sec")}${bar("Sincronia de palco", stage, "mix")}
        <p class="st-an-foot">Qualidade musical: o elenco no que o gênero pede · Impacto visual: no que o conceito pede · Sincronia: coreografia e encaixe da formação.</p></div>
      <div class="st-an-mods"><small>Modificadores do ano</small>
        ${ev ? `<div class="st-an-ev">${msym("public")}<div><b>Evento da indústria: ${esc(ev[1])}</b><span>${esc(ev[2])}</span></div></div>` : ""}
        ${notes.length ? `<div class="st-an-chips">${notes.map((n) => `<span class="${DB_NOTE_BAD.test(n) ? "bad" : "good"}">${DB_NOTE_BAD.test(n) ? "▼" : "▲"} ${esc(n)}</span>`).join("")}</div>` : (live.length ? "" : `<p class="st-an-none">Nada fora do normal mexeu na nota deste ano.</p>`)}
        ${live.length ? `<div class="st-an-live">${live.map((e) => { const d = DB_LIVE_EV.find((x) => x[0] === e.id) || []; return `<span class="${e.d > 0 ? "good" : "bad"}">${msym(d[1] || "bolt")} Ao vivo: ${esc(d[2] || "")} (${e.d > 0 ? "+" : ""}${e.d})</span>`; }).join("")}</div>` : ""}
      </div></div></section>`;
}
// ---------- after the show: the year's awards and the agency's report (Stitch "Premiações anuais & relatório financeiro")
const DB_AW_SHOW = { "Daesang: Artista do ano": ["MAMA", "Artista do ano", "emoji_events", "pri"], "Daesang: Música do ano": ["Melon Music Awards", "Música do ano", "trophy", "pri"],
  "Revelação do ano": ["Golden Disc", "Revelação do ano", "award_star", "sec"], "Melhor performance": ["Seoul Music Awards", "Melhor performance", "star", "ter"], Bonsang: ["Circle Chart", "Bonsang anual", "military_tech", "gold"] };
const DB_MSHOWS = ["Inkigayo", "M Countdown", "Music Bank", "Show Champion"];
// an award's vote: the votes split among all the groups by how good their year was (the best gets more, but rarely
// most of them); the winner's share, as a percentage. Fixed for the year (no randomness), so it doesn't change on redraw.
function dbVoteShare(R, ti) {
  const rows = R.rows, top = Math.max(...rows.map((r) => r.score)), w = (r) => Math.exp((r.score - top) / 9) * (1 + Math.log10(Math.max(10, DB.teams[r.i].fandom)) / 6);
  const sum = rows.reduce((a, r) => a + w(r), 0), me = rows.find((r) => r.i === ti);
  return me ? Math.max(8, Math.min(78, (w(me) / sum) * 100)) : 0;
}
function dbRecapHtml(R, me, t, TR, mi, key) {
  const yr = DB.startYear + DB.year - 1, mine = (a) => a.ti === mi || (a.me && !dbNet.on), row = (ti) => R.rows.find((r) => r.i === ti) || {};
  const myAw = R.awards.filter(mine), dae = myAw.filter((a) => a.name.startsWith("Daesang")).length;
  const feat = R.awards.find((a) => mine(a) && a.name.startsWith("Daesang")) || R.awards.find((a) => a.name === "Daesang: Música do ano") || R.awards[0];
  const fr = row(feat.ti), fs = DB_AW_SHOW[feat.name] || ["K-Media", feat.name, "emoji_events", "pri"], rivals = R.rows.filter((r) => r.i !== feat.ti).slice(0, 2);
  const card = (a, k) => { const s = DB_AW_SHOW[a.name] || ["K-Media", a.name, "workspace_premium", "sec"], r = row(a.ti), m = mine(a);
    return `<div class="st-awc ${s[3]}${m ? " me" : ""}" style="--k:${k}"><div class="st-awc-h"><span class="st-awc-tag">${esc(s[0])} ${yr}</span>${msym(m ? "verified" : "workspace_premium")}</div>
      <div class="st-awc-m"><span class="st-awc-ic">${msym(s[2], 1)}</span><div><small>${esc(s[1])}</small><h4>${esc(a.who)}</h4></div></div>
      <p>${r.song ? `“${esc(r.song)}” · ${r.rank}º do ano · pico #${r.peak} · ${plural(r.wins || 0, "vitória", "vitórias")}` : ""}</p>
      <div class="st-awc-f"><span>${m ? "Sua agência levou" : "Vencedor"}</span><b>${m ? "🏆 " + esc(a.who) : esc(a.who)}</b></div></div>`; };
  // the music shows: this year's wins spread over the weekly shows
  const per = [0, 0, 0, 0]; for (let k = 0; k < me.wins; k++) per[(dbHash(me.song) + k) % 4]++;
  const crown = per.some((n) => n >= 3);
  // the trends, in words
  const tr = R.trends, hits = tr ? [me.c.genre === tr.genre && "acertou o gênero", me.c.concept === tr.concept && "acertou o conceito", me.c.choreo === tr.choreo && "acertou a coreografia", dbNear(DB_GENRES, tr.genre).includes(me.c.genre) && me.c.genre !== tr.cold && "gênero vizinho na roleta", dbNear(DB_CONCEPTS, tr.concept).includes(me.c.concept) && "conceito vizinho na roleta", dbNear(DB_CHOREOS, tr.choreo).includes(me.c.choreo) && "coreografia vizinha na roleta", me.c.genre === tr.cold && "caiu no gênero saturado"].filter(Boolean) : [];
  const top = R.rows.find((r) => r.rank === 1), others = (R.sabs || []).filter((x) => x.by !== mi && x.to !== mi);
  const pk = R.pak, pkTxt = pk ? (pk.kind === "pak" ? `Perfect All-Kill: “${esc((R.rows.find((r) => r.i === pk.i) || {}).song || "")}” ficou ${plural(pk.weeks, "semana", "semanas")} em #1 em todas as paradas ao mesmo tempo (fandom +6%, vendas +10%)` : `All-Kill: #1 em todas as paradas diárias (fandom +3%)`) : "";
  const ev = [pk && ["workspace_premium", pk.i === mi ? "good" : "", pk.i === mi ? `👑 ${pkTxt}` : `${esc(DB.teams[pk.i].name)} faz ${pkTxt.replace(/^Perfect All-Kill: /, "Perfect All-Kill — ").replace(/^All-Kill: /, "All-Kill — ")}`],
    top && top.i !== mi && ["trophy", "", `${esc(DB.teams[top.i].name)} fecha ${yr} em #1 com “${esc(top.song)}” (pico #${top.peak}, ${plural(top.wins || 0, "vitória", "vitórias")} em programas musicais)`],
    ...others.map((x) => ["theater_comedy", "", x.ok ? `${esc(DB.teams[x.to].name)} foi alvo de ${x.lv === "forte" ? "um escândalo plantado" : "boatos"} e perdeu força` : `Sabotagem de ${esc(DB.teams[x.by].name)} contra ${esc(DB.teams[x.to].name)} foi descoberta`]),
    me.auto && ["timer", "bad", "O tempo acabou: parte das escolhas foi sorteada."],
    me.offer && (() => { const o = DB_OFFERS.find((x) => x[0] === me.offer.id); return ["handshake", me.offer.yes ? (me.offer.good ? "good" : "bad") : "", `${o ? esc(o[1]) : "Proposta"}: ${me.offer.yes ? `aceitou · <b>${esc(me.offer.text || "")}</b>` : "recusou"}`]; })(),
    ...(R.duels || []).filter((d) => d.a === mi || d.b === mi).map((d) => { const o = DB.teams[d.a === mi ? d.b : d.a]; return ["swords", d.win === mi ? "good" : "bad", `Duelo de ex-colegas (${esc(d.groups.join(", "))}) contra ${esc(o.name)}: ${d.win === mi ? "<b>você venceu</b> e ganhou fãs" : "<b>você perdeu</b> alguns fãs"}`]; }),
    me.happen && ["campaign", "", esc(me.happen)],
    ...(R.live || []).filter((e) => e.ti === mi).map((e) => { const d = DB_LIVE_EV.find((x) => x[0] === e.id) || []; return [d[1] || "bolt", e.d > 0 ? "good" : "bad", `Ao vivo nas paradas: ${esc(d[2] || "")} (${e.d > 0 ? "+" : ""}${e.d} na nota)`]; }),
    ...(me.inj || []).map((id) => ["healing", "bad", `${esc(DB.idols[id].name)} se lesionou por excesso de fadiga e ficou parte do ano fora dos palcos`]),
    ...(R.sabs || []).filter((x) => x.by === mi).map((x) => x.ok ? ["theater_comedy", "good", `Sua sabotagem contra ${esc(DB.teams[x.to].name)} funcionou: −${x.pts} na nota deles (custou ${x.cost} moedas)`] : ["theater_comedy", "bad", `Sua sabotagem contra ${esc(DB.teams[x.to].name)} foi descoberta: −${x.pts} na sua nota e 5% do fandom foi embora`]),
    ...(R.sabs || []).filter((x) => x.to === mi && x.ok).map((x) => ["theater_comedy", "bad", `${esc(DB.teams[x.by].name)} sabotou o seu comeback: −${x.pts} na nota`]),
    ...(R.sabs || []).filter((x) => x.to === mi && !x.ok).map((x) => ["shield", "good", `${esc(DB.teams[x.by].name)} tentou sabotar vocês, mas foi pego no flagra`])].filter(Boolean);
  const notes = [...new Set(me.notes || [])].filter((n) => n !== me.happen && !(me.offer && me.offer.text === n));
  // the money
  const buys = (me.buys || []).map((b) => [DB_BUYS.find((x) => x[0] === b), dbBuyCost(b)]), spent = buys.reduce((s, b) => s + b[1], 0), inc = me.income || 0, net = inc - spent;
  const cash = me.cash != null ? me.cash : dbCash(t), prev = Math.max(0, cash - net), grow = prev ? Math.round((net / prev) * 100) : 0, tot = Math.max(1, prev + inc);
  const prevF = t.hist.length >= 2 ? t.hist[t.hist.length - 2].fandom : 1000, fg = Math.round((t.fandom / Math.max(1, prevF) - 1) * 100);
  const line = (ic, c, title, sub, val, neg) => `<div class="st-fl${neg ? " neg" : ""}"><span class="st-fl-ic ${c}">${msym(ic)}</span><div><b>${title}</b><small>${sub}</small></div><em>${val}</em></div>`;
  const nextY = DB.year >= DB.years;
  return `<div class="st-recap">
    <div class="st-rc-top"><div class="st-rc-chips"><span class="st-rc-chip"><i class="st-live"></i> Ano ${DB.year} / ${DB.years} (${yr}) · Resultado anual</span><span class="st-rc-chip sec">${msym("verified")} ${esc(t.name)}</span></div>
      <div class="st-rc-hl"><div><p class="st-rc-k"><span>K-Media official recap</span> • Cerimônias de inverno &amp; acerto do Hanteo</p>
        <h1>Premiações anuais &amp; <span>relatório financeiro</span></h1>
        <p>A apuração oficial de ${yr} foi concluída. “${esc(me.song)}” fechou o ano em <b>${me.rank}º lugar</b>. Confira os troféus das premiações e o balanço da sua agência.</p></div>
        <div class="st-rc-sum"><span>${msym("military_tech", 1)}</span><div><small>Conquistas no ano</small><b>${plural(myAw.length, "troféu", "troféus")}${dae ? ` <em>(${plural(dae, "Daesang", "Daesangs")})</em>` : ""}</b></div></div></div></div>
    ${dbAnalysisHtml(R, me, t, mi)}
    <section class="st-rc-sec db-awp${dbLocal.awardsShown === key ? "" : " anim"}"><div class="st-rc-h"><div><i class="pri"></i><div><h2>Cerimônia de premiações</h2><small>MAMA, Melon Music Awards, Golden Disc, Seoul Music Awards &amp; Circle Chart</small></div></div><span class="st-rc-pill">${msym("celebration")} Gala ${yr} concluída</span></div>
      <div class="st-bento">
        <div class="st-awf${mine(feat) ? " me" : ""}" style="--k:0"><div class="st-awf-h"><span class="st-awf-tag">${msym("stars", 1)} Vencedor oficial · ${esc(feat.name.replace("Daesang: ", "Daesang "))} ${yr}</span><span class="st-awf-sub">${mine(feat) ? "Sua agência!" : esc(fs[0])}</span></div>
          <div class="st-awf-m"><div class="st-awf-box"><span class="msym fill">${fs[2]}</span><small>${esc(fs[0])}</small></div>
            <div><span class="st-awf-k">${esc(fs[1])} · ${esc(feat.who)}</span><h3>“${esc(fr.song || "")}”</h3><p>${fr.rank}º do ano, pico #${fr.peak} nas paradas e ${plural(fr.wins || 0, "vitória", "vitórias")} em programas musicais.</p>
              ${rivals.length ? `<div class="st-awf-riv"><span>Superou rivais:</span>${rivals.map((r) => `<s>${esc(DB.teams[r.i].name)}</s>`).join("")}</div>` : ""}</div></div>
          <div class="st-awf-f"><span>${msym("equalizer")} Votação global + streaming Hanteo</span><b>${dbVoteShare(R, feat.ti).toFixed(1)}% dos votos válidos</b></div></div>
        ${R.awards.filter((a) => a !== feat).map((a, k) => card(a, k + 1)).join("")}
        <div class="st-msw" style="--k:${R.awards.length}"><div class="st-msw-l"><span>${msym("electric_bolt", 1)}</span><div><p><b>Music show grand slam</b>${crown ? `<em>Triple crown</em>` : ""}</p><h4>${me.wins ? `${me.wins}× vitórias em programas musicais` : "Nenhuma vitória em programas musicais"}</h4><small>Pico #${me.peak} nas paradas · ${me.battle} de ${R.rows.length - 1} batalhas de palco vencidas · ${fmtN(me.sales, 0)} cópias vendidas</small></div></div>
          <div class="st-msw-b">${DB_MSHOWS.map((n, k) => `<span><i class="c${k}"></i>${n}: <b>${per[k]}×</b></span>`).join("")}</div></div>
      </div>
      <div class="st-news"><div class="st-news-h"><span>${msym("feed")} <b>Repercussão &amp; manchetes da K-Media</b></span><small>Naver Entertainment trending</small></div>
        <div class="st-news-g"><article><div><span class="st-nt pri">Breaking news</span><small>Soompi Korea · agora</small></div><h5>${esc(t.name)} fecha ${yr} em ${me.rank}º lugar com “${esc(me.song)}” e chega ao pico #${me.peak}.</h5>
            <p>“O lançamento de ${dbName(DB_GENRES, me.c.genre)} com conceito ${dbName(DB_CONCEPTS, me.c.concept).toLowerCase()} vendeu ${fmtN(me.sales, 0)} cópias${me.wins ? ` e somou ${plural(me.wins, "vitória", "vitórias")} nos programas musicais` : ""}.”</p>
            <footer><span>${msym("favorite")} ${fmtN(Math.round(t.fandom * 2.7), 0)} reações</span><span>${msym("share")} ${fmtN(Math.round(t.fandom * .7), 0)} compartilhamentos</span></footer></article>
          <article><div><span class="st-nt sec">Knetz community</span><small>TheQoo / Pann · agora</small></div><h5>${tr ? `As tendências de ${yr}: ${dbName(DB_GENRES, tr.genre)}, ${dbName(DB_CONCEPTS, tr.concept)} e ${dbName(DB_CHOREOS, tr.choreo)}.` : "Os fãs comentam o comeback."}</h5>
            <p>Você escolheu ${dbName(DB_GENRES, me.c.genre)}, ${dbName(DB_CONCEPTS, me.c.concept)} e ${dbName(DB_CHOREOS, me.c.choreo)}: ${hits.join(", ") || "nenhuma tendência acertada"}.</p>
            <footer><span>${msym("forum")} ${fmtN(Math.round(t.fandom / 9), 0)} comentários</span><span>${msym("trending_up")} ${Math.max(12, Math.min(92, 88 - me.rank * 7 + (hits.length - 1) * 5))}% de aprovação</span></footer></article></div>
        ${ev.length ? `<ul class="st-evs">${ev.map(([ic, c, txt]) => `<li class="${c}">${msym(ic)}<span>${txt}</span></li>`).join("")}</ul>` : ""}
</div></section>
    <section class="st-rc-sec"><div class="st-rc-h"><div><i class="ter"></i><div><h2>Relatório financeiro da agência</h2><small>Balanço consolidado do ano ${DB.year} (${esc(t.name)})</small></div></div><span class="st-rc-pill">${msym("currency_exchange")} Moeda: moedas</span></div>
      <div class="st-fin"><div class="st-fin-l"><div class="st-fin-h"><b>Demonstrativo de receitas e despesas</b><small>Ano fiscal ${yr}</small></div>
          ${line("album", "sec", "Vendas do álbum (Hanteo / Circle Chart)", `${fmtN(me.sales, 0)} cópias de “${esc(me.song)}”`, `+${inc} moedas`)}
          ${buys.map(([b, c]) => line(b[0] === "train" ? "fitness_center" : b[0] === "mv" ? "movie" : "flight", "err", esc(b[1].replace(/^\S+\s/, "")), esc(b[3]), `-${c} moedas`, true)).join("")}
          ${buys.length ? "" : `<p class="st-fin-none">Nenhum investimento da agência neste ano.</p>`}
          <div class="st-fin-net"><span>${msym("account_balance_wallet")}</span><div><small>Transferência para o caixa</small><b>Saldo líquido do ano</b></div><strong class="${net < 0 ? "neg" : ""}">${net >= 0 ? "+" : ""}${net} moedas</strong></div></div>
        <div class="st-fin-r"><div class="st-fin-h"><small>Cofre da agência</small>${grow ? `<span class="st-rc-pill ter">${msym(grow > 0 ? "trending_up" : "trending_down")} ${grow > 0 ? "+" : ""}${grow}%</span>` : ""}</div>
          <div class="st-vault"><small>Saldo acumulado${nextY ? "" : ` (pronto para o ano ${DB.year + 1})`}:</small><p><b>${fmtN(cash, 0)}</b> <span>moedas</span></p><em>${msym("check_circle")} Para treinos, clipes e turnês</em></div>
          <div class="st-comp"><div><span>Composição do caixa</span><b>Fandom ${fmtN(t.fandom, 0)} (${fg >= 0 ? "+" : ""}${fg}%)</b></div><span class="st-compbar"><i class="pri" style="width:${(prev / tot) * 100}%"></i><i class="ter" style="width:${(inc / tot) * 100}%"></i></span>
            <div class="st-compl"><span><i class="pri"></i>Caixa anterior (${prev})</span><span><i class="ter"></i>Vendas (+${inc})</span>${spent ? `<span><i class="err"></i>Investido (-${spent})</span>` : ""}</div></div>
          ${TR && TR.k && TR.gains ? `<div class="st-trn">${msym("insights")}<div><b>Treino de ${dbName(DB_STATS, TR.k)}</b><p>${TR.gains.map((g) => `${esc(DB.idols[g.id].name)}${g.young ? " 🌱" : ""} ${g.from}→<b>${g.to}</b>`).join(" · ")}</p>${TR.gains.some((g) => g.young) ? `<small>🌱 promessa: cresce mais rápido</small>` : ""}</div></div>` : ""}
          <div class="st-fin-cls"><span>Classificação da agência:</span><b>${me.rank === 1 ? "Topo da geração" : me.rank <= 3 ? "Pódio do ano" : me.rank <= Math.ceil(R.rows.length / 2) ? "Primeira metade" : "Em reconstrução"}</b></div></div></div></section>
    ${dbEvoHtml(t, TR)}
    <section class="panel db-podium-p"><div class="panel-head"><h2>🎤 Pódio de ${yr}</h2></div>
      <div class="db-podium">${[1, 0, 2].map((k) => R.rows[k]).filter(Boolean).map((r) => { const tm = DB.teams[r.i]; return `<div class="db-pod p${r.rank}${r.i === mi ? " is-me" : ""}" data-db-song="${r.i}" role="button" tabindex="0" title="Ver as estatísticas da música"><span class="db-medal">${["🥇", "🥈", "🥉"][r.rank - 1]}</span><b>${esc(tm.name)}</b><small>“${esc(r.song)}”</small><span class="db-pod-bar"><em>${r.rank}º</em><small>pico #${r.peak} · ${r.wins} vitórias</small></span></div>`; }).join("")}</div>
      ${me.rank > 3 ? `<p class="hint db-pod-me">Seu grupo: <b>${me.rank}º</b> no ano.</p>` : ""}</section>
    <section class="st-nextp"><div class="st-nextp-l"><span>${msym(nextY ? "school" : "forward")}</span><div><p><em>Próxima fase</em> ${nextY ? "Fim da carreira" : `Ano ${DB.year + 1} de ${DB.years}`}</p><h3>${nextY ? "Hora da graduação" : `Pronto para o ciclo de ${yr + 1}?`}</h3><small>${nextY ? "O último ano acabou: veja o legado, a turnê de despedida e o card comemorativo." : "Prepare o próximo comeback: escolha o gênero, o conceito, o treino e os investimentos."}</small></div></div>
      <div class="st-nextp-b">${dbReadyBtn(nextY ? "🏁 Finalizar a carreira e ver a graduação" : `Avançar para o ano ${DB.year + 1} (${yr + 1}) →`)}</div>${dbWaitHtml(DB.ready, "Esperando")}</section></div>`;
}
function dbYearResultHtml() {
  const R = DB.result, mi = dbMeI(), me = R.rows.find((r) => r.i === mi) || R.rows[0], t = dbMe(), TR = (R.trains || {})[mi] || R.train;
  const key = dbSpinKey(), spin = R.trends && dbLocal.spun !== key, counting = dbLocal.counted !== key;
  const rankLi = (r) => { const tm = DB.teams[r.i]; return `<li class="${r.i === mi ? "is-me" : ""}${r.rank === 1 && !counting ? " first" : ""}" data-rk="${r.rank}" data-sc="${r.score}" data-ti="${r.i}" data-wins="${r.wins}">${counting ? `<span class="db-wc" title="Vitórias em programas musicais">🏆 <b>0</b></span>` : ""}<span class="db-rk">${r.rank === 1 ? "👑" : r.rank}</span><span class="db-rn"><b>${dbHuman(tm) && dbNet.on ? "👤 " : ""}${esc(tm.name)}</b><small>“${esc(r.song)}” · ${dbIco("genre", r.c.genre)} ${dbName(DB_GENRES, r.c.genre)} · ${dbName(DB_CONCEPTS, r.c.concept)} · ${dbName(DB_CHOREOS, r.c.choreo)}${r.happen ? " · " + esc(r.happen) : ""}</small></span><span class="db-rs"><span class="fd-track"><i style="width:${Math.max(4, Math.min(100, r.score))}%"></i></span><small>#${r.peak} · ${r.wins} vitórias</small></span></li>`; };
  return `${spin && R.trends ? dbRouletteHtml(R.trends) : ""}${dbOnAirHtml(R, counting)}
    ${R.trends ? dbTrendCardsHtml(R.trends) : ""}
    ${dbShowHtml(R, counting, false)}
    <div class="db-yr-rest"${spin || counting ? " hidden" : ""}>
    ${dbRecapHtml(R, me, t, TR, mi, key)}</div>`;
}
// ---------- the graduation (Stitch "Graduação")
const DB_VENUES = ["Gocheok Sky Dome", "Seoul Olympic Stadium", "KSPO Dome", "Tokyo Dome", "Inspire Arena"];
const DB_AW_MSYM = (n) => (n.startsWith("Daesang") ? ["emoji_events", true, "gold"] : n === "Bonsang" ? ["military_tech", false, "vio"] : n === "Melhor performance" ? ["star", false, "cyan"] : ["auto_awesome", false, "pink"]);
function dbGradData() {
  const me = dbMe(), l = dbLegacy(me), h = me.hist, aw = me.awards;
  const all = DB.teams.map((t) => ({ t, l: dbLegacy(t) })).sort((a, b) => b.l - a.l), place = all.findIndex((o) => dbIsMe(o.t)) + 1;
  const best = h.slice().sort((a, b) => a.rank - b.rank || b.wins - a.wins || a.peak - b.peak)[0];
  return { me, l, h, aw, all, place, best, ones: h.filter((x) => x.peak === 1).length, wins: h.reduce((s, x) => s + x.wins, 0),
    dae: aw.filter((a) => a.name.startsWith("Daesang")), bon: aw.filter((a) => a.name === "Bonsang").length, venue: DB_VENUES[dbHash(DB.gid || me.name) % DB_VENUES.length],
    y0: DB.startYear, y1: DB.startYear + DB.years - 1 };
}
function dbRankChart(G) {
  const h = G.h, n = DB.teams.length, W = 900, H = 240, x = (k) => 60 + (k * 812) / Math.max(1, h.length - 1), y = (r) => 25 + ((r - 1) * 175) / Math.max(1, n - 1);
  const pts = h.map((e, k) => [x(k), y(e.rank)]), line = pts.map((p) => p.map((v) => v.toFixed(0)).join(",")).join(" ");
  const awOf = (yy) => G.aw.filter((a) => a.y === yy);
  const lab = (e) => { const d = awOf(e.y).filter((a) => a.name.startsWith("Daesang")).length; return d >= 2 ? "1º · Quad-win" : d ? "1º · Daesang" : "1º lugar"; };
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Posição no ranking, ano a ano: ${h.map((e) => `${G.y0 + e.y - 1} ${e.rank}º`).join(", ")}">
    <defs><linearGradient id="dbRankG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbabff" stop-opacity=".35"/><stop offset=".6" stop-color="#ddb8ff" stop-opacity=".08"/><stop offset="1" stop-color="#211e2a" stop-opacity="0"/></linearGradient>
      <linearGradient id="dbRankL" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#ddb8ff"/><stop offset=".28" stop-color="#fbabff"/><stop offset=".5" stop-color="#2fd9f4"/><stop offset=".85" stop-color="#fbabff"/><stop offset="1" stop-color="#ddb8ff"/></linearGradient></defs>
    ${Array.from({ length: n }, (_, k) => `<line x1="40" x2="880" y1="${y(k + 1)}" y2="${y(k + 1)}" stroke="${k === 0 || k === 2 || k === n - 1 ? "#373340" : "#2c2834"}" ${k === 0 || k === 2 || k === n - 1 ? 'stroke-dasharray="4 4"' : ""}/>`).join("")}
    <text x="15" y="${y(1) + 4}" fill="#fbabff" class="db-rct">1º</text>${n >= 3 ? `<text x="15" y="${y(3) + 4}" fill="#ddb8ff" class="db-rct">3º</text>` : ""}<text x="15" y="${y(n) + 4}" fill="#9f8b9d" class="db-rct">${n}º</text>
    ${pts.length > 1 ? `<path d="M ${line.replace(/ /g, " L ")} L ${pts[pts.length - 1][0].toFixed(0)},${H - 30} L ${pts[0][0].toFixed(0)},${H - 30} Z" fill="url(#dbRankG)"/><polyline points="${line}" fill="none" stroke="url(#dbRankL)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ""}
    ${h.map((e, k) => { const [cx, cy] = pts[k], c = e.rank === 1 ? "#fbabff" : e.rank <= 3 ? (e.rank === 2 ? "#2fd9f4" : "#ddb8ff") : "#9f8b9d";
      return e.rank === 1 ? `<circle cx="${cx}" cy="${cy}" r="10" fill="#fbabff" opacity=".3"/><circle cx="${cx}" cy="${cy}" r="8" fill="#fbabff" stroke="#15121d" stroke-width="3"><title>${G.y0 + e.y - 1}: “${esc(e.song)}” · 1º do ano</title></circle><text x="${cx}" y="${Math.max(10, cy - 15)}" text-anchor="middle" fill="#fbabff" class="db-rcl">${lab(e)}</text>`
        : `<circle cx="${cx}" cy="${cy}" r="${k === h.length - 1 ? 6 : 5}" fill="${k === h.length - 1 ? "#fbabff" : c}" stroke="#15121d" stroke-width="2"><title>${G.y0 + e.y - 1}: “${esc(e.song)}” · ${e.rank}º do ano</title></circle>`; }).join("")}
  </svg>`;
}
function dbFinalHtml() {
  const G = dbGradData(), { me, l, h, aw } = G, f = dbForm(me), n = DB.teams.length;
  const topLabel = G.place === 1 ? "O maior legado da geração" : G.place <= 3 ? `Top 3 da geração` : `${G.place}º da geração`;
  const best = G.best, bestAw = best ? aw.filter((a) => a.y === best.y) : [];
  const xl = h.map((e, k) => (k === 0 ? `${G.y0} (Debut)` : k === h.length - 1 ? `${G.y0 + e.y - 1} (Fim)` : e.rank === 1 ? `${G.y0 + e.y - 1} ★` : k % 2 === 0 ? String(G.y0 + e.y - 1) : "")).filter(Boolean);
  return `<div class="st-grad">
    <section class="st-gh"><div class="st-gh-l">
        <p class="st-gk"><span class="st-chip st-gc1">${msym("workspace_premium", true)} Graduação · ${plural(DB.years, "ano", "anos")} de carreira (${G.y0}–${G.y1})</span><span class="st-chip st-gc2">${msym("verified")} ${esc(topLabel)}</span><span class="st-gc3">${dbNet.on ? `Sala ${esc(dbNet.room)}` : "Partida solo"} · ${n} agências</span></p>
        <h1>${esc(me.name)}: <span>${esc(dbTitle(l))}</span></h1>
        <p class="st-gp"><strong>${esc(me.members.map((id) => DB.idols[id].name).join(", "))}</strong> fizeram o último show no ${esc(G.venue)}, com ingressos esgotados, e consolidaram o <span class="pink">${G.place}º maior legado</span> entre os ${n} grupos da geração.</p></div>
      <div class="st-gh-r"><button class="btn primary st-gbtn" type="button" data-db="share">${msym("auto_awesome", true)} Gerar imagem comemorativa</button><button class="btn st-gbtn" type="button" data-db="new">${msym("restart_alt")} ${dbNet.on ? "Finalizar e sair da sala" : "Finalizar e começar nova temporada"}</button></div></section>
    <section class="st-banner"><span class="st-beam b1"></span><span class="st-beam b2"></span><span class="st-beam b3"></span><span class="st-crowd"></span>
      <div class="st-ban-t"><p class="st-k cyan"><span class="st-live cyan"></span> Grand finale world tour · final stop</p><h2>The Final ${esc(best ? best.song.split(" ")[0] : "Bloom")}: Live at ${esc(G.venue)}</h2><small>${fmtN(Math.round(40000 + me.fandom / 500), 0)} ingressos esgotados em ${30 + (dbHash(me.name) % 90)} segundos · ${G.y1}</small></div>
      <div class="st-ban-tier">${msym("military_tech")}<div><small>Classificação histórica</small><b>${G.place === 1 ? "Tier 1 · Hall of Fame" : G.place <= 3 ? "Tier 2 · Hall of Fame" : "Tier 3 · Geração"}</b></div></div></section>
    <div class="st-gcards">${dbSlots().map((pos) => { const x = DB.idols[f[pos[0]]]; if (!x) return ""; const tr = dbTier(x.ovr); return `<div class="st-gcard t-${tr[0]}" data-db-idol="${esc(x.id)}"><div class="st-gph">${dbAv(x, true)}<span class="st-gph-f"></span><span class="st-gtier">${{ lenda: "SSR", estrela: "SR+", destaque: "SR", promessa: "R" }[tr[0]]}</span>${pos[0] === "leader" ? `<span class="st-gcap">Capitã(o)</span>` : ""}</div>
      <div class="st-gcb"><div><b>${esc(x.name)}</b><em>${esc(pos[1])}</em></div><small>${DB.years} anos no grupo · ${x.ovr} geral</small><small>${esc(DB_STAT_LONG[x.main] || dbPos(x))}</small></div></div>`; }).join("")}</div>
    <div class="st-metrics">
      ${[["Legado total", "crown", true, l, `${G.place}º no hall geral`, "pink"], ["Daesangs", "emoji_events", true, G.dae.length, `${G.dae.filter((a) => a.name.includes("Artista")).length}x artista / ${G.dae.filter((a) => a.name.includes("Música")).length}x música`, "gold"], ["Bonsangs", "military_tech", true, G.bon, "Top do ano", "vio"], ["Músicas #1", "trending_up", false, G.ones, "MelOn & Circle Chart", "cyan"], ["Show wins", "mic", false, G.wins, "Programas musicais", "pink"], ["Fandom final", "groups", true, fmtN(me.fandom, 0), "Fãs no mundo", "cyan"]]
        .map(([t, ic, fill, v, sub, c]) => `<div class="st-met ${c}"><div class="st-met-h"><span>${t}</span>${msym(ic, fill)}</div><b>${v}</b><small>${sub}</small></div>`).join("")}</div>
    <section class="panel st-high"><div class="st-high-l"><span class="st-sq2">${msym("star", true)}</span><div><span class="st-k pink">Ponto alto da trajetória</span>
        <p>${best ? `Ano de ouro: <span class="pink">${G.y0 + best.y - 1}</span> com <span class="cyan">“${esc(best.song)}”</span> (${best.rank}º do ano, pico #${best.peak}, ${best.wins} vitórias${bestAw.length ? ` e ${bestAw.map((a) => a.name.replace("Daesang: ", "Daesang de ")).join(", ")}` : ""}).` : "Uma carreira inteira no palco."}</p></div></div>
      <div class="st-shelf">${aw.map((a) => { const [ic, fill, c] = DB_AW_MSYM(a.name); return `<span class="${c}" title="${G.y0 + a.y - 1} · ${esc(a.name)}">${msym(ic, fill)}</span>`; }).join("") || `<small class="hint">Nenhum troféu desta vez.</small>`}</div></section>
    <section class="panel st-rchart"><div class="st-rc-h"><div class="st-rc-t"><span class="st-sq3">${msym("insights")}</span><div><h2>Posição no ranking da geração, ano a ano</h2><p>Classificação entre os ${n} grupos da ${dbNet.on ? "sala" : "geração"} a cada comeback (${G.y0}–${G.y1})</p></div></div>
        <div class="st-leg"><span><i class="p"></i>1º lugar / Daesang</span><span><i class="s"></i>Top 3 (pódio)</span><span><i class="o"></i>4º em diante</span></div></div>
      <div class="st-rc-box">${dbRankChart(G)}<div class="st-rc-x">${xl.map((t) => `<span class="${t.includes("★") || t.includes("Fim") ? "pink" : ""}">${t}</span>`).join("")}</div></div></section>
    <div class="st-g2">
      <section class="panel st-tl"><div class="st-tl-h"><h3>${msym("album")} A carreira, ano a ano</h3><span class="st-k">${h.length} lançamentos oficiais</span></div>
        <div class="st-tll">${h.map((x) => { const a = aw.filter((w) => w.y === x.y), gold = a.some((w) => w.name.startsWith("Daesang")), dip = x.rank > Math.ceil(n / 2) || /Polêmica|hiato/.test(x.happen || "");
          return `<div class="st-tli${gold ? " gold" : ""}${dip ? " dip" : ""}"><div class="st-tli-l"><span class="st-tly">${G.y0 + x.y - 1}</span><div><b>“${esc(x.song)}”${gold ? ` ${msym("stars", true)}` : ""}</b><small>${dbName(DB_GENRES, x.c.genre)} · ${dbName(DB_CONCEPTS, x.c.concept)} · ${x.rank}º do ano · pico #${x.peak} · ${x.wins} vitórias${x.happen ? " · " + esc(x.happen) : ""}</small></div></div>
            <div class="st-tla">${a.map((w) => `<span class="${w.name.startsWith("Daesang") ? "d" : ""}">${esc(w.name.replace("Daesang: ", "Daesang: "))}</span>`).join("") || (dip ? `<span class="none">Sem prêmio</span>` : "")}</div></div>`; }).join("")}</div></section>
      <section class="panel st-lb"><div class="st-tl-h"><h3>${msym("leaderboard")} Legado da geração</h3><span class="st-k cyan">Final ${dbNet.on ? "da sala" : "da geração"}</span></div>
        <p class="st-lbp">Pontuação consolidada ao longo de ${DB.years} anos entre as ${n} agências concorrentes.</p>
        <div class="st-lbl">${G.all.map((o, k) => { const mine = dbIsMe(o.t); return `<div class="st-lbi${mine ? " me" : ""}"><div class="st-lbi-l"><span class="st-lbn r${k + 1}">${k + 1}</span><div><b>${dbHuman(o.t) && dbNet.on && !mine ? "👤 " : ""}${esc(o.t.name)}${mine ? ` <em>(sua agência)</em>` : ""}</b><small>${esc(dbTitle(o.l))} · ${o.t.awards.filter((a) => a.name.startsWith("Daesang")).length} Daesangs</small></div></div><div class="st-lbi-r"><b class="r${k + 1}">${o.l}</b><small>${mine && k < 3 ? "Pódio conquistado" : "pontos"}</small></div></div>`; }).join("")}</div></section>
    </div></div>`;
}

// the radar as a picture (fixed colors), for the image to share
function dbRadarImg(s, size) {
  const svg = dbRadar(s, size, "", 46).replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" `).replace(/class="db-rg"/g, 'fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1"')
    .replace('class="db-rshape"', 'fill="rgba(245,179,1,.35)" stroke="#f5b301" stroke-width="2.5" stroke-linejoin="round"').replace(/class="db-rdot"/g, 'fill="#f5b301"')
    .replace(/class="db-rl"/g, 'font-family="sans-serif" font-size="10" font-weight="700" fill="rgba(255,255,255,.75)"').replace(/class="db-rv"/g, 'fill="#fff"').replace(/<title>.*?<\/title>/g, "");
  return `<img class="db-shot-radar" width="${size}" height="${size}" alt="" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}">`;
}
// the idol's photo for the image: the one set by the editors, or the one the site found (it may be left out when its
// site doesn't allow it; the initials stay under it)
const DB_CORS_OK = /^https:\/\/([a-z0-9-]+\.)*(dzcdn\.net|mzstatic\.com|wikimedia\.org)\//i; // hosts that allow drawing
// sites that refuse their images on other sites: their photos show on the page, but never go into an image
const DB_NO_DRAW = /^https?:\/\/([a-z0-9-]+\.)*kprofiles\.com\//i;
const dbShotArtKey = (x) => (typeof artKey === "function" ? artKey(x.solo ? { type: "artist", name: x.name } : { type: "guest", name: x.group + " " + x.name }) : "");
function dbShotPhoto(x) {
  const k = dbShotArtKey(x), c = k && typeof art !== "undefined" ? art.get(k) : null, auto = c && c.url ? c.url : "";
  // the idol's own photo when it can be drawn; otherwise the game's automatic photo (Deezer); otherwise the initials
  let url = x.photo && !DB_NO_DRAW.test(x.photo) ? x.photo : auto;
  // photos from sites that don't allow drawing them come through this site, already in the preview, so the preview
  // shows what the image will have; when even that fails, the initials stay
  const direct = !/^https?:/i.test(url) || url.startsWith(location.origin) || DB_CORS_OK.test(url);
  const src = direct ? url : "/api/artwork?img=" + encodeURIComponent(url);
  return `<span class="db-shot-av" style="--h:${dbHash(x.name) % 360}"><b>${esc(initials(x.name))}</b>${url ? `<img src="${esc(src)}" alt=""${direct ? ` crossorigin="anonymous"` : ""} onerror="this.remove()">` : ""}</span>`;
}
// before drawing the card: ask for the automatic photos of the members whose own photo can't go into an image
async function dbShotPrefetch() {
  if (typeof art === "undefined" || typeof rememberArt !== "function") return false;
  const me = dbMe(), want = me.members.map((id) => DB.idols[id]).filter((x) => x && (!x.photo || DB_NO_DRAW.test(x.photo))).filter((x) => { const c = art.get(dbShotArtKey(x)); return !c || (!c.url && c.state !== "none"); });
  if (!want.length) return false;
  await Promise.all(want.map((x) => fetch("/api/artwork?" + new URLSearchParams(x.solo ? { type: "artist", name: x.name } : { type: "guest", name: x.group + " " + x.name })).then((r) => (r.ok ? r.json() : null)).then((v) => v && rememberArt(dbShotArtKey(x), v)).catch(() => {})));
  return true;
}
// ---------- the graduation card (Stitch "Card comemorativo"): a window with the live preview and the options; the
// image is the same card, drawn in high resolution
const DB_CARD_STYLES = [["gold", "Holographic Gold", "auto_awesome"], ["violet", "Cyber Violet", "palette"], ["obsidian", "Obsidian Dark", "star"]];
const DB_CARD_ELS = [["photos", "Fotos dos integrantes", "groups", true], ["chart", "Gráfico de trajetória resumido", "trending_up", true], ["seal", "Selo de Daesangs & Bonsangs", "emoji_events", true], ["radar", "Radar do grupo", "insights", false], ["room", "Código de verificação da sala", "verified", true]];
function dbCardOpt() { return dbLocal.card || (dbLocal.card = { fmt: "story", style: "gold", el: Object.fromEntries(DB_CARD_ELS.map((e) => [e[0], e[3]])) }); }
function dbShareOpen() {
  dbShotPrefetch().then((got) => { if (got && document.getElementById("db-cardm")) dbShareDraw(); });
  dbShareClose();
  const m = document.createElement("div"); m.className = "db-cardm-bg"; m.id = "db-cardm";
  m.innerHTML = `<div class="db-cardm db-theme" role="dialog" aria-modal="true" aria-label="Card comemorativo de graduação"></div>`;
  document.body.appendChild(m); dbShareDraw();
}
function dbShareClose() { const m = $("#db-cardm"); if (m) m.remove(); }
function dbShareDraw() {
  const box = $("#db-cardm .db-cardm"); if (!box) return;
  const o = dbCardOpt();
  box.innerHTML = `<span class="st-glow st-g1"></span><span class="st-glow st-g2"></span>
    <div class="dbc-h"><div class="dbc-ht"><span class="dbc-ico">${msym("auto_awesome")}</span><div><div class="dbc-tt"><h3>Card comemorativo de graduação · Compartilhe seu legado</h3><span class="dbc-ready">9:16 &amp; 1:1 ready</span></div><p>Exporte um photocard oficial da premiação, pronto para as redes sociais</p></div></div>
      <button class="dbc-x" type="button" data-dbc="close" aria-label="Fechar">${msym("close")}</button></div>
    <div class="dbc-grid">
      <div class="dbc-prev"><div class="dbc-stage dbc-${o.fmt}"><div class="dbc-scale">${dbCardHtml(o)}</div></div><span class="dbc-cap">${msym("touch_app")} Pré-visualização com acabamento holográfico</span></div>
      <div class="dbc-opts"><div class="dbc-sec"><label>Formato da imagem</label><div class="dbc-two">
          <button type="button" class="${o.fmt === "story" ? "on" : ""}" data-dbc="fmt" data-v="story">${msym("screen_share")} Story / Reel (9:16)</button>
          <button type="button" class="${o.fmt === "feed" ? "on" : ""}" data-dbc="fmt" data-v="feed">${msym("star")} Feed / Post (1:1)</button></div></div>
        <div class="dbc-sec"><label>Estilo visual &amp; brilho</label><div class="dbc-three">${DB_CARD_STYLES.map(([v, l, ic]) => `<button type="button" class="${o.style === v ? "on" : ""}" data-dbc="style" data-v="${v}">${msym(ic)} ${l}</button>`).join("")}</div></div>
        <div class="dbc-sec"><label>Elementos visíveis</label><div class="dbc-els">${DB_CARD_ELS.map(([v, l, ic]) => `<button type="button" role="switch" aria-checked="${!!o.el[v]}" data-dbc="el" data-v="${v}"><span>${msym(ic)} ${l}</span><i class="dbc-sw${o.el[v] ? " on" : ""}"></i></button>`).join("")}</div></div>
        <div class="dbc-act"><button class="dbc-dl" type="button" data-dbc="dl">${msym("download")} Baixar card PNG em alta resolução</button>
          <div class="dbc-three"><button type="button" data-dbc="copy">${msym("content_copy")} Copiar imagem</button><button type="button" data-dbc="share">${msym("share")} Compartilhar</button><button type="button" data-dbc="link" class="cyan">${msym("link")} Link ${dbNet.on ? "da sala" : "do jogo"}</button></div></div>
      </div></div>`;
  if (typeof hydrateArt === "function") hydrateArt();
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-dbc]");
  if (!b) { if (ev.target.id === "db-cardm") dbShareClose(); return; }
  const o = dbCardOpt(), act = b.dataset.dbc;
  if (act === "close") return dbShareClose();
  if (act === "fmt" || act === "style") { o[act] = b.dataset.v; return dbShareDraw(); }
  if (act === "el") { o.el[b.dataset.v] = !o.el[b.dataset.v]; return dbShareDraw(); }
  if (act === "link") { const u = dbNet.on ? location.origin + "/#debut/" + dbNet.room : location.origin + "/#debut"; try { await navigator.clipboard.writeText(u); toast("Link copiado."); } catch (e) { toast(u); } return; }
  b.disabled = true;
  try {
    const img = await dbShare(o);
    if (act === "dl") { downloadBlob(img.blob, img.name); toast("Card salvo."); }
    else if (act === "copy") toast((await copyImage(img.blob)) ? "Imagem copiada." : "O navegador não deixou copiar: use Baixar.");
    else if (act === "share") { if (typeof agCanShareFile === "function" && agCanShareFile(img.file)) { try { await navigator.share({ files: [img.file], text: `${dbMe().name} no Idol Draft` }); } catch (x) {} } else { downloadBlob(img.blob, img.name); toast("Seu navegador não compartilha arquivos: o card foi salvo."); } }
  } catch (e) { toast("Não foi possível gerar a imagem agora."); }
  b.disabled = false;
});
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && $("#db-cardm")) dbShareClose(); });

// the card itself (also the preview): plain HTML and pictures only, so html2canvas draws it the same
function dbCardHtml(o) {
  const G = dbGradData(), { me, l } = G, f = dbForm(me), p = dbPower(me), best = G.best;
  const chart = () => { const h = G.h, n = DB.teams.length; if (h.length < 2) return ""; const pts = h.map((e, k) => `${(10 + k * 280 / (h.length - 1)).toFixed(0)},${(8 + (e.rank - 1) * 44 / Math.max(1, n - 1)).toFixed(0)}`).join(" ");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 60" width="300" height="60"><polyline points="${pts}" fill="none" stroke="${o.style === "obsidian" ? "#2fd9f4" : "#fbabff"}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${h.map((e, k) => e.rank === 1 ? `<circle cx="${(10 + k * 280 / (h.length - 1)).toFixed(0)}" cy="8" r="4" fill="#fbbf24"/>` : "").join("")}</svg>`;
    return `<div class="dbk-chart"><span>Trajetória no ranking</span><img alt="" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}"></div>`; };
  const seal = G.aw.length ? `<div class="dbk-seal">${G.aw.slice(0, 18).map((a) => `<span>${a.name.startsWith("Daesang") ? "🏆" : a.name === "Bonsang" ? "🏅" : a.name === "Melhor performance" ? "⭐" : "✨"}</span>`).join("")}</div>` : "";
  const photos = `<div class="dbk-ph">${dbSlots().map((pos) => { const x = DB.idols[f[pos[0]]]; return x ? `<div>${dbShotPhoto(x)}<b>${esc(x.name)}</b><small>${esc(pos[1])}</small></div>` : ""; }).join("")}</div>`;
  const stats = `<div class="dbk-st"><div><b class="p">${l}</b><span>Legado</span></div><div><b class="s">${G.dae.length}</b><span>Daesangs</span></div><div><b class="c">${G.wins}</b><span>Wins</span></div></div>`;
  return `<div class="dbk dbk-${o.fmt} dbk-${o.style}"><span class="dbk-g1"></span><span class="dbk-g2"></span>
    <div class="dbk-top"><span>★ Central do Tohr · Diploma</span><em>${G.y0}–${G.y1}</em></div>
    <div class="dbk-mid">
      <div class="dbk-emb"><div class="dbk-emb-i"><span>${G.place === 1 ? "👑" : "🏅"}</span></div><em>Hall #${G.place}</em></div>
      <h4>${esc(me.name)}</h4><span class="dbk-chip">🎖 ${esc(dbTitle(l))} · ${G.place === 1 ? "#1 da geração" : G.place <= 3 ? "Top 3 geração" : `${G.place}º da geração`}</span>
      <p class="dbk-mem">${esc(me.members.map((id) => DB.idols[id].name).join(", "))} encerraram a carreira com um legado ${G.place <= 3 ? "lendário" : "inesquecível"}.</p>
      ${o.el.photos ? photos : ""}${stats}
      ${best ? `<div class="dbk-hino"><span>Hino ápice:</span><b>${G.y0 + best.y - 1} “${esc(best.song)}”</b></div>` : ""}
      ${o.el.chart ? chart() : ""}${o.el.seal ? seal : ""}${o.el.radar ? `<div class="dbk-radar">${dbRadarImg(Object.fromEntries(DB_STATS.map(([k]) => [k, Math.round(p[k])])), o.fmt === "story" ? 190 : 150)}</div>` : ""}
    </div>
    <div class="dbk-foot"><div class="dbk-qr"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="dbk-ver"><b>Verified hall of fame</b><span>${o.el.room ? `${dbNet.on ? "Sala " + esc(dbNet.room) : "Partida solo"} · ` : ""}${fmtN(me.fandom, 0)} fãs</span></div><span class="dbk-of">Oficial</span></div>
  </div>`;
}
function dbShare(o) {
  o = o || dbCardOpt();
  return agShot("db-shotk", dbCardHtml(o), `Idol Draft - ${dbMe().name}.png`, "#0f0b17");
}


// ---------- short sounds, made in the browser (no files): the hammer, a place gained in the chart, the year's #1.
// On by default; the speaker button (top bar) turns them off, for this browser
let dbAudio = null;
const dbSoundOn = () => lsGet("mujin_db_sound", "1") !== "0";
const dbSoundBtn = () => `<button class="btn sm ghost st-sndb" type="button" data-db="sound" aria-pressed="${dbSoundOn()}" title="${dbSoundOn() ? "Desligar os sons" : "Ligar os sons"}">${msym(dbSoundOn() ? "volume_up" : "volume_off")}</button>`;
function dbSfx(kind) {
  if (!dbSoundOn()) return;
  try {
    const A = dbAudio || (dbAudio = new (window.AudioContext || window.webkitAudioContext)()); if (A.state === "suspended") A.resume();
    const t0 = A.currentTime;
    const tone = (f, at, dur, type, vol, f2) => {
      const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0 + at);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + at + dur);
      g.gain.setValueAtTime(.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + .012); g.gain.exponentialRampToValueAtTime(.0001, t0 + at + dur);
      o.connect(g).connect(A.destination); o.start(t0 + at); o.stop(t0 + at + dur + .03);
    };
    if (kind === "hammer") { tone(170, 0, .22, "triangle", .3, 55); tone(1200, 0, .04, "square", .04); tone(140, .16, .18, "triangle", .18, 50); }
    else if (kind === "up") { tone(523, 0, .1, "sine", .1, 784); tone(784, .09, .14, "sine", .09, 1046); }
    else if (kind === "trophy") [523, 659, 784, 1047, 1319].forEach((f, k) => tone(f, k * .11, k === 4 ? .6 : .3, "triangle", .12));
  } catch (e) {}
}
// solo: leave the game at any moment (two clicks, the game is lost)
const dbQuitBarHtml = () => `<div class="st-quitbar"><span>${msym("smart_toy")} Partida solo contra bots · ${esc(dbMe().name)}${dbPd(dbMe()) ? ` · ${esc(dbPd(dbMe()))}` : ""}</span><span class="st-quit-a">${dbSoundBtn()}<button class="btn sm ghost${dbLocal.quitArm ? " danger" : ""}" type="button" data-db="quit">${msym("logout")} ${dbLocal.quitArm ? "Sair mesmo? A partida será perdida" : "Sair da partida"}</button></span></div>`;
function dbSoldSound() {
  const k = DB && DB.sold ? `${DB.gid}:${DB.lotN}:${DB.sold.id}` : "";
  if (dbLocal.soldSeen === undefined) { dbLocal.soldSeen = k; return; }
  if (k && k !== dbLocal.soldSeen && DB.phase === "auction" && DB.sold.ti >= 0) dbSfx("hammer");
  dbLocal.soldSeen = k;
}
function renderDebut() { const el = $("#debut-body"); if (!el) return; dbSoldSound(); const page = debutHtml(); el.innerHTML = (dbNet.on && DB && typeof dbNetBarHtml === "function" ? dbNetBarHtml() : !dbNet.on && DB && DB.phase !== "final" ? dbQuitBarHtml() : "") + page; if (DB && DB.phase === "auction") dbLotPaint(); if (DB && DB.phase === "final") dbHallAdd();
  // when the auction starts, once per game: bring it into view (on a phone, the idol card right under the site's bar,
  // so the idol, the clock and the buttons are on the same screen)
  if (DB && DB.phase === "auction" && dbLocal.auctionSeen !== (DB.gid || "solo") && $(".st-show")) {
    dbLocal.auctionSeen = DB.gid || "solo";
    const phone = matchMedia("(max-width: 640px)").matches, el = $(phone ? ".st-show" : ".st-bar");
    const bar = [...document.querySelectorAll("header, .topbar, .m-top")].filter((e) => /sticky|fixed/.test(getComputedStyle(e).position)).reduce((a, e) => Math.max(a, e.getBoundingClientRect().height), 0);
    if (el) requestAnimationFrame(() => window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - bar - 8) }));
  }
  if (DB && DB.phase === "year-result") { const box = $("[data-db-roulette]"); if (box && (dbLocal.spun === dbSpinKey() || dbLocal.spinning === dbSpinKey())) { box.dataset.go = "1"; dbSpinDone(true); } else if (box) dbSpin(); else if ($("[data-db-count]")) dbCountStart(); }
  if (typeof hydrateArt === "function") hydrateArt(); }
function dbRender() { if (!$("#v-debut") || $("#v-debut").hidden) return; renderDebut(); }
document.addEventListener("change", (ev) => {
  const sel = ev.target.closest && ev.target.closest("[data-db-slot]"); if (!sel || !DB) return;
  const me = dbMe(), f = dbForm(me), k = sel.dataset.dbSlot, id = sel.value, other = Object.keys(f).find((x) => f[x] === id);
  if (other && other !== k) f[other] = f[k]; // the two swap places
  f[k] = id; me.form = f;
  if (dbAuth()) dbDo({ a: "form", form: f }); else { dbRender(); dbDo({ a: "form", form: f }); } // shown at once, confirmed by the host
});
// the formation by dragging: a photo dropped on another position swaps the two (mouse, pen or finger)
function dbSwapPos(a, b) {
  if (!DB || a === b) return;
  const me = dbMe(), f = DB.phase === "auction" ? dbDraftForm(me) : dbForm(me); [f[a], f[b]] = [f[b], f[a]];
  for (const k of Object.keys(f)) if (!f[k]) delete f[k];
  me.form = f;
  if (dbAuth()) dbDo({ a: "form", form: f }); else { dbRender(); dbDo({ a: "form", form: f }); }
}
let dbDrag = null;
// the photos would start the browser's own image drag (which cancels ours)
document.addEventListener("dragstart", (ev) => { if (ev.target.closest && ev.target.closest("[data-db-drag]")) ev.preventDefault(); });
document.addEventListener("pointerdown", (ev) => {
  const slot = ev.target.closest && ev.target.closest("[data-db-drag]");
  if (!slot || !slot.dataset.dbIdol || ev.button > 0 || ev.target.closest("select, label, button")) return;
  // with a finger: from the photo the drag starts at once; anywhere else on the card, after holding it a moment (a
  // quick swipe still scrolls the page)
  const touch = ev.pointerType !== "mouse", grip = !!ev.target.closest(".db-grip");
  dbDrag = { from: slot.dataset.dbDrag, slot, x: ev.clientX, y: ev.clientY, ghost: null, over: null, id: ev.pointerId, active: !touch || grip, timer: 0 };
  if (touch && !grip) { const d = dbDrag; d.timer = setTimeout(() => { if (dbDrag !== d) return; d.active = true; slot.classList.add("db-hold"); if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {} }, 300); }
});
// while dragging with a finger, the page must not scroll (touch-action isn't enough on iPhones)
document.addEventListener("touchmove", (ev) => { if (dbDrag && dbDrag.active) ev.preventDefault(); }, { passive: false });
document.addEventListener("pointermove", (ev) => {
  const d = dbDrag; if (!d || ev.pointerId !== d.id) return;
  if (!d.active) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8) { clearTimeout(d.timer); dbDrag = null; } return; } // a swipe: let it scroll
  if (!d.ghost) {
    if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
    const pic = d.slot.querySelector(".db-grip"); d.ghost = (pic || d.slot).cloneNode(true); d.ghost.className = "db-ghost"; document.body.appendChild(d.ghost);
    d.slot.classList.add("dragging"); document.body.classList.add("db-dragging");
  }
  ev.preventDefault();
  d.ghost.style.left = ev.clientX + "px"; d.ghost.style.top = ev.clientY + "px";
  const under = document.elementFromPoint(ev.clientX, ev.clientY), t = under && under.closest("[data-db-drag]");
  if (d.over && d.over !== t) d.over.classList.remove("drop");
  d.over = t && t !== d.slot ? t : null; if (d.over) d.over.classList.add("drop");
}, { passive: false });
function dbDragEnd(ev, cancel) {
  const d = dbDrag; if (!d || (ev && ev.pointerId !== d.id)) return;
  clearTimeout(d.timer); d.slot.classList.remove("db-hold");
  dbDrag = null; document.body.classList.remove("db-dragging");
  if (d.ghost) d.ghost.remove(); d.slot.classList.remove("dragging"); if (d.over) d.over.classList.remove("drop");
  if (d.ghost) dbDragAt = Date.now(); // the click that ends a drag doesn't open the card
  if (!cancel && d.ghost && d.over) dbSwapPos(d.from, d.over.dataset.dbDrag);
}
let dbDragAt = 0;
// ---------- an idol's card: photo, level, the five attributes and how well they fit each position; for the player's
// own group, buttons to move them to another position
function dbIdolPop(id) {
  dbIdolPopClose();
  const x = DB && DB.idols[id]; if (!x) return;
  const me = dbMe(), mine = me.members.includes(id), hide = dbHidden(), tr = hide ? ["oculto", "Atributos escondidos"] : dbTier(x.ovr);
  const f = mine ? (DB.phase === "auction" ? dbDraftForm(me) : dbForm(me)) : {}, at = Object.keys(f).find((k) => f[k] === id);
  const canMove = mine && ["auction", "reveal", "year"].includes(DB.phase);
  const m = document.createElement("div"); m.className = "db-pop-bg"; m.id = "db-pop";
  m.innerHTML = `<div class="db-pop db-theme" role="dialog" aria-modal="true" aria-label="${esc(x.name)}">
    <button class="icon-btn db-pop-x" type="button" data-dbp="close" aria-label="Fechar">×</button>
    <div class="db-card t-${tr[0]}"><div class="db-card-l">${dbAv(x, true)}<span class="db-ovr"><b>${hide ? "?" : x.ovr}</b><small>geral</small></span></div>
      <div class="db-card-m"><span class="db-tierl">★ ${tr[1]}</span><h2>${esc(x.name)}</h2><p class="hint">${esc(x.group)}${hide ? "" : ` · ponto forte: ${dbIco("train", x.main)} ${dbPos(x)}`}${at ? ` · hoje: <b>${esc(DB_POSITIONS.find((p) => p[0] === at)[1])}</b>` : ""}</p></div>
      ${hide ? "" : dbRadar(x.s, 190, x.name)}</div>
    ${hide ? `<p class="db-secret">Os atributos aparecem quando o leilão acabar.</p>` : `<h3>Encaixe em cada posição</h3><ul class="db-fits">${dbSlots().map((pos) => { const v = Math.round(dbPosFit(id, pos)), here = pos[0] === at;
      return `<li class="${here ? "here" : ""}"><span>${esc(pos[1])}${here ? " · aqui" : ""}</span><span class="db-fit"><i style="width:${v}%"></i></span><b>${v}</b>${canMove && !here ? `<button class="btn sm ghost" type="button" data-dbp="move" data-k="${pos[0]}" data-from="${at || ""}">Mover</button>` : "<i></i>"}</li>`; }).join("")}</ul>`}
  </div>`;
  document.body.appendChild(m);
  const b = m.querySelector(".db-pop-x"); if (b) b.focus();
}

// ---------- a song of the year, in a window: during the show only what doesn't spoil the result (the choices, the
// members, the streams so far); after it, the full numbers
function dbSongPop(ti) {
  dbSongPopClose();
  const R = DB && DB.result, r = R && R.rows.find((x) => x.i === ti), t = DB && DB.teams[ti]; if (!r || !t) return;
  const L = dbLocal.live, live = dbLocal.counted !== dbSpinKey(), mi = dbMeI(), f = dbForm(t), p = dbPower(t);
  const tNow = L ? L.shownT : DB_LIVE_STEPS, st = L && L.cum[Math.max(0, tNow)] ? L.cum[Math.max(0, tNow)][ti] : 0, pos = L && L.pos[Math.max(0, tNow)] ? L.pos[Math.max(0, tNow)][ti] + 1 : r.rank;
  const evs = (R.live || []).filter((e) => e.ti === ti && (!live || (L && L.shownT >= e.t)));
  const tr = R.trends, hit = (k, list) => (tr && r.c[k] === tr[k] ? `<em class="hit">em alta</em>` : tr && dbNear(list, tr[k]).includes(r.c[k]) ? `<em class="near">vizinho</em>` : "");
  const chip = (k, list, ic) => `<span class="st-sp-ch">${ic} ${esc(dbName(list, r.c[k]))}${live ? "" : hit(k, list)}</span>`;
  const tile = (l, v, c) => `<div class="${c || ""}"><small>${l}</small><b>${v}</b></div>`;
  const m = document.createElement("div"); m.id = "db-songm"; m.className = "st-spm-bg db-theme";
  m.innerHTML = `<div class="st-spm" role="dialog" aria-modal="true" aria-labelledby="st-sp-t">
    <div class="st-spm-h"><div><small>${ti === mi ? "Seu grupo" : dbHuman(t) && dbNet.on ? "Grupo de outro jogador" : "Agência rival"} · ${DB.startYear + DB.year - 1}</small><h2 id="st-sp-t">“${esc(r.song)}”</h2><p>${esc(t.name)}${live ? ` · agora em #${pos}` : ` · ${r.rank}º do ano`}</p></div><button class="icon-btn" type="button" data-db-songx aria-label="Fechar">×</button></div>
    <div class="st-sp-chs">${chip("genre", DB_GENRES, dbIco("genre", r.c.genre))}${chip("concept", DB_CONCEPTS, dbIco("concept", r.c.concept))}${chip("choreo", DB_CHOREOS, dbIco("choreo", r.c.choreo))}</div>
    <div class="st-sp-g">${live
      ? tile("Streams até agora", (st || 0).toLocaleString("pt-BR")) + tile("Posição agora", `#${pos}`) + tile("Fandom", fmtN(t.fandom, 0)) + tile("Encaixe", `${Math.round(dbFormFit(t))}/100`)
      : tile("Posição no ano", `${r.rank}º`, r.rank === 1 ? "gold" : "") + tile("Nota do comeback", Math.round(r.score)) + tile("Pico nas paradas", `#${r.peak}`) + tile("Vitórias em programas", r.wins) + tile("Vendas", fmtN(r.sales, 0)) + tile("Batalhas de palco", `${r.battle} de ${R.rows.length - 1}`) + tile("Fandom", fmtN(t.fandom, 0)) + tile("Encaixe", `${Math.round(dbFormFit(t))}/100`)}</div>
    <div class="st-sp-body"><div class="st-sp-radar">${dbRadar(Object.fromEntries(DB_STATS.map(([k]) => [k, Math.round(p[k])])), 170, "Poder de " + t.name)}</div>
      <ul class="st-sp-m">${dbSlots().map((pos2) => { const x = DB.idols[f[pos2[0]]]; return x ? `<li>${dbAv(x)}<span><b>${esc(x.name)}</b><small>${esc(x.group)}</small></span><em data-p="${pos2[0]}">${esc(pos2[1])}</em></li>` : ""; }).join("")}</ul></div>
    ${evs.length ? `<div class="st-sp-ev">${evs.map((e) => { const d = DB_LIVE_EV.find((x) => x[0] === e.id) || []; return `<span class="${e.d > 0 ? "up" : "down"}">${msym(d[1] || "bolt")} ${esc(d[2] || "")} (${e.d > 0 ? "+" : ""}${e.d})</span>`; }).join("")}</div>` : ""}
    ${!live && (r.notes || []).length ? `<p class="st-sp-notes"><b>Na nota:</b> ${[...new Set(r.notes)].map(esc).join(" · ")}</p>` : ""}
    ${live ? `<p class="st-sp-hint">${msym("hourglass_top")} Os números do ano (pico, vitórias, vendas, nota) aparecem quando a simulação terminar.</p>` : ""}</div>`;
  document.body.appendChild(m);
  m.addEventListener("click", (ev) => { if (ev.target === m || ev.target.closest("[data-db-songx]")) dbSongPopClose(); });
  const x = m.querySelector("[data-db-songx]"); if (x) x.focus();
}
function dbSongPopClose() { const m = document.getElementById("db-songm"); if (m) m.remove(); }
document.addEventListener("click", (ev) => { const el = ev.target.closest && ev.target.closest("[data-db-song]"); if (el && DB) dbSongPop(Number(el.dataset.dbSong)); });
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && document.getElementById("db-songm")) { dbSongPopClose(); return; }
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches && ev.target.matches("[data-db-song]")) { ev.preventDefault(); dbSongPop(Number(ev.target.dataset.dbSong)); }
});
function dbIdolPopClose() { const m = $("#db-pop"); if (m) m.remove(); }
document.addEventListener("click", (ev) => {
  const pb = ev.target.closest && ev.target.closest("[data-dbp]");
  if (pb) { if (pb.dataset.dbp === "move" && pb.dataset.from) dbSwapPos(pb.dataset.from, pb.dataset.k); dbIdolPopClose(); return; }
  if (ev.target.id === "db-pop") return dbIdolPopClose();
  // on a phone, the formation by taps: tap a card, then another position, and the two swap places (tapping the chosen
  // card again shows its attributes)
  const slot = ev.target.closest && ev.target.closest("[data-db-drag]");
  if (slot && matchMedia("(max-width: 640px)").matches && Date.now() - dbDragAt >= 300 && !ev.target.closest("button, select, a")) {
    const k = slot.dataset.dbDrag, ph = DB && DB.phase + ":" + DB.year, cur = dbLocal.pickSlot && dbLocal.pickSlot.ph === ph ? dbLocal.pickSlot.k : null;
    for (const el of document.querySelectorAll(".db-pick")) el.classList.remove("db-pick");
    if (cur && cur !== k) { dbLocal.pickSlot = null; dbSwapPos(cur, k); return; }
    if (cur === k) { dbLocal.pickSlot = null; if (slot.dataset.dbIdol) dbIdolPop(slot.dataset.dbIdol); return; }
    if (!slot.dataset.dbIdol) return;
    dbLocal.pickSlot = { k, ph }; slot.classList.add("db-pick"); toast("Toque em outra posição para trocar (ou de novo para ver os atributos)."); return;
  }
  const c = ev.target.closest && ev.target.closest("[data-db-idol]");
  if (!c || Date.now() - dbDragAt < 300 || ev.target.closest("button, select, a")) return;
  dbIdolPop(c.dataset.dbIdol);
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && $("#db-pop")) { dbIdolPopClose(); return; }
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches && ev.target.matches("[data-db-idol][tabindex]")) { ev.preventDefault(); dbIdolPop(ev.target.dataset.dbIdol); }
});
document.addEventListener("pointerup", (ev) => dbDragEnd(ev, false));
document.addEventListener("pointercancel", (ev) => dbDragEnd(ev, true));
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && dbDrag) dbDragEnd(null, true); });
document.addEventListener("toggle", (ev) => { if (DB && ev.target.matches && ev.target.matches("[data-db-fd]")) dbLocal.formOpen = ev.target.open; }, true);
document.addEventListener("submit", async (ev) => {
  const f = ev.target.closest && ev.target.closest("[data-db-setup]"); if (!f) return;
  ev.preventDefault();
  if (dbNet.on) return;
  await dbStart({ name: f.name.value.trim().slice(0, 24) || "Meu grupo", pd: f.pd.value.trim().slice(0, 28), size: Number(f.size.value), rivals: Number(f.rivals.value), kind: f.kind.value, hide: f.hide.value === "1", extra: Number(f.extra.value) || 3, coins: Number(f.coins.value) || 100, years: f.years.value, sim: Number(f.sim.value) });
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest && ev.target.closest("[data-db]"); if (!b || !DB) return;
  const act = b.dataset.db, L = DB.lot;
  if (act === "bid") {
    if (!L) return;
    const v = L.bid + Number(b.dataset.v);
    if (v > dbMax(dbMe())) { toast("Você não tem moedas para esse lance."); return; }
    dbDo({ a: "bid", v: Number(b.dataset.v), n: L.n });
  }
  else if (act === "autofill") dbDo({ a: "autofill" });
  else if (act === "pass") { if (L) dbDo({ a: "pass", n: L.n }); }
  else if (act === "tacstats") { dbLocal.tacStats = !dbLocal.tacStats; dbRender(); }
  else if (act === "autoform") { const me = dbMe(); me.form = dbAutoForm(me); dbDo({ a: "form", form: me.form }); if (!dbAuth()) dbRender(); }
  else if (act === "ready" || act === "debut" || act === "next") dbDo({ a: "ready" });
  else if (act === "force") dbDo({ a: "force" });
  else if (act === "pick") { dbLocal.pick = { ...(dbLocal.pick || {}), [b.dataset.k]: b.dataset.v }; dbRender(); }
  else if (act === "trsel") { const T = dbLocal.trade || {}; dbLocal.trade = { ...T, [b.dataset.k]: T[b.dataset.k] === b.dataset.v ? null : b.dataset.v }; dbRender(); }
  else if (act === "trgo") {
    const T = dbLocal.trade || {}, before = (DB.tradeLog || []).length, me = dbMeI();
    dbDo({ a: "trade", to: Number(T.to), give: T.give, get: T.get, coins: Number(T.coins) || 0 });
    dbLocal.trade = { to: T.to };
    if (dbAuth()) { const L = DB.tradeLog || [], e = L.length > before ? L[0] : null; if (e && e.from === me) toast(e.ok ? `Troca aceita! ${dbTradeLabel(e.get)} agora é seu.` : `${DB.teams[e.to].name} recusou a troca.`); else if ((DB.tradeQ || []).some((x) => x.from === me)) toast("Proposta enviada. Esperando a resposta."); }
    else toast("Proposta enviada.");
  }
  else if (act === "trcoin") { const T = dbLocal.trade || {}, v = Number(b.dataset.v) || 0; dbLocal.trade = { ...T, coins: v ? Math.min(dbTradeCoinsMax(dbMe()), (Number(T.coins) || 0) + v) : 0 }; dbRender(); }
  else if (act === "trans") dbDo({ a: "tradeans", id: b.dataset.id, ok: b.dataset.v === "1" });
  else if (act === "sab") { const cur = (dbLocal.pick || {}).sab || {}; dbLocal.pick = { ...(dbLocal.pick || {}), sab: cur.lv === b.dataset.v ? { to: cur.to } : { ...cur, lv: b.dataset.v } }; dbRender(); }
  else if (act === "buy") { const cur = new Set((dbLocal.pick || {}).buy || []); if (cur.has(b.dataset.v)) cur.delete(b.dataset.v); else cur.add(b.dataset.v); dbLocal.pick = { ...(dbLocal.pick || {}), buy: [...cur] }; dbRender(); }
  else if (act === "auto" || act === "skip") {
    const c = dbBotChoice({ ...dbMe(), style: { trend: .5 } }, DB.lastTrends, dbMe().hist[dbMe().hist.length - 1]);
    if (act === "auto") { const c2 = { ...c }; delete c2.sab; const off = (DB.offers || {})[dbMeI()], od = off && dbOfferOdds(dbMe(), off); dbLocal.pick = { ...c2, offer: (dbLocal.pick || {}).offer || (od ? (od.ev > 0 ? "yes" : "no") : undefined), buy: (dbLocal.pick || {}).buy || [], ...((dbLocal.pick || {}).sab ? { sab: dbLocal.pick.sab } : {}) }; dbRender(); return; }
    if (dbNet.on) return;
    // the rest of the career, chosen by the game (solo only)
    while (true) { dbRunYear({ 0: dbBotChoice({ ...dbMe(), style: { trend: .5 } }, DB.lastTrends, dbMe().hist[dbMe().hist.length - 1]) }); if (DB.year >= DB.years) break; DB.year++; }
    dbFinish();
  }
  else if (act === "release") {
    const P = dbLocal.pick || {}, miss = dbPickMissing(P, !!(DB.offers || {})[dbMeI()]);
    if (!miss.length) { dbLocal.pick = {}; dbDo({ a: "pick", c: P }); return; }
    // something is still missing (often the year's offer, at the top of the page): say what and go there
    toast("Falta escolher: " + miss.map(([, l]) => l).join(", ") + ".");
    const el = miss[0][0] === "sab" ? document.querySelector("#v-debut .st-sab select") : document.querySelector(`#v-debut [data-db="pick"][data-k="${miss[0][0]}"]`), box = el && (el.closest(".db-offer, .st-blk, .st-trbox, .st-sab") || el);
    if (box) { box.scrollIntoView({ behavior: "smooth", block: "center" }); box.classList.remove("st-flash"); void box.offsetWidth; box.classList.add("st-flash"); }
  }
  else if (act === "share") dbShareOpen();
  else if (act === "spinskip") dbSpinDone(true);
  else if (act === "charttab") { dbLocal.chartTab = Number(b.dataset.v) || 0; for (const x of document.querySelectorAll("[data-db=charttab]")) { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); } }
  else if (act === "countskip") dbCountDone();
  else if (act === "livespeed" && dbLocal.live) { dbLocal.live.speed = dbLocal.live.speed >= 4 ? 1 : dbLocal.live.speed * 2; b.querySelector("span:last-child").textContent = dbLocal.live.speed + "x"; b.classList.toggle("on", dbLocal.live.speed > 1); }
  else if (act === "livepause" && dbLocal.live) { dbLocal.live.paused = !dbLocal.live.paused; b.querySelector(".msym").textContent = dbLocal.live.paused ? "play_arrow" : "pause"; b.classList.toggle("on", dbLocal.live.paused); }
  else if (act === "sound") { lsSet("mujin_db_sound", dbSoundOn() ? "0" : "1"); if (dbSoundOn()) dbSfx("up"); dbRender(); }
  else if (act === "quit") {
    if (!dbLocal.quitArm) { dbLocal.quitArm = true; dbRender(); clearTimeout(dbLocal.quitT); dbLocal.quitT = setTimeout(() => { dbLocal.quitArm = false; if (DB) dbRender(); }, 4000); return; }
    dbLocal.quitArm = false; clearTimeout(dbTimer); clearTimeout(dbLocal.quitT); clearTimeout(dbSpinT); clearTimeout(dbSpinGo); clearInterval(dbCountT); if (dbLocal.live) dbLocal.live.paused = true; dbLocal.live = null;
    DB = null; dbSave(); renderDebut(); window.scrollTo && window.scrollTo(0, 0); toast("Você saiu da partida.");
  }
  else if (act === "new") { if (dbNet.on && typeof dbNetLeave === "function") return dbNetLeave(); DB = null; dbSave(); renderDebut(); window.scrollTo && window.scrollTo(0, 0); }
});
// a game left in the middle of the auction goes on from the same lot (only where the game runs)
function dbResume() { if (typeof dbNetBoot === "function" && dbNetBoot()) return; if (!dbAuth()) return; if (DB && DB.phase === "auction") { if (DB.lot) { DB.lot.ends = Math.max(DB.lot.ends, Date.now() + DB_LOT_MS); dbTick(); } else if (DB.introUntil > Date.now() && !DB.lotN) { clearTimeout(dbTimer); dbTimer = setTimeout(dbNextLot, DB.introUntil - Date.now()); } else dbNextLot(); } }

// the game is in the menu in the UAENA mode (js/easter-iu.js), or for everyone when an editor opens it (Planilha tab:
// "Idol Draft para todos", saved on the server); an invitation link opens it anyway
const dbOpenToMe = () => document.documentElement.hasAttribute("data-iu") || document.documentElement.hasAttribute("data-gameon");
function dbGameOn(on) {
  const was = document.documentElement.hasAttribute("data-gameon");
  document.documentElement.toggleAttribute("data-gameon", on); state.gameOn = on;
  try { localStorage.setItem("mujin_gameon", on ? "1" : ""); } catch (e) {}
  const b = document.getElementById("game-toggle"), st = document.getElementById("game-state");
  if (b) { b.textContent = on ? "Desligar para todos" : "Ligar para todos"; b.classList.toggle("primary", !on); b.disabled = false; }
  if (st) st.innerHTML = on ? "<b>Ligado:</b> a aba Idol Draft aparece no menu para todos os visitantes." : "<b>Desligado:</b> a aba só aparece com o Modo UAENA ligado (ou por um link de convite de sala).";
  // a visitor who opened the page on #debut before the setting arrived
  if (on && !was && location.hash === "#debut" && $("#v-debut") && $("#v-debut").hidden) switchView("debut");
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest && ev.target.closest("#game-toggle"); if (!b) return;
  const next = !state.gameOn; b.disabled = true;
  try { const j = await api("/api/settings", { method: "PUT", body: JSON.stringify({ gameOn: next }) }); dbGameOn(!!j.gameOn); toast(j.gameOn ? "Idol Draft liberado para todos os visitantes." : "Idol Draft voltou a aparecer só no modo UAENA."); }
  catch (e) { b.disabled = false; toast(errMsg(e)); }
});
function dbUnlock() {}

// ...and "omoto" opens the hidden tab where the editors adjust each idol (js/debut-edit.js)
let dbTyped2 = "";
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || !ev.key || ev.key.length !== 1) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "") || (ev.target && ev.target.isContentEditable)) return;
  dbTyped2 = (dbTyped2 + ev.key.toLowerCase()).slice(-5);
  if (dbTyped2 === "omoto") dbOmotoUnlock();
});
document.addEventListener("input", (ev) => { if (ev.target.id === "gs-in" && normText(ev.target.value).trim() === "omoto") dbOmotoUnlock(); });
function dbOmotoUnlock() {
  if (document.documentElement.hasAttribute("data-omoto")) return;
  document.documentElement.setAttribute("data-omoto", ""); lsSet("mujin_omoto_tab", "1");
  toast("🛠️ Aba Idols do Idol Draft liberada no menu.");
}
