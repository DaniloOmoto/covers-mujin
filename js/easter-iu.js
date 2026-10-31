// ---------- hidden things about IU (아이유, Lee Ji-eun) ----------
// No messages on screen when one is found: the effect itself (hearts, colors, crown, notes) is the answer.
// Spoilers for whoever maintains the site (the README lists them too):
//  • type "iu" or "dlwlrma" anywhere (her Instagram name; it is 이지금 typed on an English keyboard) -> purple hearts
//  • type "uaena" (her fandom, 유애나) or "lilac" (her 2021 song) -> the site turns lilac, saved in this browser until it is turned off (type it again, or click the badge)
//  • on IU's artist page, click her photo three times -> the "3단 고음" of 좋은 날 (Good Day, 2010): notes float up and
//    the excerpt in assets/audio plays (three clicks again stop it)
//  • on 16/05 (her birthday, 1993) and 18/09 (debut with 미아 "Lost Child", 2008) a small note shows in the top bar
//  • on her page, ↑ ↑ ↑ (three steps up) does the same as the three clicks
//  • type "palette" (2017) -> the highlight color runs through a palette and stops on one (again: back to normal)
//  • type "blueming" (2019) -> blue flowers rise from the bottom corners
//  • "Hotel del Luna" (2019): between midnight and 6 am her page shows a moon; type "luna" to see it any time (again: hide)
//  • type "celebrity" (2021) -> the photos on screen shine for a few seconds
//  • type "mymister" or "my mister" (나의 아저씨, 2018, a quiet winter story) -> the screen dims and slow snow falls
//  • type "wlgt", "wlgyt" or "tangerines" (When Life Gives You Tangerines, 폭싹 속았수다, 2025, set on Jeju) -> it rains tangerines
//  • hold the mouse on her photo -> days left until her birthday
//  • the search understands 아이유, 이지은, Lee Ji-eun and dlwlrma as IU, and those names (not "iu") add a hidden result:
//    every IU song sung on the show, by whom and in which episode
//  • in lilac mode, IU's songs get a 💜 beside the title (css)
//  • a message in the browser console
const IU_ALIASES = ["아이유", "이지은", "lee ji eun", "lee jieun", "dlwlrma", "이지금", "uaena", "유애나"];
let iuAliasSet = null; // compared after normText, which also splits Korean syllables into letters
const iuAlias = (q) => { iuAliasSet = iuAliasSet || new Set(IU_ALIASES.map((x) => normText(x))); return iuAliasSet.has(normText(q).trim().replace(/-/g, " ")) ? "iu" : q; };
const iuCalm = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

// little things floating up from a point (hearts, notes)
function iuFloat(chars, x, y, n, cls) {
  if (iuCalm()) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "iu-float" + (cls ? " " + cls : ""); s.setAttribute("aria-hidden", "true");
    s.textContent = chars[i % chars.length];
    s.style.left = x + (Math.random() - 0.5) * 160 + "px";
    s.style.top = y + (Math.random() - 0.5) * 40 + "px";
    s.style.animationDelay = (i * 70) + "ms";
    s.style.fontSize = 16 + Math.round(Math.random() * 16) + "px";
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 2600 + i * 70);
  }
}

// things falling from the top of the screen (tangerines, snow). opt: { cls, size: [min, max], secs: [min, max], spread }
function iuRain(chars, n, opt = {}) {
  if (iuCalm()) return;
  const [s0, s1] = opt.size || [18, 36], [d0, d1] = opt.secs || [2.2, 3.8], spread = opt.spread || 1400;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "iu-rain" + (opt.cls ? " " + opt.cls : ""); s.setAttribute("aria-hidden", "true");
    s.textContent = chars[Math.floor(Math.random() * chars.length)];
    s.style.left = Math.round(Math.random() * (window.innerWidth - 40)) + "px";
    s.style.fontSize = s0 + Math.round(Math.random() * (s1 - s0)) + "px";
    const secs = d0 + Math.random() * (d1 - d0), delay = Math.random() * spread;
    s.style.animationDuration = secs.toFixed(2) + "s";
    s.style.animationDelay = Math.round(delay) + "ms";
    s.style.setProperty("--spin", (Math.random() < 0.5 ? -1 : 1) * (90 + Math.round(Math.random() * 270)) + "deg");
    document.body.appendChild(s);
    setTimeout(() => s.remove(), secs * 1000 + delay + 200);
  }
}
// My Mister: the screen dims like a winter night and slow snow falls, then it all fades away
function iuWinterNight() {
  if (document.querySelector(".iu-night")) return;
  const veil = document.createElement("div"); veil.className = "iu-night"; veil.setAttribute("aria-hidden", "true");
  document.body.appendChild(veil);
  setTimeout(() => veil.classList.add("out"), 7000);
  setTimeout(() => veil.remove(), 8600);
  iuRain(["❄", "❅", "•", "•"], 46, { cls: "iu-snow", size: [8, 20], secs: [5.5, 8.5], spread: 3200 });
}

// words typed outside of the text fields
let iuTyped = "";
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.key.length !== 1) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "") || (ev.target && ev.target.isContentEditable)) return;
  if (ev.key === " " && iuTyped.endsWith("my")) ev.preventDefault(); // "my mister": the space would scroll the page
  iuTyped = (iuTyped + ev.key.toLowerCase()).slice(-12);
  if (iuTyped.endsWith("dlwlrma")) {
    iuTyped = "";
    iuFloat(["💜", "🤍", "💜", "✨"], window.innerWidth / 2, window.innerHeight * 0.7, 22);
  } else if (iuTyped.endsWith("palette")) {
    iuTyped = ""; iuPalette();
  } else if (iuTyped.endsWith("blueming")) {
    iuTyped = "";
    iuFloat(["✿", "💙", "✿", "❀"], 60, window.innerHeight - 40, 14, "iu-blue");
    iuFloat(["✿", "💙", "❀", "✿"], window.innerWidth - 60, window.innerHeight - 40, 14, "iu-blue");
  } else if (iuTyped.endsWith("luna")) {
    iuTyped = ""; iuMoon(!document.querySelector(".iu-moon"));
  } else if (iuTyped.endsWith("mymister") || iuTyped.endsWith("my mister")) {
    iuTyped = ""; iuWinterNight();
  } else if (iuTyped.endsWith("wlgt") || iuTyped.endsWith("wlgyt") || iuTyped.endsWith("tangerines")) {
    iuTyped = ""; iuRain(["🍊", "🍊", "🍊", "🌿"], 34);
  } else if (iuTyped.endsWith("celebrity")) {
    iuTyped = "";
    document.documentElement.classList.add("iu-celeb");
    setTimeout(() => document.documentElement.classList.remove("iu-celeb"), 3200);
  } else if (iuTyped.endsWith("iu")) {
    iuTyped = "";
    iuFloat(["💜", "🤍", "💜", "✨"], window.innerWidth / 2, window.innerHeight * 0.7, 16);
  } else if (iuTyped.endsWith("uaena") || iuTyped.endsWith("lilac")) {
    const word = iuTyped.endsWith("lilac") ? "lilac" : "uaena";
    iuTyped = "";
    const on = iuMode(!document.documentElement.hasAttribute("data-iu"));
    if (on) iuFloat(word === "lilac" ? ["🌸", "💜", "🌸"] : ["💜"], window.innerWidth / 2, window.innerHeight * 0.7, word === "lilac" ? 16 : 10);
  }
});

// lilac mode: the colors come from css (:root[data-iu]); a badge in the top bar shows it is on and turns it off
function iuMode(on) {
  document.documentElement.toggleAttribute("data-iu", on);
  lsSet("mujin_uaena", on ? "1" : "");
  let b = document.querySelector(".iu-mode");
  if (on && !b) {
    b = document.createElement("button"); b.type = "button"; b.className = "iu-mode"; b.textContent = "💜 Modo UAENA";
    b.title = "Clique para desligar"; b.addEventListener("click", () => iuMode(false));
    const crumbs = $(".crumbs"); if (crumbs) crumbs.insertBefore(b, $("#gs-open"));
  } else if (!on && b) b.remove();
  return on;
}

// the high note itself: a 28-second excerpt of 좋은 날 (assets/audio), loaded only when asked.
// Three clicks again while it plays stop it. If the file can't play, the browser makes three rising notes instead.
let iuAudio = null;
function iuPlayHighNote() {
  if (iuAudio && !iuAudio.paused) { iuAudio.pause(); iuAudio.currentTime = 0; return false; }
  try { if (typeof audio !== "undefined" && !audio.paused) { audio.pause(); if (typeof setPlaying === "function") setPlaying(null); } } catch (e) {} // a song preview of the site
  if (!iuAudio) { iuAudio = new Audio("/assets/audio/iu-good-day-high-note.mp3"); iuAudio.preload = "auto"; iuAudio.volume = 0.8; }
  iuAudio.currentTime = 0;
  const p = iuAudio.play();
  if (p && p.catch) p.catch(() => iuHighNote());
  return true;
}
// three rising sung-like notes, made by the browser (used when the recording can't play). Starts on a click, so browsers allow the sound.
function iuHighNote() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx; try { ctx = new AC(); } catch (e) { return; }
  const t0 = ctx.currentTime + 0.05, out = ctx.createGain(), tone = ctx.createBiquadFilter();
  tone.type = "lowpass"; tone.frequency.value = 2600; out.gain.value = 0.9;
  tone.connect(out); out.connect(ctx.destination);
  // each step a whole tone higher, the last one held longer, with vibrato
  [[587.33, 0, 0.42], [659.25, 0.38, 0.42], [739.99, 0.76, 1.1]].forEach(([f, at, len]) => {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    o.type = "triangle"; o2.type = "sine"; o.frequency.value = f; o2.frequency.value = f * 2;
    lfo.frequency.value = 5.6; depth.gain.value = f * 0.012; lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency);
    const g2 = ctx.createGain(); g2.gain.value = 0.18; o2.connect(g2); g2.connect(g);
    o.connect(g); g.connect(tone);
    const s = t0 + at, e = s + len;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.16, s + 0.06);
    g.gain.setValueAtTime(0.16, e - 0.12); g.gain.exponentialRampToValueAtTime(0.0001, e);
    for (const x of [o, o2, lfo]) { x.start(s); x.stop(e + 0.05); }
  });
  setTimeout(() => { try { ctx.close(); } catch (e) {} }, 2600);
}

// IU's page: three quick clicks on her photo
let iuClicks = [];
document.addEventListener("click", (ev) => {
  const av = ev.target.closest && ev.target.closest("#v-artista .a-hero .av");
  if (!av || artistKey(state.artistName || "") !== "iu") return;
  const now = Date.now();
  iuClicks = [...iuClicks.filter((t) => now - t < 1200), now];
  if (iuClicks.length < 3) return;
  iuClicks = [];
  iuSing(av);
});
function iuSing(av) {
  if (!iuPlayHighNote()) return; // it was playing: stopped
  const r = av.getBoundingClientRect();
  // three notes, each one higher: the famous three-step high note
  ["♪", "♫", "♬"].forEach((c, i) => setTimeout(() => iuFloat([c], r.left + r.width / 2 + (i - 1) * 40, r.top - i * 30, 3), i * 380));
  av.classList.add("iu-sing"); setTimeout(() => av.classList.remove("iu-sing"), 1300);
}
const iuPagePhoto = () => { const v = $("#v-artista"); return v && !v.hidden && artistKey(state.artistName || "") === "iu" ? v.querySelector(".a-hero .av") : null; };
// her page: three steps up on the keyboard
let iuUps = [];
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "ArrowUp" || ev.altKey || ev.ctrlKey || ev.metaKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "") || document.querySelector(".sc-back")) return;
  const av = iuPagePhoto(); if (!av) return;
  const now = Date.now();
  iuUps = [...iuUps.filter((t) => now - t < 1500), now];
  if (iuUps.length >= 3) { iuUps = []; iuSing(av); }
});
// her page: hold the mouse on the photo for the days until her birthday (16/05)
let iuHoldT = null;
document.addEventListener("mouseover", (ev) => {
  const av = ev.target.closest && ev.target.closest("#v-artista .a-hero .av");
  if (!av || artistKey(state.artistName || "") !== "iu" || iuHoldT || document.querySelector(".iu-bday")) return;
  iuHoldT = setTimeout(() => {
    iuHoldT = null;
    const now = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()); // YYYY-MM-DD
    const y = Number(now.slice(0, 4)), today = Date.parse(now + "T12:00:00Z");
    let next = Date.parse(`${y}-05-16T12:00:00Z`); if (next < today) next = Date.parse(`${y + 1}-05-16T12:00:00Z`);
    const days = Math.round((next - today) / 864e5);
    const tip = document.createElement("span"); tip.className = "iu-bday"; tip.setAttribute("aria-hidden", "true");
    tip.textContent = days === 0 ? "🎂 hoje!" : `🎂 ${days} ${days === 1 ? "dia" : "dias"}`;
    // on the page, not inside the photo (which hides what goes past its edge)
    const r = av.getBoundingClientRect();
    tip.style.left = Math.round(r.left + r.width / 2) + "px"; tip.style.top = Math.round(r.bottom + 8) + "px";
    document.body.appendChild(tip);
  }, 1400);
});
document.addEventListener("mouseout", (ev) => {
  const av = ev.target.closest && ev.target.closest("#v-artista .a-hero .av");
  if (!av || (ev.relatedTarget && av.contains(ev.relatedTarget))) return;
  clearTimeout(iuHoldT); iuHoldT = null;
  const t = document.querySelector(".iu-bday"); if (t) t.remove();
});

// palette: the highlight color runs through some colors and stops on one (until reload, or "palette" again)
const IU_PALETTE = ["#e11d48", "#ea580c", "#ca8a04", "#16a34a", "#0891b2", "#2563eb", "#7c3aed", "#db2777"];
let iuPalT = null;
function iuPalette() {
  const root = document.documentElement;
  clearInterval(iuPalT);
  if (root.style.getPropertyValue("--accent")) { root.style.removeProperty("--accent"); root.style.removeProperty("--accent-soft"); return; }
  const set = (c) => { root.style.setProperty("--accent", c); root.style.setProperty("--accent-soft", `color-mix(in srgb, ${c} 16%, var(--surface))`); };
  const last = IU_PALETTE[Math.floor(Math.random() * IU_PALETTE.length)];
  if (iuCalm()) { set(last); return; }
  let i = 0;
  iuPalT = setInterval(() => { set(IU_PALETTE[i % IU_PALETTE.length]); if (++i > IU_PALETTE.length * 2) { clearInterval(iuPalT); set(last); } }, 140);
}

// Hotel del Luna: a moon at the top of the screen
function iuMoon(show) {
  let m = document.querySelector(".iu-moon");
  if (show && !m) { m = document.createElement("div"); m.className = "iu-moon"; m.setAttribute("aria-hidden", "true"); m.textContent = "🌕"; document.body.appendChild(m); }
  else if (!show && m) m.remove();
}
// on her page between midnight and 6 am (Brasília), the moon comes by itself
function iuNightMoon() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const here = location.hash.toLowerCase() === "#artista/iu";
  const auto = document.querySelector(".iu-moon.auto");
  if (here && h < 6 && !document.querySelector(".iu-moon")) { iuMoon(true); document.querySelector(".iu-moon").classList.add("auto"); }
  else if (!here && auto) auto.remove();
}
window.addEventListener("hashchange", iuNightMoon);

// search: her other names add a hidden result with every IU song sung on the show
function iuSecretItem(q) {
  const t = normText(q).trim();
  if (!t || t === "iu" || iuAlias(q) !== "iu") return null;
  const rows = iuSongs();
  if (!rows.length) return null;
  const guests = new Set(rows.flatMap((r) => r.uses.map((u) => u.ep.guest)));
  return { kind: "secret", label: "💜 Tudo da IU no Mujin", sub: `${plural(rows.length, "música", "músicas")} · ${plural(guests.size, "convidado", "convidados")}`, open: iuOpenAll };
}
function iuSongs() {
  const m = new Map();
  for (const ep of allEpisodes()) for (const p of performances(ep)) {
    const main = artistKey(p.main.artist) === "iu", feat = p.feats.some((f) => artistKey(f.artist) === "iu");
    if (!main && !feat) continue;
    const k = songKey(p.song) + "|" + artistKey(p.main.artist);
    const r = m.get(k) || { song: p.song, artist: p.main.artist, feat: !main, uses: [] };
    r.uses.push({ ep }); m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.uses.length - a.uses.length || byName(a.song, b.song));
}
function iuOpenAll() {
  const rows = iuSongs();
  const m = document.createElement("div"); m.id = "iu-all"; m.className = "sc-back";
  m.innerHTML = `<div class="sc-box iu-all-box" role="dialog" aria-modal="true" aria-labelledby="iu-all-title">
    <div class="a-card-head"><h2 id="iu-all-title">💜 Tudo da IU no Mujin</h2><button class="icon-btn a-card-x" type="button" data-iu-all="close" aria-label="Fechar" title="Fechar (Esc)">×</button></div>
    <ul class="iu-all-list">${rows.map((r) => `<li><div><b>${spotifyLink(r.song, r.artist)}</b>${r.feat ? ` <small>feat. na música de ${esc(r.artist)}</small>` : ""}<span class="iu-all-n">${r.uses.length}×</span></div>
      <p>${r.uses.map((u) => `<a href="#episodio/${esc(encodeURIComponent(u.ep.id))}" data-iu-all="go">${esc(u.ep.guest || "Sem convidado")} <small>${esc(epLabel(u.ep))}</small></a>`).join("")}</p></li>`).join("")}</ul>
  </div>`;
  document.body.appendChild(m); document.documentElement.classList.add("sc-open");
  m.querySelector('[data-iu-all="close"]').focus();
}
function iuCloseAll() { const m = $("#iu-all"); if (m) { m.remove(); document.documentElement.classList.remove("sc-open"); } }
document.addEventListener("click", (ev) => {
  const m = $("#iu-all"); if (!m) return;
  if (ev.target === m || (ev.target.closest && ev.target.closest('[data-iu-all="close"], [data-iu-all="go"]'))) iuCloseAll();
});
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && $("#iu-all")) { ev.stopPropagation(); iuCloseAll(); } }, true);

// birthday and debut anniversary (Brasília date)
function iuDayNote() {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", month: "2-digit", day: "2-digit" }).format(new Date());
  const crumbs = $(".crumbs"); if (!crumbs || crumbs.querySelector(".iu-day")) return;
  const note = d === "05-16" ? `🎂 Hoje é aniversário da IU (${new Date().getFullYear() - 1993} anos)`
    : d === "09-18" ? `💜 Hoje faz ${new Date().getFullYear() - 2008} anos da estreia da IU (미아, 2008)` : "";
  if (!note) return;
  const s = document.createElement("span"); s.className = "iu-day"; s.textContent = note;
  crumbs.insertBefore(s, $("#gs-open"));
}
iuDayNote();
iuNightMoon();
if (lsGet("mujin_uaena", "") === "1") iuMode(true);

try {
  console.log("%c💜 IU · 아이유 · dlwlrma", "color:#a78bfa;font-size:16px;font-weight:700");
  console.log("Tem segredos da IU escondidos neste site. Tente digitar o nome do Instagram dela em qualquer lugar da página.");
} catch (e) {}
