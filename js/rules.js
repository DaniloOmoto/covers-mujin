/* Rules shared by the page (index.html loads this file) and the automated tests (npm test).
   Plain script: no imports or exports, no DOM. Everything lives in globalThis.MujinRules. */
(function (root) {
  "use strict";
  const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const squash = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, "");

  // Adjustable: how alike two titles of the same artist must be (0 to 1) to be suggested as the same song.
  // 0.85 catches one or two typos in a normal title ("Bohemian Rhapsod") without joining different songs.
  // oneTypoMinLength: a single wrong, missing or extra letter is also suggested from this length on
  // ("Hug Mee" / "Hug Me" is 83% alike, below 0.85, but clearly the same title).
  const config = { songSimilarity: 0.85, minTitleLength: 4, oneTypoMinLength: 5 };

  // ---------------------------------------------------------------- episodes
  // Episode number as an integer: 186 from 186, "186", "EP186", "Ep. 186", "ep-186". null for specials or junk.
  function epNumber(ep) {
    if (ep == null) return null;
    const from = (v) => {
      if (typeof v === "number") return Number.isInteger(v) && v >= 0 ? v : null;
      const m = String(v == null ? "" : v).match(/^\s*(?:ep(?:is[oó]dio|isode)?[\s.\-_#]*)?(\d{1,6})\s*$/i);
      return m ? parseInt(m[1], 10) : null;
    };
    if (typeof ep !== "object") return from(ep);
    const n = from(ep.num);
    return n != null ? n : from(ep.id);
  }
  const validDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const epDate = (e) => (validDate(e.videoDate) ? e.videoDate : validDate(e.liveDate) ? e.liveDate : null);
  // Modes: "num-asc" (default), "num-desc", "date" (video date, then live date), "seq" (order they were watched).
  // Episodes without a number or a valid date always go last, in the order they were watched.
  function sortEpisodes(eps, mode) {
    const bySeq = (a, b) => (a.seq || 0) - (b.seq || 0);
    const byNum = (dir) => (a, b) => {
      const x = epNumber(a), y = epNumber(b);
      if (x != null && y != null && x !== y) return (x - y) * dir;
      if (x != null && y == null) return -1;
      if (x == null && y != null) return 1;
      return bySeq(a, b);
    };
    const list = [...(eps || [])];
    if (mode === "seq") return list.sort(bySeq);
    if (mode === "date") return list.sort((a, b) => {
      const x = epDate(a), y = epDate(b);
      if (x && y && x !== y) return x < y ? -1 : 1;
      if (x && !y) return -1;
      if (!x && y) return 1;
      return byNum(1)(a, b);
    });
    return list.sort(byNum(mode === "num-desc" ? -1 : 1));
  }

  // ---------------------------------------------------------------- song titles
  // Words that mark a different recording. "Love Dive" and "Love Dive (Remix)" are never the same song.
  const VERSION_TAGS = [
    [/\bremix(es)?\b|\bmix\b|\brmx\b/, "remix"], [/\blive\b|\bao vivo\b|\ben vivo\b/, "ao vivo"],
    [/\bacoustic\b|\bacustico\b|\bunplugged\b/, "acústico"], [/\binst(rumental)?\b|\bmr\b/, "instrumental"],
    [/\bpiano\b/, "piano"], [/\borchestra(l)?\b|\borquestra\b/, "orquestra"], [/\bdemo\b/, "demo"],
    [/\bsped up\b|\bspeed up\b/, "sped up"], [/\bslowed\b/, "slowed"], [/\breprise\b/, "reprise"],
    [/\bedit\b/, "edit"], [/\b(english|eng)\b/, "inglês"], [/\b(japanese|jp|jpn)\b/, "japonês"],
    [/\b(chinese|cn)\b/, "chinês"], [/\b(korean|kor)\b/, "coreano"], [/\b(re-?recorded|taylor'?s version)\b/, "regravação"],
    [/\bband\b/, "banda"], [/\brock\b/, "rock"], [/\bballad\b/, "balada"], [/\bcover\b/, "cover"],
  ];
  function versionTags(title) {
    const t = norm(title);
    // only the parts that usually carry the version: (...), [...], or after " - "
    const parts = [...t.matchAll(/\(([^)]*)\)|\[([^\]]*)\]/g)].map((m) => m[1] || m[2]);
    const dash = t.split(/\s[-–—]\s/); if (dash.length > 1) parts.push(dash.slice(1).join(" "));
    const tags = new Set();
    for (const p of parts) for (const [re, tag] of VERSION_TAGS) if (re.test(p)) tags.add(tag);
    if (/\bver(sion)?\b\.?/.test(parts.join(" ")) && !tags.size) tags.add("versão");
    return [...tags].sort();
  }
  const isVersionOrFeat = (txt) => VERSION_TAGS.some(([re]) => re.test(txt)) || /\bver(sion)?\b/.test(txt) || /\bfeat\b|\bft\b|\bwith\b|\bprod\b/.test(txt);
  // The title without its version part, for comparing: "Love Dive (Remix)" -> "lovedive"
  function titleBase(title) {
    let t = norm(title).replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (m, a, b) => (isVersionOrFeat(a || b || "") ? " " : m));
    const dash = t.split(/\s[-–—]\s/);
    if (dash.length > 1 && VERSION_TAGS.some(([re]) => re.test(dash.slice(1).join(" ")))) t = dash[0];
    return squash(t);
  }
  const hasHangulOrKana = (s) => /[\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(s);
  const hasLatin = (s) => /\p{Script=Latin}/u.test(s);
  // Extrai variantes bilíngues: "Through the Night (밤편지)" -> ["throughthenight밤편지", "throughthenight", "밤편지"]
  function titleVariants(title) {
    const base = titleBase(title);
    const out = new Set([base]);
    const t = norm(title);
    const parens = [...t.matchAll(/\(([^)]+)\)|\[([^\]]+)\]/g)].map((m) => m[1] || m[2]).filter((p) => !isVersionOrFeat(p));
    if (parens.length) {
      const outside = squash(t.replace(/\([^)]*\)|\[[^\]]*\]/g, " "));
      for (const p of parens) {
        const inside = squash(p);
        if (outside && inside && ((hasHangulOrKana(inside) && hasLatin(outside)) || (hasHangulOrKana(outside) && hasLatin(inside)))) {
          if (outside.length >= 2) out.add(outside);
          if (inside.length >= 2) out.add(inside);
        }
      }
    }
    return [...out].filter(Boolean);
  }
  function lev(a, b) {
    if (a === b) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  // 1 = same text after normalization, 0 = nothing alike.
  function titleSimilarity(a, b) {
    const va = titleVariants(a), vb = titleVariants(b);
    if (!va.length || !vb.length) return 0;
    let best = 0;
    for (const x of va) for (const y of vb) {
      if (!x || !y) continue;
      if (x === y) return x === va[0] && y === vb[0] ? 1 : 0.96;
      const s = 1 - lev(x, y) / Math.max(x.length, y.length);
      if (s > best) best = s;
    }
    return best;
  }
  const digits = (s) => (titleBase(s).match(/\d+/g) || []).join(",");
  function similarSongs(title, artist, songs, threshold) {
    const th = threshold == null ? config.songSimilarity : threshold;
    const a = squash(artist), base = titleBase(title), vars = titleVariants(title), tags = versionTags(title).join("|"), full = squash(title);
    if (!a || !full) return [];
    const out = [];
    for (const s of songs || []) {
      if (squash(s.artist) !== a) continue;
      const other = squash(s.title);
      if (!other) continue;
      if (other === full) { out.push({ title: s.title, kind: "same", score: 1, count: s.count || 0 }); continue; }
      if (versionTags(s.title).join("|") !== tags) continue;
      const ovars = titleVariants(s.title);
      const bilingualMatch = vars.some((v) => ovars.includes(v) && v.length >= 2);
      if (!bilingualMatch && digits(s.title) !== digits(title)) continue; // "Part 1" vs "Part 2"
      const ob = titleBase(s.title);
      if (!bilingualMatch && Math.min(ob.length, base.length) < config.minTitleLength) continue;
      const score = titleSimilarity(title, s.title);
      const oneTypo = Math.min(ob.length, base.length) >= config.oneTypoMinLength && lev(ob, base) === 1;
      if (bilingualMatch || score >= th || oneTypo) out.push({ title: s.title, kind: "similar", score, count: s.count || 0 });
    }
    return out.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "same" ? -1 : 1) || y.score - x.score || y.count - x.count);
  }
  // All pairs of registered titles of the same artist that look like typos of each other.
  // songs: [{ title, artist, count }] with one entry per distinct (normalized) title.
  function similarTitlePairs(songs, threshold) {
    const byArtist = new Map();
    for (const s of songs || []) { const k = squash(s.artist); if (!k) continue; if (!byArtist.has(k)) byArtist.set(k, []); byArtist.get(k).push(s); }
    const pairs = [];
    for (const list of byArtist.values()) for (let i = 0; i < list.length; i++) {
      const hits = similarSongs(list[i].title, list[i].artist, list.slice(i + 1), threshold);
      for (const h of hits) if (h.kind === "similar") pairs.push({ a: list[i], b: list.find((s, j) => j > i && s.title === h.title), score: h.score });
    }
    return pairs.sort((x, y) => y.score - x.score);
  }

  // ---------------------------------------------------------------- what guests have in common
  // records: [{ unit, ep, artist, song }] — one per guest per cover (artist and song are normalized keys,
  // song is unique per artist). Returns one entry per pair of guests that share something:
  //   sameSong:   songs both sang, in different episodes
  //   artistOnly: artists both sang in different episodes, but not the same song
  //   together:   songs they sang together, in the same episode (a duet is not a coincidence of taste)
  function unitPairs(records) {
    const units = new Map();
    for (const r of records || []) {
      if (!r || !r.unit || !r.artist) continue;
      let u = units.get(r.unit);
      if (!u) { u = { songs: new Map(), artists: new Map() }; units.set(r.unit, u); }
      if (r.song) {
        const sk = r.artist + "|" + r.song;
        if (!u.songs.has(sk)) u.songs.set(sk, new Set());
        u.songs.get(sk).add(r.ep);
      }
      if (!u.artists.has(r.artist)) u.artists.set(r.artist, new Set());
      u.artists.get(r.artist).add(r.ep);
    }
    const apart = (x, y) => [...x].some((e) => [...y].some((f) => e !== f));
    const shareEp = (x, y) => [...x].some((e) => y.has(e));
    const keys = [...units.keys()], out = [];
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
      const A = units.get(keys[i]), B = units.get(keys[j]);
      const sameSong = [], together = [], artistOnly = [];
      for (const [sk, eps] of A.songs) {
        const other = B.songs.get(sk); if (!other) continue;
        if (apart(eps, other)) sameSong.push(sk);
        else if (shareEp(eps, other)) together.push(sk);
      }
      const songArtists = new Set(sameSong.map((sk) => sk.split("|")[0]));
      for (const [ak, eps] of A.artists) {
        const other = B.artists.get(ak); if (!other || songArtists.has(ak)) continue;
        if (apart(eps, other)) artistOnly.push(ak);
      }
      if (!sameSong.length && !artistOnly.length && !together.length) continue;
      const union = new Set([...A.artists.keys(), ...B.artists.keys()]).size || 1;
      out.push({ a: keys[i], b: keys[j], sameSong, artistOnly, together, score: sameSong.length * 2 + artistOnly.length, affinity: (sameSong.length + artistOnly.length) / union });
    }
    return out.sort((x, y) => y.score - x.score || y.affinity - x.affinity || y.together.length - x.together.length);
  }

  // ---------------------------------------------------------------- music explorer (one guest at a time)
  // records: [{ unit, ep, artist, song }] (keys). groupOf(unit) -> group id or null.
  // Everything returned carries the episodes that prove it.
  //   guests:  other guests who sang the same songs. apart = in different episodes, together = same episode
  //   artists: original artists of this guest, with every other guest who also sang them
  //   groups:  other groups whose members share songs (apart) or artists (different episodes) with this guest
  function explore(records, me, groupOf) {
    const units = new Map();
    for (const r of records || []) {
      if (!r || !r.unit || !r.artist) continue;
      let u = units.get(r.unit);
      if (!u) { u = { songs: new Map(), artists: new Map() }; units.set(r.unit, u); }
      if (r.song) { const sk = r.artist + "|" + r.song; if (!u.songs.has(sk)) u.songs.set(sk, new Set()); u.songs.get(sk).add(r.ep); }
      if (!u.artists.has(r.artist)) u.artists.set(r.artist, []);
      u.artists.get(r.artist).push({ ep: r.ep, song: r.song || null });
    }
    const mine = units.get(me);
    if (!mine) return { guests: [], artists: [], groups: [], found: false };
    const apartOf = (a, b) => [...a].some((x) => [...b].some((y) => x !== y));
    const guests = [];
    for (const [k, u] of units) {
      if (k === me) continue;
      const songs = [];
      for (const [sk, epsMe] of mine.songs) {
        const epsThem = u.songs.get(sk); if (!epsThem) continue;
        songs.push({ song: sk, mine: [...epsMe], theirs: [...epsThem], apart: apartOf(epsMe, epsThem) });
      }
      if (songs.length) guests.push({ unit: k, songs, apart: songs.filter((s) => s.apart).length, together: songs.filter((s) => !s.apart).length });
    }
    guests.sort((x, y) => y.apart - x.apart || y.songs.length - x.songs.length || String(x.unit).localeCompare(String(y.unit)));
    const artists = [];
    for (const [ak, list] of mine.artists) {
      const others = [];
      for (const [k, u] of units) { if (k === me) continue; for (const x of u.artists.get(ak) || []) others.push({ unit: k, ep: x.ep, song: x.song }); }
      artists.push({ artist: ak, mine: list, others, guests: new Set(others.map((o) => o.unit)).size });
    }
    artists.sort((x, y) => y.guests - x.guests || y.mine.length - x.mine.length || String(x.artist).localeCompare(String(y.artist)));
    const myGroup = groupOf ? groupOf(me) : null, groups = new Map();
    for (const [k, u] of units) {
      if (k === me) continue;
      const gid = groupOf ? groupOf(k) : null;
      if (!gid || gid === myGroup) continue;
      const songs = [], arts = [];
      for (const [sk, epsMe] of mine.songs) { const t = u.songs.get(sk); if (t && apartOf(epsMe, t)) songs.push({ song: sk, mine: [...epsMe], theirs: [...t] }); }
      const viaSong = new Set(songs.map((s) => s.song.split("|")[0]));
      for (const [ak, list] of mine.artists) {
        if (viaSong.has(ak)) continue;
        const t = u.artists.get(ak); if (!t) continue;
        const a = new Set(list.map((x) => x.ep)), b = new Set(t.map((x) => x.ep));
        if (apartOf(a, b)) arts.push({ artist: ak, mine: list, theirs: t });
      }
      if (!songs.length && !arts.length) continue;
      const g = groups.get(gid) || { group: gid, members: [], songs: new Set(), artists: new Set() };
      g.members.push({ unit: k, songs, artists: arts });
      for (const s of songs) g.songs.add(s.song);
      for (const a of arts) g.artists.add(a.artist);
      groups.set(gid, g);
    }
    const gl = [...groups.values()].map((g) => ({ ...g, songs: [...g.songs], artists: [...g.artists].filter((a) => ![...g.songs].some((s) => s.startsWith(a + "|"))), score: 0 }));
    for (const g of gl) g.score = g.songs.length * 2 + g.artists.length;
    gl.sort((x, y) => y.score - x.score || y.members.length - x.members.length || String(x.group).localeCompare(String(y.group)));
    return { guests, artists, groups: gl, found: true };
  }

  // ---------------------------------------------------------------- generations
  // K-pop generations have no official limits. The ranges live here, in one place, and can be changed
  // without touching the logic. "to: null" = open-ended. A year outside every range is not classified.
  config.generations = [
    { gen: 1, from: 1992, to: 2002 },
    { gen: 2, from: 2003, to: 2011 },
    { gen: 3, from: 2012, to: 2017 },
    { gen: 4, from: 2018, to: 2022 },
    { gen: 5, from: 2023, to: null },
  ];
  const GEN_MAX = 6;
  const cleanGen = (g) => { const n = Number(g); return Number.isInteger(n) && n >= 1 && n <= GEN_MAX ? n : null; };
  const genLabel = (g) => (cleanGen(g) ? cleanGen(g) + "ª geração" : "Sem geração");
  const cleanYear = (y) => { const n = Number(y); return Number.isInteger(n) && n >= 1950 && n <= 2100 ? n : null; };
  function genFromYear(year, ranges) {
    const y = cleanYear(year); if (y == null) return null;
    for (const r of ranges || config.generations) if (y >= r.from && (r.to == null || y <= r.to)) return r.gen;
    return null;
  }
  // A group's generation and where it comes from. A manual decision always wins over the debut year.
  //   { gen, source: "manual" | "auto" | null, year, reason }
  function groupGen(g, ranges) {
    if (!g) return { gen: null, source: null, year: null, reason: "" };
    const year = cleanYear(g.debut);
    // "gen" = manual generation saved by the previous version, before the server migrates it
    const manual = cleanGen(g.genManual) || cleanGen(g.gen);
    const why = String(g.genReason || (!cleanGen(g.genManual) && cleanGen(g.gen) ? "Definida à mão antes da classificação automática" : ""));
    if (manual) return { gen: manual, source: "manual", year, reason: why, auto: genFromYear(year, ranges) };
    const auto = genFromYear(year, ranges);
    return { gen: auto, source: auto ? "auto" : null, year, reason: "", auto };
  }
  // Generations of one person: every registered group that lists them. The same person in two groups is
  // recognised only by the same Wikidata id (never by a similar name). Without an id, only the group they
  // were cast with counts. Returns [{ gen, group, source }] with one entry per group, gens may repeat.
  function personGens(groupId, member, groups, ranges) {
    const list = [];
    const wd = member && /^Q\d+$/.test(member.wd || "") ? member.wd : null;
    for (const g of groups || []) {
      const inGroup = g.id === groupId || (wd && (g.members || []).some((m) => m.wd === wd));
      if (!inGroup) continue;
      const x = groupGen(g, ranges);
      list.push({ gen: x.gen, group: g.id, source: x.source });
    }
    return list;
  }
  const uniqueGens = (list) => [...new Set((list || []).map((x) => x.gen).filter(Boolean))].sort((a, b) => a - b);


  // ---------- community map ("who is sung by the same guests", like a Twitch audience map) ----------
  // Projects records onto one side: side "artist" links two artists by the number of guests who sang both;
  // side "unit" links two guests by the number of artists both sang. Returns { nodes: Map id -> size, edges: [{ a, b, w, via: [...] }] }.
  // Guests who only ever appeared together (a trio in one episode) chose together, so they count as one:
  // they are merged by the set of episodes they were in. "members" maps that merged id to its guests.
  function coGraph(records, side) {
    const by = new Map(), size = new Map(), epsOf = new Map();
    for (const r of records) if (r.unit && r.ep != null) { if (!epsOf.has(r.unit)) epsOf.set(r.unit, new Set()); epsOf.get(r.unit).add(String(r.ep)); }
    const sigOf = new Map(), members = new Map();
    for (const r of records) {
      if (!r.unit || sigOf.has(r.unit)) continue;
      const s = epsOf.has(r.unit) ? "e:" + [...epsOf.get(r.unit)].sort().join(",") : r.unit;
      sigOf.set(r.unit, s); if (!members.has(s)) members.set(s, []); members.get(s).push(r.unit);
    }
    // a guest alone keeps their own id
    const who = new Map(); for (const [s, us] of members) for (const u of us) who.set(u, us.length === 1 ? u : s);
    for (const [s, us] of [...members]) if (us.length === 1) { members.delete(s); members.set(us[0], us); }
    for (const r of records) {
      const unit = who.get(r.unit) || r.unit;
      const node = side === "unit" ? unit : r.artist, other = side === "unit" ? r.artist : unit;
      if (!node || !other) continue;
      if (!by.has(other)) by.set(other, new Set());
      by.get(other).add(node);
    }
    for (const set of by.values()) for (const n of set) size.set(n, (size.get(n) || 0) + 1);
    const em = new Map();
    for (const [other, set] of by) {
      const list = [...set].sort();
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const k = list[i] + "\u0000" + list[j];
        let e = em.get(k); if (!e) { e = { a: list[i], b: list[j], w: 0, via: [] }; em.set(k, e); }
        e.w++; e.via.push(other);
      }
    }
    return { nodes: size, edges: [...em.values()], members, unitOf: who };
  }
  // Louvain community detection (weighted, undirected, deterministic: nodes are visited in the order given).
  // Returns Map id -> community number, numbered from the biggest community (0) down.
  function communities(ids, edges) {
    let n = ids.length;
    const pos = new Map(ids.map((id, i) => [id, i]));
    let adj = Array.from({ length: n }, () => new Map());
    for (const e of edges) {
      const i = pos.get(e.a), j = pos.get(e.b), w = Number(e.w) || 0;
      if (i == null || j == null || i === j || w <= 0) continue;
      adj[i].set(j, (adj[i].get(j) || 0) + w); adj[j].set(i, (adj[j].get(i) || 0) + w);
    }
    let assign = ids.map((_, i) => i);
    for (let level = 0; level < 12; level++) {
      const k = adj.map((m) => { let s = 0; for (const w of m.values()) s += w; return s; });
      const m2 = k.reduce((a, b) => a + b, 0); if (!m2) break;
      const comm = adj.map((_, i) => i), tot = k.slice();
      let improved = false;
      for (let pass = 0, moved = true; moved && pass < 30; pass++) {
        moved = false;
        for (let i = 0; i < n; i++) {
          const ci = comm[i], wc = new Map();
          for (const [j, w] of adj[i]) if (j !== i) wc.set(comm[j], (wc.get(comm[j]) || 0) + w);
          tot[ci] -= k[i];
          let best = ci, bestGain = (wc.get(ci) || 0) - (tot[ci] * k[i]) / m2;
          for (const [c, w] of wc) { const g = w - (tot[c] * k[i]) / m2; if (g > bestGain + 1e-12) { best = c; bestGain = g; } }
          tot[best] += k[i];
          if (best !== ci) { comm[i] = best; moved = true; improved = true; }
        }
      }
      if (!improved) break;
      const renum = new Map(); for (const c of comm) if (!renum.has(c)) renum.set(c, renum.size);
      const next = Array.from({ length: renum.size }, () => new Map());
      for (let i = 0; i < n; i++) for (const [j, w] of adj[i]) { const a = renum.get(comm[i]), b = renum.get(comm[j]); next[a].set(b, (next[a].get(b) || 0) + w); }
      assign = assign.map((x) => renum.get(comm[x]));
      adj = next; n = next.length;
    }
    // number by size (then by first member), biggest first
    const count = new Map(); assign.forEach((c) => count.set(c, (count.get(c) || 0) + 1));
    const order = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || assign.indexOf(a) - assign.indexOf(b));
    const num = new Map(order.map((c, i) => [c, i]));
    return new Map(ids.map((id, i) => [id, num.get(assign[i])]));
  }
  root.MujinRules = { config, coGraph, communities, norm, squash, epNumber, sortEpisodes, validDate, versionTags, titleBase, titleVariants, titleSimilarity, similarSongs, similarTitlePairs, unitPairs, explore, GEN_MAX, cleanGen, genLabel, cleanYear, genFromYear, groupGen, personGens, uniqueGens };
})(typeof globalThis !== "undefined" ? globalThis : this);
