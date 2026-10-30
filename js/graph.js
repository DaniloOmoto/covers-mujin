// ---- Graph, built for reading: each mode answers one question.
//   "artists": which original artists connect guests? Big circles = artists (size = guests). Only guests who
//              sang 2+ of the artists shown appear as points ("bridges"); the rest become "+N" on the artist.
//   "guests":  which guests have similar taste? Guests linked by songs (thick) or artists (thin) in common.
//   "focus":   one artist: its songs around it, and who sang each one.
const GRAPH_MODES = [["map", "Mapa de comunidades"], ["artists", "Artistas em comum"], ["guests", "Gosto parecido"], ["focus", "Um artista"]];
const GEN_COLORS = 6;
function graphOpts() {
  const o = state.graphOpt || (state.graphOpt = {});
  if (!GRAPH_MODES.some(([v]) => v === o.mode)) o.mode = "map";
  if (![8, 15, 25, 40, 0].includes(o.top)) o.top = window.innerWidth < 600 ? 8 : 15; // phones start smaller; 0 = all
  if (typeof o.solo !== "boolean") o.solo = false; // also show guests who sang only one of the artists
  if (typeof o.colorGen !== "boolean") o.colorGen = true;
  return o;
}
// "How to read" box for every graph: the question it answers, what each mark means, and what is on screen now.
const G = { // small pictures of the marks, drawn with CSS
  artist: '<i class="gk big"></i>', guest: '<i class="gk dot"></i>', song: '<i class="gk dia"></i>',
  thick: '<i class="gk line thick"></i>', thin: '<i class="gk line"></i>', accent: '<i class="gk line acc"></i>', dash: '<i class="gk line dash"></i>',
  plus: '<i class="gk txt">+N</i>', gens: '<i class="gk gens"><b class="gen3"></b><b class="gen4"></b><b class="gen5"></b></i>',
  comm: '<i class="gk gens"><b class="c1"></b><b class="c2"></b><b class="c3"></b></i>', near: '<i class="gk near"><b></b><b></b></i>', size: '<i class="gk size"><b></b><b></b></i>',
};
let guideOpen = lsGet("mujin_guide", "1") !== "0";
function graphGuideHtml(mode, now, center, extra = "") {
  const o = graphOpts();
  const guides = {
    artists: { q: "Quem liga um artista ao outro?", keys: [
      [G.artist, "Círculo grande", "um artista original. Quanto maior, mais convidados diferentes o cantaram."],
      [G.guest, "Ponto pequeno", "um convidado que cantou dois ou mais desses artistas. É ele que liga um artista ao outro."],
      [G.thin, "Linha", "o convidado cantou aquele artista. Mais grossa = cantou mais de uma música dele."],
      [G.plus, "Número no círculo", "convidados que cantaram só aquele artista (não ligam nada, então viram um número). Marque “Todos os convidados” para vê-los."],
      ...(o.colorGen ? [[G.gens, "Cor do ponto", "a geração do convidado (pela estreia do grupo). Cinza = solista ou grupo sem geração."]] : []),
    ], tip: "Dica: um artista cheio de pontos em volta, ligados também a outros artistas, é escolhido por convidados que gostam de coisas variadas." },
    guests: { q: "Quais convidados têm gosto parecido?", keys: [
      [G.guest, "Ponto", "um convidado (como ele foi ao programa, ou o grupo, se você escolher “Por grupo”). Maior = mais pares em comum."],
      [G.accent, "Linha colorida e grossa", "os dois cantaram a mesma música, em episódios diferentes."],
      [G.thin, "Linha fina", "os dois cantaram o mesmo artista, mas músicas diferentes."],
      ...(o.colorGen ? [[G.gens, "Cor", "a geração do convidado."]] : []),
    ], tip: "Duetos no mesmo episódio não contam: cantar junto não é escolher igual. A afinidade soma 2 por música igual e 1 por artista em comum." },
    focus: { q: `Quem cantou cada música${center ? " de " + center.label : " do artista"}?`, keys: [
      [G.artist, "Centro", "o artista escolhido."],
      [G.song, "Losango", "uma música dele que já foi cantada no programa."],
      [G.guest, "Ponto de fora", "quem cantou aquela música."],
      [G.dash, "Linha tracejada", "participação em feat., ligada direto ao artista."],
    ], tip: "Músicas com vários pontos em volta são as favoritas dos convidados." },
  };
  const g = guides[mode]; if (!g) return "";
  return `<details class="g-guide"${guideOpen ? " open" : ""}><summary><span class="g-q">${esc(g.q)}</span><span class="g-now">${esc(now || "")}</span><span class="g-toggle">Como ler</span></summary>
    <ul class="g-keys">${g.keys.map(([gl, k, v]) => `<li>${gl}<span><b>${k}:</b> ${esc(v)}</span></li>`).join("")}</ul>
    ${g.tip ? `<p class="g-tip">${esc(g.tip)}</p>` : ""}${extra}
    <p class="g-tip hint">Passe o mouse ou toque num ponto para acender as ligações dele. Arraste para mover; roda do mouse ou pinça para aproximar.</p></details>`;
}
document.addEventListener("toggle", (ev) => { if (ev.target.classList && ev.target.classList.contains("g-guide")) { guideOpen = ev.target.open; lsSet("mujin_guide", guideOpen ? "1" : "0"); } }, true);

function graphModel(d) {
  const o = graphOpts(), focus = state.cUnit;
  const unitById = new Map(d.units.map((u) => [u.key, u]));
  const guestNode = (k) => { const u = unitById.get(k); return { id: "u:" + k, type: "guest", key: k, label: u ? u.name : k, gens: (u && u.gens) || [] }; };
  const nodes = new Map(), links = [];
  const add = (n) => { if (!nodes.has(n.id)) nodes.set(n.id, { ...n, deg: 0 }); return nodes.get(n.id); };
  const link = (a, b, kind, w, info) => { links.push({ source: a, target: b, kind, w: w || 1, info }); nodes.get(a).deg++; nodes.get(b).deg++; };
  let caption = "";
  if (o.mode === "guests") {
    let pairs = d.pairs.filter((p) => p.score >= 2);
    if (focus) pairs = d.pairs.filter((p) => (p.a === focus || p.b === focus) && p.score >= 1);
    pairs = pairs.slice(0, o.top ? o.top * 4 : Infinity);
    for (const p of pairs) { add(guestNode(p.a)); add(guestNode(p.b)); link("u:" + p.a, "u:" + p.b, p.sameSong.length ? "pair-song" : "pair", p.score, p); }
    caption = o.top ? `Mostrando os ${pairs.length} pares de convidados com mais afinidade${focus ? " deste convidado" : ""}.` : `Mostrando todos os ${pairs.length} pares de convidados com afinidade.`;
  } else if (o.mode === "focus") {
    const list = d.artists.filter((a) => a.units.size >= 1);
    if (!o.artist || !list.some((a) => a.key === o.artist)) o.artist = (list[0] || {}).key || "";
    const a = list.find((x) => x.key === o.artist);
    if (a) {
      add({ id: "a:" + a.key, type: "artist", key: a.key, label: a.name, guests: a.units.size, center: true });
      const recs = d.records.filter((r) => r.artist === a.key);
      for (const r of recs) {
        const g = add(guestNode(r.unit));
        if (r.song) {
          const sid = "s:" + a.key + "|" + r.song, info = d.songInfo.get(a.key + "|" + r.song);
          if (!nodes.has(sid)) { add({ id: sid, type: "song", key: a.key + "|" + r.song, label: info ? info.title : r.song, artist: a.name }); link(sid, "a:" + a.key, "song-of"); }
          link(g.id, sid, "sang-song");
        } else link(g.id, "a:" + a.key, "feat");
      }
      caption = `${a.name}: ${plural(nodes.size - 1 - [...nodes.values()].filter((x) => x.type === "guest").length, "música", "músicas")} cantadas por ${plural([...nodes.values()].filter((x) => x.type === "guest").length, "convidado", "convidados")}.`;
    }
  } else {
    // artists in common
    const top = d.artists.filter((a) => a.units.size >= 2 || focus || (!o.top && o.solo)).filter((a) => !focus || a.units.has(focus)).slice(0, o.top || Infinity);
    const shown = new Set(top.map((a) => a.key));
    const per = new Map(); // guest -> shown artists they sang
    for (const r of d.records) if (shown.has(r.artist)) { if (!per.has(r.unit)) per.set(r.unit, new Map()); const m = per.get(r.unit); m.set(r.artist, (m.get(r.artist) || 0) + 1); }
    for (const a of top) add({ id: "a:" + a.key, type: "artist", key: a.key, label: a.name, guests: a.units.size, solo: [] });
    for (const [k, m] of per) {
      if (m.size >= 2 || k === focus || o.solo) { add(guestNode(k)); for (const [ak, n] of m) link("u:" + k, "a:" + ak, "sang", n); }
      else { const [ak] = [...m.keys()]; nodes.get("a:" + ak).solo.push(unitById.get(k) ? unitById.get(k).name : k); }
    }
    const bridges = [...nodes.values()].filter((n) => n.type === "guest").length;
    caption = `Mostrando ${o.top ? `os ${top.length} artistas mais cantados` : `todos os ${top.length} artistas${o.solo ? "" : " cantados por dois ou mais convidados"}`}${focus ? " por este convidado" : ""} e ${o.solo ? `todos os ${bridges} convidados que cantaram algum deles` : `os ${bridges} convidados que cantaram dois ou mais deles`}.`;
  }
  const list = [...nodes.values()].filter((n) => n.deg > 0 || n.type === "artist");
  return { nodes: list, links, caption, opt: o };
}

async function renderGraph(d) {
  const box = $("#cx-graph"); if (!box) return;
  const o = graphOpts();
  if (o.mode === "map") return renderMap(d, box);
  const artistOpts = d.artists.slice(0, 400);
  const gens = [...new Set(d.units.flatMap((u) => u.gens || []))].sort();
  box.innerHTML = `<section class="panel graph-panel">
    <div class="graph-tools">
      <div class="seg" role="group" aria-label="O que o grafo mostra">${GRAPH_MODES.map(([v, l]) => `<button type="button" data-gmode="${v}" aria-pressed="${o.mode === v}">${l}</button>`).join("")}</div>
      ${o.mode === "focus" ? `<label class="tt-sort">Artista <select id="g-artist">${artistOpts.map((a) => `<option value="${esc(a.key)}"${a.key === o.artist ? " selected" : ""}>${esc(a.name)} (${a.units.size})</option>`).join("")}</select></label>`
        : `<label class="tt-sort">Mostrar <select id="g-top">${[8, 15, 25, 40, 0].map((n) => `<option value="${n}"${o.top === n ? " selected" : ""}>${n === 0 ? (o.mode === "guests" ? "Todos os pares" : "Todos os artistas") : o.mode === "guests" ? n * 4 + " pares" : n + " artistas"}</option>`).join("")}</select></label>
        ${o.mode === "artists" ? `<label class="check" title="Mostra também quem cantou só um dos artistas (em vez de +N)"><input type="checkbox" id="g-solo"${o.solo ? " checked" : ""}>Todos os convidados</label>` : ""}`}
      ${gens.length ? `<label class="check"><input type="checkbox" id="g-colorgen"${o.colorGen ? " checked" : ""}>Cor por geração</label>` : ""}
      <span class="spacer"></span>
      <div class="g-find"><input type="search" id="g-find" list="g-find-list" placeholder="Achar no grafo" aria-label="Achar um convidado, artista ou música no grafo"><datalist id="g-find-list"></datalist></div>
      <div class="zoom-btns"><button class="btn sm" type="button" data-zoom="in" aria-label="Aproximar">+</button><button class="btn sm" type="button" data-zoom="out" aria-label="Afastar">−</button><button class="btn sm" type="button" data-zoom="fit" title="Mostrar tudo">Tudo</button></div>
    </div>
    <div id="graph-caption"></div>
    <div class="graph-body"><div class="graph-canvas" id="graph-canvas"><p class="hint graph-msg">Montando o grafo…</p></div><aside class="graph-info" id="graph-info" aria-live="polite"></aside></div>
    <div class="graph-legend" id="graph-legend"></div>
  </section>`;
  const model = graphModel(d);
  $("#graph-caption").innerHTML = graphGuideHtml(o.mode, model.caption, model.nodes.find((n) => n.center));
  $("#g-find-list").innerHTML = model.nodes.map((n) => `<option value="${esc(n.label)}">`).join("");
  // legend for this mode
  const genLegend = o.colorGen && gens.length ? gens.map((g) => `<span><i class="lg guest gen${Math.min(g, GEN_COLORS)}"></i>${g}ª geração</span>`).join("") + `<span><i class="lg guest gen0"></i>sem geração</span>` : `<span><i class="lg guest"></i>Convidado</span>`;
  $("#graph-legend").innerHTML = (o.mode === "guests" ? genLegend + `<span><i class="ln song"></i>mesma música</span><span><i class="ln"></i>artistas em comum</span>`
    : o.mode === "focus" ? `<span><i class="lg artist"></i>Artista</span><span><i class="lg song"></i>Música</span>${genLegend}`
    : `<span><i class="lg artist"></i>Artista original (tamanho = nº de convidados)</span>${genLegend}`)
    ;
  const canvas = $("#graph-canvas");
  if (model.nodes.length < 2 || !model.links.length) {
    canvas.innerHTML = `<div class="empty"><p>${o.mode === "guests" ? "Nenhum par de convidados tem afinidade suficiente com esses filtros." : "Não há ligações suficientes com esses filtros."}</p></div>`;
    graphInfo(null, model, d); return;
  }
  let d3;
  try { d3 = await loadD3(); } catch (e) { canvas.innerHTML = `<div class="empty"><p>Não foi possível carregar o grafo agora. Confira a conexão e tente de novo.</p></div>`; return; }
  if (!document.body.contains(canvas)) return;
  drawGraph(d3, canvas, model, d);
}

function drawGraph(d3, canvas, model, d) {
  const o = model.opt;
  const W = canvas.clientWidth || 800, H = canvas.clientHeight || 560, narrow = W < 600;
  // layout area grows with the number of points, so "show all" doesn't pile everything up
  const grow = Math.max(1, Math.sqrt(model.nodes.length / 70));
  const LW = Math.max(W, 640) * grow, LH = Math.max(H, 520) * grow;
  canvas.innerHTML = "";
  const nodes = model.nodes.map((n) => ({ ...n })), byId = new Map(nodes.map((n) => [n.id, n]));
  const links = model.links.map((l) => ({ ...l }));
  const maxG = Math.max(1, ...nodes.filter((n) => n.type === "artist").map((n) => n.guests || 1));
  for (const n of nodes) {
    n.r = n.type === "artist" ? (n.center ? 26 : 9 + 22 * Math.sqrt((n.guests || 1) / maxG)) : n.type === "song" ? 6 : o.mode === "guests" ? 5 + Math.min(7, n.deg * 1.2) : 6 + Math.min(5, n.deg);
    // label priority: bigger and more connected first
    n.pri = n.type === "artist" ? 1000 + (n.guests || 0) : n.deg * 10 + (n.type === "guest" ? 5 : 0);
  }
  // layout computed before drawing, so nothing wobbles on screen
  const sim = d3.forceSimulation(nodes)
    .force("link", d3.forceLink(links).id((n) => n.id).distance((l) => l.kind === "song-of" ? 70 : l.kind.startsWith("pair") ? 70 : 85).strength((l) => l.kind === "song-of" ? 0.8 : 0.25))
    .force("charge", d3.forceManyBody().strength((n) => n.type === "artist" ? -500 : -120))
    .force("collide", d3.forceCollide((n) => n.r + (n.type === "artist" ? 14 : 8)))
    .force("x", d3.forceX(LW / 2).strength(0.05)).force("y", d3.forceY(LH / 2).strength(0.07))
    .stop();
  const center = nodes.find((n) => n.center); if (center) { center.fx = LW / 2; center.fy = LH / 2; }
  if (o.mode === "focus") {
    const R1 = Math.min(LW, LH) * 0.24, R2 = Math.min(LW, LH) * 0.44;
    sim.force("ring", d3.forceRadial((n) => (n.center ? 0 : n.type === "song" ? R1 : R2), LW / 2, LH / 2).strength(0.9));
    sim.force("charge", d3.forceManyBody().strength(-60));
    // start songs evenly around the circle and each guest next to its song
    const songs = nodes.filter((n) => n.type === "song");
    songs.forEach((n, i) => { const a = (i / songs.length) * 2 * Math.PI; n.x = LW / 2 + R1 * Math.cos(a); n.y = LH / 2 + R1 * Math.sin(a); n.a = a; });
    for (const l of links) { const s = byId.get(l.source.id || l.source), t = byId.get(l.target.id || l.target); const song = s && s.type === "song" ? s : t && t.type === "song" ? t : null, gst = s && s.type === "guest" ? s : t && t.type === "guest" ? t : null; if (song && gst && gst.a == null) { gst.a = song.a + (Math.random() - 0.5) * 0.3; gst.x = LW / 2 + R2 * Math.cos(gst.a); gst.y = LH / 2 + R2 * Math.sin(gst.a); } }
  }
  for (let i = 0; i < 320; i++) sim.tick();

  const svg = d3.select(canvas).append("svg").attr("class", `graph-svg mode-${o.mode}${o.colorGen ? " by-gen" : ""}`).attr("viewBox", [0, 0, W, H]).attr("role", "img")
    .attr("aria-label", `${model.caption}`);
  const defs = svg.append("defs");
  const g = svg.append("g");
  const linkSel = g.append("g").attr("class", "g-links").selectAll("line").data(links).join("line")
    .attr("class", (l) => "lk " + l.kind)
    .attr("stroke-width", (l) => l.kind.startsWith("pair") ? Math.min(1.4 + l.w * 0.7, 6) : Math.min(1.6 + (l.w - 1) * 0.8, 4.5));
  const nodeSel = g.append("g").attr("class", "g-nodes").selectAll("g").data(nodes).join("g")
    .attr("class", (n) => `nd ${n.type}${n.type === "guest" ? " gen" + Math.min((n.gens && n.gens[0]) || 0, GEN_COLORS) : ""}`)
    .attr("tabindex", 0).attr("role", "button")
    .attr("aria-label", (n) => `${n.type === "guest" ? "Convidado" : n.type === "artist" ? "Artista" : "Música"}: ${n.label}`);
  nodeSel.each(function (n) {
    const el = d3.select(this);
    if (n.type === "song") el.append("rect").attr("x", -n.r).attr("y", -n.r).attr("width", n.r * 2).attr("height", n.r * 2).attr("transform", "rotate(45)");
    else el.append("circle").attr("r", n.r);
    if (n.type === "artist") {
      const cur = art.get(artKey({ type: "artist", name: n.label }));
      if (cur && cur.url) {
        const cid = "clip-" + Math.random().toString(36).slice(2, 9);
        defs.append("clipPath").attr("id", cid).append("circle").attr("r", n.r - 2);
        el.append("image").attr("href", cur.url).attr("x", -n.r + 2).attr("y", -n.r + 2).attr("width", (n.r - 2) * 2).attr("height", (n.r - 2) * 2).attr("clip-path", `url(#${cid})`).attr("preserveAspectRatio", "xMidYMid slice");
      }
      if (n.solo && n.solo.length) el.append("text").attr("class", "solo").attr("x", n.r * 0.72).attr("y", -n.r * 0.72).text("+" + n.solo.length);
    }
    const lab = n.label.length > 26 ? n.label.slice(0, 25) + "…" : n.label;
    // artists: name under the circle; others: to the right
    el.append("text").attr("class", "lbl").attr("text-anchor", n.type === "artist" ? "middle" : "start")
      .attr("x", n.type === "artist" ? 0 : n.r + 4).attr("y", n.type === "artist" ? n.r + 14 : 4).text(lab);
    el.append("title").text(n.type === "artist" ? `${n.label} · ${plural(n.guests || 0, "convidado", "convidados")}` : n.type === "song" ? `${n.label} · ${n.artist}` : `${n.label}${n.gens && n.gens.length ? " · " + n.gens.map((x) => x + "ª").join("/") + " geração" : ""}`);
  });
  const place = () => {
    linkSel.attr("x1", (l) => l.source.x).attr("y1", (l) => l.source.y).attr("x2", (l) => l.target.x).attr("y2", (l) => l.target.y);
    nodeSel.attr("transform", (n) => `translate(${n.x},${n.y})`);
  };
  place();

  // labels never overlap: the most important ones win, the rest come back when zooming in
  let k = 1;
  const declutter = () => {
    const sel = state.graphSel, near = neighbours(sel);
    const boxes = nodes.map((n) => [n.x - n.r, n.y - n.r, n.x + n.r, n.y + n.r, n.id, n.type]); // circles are obstacles too
    const order = [...nodes].sort((a, b) => (near.has(b.id) - near.has(a.id)) || b.pri - a.pri);
    const show = new Set();
    for (const n of order) {
      const len = Math.min(26, n.label.length) * 6.6 / k, hgt = 14 / k;
      const x0 = n.type === "artist" ? n.x - len / 2 : n.x + (n.r + 4) / 1, y0 = n.type === "artist" ? n.y + n.r + 3 / k : n.y - hgt / 2;
      const b = [x0, y0, x0 + len, y0 + hgt];
      // artist names only yield to other artists; guest names avoid every circle
      const hit = boxes.some((c) => c[4] !== n.id && !(n.type === "artist" && c[5] === "guest") && b[0] < c[2] && c[0] < b[2] && b[1] < c[3] && c[1] < b[3]);
      if (!hit || near.has(n.id)) { boxes.push([...b, n.id, "label"]); show.add(n.id); }
    }
    nodeSel.select("text.lbl").attr("display", (n) => (show.has(n.id) ? null : "none"));
  };
  const neighbours = (id) => {
    const s = new Set(id ? [id] : []);
    if (id) for (const l of links) { if (l.source.id === id) s.add(l.target.id); if (l.target.id === id) s.add(l.source.id); }
    return s;
  };
  const highlight = (id) => {
    const near = neighbours(id);
    nodeSel.classed("dim", (x) => !!id && !near.has(x.id)).classed("sel", (x) => !!id && x.id === state.graphSel).classed("near", (x) => !!id && near.has(x.id));
    linkSel.classed("dim", (l) => !!id && l.source.id !== id && l.target.id !== id).classed("hl", (l) => !!id && (l.source.id === id || l.target.id === id));
  };
  const select = (n) => { state.graphSel = n ? n.id : null; highlight(state.graphSel); declutter(); graphInfo(n, { nodes, links }, d); };
  // when zoomed out, names keep a readable size on screen instead of shrinking with the picture
  let lastKs = 0;
  const keepLabels = () => {
    const ks = k < 1 ? 1 / k : 1; if (Math.abs(ks - lastKs) < 0.01) return; lastKs = ks;
    svg.style("--ks", ks);
    nodeSel.select("text.lbl").attr("y", (n) => (n.type === "artist" ? n.r + 3 + 11 * ks : 4 * ks));
  };
  const zoom = d3.zoom().scaleExtent([0.08, 5]).on("zoom", (e) => { g.attr("transform", e.transform); k = e.transform.k; keepLabels(); svg.classed("zoomed", k > 1.4); clearTimeout(canvas.__dc); canvas.__dc = setTimeout(declutter, 60); });
  svg.call(zoom).on("dblclick.zoom", null);
  nodeSel.on("mouseenter", (e, n) => highlight(n.id)).on("mouseleave", () => highlight(state.graphSel))
    .on("click", (e, n) => { e.stopPropagation(); select(state.graphSel === n.id ? null : n); })
    .on("keydown", (e, n) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(n); } });
  svg.on("click", () => select(null));
  nodeSel.call(d3.drag()
    .on("start", (e, n) => { n.fx = n.x; n.fy = n.y; })
    .on("drag", (e, n) => { n.x = n.fx = e.x; n.y = n.fy = e.y; place(); })
    .on("end", () => declutter()));
  const fit = (pad = 40, all = false) => {
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad + 60, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad + 10;
    // on a phone the whole picture would be too small to read: keep names legible and let the user drag
    const s = Math.max(all ? 0.08 : narrow ? 0.62 : 0.3, Math.min(1.8, 1 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    const c = narrow && center ? [center.x, center.y] : [(x0 + x1) / 2, (y0 + y1) / 2];
    svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(s).translate(-c[0], -c[1]));
  };
  const focusOn = (n) => { select(n); svg.transition().duration(450).call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(Math.max(k, 1.6)).translate(-n.x, -n.y)); };
  canvas.graph = { zoomIn: () => svg.transition().call(zoom.scaleBy, 1.35), zoomOut: () => svg.transition().call(zoom.scaleBy, 1 / 1.35), fit: () => fit(40, true), find: (q) => {
    const t = normText(q); if (!t) return false;
    const n = nodes.find((x) => normText(x.label) === t) || nodes.find((x) => normText(x.label).includes(t));
    if (n) focusOn(n); return !!n;
  } };
  fit();
  if (state.graphSel && byId.has(state.graphSel)) select(byId.get(state.graphSel)); else { declutter(); graphInfo(null, model, d); }
}

function graphInfo(n, model, d) {
  const box = $("#graph-info"); if (!box) return;
  if (!n) {
    const c = (t) => model.nodes.filter((x) => x.type === t).length;
    box.innerHTML = `<h3>Detalhes</h3><p class="hint">${plural(c("guest"), "convidado", "convidados")}${c("artist") ? `, ${plural(c("artist"), "artista", "artistas")}` : ""}${c("song") ? `, ${plural(c("song"), "música", "músicas")}` : ""} e ${plural(model.links.length, "ligação", "ligações")}. Toda ligação vem de um cover registrado.</p>
      <p class="hint">Toque ou clique num ponto: as ligações dele acendem e aqui aparece com quem ele se liga.</p>`;
    return;
  }
  const neigh = model.links.filter((l) => (l.source.id || l.source) === n.id || (l.target.id || l.target) === n.id)
    .map((l) => { const other = (l.source.id || l.source) === n.id ? l.target : l.source; return { o: other.id ? other : model.nodes.find((x) => x.id === other), l }; });
  const listOf = (t) => neigh.filter((x) => x.o && x.o.type === t).sort((a, b) => b.l.w - a.l.w || byName(a.o.label, b.o.label));
  let html = `<h3>${esc(n.label)}${n.gens && n.gens.length ? " " + genShort(n.gens) : ""}</h3>`;
  if (n.type === "artist") {
    const songs = [...d.songInfo.entries()].filter(([k]) => k.startsWith(n.key + "|")).map(([, s]) => s.title);
    const guests = listOf("guest"), viaSongs = listOf("song");
    html += `<p class="hint">Artista original · ${plural(n.guests || 0, "convidado", "convidados")} com esses filtros</p><p>${artistLink(n.label)}</p>`;
    if (guests.length) html += `<h4>Ligam este artista a outros</h4><ul>${guests.map((x) => `<li>${esc(x.o.label)}${x.l.w > 1 ? ` <span class="hint">${x.l.w}×</span>` : ""}</li>`).join("")}</ul>`;
    if (n.solo && n.solo.length) html += `<h4>Cantaram só este (+${n.solo.length})</h4><p class="hint">${n.solo.map(esc).join(", ")}</p>`;
    if (songs.length) html += `<h4>Músicas cantadas</h4><ul>${[...new Set(songs)].map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
    if (!viaSongs.length && graphOpts().mode !== "focus") html += `<button class="btn sm" type="button" data-act="g-focus-artist" data-v="${esc(n.key)}">Ver as músicas de ${esc(n.label)}</button>`;
  } else if (n.type === "song") {
    html += `<p class="hint">Música de ${artistLink(n.artist)}</p><h4>Quem cantou</h4><ul>${listOf("guest").map((x) => `<li>${esc(x.o.label)}</li>`).join("")}</ul>`;
  } else {
    const pairsOf = neigh.filter((x) => x.l.kind.startsWith("pair"));
    if (pairsOf.length) html += `<p class="hint">Convidado · tem algo em comum com ${plural(pairsOf.length, "convidado", "convidados")}</p><ul class="gi-pairs">${pairsOf.sort((a, b) => b.l.w - a.l.w).map((x) => { const p = x.l.info; return `<li><b>${esc(x.o.label)}</b><br><span class="hint">${p.sameSong.map((k2) => "♪ " + esc((d.songInfo.get(k2) || {}).title || k2)).join(", ")}${p.sameSong.length && p.artistOnly.length ? " · " : ""}${p.artistOnly.map((k2) => esc(d.names.get(k2) || k2)).join(", ")}</span></li>`; }).join("")}</ul>`;
    else html += `<p class="hint">Convidado</p><h4>Artistas</h4><ul>${listOf("artist").map((x) => `<li>${artistLink(x.o.label)}${x.l.w > 1 ? ` <span class="hint">${x.l.w}×</span>` : ""}</li>`).join("")}</ul>${listOf("song").length ? `<h4>Músicas</h4><ul>${listOf("song").map((x) => `<li>${esc(x.o.label)}</li>`).join("")}</ul>` : ""}`;
    html += `<button class="btn sm" type="button" data-act="x-go" data-v="${esc(n.key)}">Abrir no Explorador →</button>`;
  }
  box.innerHTML = html;
}

document.addEventListener("click", (ev) => {
  const m = ev.target.closest && ev.target.closest("[data-gmode]");
  if (m) { graphOpts().mode = m.dataset.gmode; state.graphSel = null; renderConnections(); hydrateArt(); return; }
  const b = ev.target.closest && ev.target.closest('[data-act="g-focus-artist"]');
  if (b) { const o = graphOpts(); o.mode = "focus"; o.artist = b.dataset.v; state.graphSel = null; renderConnections(); hydrateArt(); }
});
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.id === "g-top") { graphOpts().top = Number(t.value); state.graphSel = null; renderConnections(); hydrateArt(); }
  else if (t.id === "g-artist") { graphOpts().artist = t.value; state.graphSel = null; renderConnections(); hydrateArt(); }
  else if (t.id === "g-solo") { graphOpts().solo = t.checked; state.graphSel = null; renderConnections(); hydrateArt(); }
  else if (t.id === "g-colorgen") { graphOpts().colorGen = t.checked; renderConnections(); hydrateArt(); }
  else if (t.id === "g-find") { const c = $("#graph-canvas"); if (c && c.graph && !c.graph.find(t.value)) toast("Não está no grafo com esses filtros."); }
});
document.addEventListener("keydown", (ev) => {
  if (ev.target.id === "g-find" && ev.key === "Enter") { ev.preventDefault(); const c = $("#graph-canvas"); if (c && c.graph && !c.graph.find(ev.target.value)) toast("Não está no grafo com esses filtros."); }
});
