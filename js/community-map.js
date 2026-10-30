// ======================================================================
// Community map: an "audience map" in the style of network maps made in Gephi.
// Artists side: two artists are linked by the number of guests who sang both
// (like two streamers linked by shared viewers). Guests side: two guests are
// linked by the number of artists both sang. Colors are communities found by
// the Louvain method (rules.js), circles are sized by reach and names scale
// with size.
// ======================================================================
const MAP_SLOTS = 8;
function mapOpts() {
  const o = graphOpts();
  if (!["artist", "unit"].includes(o.mapSide)) o.mapSide = "artist";
  if (![60, 120, 0].includes(o.mapTop)) o.mapTop = window.innerWidth < 600 ? 60 : 120;
  if (![0, 1, 2, 3].includes(o.mapMin)) o.mapMin = 0; // 0 = automatic
  return o;
}
function mapModel(d) {
  const o = mapOpts(), side = o.mapSide;
  const unitById = new Map(d.units.map((u) => [u.key, u]));
  const g = R.coGraph(d.records, side);
  // a merged id (guests who only went together) is shown as "A & B & C"
  const unitName = (k) => (g.members.get(k) || [k]).map((u) => (unitById.get(u) || {}).name || u).join(" & ");
  const label = side === "artist" ? (k) => d.names.get(k) || k : unitName;
  const other = side === "artist" ? unitName : (k) => d.names.get(k) || k;
  let ids = [...g.nodes.entries()].filter(([, s]) => s >= 2 || !o.mapTop)
    .sort((a, b) => b[1] - a[1] || byName(label(a[0]), label(b[0]))).map((x) => x[0]);
  if (o.mapTop) ids = ids.slice(0, o.mapTop);
  const keep = new Set(ids);
  const edges = g.edges.filter((e) => keep.has(e.a) && keep.has(e.b));
  const comm = R.communities(ids, edges);
  // only the stronger links are drawn when there are too many (the weaker ones appear on hover)
  let minW = o.mapMin;
  if (!minW) { minW = 1; while (minW < 6 && edges.filter((e) => e.w >= minW).length > ids.length * 4) minW++; }
  // communities: members, a name from the biggest members, and what they have in common
  const intl = new Map(aggregateArtists().map((a) => [a.key, !!a.intl]));
  const groups = new Map();
  for (const id of ids) { const c = comm.get(id); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(id); }
  const list = [...groups.entries()].map(([c, members]) => {
    members.sort((a, b) => g.nodes.get(b) - g.nodes.get(a));
    const colored = c < MAP_SLOTS && members.length >= 2;
    const genCount = new Map(); let gTotal = 0;
    const set = new Set(members);
    const artistCount = new Map();
    for (const r of d.records) {
      const node = side === "artist" ? r.artist : g.unitOf.get(r.unit) || r.unit; if (!set.has(node)) continue;
      const u = unitById.get(r.unit); const gen = u && u.gens && u.gens[0];
      if (gen) { genCount.set(gen, (genCount.get(gen) || 0) + 1); } gTotal++;
      if (side === "unit") artistCount.set(r.artist, (artistCount.get(r.artist) || 0) + 1);
    }
    const traits = [];
    if (side === "artist") {
      const share = members.filter((k) => intl.get(k)).length / members.length;
      traits.push(share >= 0.95 ? "só internacionais" : share <= 0.05 ? "só coreanos" : `${Math.round(share * 100)}% internacionais`);
    } else {
      const top = [...artistCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => d.names.get(k) || k);
      if (top.length) traits.push("cantam " + top.join(", "));
    }
    const best = [...genCount.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best && gTotal && best[1] / gTotal >= 0.4) traits.push(side === "artist" ? `mais cantados pela ${best[0]}ª geração` : `maioria da ${best[0]}ª geração`);
    return { c, members, colored, name: members.slice(0, 3).map(label).join(", "), traits };
  }).sort((a, b) => a.c - b.c);
  // how well the communities separate: share of each community's links that stay inside it, and the modularity Q of the split
  let m2 = 0; const inW = new Map(), degW = new Map();
  for (const e of edges) {
    const ca = comm.get(e.a), cb = comm.get(e.b); m2 += e.w;
    degW.set(ca, (degW.get(ca) || 0) + e.w); degW.set(cb, (degW.get(cb) || 0) + e.w);
    if (ca === cb) inW.set(ca, (inW.get(ca) || 0) + e.w);
  }
  let Q = 0;
  for (const x of list) {
    const iw = inW.get(x.c) || 0, dw = degW.get(x.c) || 0;
    x.cohesion = dw ? (2 * iw) / dw : 0;
    if (m2) Q += iw / m2 - (dw / (2 * m2)) ** 2;
    // the strongest link inside: a concrete example of what holds the community together
    const inside = edges.filter((e) => comm.get(e.a) === x.c && comm.get(e.b) === x.c).sort((p, q) => q.w - p.w)[0];
    x.example = inside ? { a: label(inside.a), b: label(inside.b), w: inside.w, via: inside.via.slice(0, 3).map(other) } : null;
  }
  return { o, side, ids, edges, comm, minW, size: g.nodes, label, other, groups: list, unitById, Q, members: g.members };
}

function mapGuideHtml(m) {
  const art = m.side === "artist", colored = m.groups.filter((x) => x.colored), big = colored[0];
  const qTxt = m.Q >= 0.5 ? "forte" : m.Q >= 0.3 ? "moderada" : m.Q >= 0.15 ? "fraca" : "muito fraca";
  const ex = big && big.example;
  const keys = art ? [
    [G.size, "Círculo", "um artista original. Quanto maior, mais convidados diferentes o cantaram."],
    [G.thick, "Linha", "os mesmos convidados cantaram os dois artistas. Mais grossa = mais convidados em comum."],
    [G.near, "Distância", "artistas com muitos convidados em comum ficam perto. A posição é um arranjo para caber na tela, não uma medida exata."],
    [G.comm, "Cor", "a comunidade do artista (veja abaixo o que é). Cinza = comunidades pequenas ou artistas soltos."],
  ] : [
    [G.size, "Círculo", "um convidado. Quanto maior, mais artistas diferentes ele cantou."],
    [G.thick, "Linha", "os dois cantaram os mesmos artistas. Mais grossa = mais artistas em comum."],
    [G.near, "Distância", "convidados com muitos artistas em comum ficam perto."],
    [G.comm, "Cor", "a comunidade do convidado: grupos de gosto parecido. Cinza = comunidades pequenas ou soltos."],
  ];
  const who = art ? "artistas" : "convidados", by = art ? "pelos mesmos convidados" : "dos mesmos artistas";
  const now = `${plural(m.ids.length, art ? "artista" : "convidado", who)} em ${plural(colored.length, "comunidade", "comunidades")}${m.minW > 1 ? ` · linhas com ${m.minW}+ em comum (as outras aparecem ao passar o mouse)` : ""}.`;
  return `<details class="g-guide"${guideOpen ? " open" : ""}><summary><span class="g-q">${art ? "Quais artistas são escolhidos pelas mesmas pessoas?" : "Quais convidados têm gosto parecido?"}</span><span class="g-now">${esc(now)}</span><span class="g-toggle">Como ler</span></summary>
    <ul class="g-keys">${keys.map(([gl, k, v]) => `<li>${gl}<span><b>${k}:</b> ${esc(v)}</span></li>`).join("")}</ul>
    <div class="g-comm"><h4>O que define uma comunidade?</h4>
      <p>É um grupo de ${who} que aparecem juntos ${art ? "nas escolhas dos mesmos convidados" : "nas escolhas de artistas"} com mais frequência do que o acaso explicaria. Não é gênero, gravadora nem geração: sai só dos covers registrados.</p>
      <p>O site testa várias divisões e fica com a que deixa o máximo de ligações dentro dos grupos e o mínimo entre eles (método de Louvain, o mesmo do Gephi). ${art ? "Artistas que quase todo mundo canta, como os maiores do mapa, pesam menos: estar ligado a eles é comum, então não basta para colocar dois artistas no mesmo grupo." : "Convidados que cantaram muitos artistas pesam menos: ter algo em comum com eles é comum."}</p>
      ${ex ? `<p><b>Exemplo:</b> na comunidade de ${esc(big.name)}, ${esc(ex.a)} e ${esc(ex.b)} têm ${plural(ex.w, art ? "convidado" : "artista", art ? "convidados" : "artistas")} em comum (${esc(ex.via.join(", "))}${ex.w > ex.via.length ? "…" : ""}). Ligações assim, repetidas entre vários ${who}, formam o grupo.</p>` : ""}
      <ul class="g-notes">
        <li>O nome da comunidade são os seus três maiores ${who}; a cor não quer dizer nada sozinha.</li>
        <li>Cada ${art ? "artista" : "convidado"} fica em uma comunidade só, mesmo quando se liga a várias. Esses são as <b>pontes</b>, no painel ao lado.</li>
        <li>“% das ligações ficam dentro”, na legenda, mostra o quanto a comunidade é fechada: quanto mais alto, mais ${who} dela são escolhidos ${by}.</li>
        <li>Separação entre as comunidades nesta visão: <b>${qTxt}</b> (modularidade ${m.Q.toFixed(2).replace(".", ",")}; acima de 0,3 já é uma divisão clara). Com poucos covers por convidado, as fronteiras são aproximadas.</li>
        <li>Convidados que só foram ao programa juntos (por exemplo um trio no mesmo episódio) contam como uma escolha só, porque escolheram as músicas juntos.</li>
        <li>As comunidades mudam com os filtros (Grupo, Geração, Convidado) e com quantos ${who} estão no mapa.</li>
      </ul></div>
    <p class="g-tip hint">Passe o mouse ou toque num círculo para acender as ligações dele; toque numa comunidade na legenda para destacá-la. Arraste para mover; roda do mouse ou pinça para aproximar.</p></details>`;
}
async function renderMap(d, box) {
  const o = mapOpts(), m = mapModel(d);
  const sideName = m.side === "artist" ? "artistas" : "convidados";
  box.innerHTML = `<section class="panel graph-panel map-panel">
    <div class="graph-tools">
      <div class="seg" role="group" aria-label="O que o grafo mostra">${GRAPH_MODES.map(([v, l]) => `<button type="button" data-gmode="${v}" aria-pressed="${o.mode === v}">${l}</button>`).join("")}</div>
      <label class="tt-sort">Mapa de <select id="m-side"><option value="artist"${m.side === "artist" ? " selected" : ""}>artistas originais</option><option value="unit"${m.side === "unit" ? " selected" : ""}>convidados</option></select></label>
      <label class="tt-sort">Mostrar <select id="m-top">${[60, 120, 0].map((n) => `<option value="${n}"${o.mapTop === n ? " selected" : ""}>${n ? `${n} ${sideName}` : `Todos os ${sideName}`}</option>`).join("")}</select></label>
      <label class="tt-sort">Ligações <select id="m-min">${[[0, "Automático"], [1, "Todas"], [2, "2+ em comum"], [3, "3+ em comum"]].map(([v, l]) => `<option value="${v}"${o.mapMin === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      <span class="spacer"></span>
      <div class="g-find"><input type="search" id="g-find" list="g-find-list" placeholder="Achar no mapa" aria-label="Achar um ponto no mapa"><datalist id="g-find-list">${m.ids.map((k) => `<option value="${esc(m.label(k))}">`).join("")}</datalist></div>
      <div class="zoom-btns"><button class="btn sm" type="button" data-zoom="in" aria-label="Aproximar">+</button><button class="btn sm" type="button" data-zoom="out" aria-label="Afastar">−</button><button class="btn sm" type="button" data-zoom="fit" title="Mostrar tudo">Tudo</button></div>
    </div>
    <div id="graph-caption">${mapGuideHtml(m)}</div>
    <div class="graph-body"><div class="graph-canvas map-canvas" id="graph-canvas"><p class="hint graph-msg">Montando o mapa…</p></div><aside class="graph-info" id="graph-info" aria-live="polite"></aside></div>
    <div class="map-legend" id="map-legend" role="list" aria-label="Comunidades">${m.groups.filter((x) => x.colored).map((x) => `<button type="button" role="listitem" class="map-chip" data-mapc="${x.c}" aria-pressed="false"><i class="mc-dot c${x.c + 1}"></i><span><b>${esc(x.name)}</b><small>${plural(x.members.length, m.side === "artist" ? "artista" : "convidado", m.side === "artist" ? "artistas" : "convidados")} · ${Math.round(x.cohesion * 100)}% das ligações ficam dentro${x.traits.length ? " · " + esc(x.traits.join(" · ")) : ""}</small></span></button>`).join("")}
      ${m.groups.some((x) => !x.colored) ? `<span class="map-chip other" role="listitem"><i class="mc-dot c0"></i><span><b>Outros</b><small>${plural(m.groups.filter((x) => !x.colored).reduce((s, x) => s + x.members.length, 0), "ponto", "pontos")} em comunidades pequenas ou soltos</small></span></span>` : ""}</div>
  </section>`;
  const canvas = $("#graph-canvas");
  if (m.ids.length < 2 || !m.edges.length) { canvas.innerHTML = `<div class="empty"><p>Não há ligações suficientes com esses filtros.</p></div>`; mapInfo(null, m); return; }
  let d3;
  try { d3 = await loadD3(); } catch (e) { canvas.innerHTML = `<div class="empty"><p>Não foi possível carregar o mapa agora. Confira a conexão e tente de novo.</p></div>`; return; }
  if (!document.body.contains(canvas)) return;
  drawMap(d3, canvas, m);
}

function drawMap(d3, canvas, m) {
  const W = canvas.clientWidth || 800, H = canvas.clientHeight || 560;
  canvas.innerHTML = "";
  const maxS = Math.max(...m.ids.map((k) => m.size.get(k)));
  const colorOf = (c) => { const gr = m.groups.find((x) => x.c === c); return gr && gr.colored ? c + 1 : 0; };
  const nodes = m.ids.map((id, i) => {
    const s = m.size.get(id), c = m.comm.get(id);
    return { id, i, s, c, col: colorOf(c), label: m.label(id), r: 3 + 19 * Math.sqrt(s / maxS), f: 10 + 12 * Math.sqrt(s / maxS) };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const maxW = Math.max(...m.edges.map((e) => e.w));
  const links = m.edges.map((e) => ({ source: byId.get(e.a), target: byId.get(e.b), w: e.w, via: e.via }));
  // starting positions: each community gets its own region around the center, so clusters come out apart
  const span = Math.max(W, 700) * Math.max(1, Math.sqrt(nodes.length / 90));
  const colored = m.groups.filter((x) => x.colored);
  const anchor = new Map(colored.map((x, i) => { const a = (i / Math.max(1, colored.length)) * 2 * Math.PI - Math.PI / 2, rr = colored.length > 1 ? span * 0.28 : 0; return [x.c, [Math.cos(a) * rr, Math.sin(a) * rr]]; }));
  const deg = new Map(); for (const l of links) { deg.set(l.source.id, (deg.get(l.source.id) || 0) + 1); deg.set(l.target.id, (deg.get(l.target.id) || 0) + 1); }
  const hash = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
  for (const n of nodes) {
    const a = anchor.get(n.c) || [Math.cos(hash(n.i) * 6.283) * span * 0.45, Math.sin(hash(n.i) * 6.283) * span * 0.45];
    n.x = a[0] + (hash(n.i + 7) - 0.5) * span * 0.18; n.y = a[1] + (hash(n.i + 13) - 0.5) * span * 0.18;
  }
  const cluster = (alpha) => {
    const cen = new Map();
    for (const n of nodes) { if (!n.col) continue; const c = cen.get(n.c) || [0, 0, 0]; c[0] += n.x; c[1] += n.y; c[2]++; cen.set(n.c, c); }
    for (const n of nodes) { const c = cen.get(n.c); if (!c || !n.col) continue; n.vx += (c[0] / c[2] - n.x) * 0.12 * alpha; n.vy += (c[1] / c[2] - n.y) * 0.12 * alpha; }
  };
  const sim = d3.forceSimulation(nodes)
    .force("link", d3.forceLink(links).distance((l) => 30 + 50 * (1 - l.w / maxW)).strength((l) => 0.02 + 0.5 * (l.w / maxW) * (l.source.c === l.target.c ? 1 : 0.35)))
    .force("charge", d3.forceManyBody().strength((n) => -40 - n.r * 9).distanceMax(span * 0.6))
    .force("collide", d3.forceCollide((n) => n.r + 2.5))
    .force("cluster", cluster)
    .force("x", d3.forceX(0).strength(0.03)).force("y", d3.forceY(0).strength(0.03))
    .force("ring", d3.forceRadial(span * 0.55, 0, 0).strength((n) => (deg.get(n.id) ? 0 : 0.5))) // loose points go to an outer ring
    .stop();
  for (let i = 0; i < 420; i++) sim.tick();

  const svg = d3.select(canvas).append("svg").attr("class", "graph-svg map-svg").attr("viewBox", [0, 0, W, H]).attr("role", "img")
    .attr("aria-label", `Mapa de comunidades: ${nodes.length} pontos e ${links.length} ligações`);
  const g = svg.append("g");
  // curved links, colored by community (the bigger end decides), strongest drawn last
  const curve = (l) => { const s = l.source, t = l.target, mx = (s.x + t.x) / 2, my = (s.y + t.y) / 2, dx = t.x - s.x, dy = t.y - s.y; return `M${s.x},${s.y}Q${mx - dy * 0.18},${my + dx * 0.18} ${t.x},${t.y}`; };
  links.sort((a, b) => a.w - b.w);
  const linkSel = g.append("g").attr("class", "m-links").selectAll("path").data(links).join("path")
    .attr("class", (l) => { const own = (l.source.s >= l.target.s ? l.source : l.target).col; return `ml c${own}${l.w < m.minW ? " weak" : ""}`; })
    .attr("d", curve)
    .attr("stroke-width", (l) => 0.7 + 3.3 * Math.pow((l.w - 1) / Math.max(1, maxW - 1), 0.8));
  const nodeSel = g.append("g").attr("class", "m-nodes").selectAll("g").data([...nodes].sort((a, b) => a.s - b.s)).join("g")
    .attr("class", (n) => `mn c${n.col}`).attr("transform", (n) => `translate(${n.x},${n.y})`)
    .attr("tabindex", 0).attr("role", "button").attr("aria-label", (n) => `${n.label}: ${m.side === "artist" ? plural(n.s, "convidado", "convidados") : plural(n.s, "artista", "artistas")}`);
  nodeSel.append("circle").attr("r", (n) => n.r);
  nodeSel.append("text").attr("class", "lbl").attr("text-anchor", "middle").text((n) => (n.label.length > 24 ? n.label.slice(0, 23) + "…" : n.label));
  nodeSel.append("title").text((n) => `${n.label} · ${m.side === "artist" ? plural(n.s, "convidado", "convidados") : plural(n.s, "artista", "artistas")}`);

  // names keep their size on screen at any zoom; the most important ones win when they would overlap
  let k = 1;
  const labelSel = nodeSel.select("text.lbl");
  const declutter = () => {
    // names sit on the circle (centered), big names over big circles, like a Gephi export; small circles get the name below
    const below = (n) => n.r * k < 9;
    labelSel.attr("font-size", (n) => n.f / k).attr("y", (n) => (below(n) ? n.r + (n.f * 0.95) / k : (n.f * 0.35) / k));
    const boxes = [], hl = state.mapHl;
    const order = [...nodes].sort((a, b) => (hl && (b.hl - a.hl)) || b.s - a.s);
    const show = new Set();
    for (const n of order) {
      if (hl && !n.hl) continue;
      const w = (Math.min(24, n.label.length) * n.f * 0.56) / k, h = (n.f * 1.1) / k, x0 = n.x - w / 2, y0 = below(n) ? n.y + n.r + 1 / k : n.y - h / 2;
      const hit = (b) => x0 < b[2] && x0 + w > b[0] && y0 < b[3] && y0 + h > b[1];
      if (!boxes.some(hit)) { boxes.push([x0, y0, x0 + w, y0 + h]); show.add(n.id); }
      if (show.size > 160) break;
    }
    labelSel.attr("display", (n) => (show.has(n.id) ? null : "none"));
  };
  // highlight a point (its links, including the weak ones) or a whole community
  const nb = new Map(nodes.map((n) => [n.id, new Set()]));
  for (const l of links) { nb.get(l.source.id).add(l.target.id); nb.get(l.target.id).add(l.source.id); }
  const highlight = (sel) => {
    state.mapHl = sel;
    for (const n of nodes) n.hl = !sel ? 0 : sel.node ? (n.id === sel.node ? 2 : nb.get(sel.node).has(n.id) ? 1 : 0) : n.c === sel.comm ? 1 : 0;
    svg.classed("hl-on", !!sel);
    nodeSel.classed("on", (n) => n.hl > 0).classed("me", (n) => n.hl === 2);
    linkSel.classed("on", (l) => !!sel && (sel.node ? l.source.id === sel.node || l.target.id === sel.node : l.source.c === sel.comm && l.target.c === sel.comm && l.w >= m.minW));
    for (const b of document.querySelectorAll("[data-mapc]")) b.setAttribute("aria-pressed", String(!!sel && sel.comm === Number(b.dataset.mapc)));
    declutter();
  };
  const select = (n) => { state.graphSel = n ? n.id : null; highlight(n ? { node: n.id } : null); mapInfo(n, m, links); };
  nodeSel.on("mouseenter", (e, n) => { if (!state.graphSel) highlight({ node: n.id }); })
    .on("mouseleave", () => { if (!state.graphSel) highlight(state.mapComm != null ? { comm: state.mapComm } : null); })
    .on("click", (e, n) => { e.stopPropagation(); select(state.graphSel === n.id ? null : n); })
    .on("keydown", (e, n) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(n); } });
  svg.on("click", () => { state.mapComm = null; select(null); });
  const zoom = d3.zoom().scaleExtent([0.08, 6]).on("zoom", (e) => {
    g.attr("transform", e.transform); k = e.transform.k;
    linkSel.attr("stroke-width", (l) => (0.7 + 3.3 * Math.pow((l.w - 1) / Math.max(1, maxW - 1), 0.8)) / Math.max(0.6, Math.min(k, 2.2)));
    cancelAnimationFrame(canvas.__raf); canvas.__raf = requestAnimationFrame(declutter);
  });
  svg.call(zoom).on("dblclick.zoom", null);
  const fit = (pad = 30, all = false) => {
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad + 16;
    // on a phone the whole map would be too small to read: start closer (drag to see the rest; "Tudo" shows everything)
    const s = Math.max(all || W >= 600 ? 0 : 0.8, Math.min(2, 1 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(s).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  };
  const focusOn = (n) => { select(n); svg.transition().duration(450).call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(Math.max(k, 1.4)).translate(-n.x, -n.y)); };
  canvas.graph = { zoomIn: () => svg.transition().call(zoom.scaleBy, 1.35), zoomOut: () => svg.transition().call(zoom.scaleBy, 1 / 1.35), fit: () => fit(30, true), find: (q) => {
    const t = normText(q); if (!t) return false;
    const n = nodes.find((x) => normText(x.label) === t) || nodes.find((x) => normText(x.label).includes(t));
    if (n) focusOn(n); return !!n;
  }, community: (c) => { state.graphSel = null; state.mapComm = state.mapComm === c ? null : c; highlight(state.mapComm != null ? { comm: c } : null); mapInfo(null, m, links); } };
  fit();
  const keepSel = state.graphSel && byId.get(state.graphSel);
  if (keepSel) select(keepSel); else { state.mapComm = null; highlight(null); mapInfo(null, m, links); }
}

function mapInfo(n, m, links) {
  const box = $("#graph-info"); if (!box) return;
  const isArt = m.side === "artist";
  if (!n) {
    // bridges: points linked to the most different communities
    // how evenly a point's links are spread over communities (participation coefficient); only points with some weight
    const per = new Map();
    for (const l of links || []) for (const [a, b] of [[l.source, l.target], [l.target, l.source]]) { if (!per.has(a.id)) per.set(a.id, new Map()); const mm = per.get(a.id); mm.set(b.c, (mm.get(b.c) || 0) + l.w); }
    const bridges = [...per.entries()].map(([id, mm]) => { const tot = [...mm.values()].reduce((s, x) => s + x, 0), own = mm.get(m.comm.get(id)) || 0; let p = 1; for (const v of mm.values()) p -= (v / tot) ** 2; return { id, p, out: 1 - own / tot, tot, n: mm.size }; })
      .filter((x) => x.tot >= 8 && x.n >= 3).sort((a, b) => b.p - a.p || b.tot - a.tot).slice(0, 5);
    const big = m.groups.find((x) => x.colored);
    box.innerHTML = `<h3>Visão geral</h3>
      <p class="hint">${plural(m.ids.length, isArt ? "artista" : "convidado", isArt ? "artistas" : "convidados")} em ${plural(m.groups.filter((x) => x.colored).length, "comunidade", "comunidades")}.</p>
      ${big ? `<h4>Maior comunidade</h4><p><i class="mc-dot c${big.c + 1}"></i> ${esc(big.name)}</p>` : ""}
      ${bridges.length ? `<h4>Pontes entre comunidades</h4><p class="hint">Quem tem as ligações mais espalhadas entre as comunidades.</p><ul>${bridges.map((x) => `<li><button type="button" class="linkish" data-mapfind="${esc(m.label(x.id))}">${esc(m.label(x.id))}</button> <span class="hint">${Math.round(x.out * 100)}% das ligações fora da própria comunidade</span></li>`).join("")}</ul>` : ""}
      <p class="hint">Toque num círculo para ver com quem ele se liga e quem são os ${isArt ? "convidados" : "artistas"} em comum.</p>`;
    return;
  }
  const mine = (links || []).filter((l) => l.source.id === n.id || l.target.id === n.id)
    .map((l) => ({ o: l.source.id === n.id ? l.target : l.source, l })).sort((a, b) => b.l.w - a.l.w || b.o.s - a.o.s);
  const gr = m.groups.find((x) => x.c === n.c);
  let html = `<h3>${esc(n.label)}</h3>
    <p class="hint">${isArt ? `Artista original · escolhido por ${plural(n.s, "convidado", "convidados")} (quem foi junto ao programa conta uma vez)` : `${(m.members.get(n.id) || []).length > 1 ? "Foram juntos ao programa" : "Convidado"} · ${plural(n.s, "artista cantado", "artistas cantados")}`}</p>
    ${gr && gr.colored ? `<p><i class="mc-dot c${n.col}"></i> Comunidade de ${esc(gr.name)}</p>` : `<p class="hint">Fora das comunidades maiores</p>`}`;
  if (mine.length) html += `<h4>Mais ligados (${mine.length})</h4><ul class="m-nb">${mine.slice(0, 15).map(({ o, l }) => `<li><button type="button" class="linkish" data-mapfind="${esc(o.label)}"><i class="mc-dot c${o.col}"></i>${esc(o.label)}</button> <span class="hint">${l.w} em comum</span><br><small class="hint">${esc(l.via.slice(0, 4).map(m.other).join(", "))}${l.via.length > 4 ? ` e mais ${l.via.length - 4}` : ""}</small></li>`).join("")}</ul>${mine.length > 15 ? `<p class="hint">e mais ${mine.length - 15}</p>` : ""}`;
  html += isArt ? `<p><a class="btn sm" href="${esc(artistHref(n.label))}">Página de ${esc(n.label)} →</a></p>` : `<button class="btn sm" type="button" data-act="x-go" data-v="${esc((m.members.get(n.id) || [n.id])[0])}">Abrir no Explorador →</button>`;
  box.innerHTML = html;
}

document.addEventListener("click", (ev) => {
  const c = ev.target.closest && ev.target.closest("[data-mapc]");
  if (c) { const cv = $("#graph-canvas"); if (cv && cv.graph && cv.graph.community) cv.graph.community(Number(c.dataset.mapc)); return; }
  const f = ev.target.closest && ev.target.closest("[data-mapfind]");
  if (f) { const cv = $("#graph-canvas"); if (cv && cv.graph) cv.graph.find(f.dataset.mapfind); }
});
document.addEventListener("change", (ev) => {
  const t = ev.target, o = graphOpts();
  if (t.id === "m-side") { o.mapSide = t.value; }
  else if (t.id === "m-top") { o.mapTop = Number(t.value); }
  else if (t.id === "m-min") { o.mapMin = Number(t.value); }
  else return;
  state.graphSel = null; state.mapComm = null; renderConnections(); hydrateArt();
});
