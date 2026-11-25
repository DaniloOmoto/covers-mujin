// ---------- hidden things about IU (아이유, Lee Ji-eun) ----------
// No messages on screen when one is found: the effect itself (hearts, colors, crown, notes) is the answer.
// Spoilers for whoever maintains the site (the README lists them too):
//  • type "iu" or "dlwlrma" anywhere (her Instagram name; it is 이지금 typed on an English keyboard) -> purple hearts
//  • type "uaena" (her fandom, 유애나) or "lilac" (her 2021 song) -> the site turns lilac, saved in this browser until it is turned off (type it again, or click the badge)
//  • on IU's artist page, click her photo three times -> the "3단 고음" of 좋은 날 (Good Day, 2010): notes float up and
//    the excerpt in assets/audio plays (three clicks again stop it)
//  • on 16/05 (her birthday, 1993) and 18/09 (debut with 미아 "Lost Child", 2008) a small note shows in the top bar
//  • on her page, ↑ ↑ ↑ (three steps up) does the same as the three clicks
//  • type "palette" (2017) -> the highlight color runs through a palette and stops on one (again: back to normal), and
//    the IU's Palette tab is unlocked for good in this browser
//  • type "blueming" (2019) -> blue flowers rise from the bottom corners
//  • "Hotel del Luna" (2019): between midnight and 6 am her page shows a moon; type "luna" to see it any time (again: hide)
//  • type "celebrity" (2021) -> the photos on screen shine for a few seconds
//  • type "mymister" or "my mister" (나의 아저씨, 2018, a quiet winter story) -> the screen dims and slow snow falls
//  • type "wlgt", "wlgyt" or "tangerines" (When Life Gives You Tangerines, 폭싹 속았수다, 2025, set on Jeju) -> it rains tangerines
//  • hold the mouse (or a finger) on her photo -> days left until her birthday
//  • on a phone (no keyboard outside a text field), the secret words also work typed whole in the site's search
//  • the search understands 아이유, 이지은, Lee Ji-eun and dlwlrma as IU, and those names (not "iu") add a hidden result:
//    the "Arquivo da IU" (her discography, acting, trivia and a 5-question "Quiz da IU") with a profile card to share. In lilac mode it also opens from "Arquivo da IU" beside the badge
//  • lilac mode also unlocks the "IU's Palette" tab (js/iu-palette.js): every episode of her talk show and its Color Switch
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
// the secret words: typed anywhere on a computer, or in the site's search on a phone (where there is no keyboard
// outside a text field). True when one was found.
function iuFire() {
  if (iuTyped.endsWith("dlwlrma")) {
    iuTyped = "";
    iuFloat(["💜", "🤍", "💜", "✨"], window.innerWidth / 2, window.innerHeight * 0.7, 22);
  } else if (iuTyped.endsWith("palette")) {
    iuTyped = ""; iuPalette(); palUnlock(); // also opens the IU's Palette tab, for good in this browser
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
  else return false;
  return true;
}
// phone (and computer too): a secret word typed whole in the site's search does the same. "iu" is left out (it is
// what people search for), and the search stays open: several of these are song titles people may be looking for.
const IU_SEARCH_WORDS = new Set(["dlwlrma", "palette", "blueming", "luna", "mymister", "my mister", "wlgt", "wlgyt", "tangerines", "celebrity", "uaena", "lilac"]);
let iuSearchLast = "";
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "gs-in") return;
  const v = ev.target.value.toLowerCase().trim().replace(/\s+/g, " ");
  if (!IU_SEARCH_WORDS.has(v) || v === iuSearchLast) { if (!IU_SEARCH_WORDS.has(v)) iuSearchLast = ""; return; }
  iuSearchLast = v; iuTyped = v; iuFire(); iuTyped = "";
});

document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.key.length !== 1) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "") || (ev.target && ev.target.isContentEditable)) return;
  if (ev.key === " " && iuTyped.endsWith("my")) ev.preventDefault(); // "my mister": the space would scroll the page
  iuTyped = (iuTyped + ev.key.toLowerCase()).slice(-12);
  iuFire();
});

// the IU's Palette tab: shown in lilac mode, or for good once "palette" was typed (data-pal, kept in this browser)
function palUnlock() {
  const first = !document.documentElement.hasAttribute("data-pal");
  document.documentElement.setAttribute("data-pal", ""); lsSet("mujin_pal_tab", "1");
  const t = $("#t-palette"); if (first && t) { t.classList.add("pal-new"); setTimeout(() => t.classList.remove("pal-new"), 2600); }
}
const palOpen = () => document.documentElement.hasAttribute("data-iu") || document.documentElement.hasAttribute("data-pal");
if (lsGet("mujin_pal_tab", "") === "1") document.documentElement.setAttribute("data-pal", "");
// lilac mode: the colors come from css (:root[data-iu]); a badge in the top bar shows it is on and turns it off
function iuMode(on) {
  document.documentElement.toggleAttribute("data-iu", on);
  // the Idol Draft lives in the UAENA mode: turning it off leaves the game's page (not a room with friends)
  if (!on && typeof dbNet !== "undefined" && !dbNet.on && !document.documentElement.hasAttribute("data-gameon") && $("#v-debut") && !$("#v-debut").hidden) { try { history.replaceState(null, "", "#agenda"); } catch (e) {} switchView("agenda"); }
  lsSet("mujin_uaena", on ? "1" : "");
  let b = document.querySelector(".iu-mode");
  if (on && !b) {
    b = document.createElement("button"); b.type = "button"; b.className = "iu-mode"; b.textContent = "💜 Modo UAENA";
    b.title = "Clique para desligar"; b.addEventListener("click", () => iuMode(false));
    const a = document.createElement("button"); a.type = "button"; a.className = "iu-mode iu-arch-open"; a.textContent = "Arquivo da IU";
    a.title = "Tudo da IU no site"; a.addEventListener("click", () => iuOpenAll());
    const crumbs = $(".crumbs"); if (crumbs) { crumbs.insertBefore(b, $("#gs-open")); crumbs.insertBefore(a, $("#gs-open")); }
  } else if (!on && b) {
    b.remove(); const a = document.querySelector(".iu-arch-open"); if (a) a.remove();
    const pv = $("#v-palette"); if (pv && !pv.hidden && !palOpen()) location.hash = "agenda"; // the tab needs this mode (or "palette")
  }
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
// her page: hold the mouse (or a finger, on a phone) on the photo for the days until her birthday (16/05)
let iuHoldT = null;
const iuHeroPhoto = (t) => t && t.closest && t.closest("#v-artista .a-hero .av");
function iuBdayShow(av) {
  if (document.querySelector(".iu-bday")) return;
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
}
const iuBdayHide = () => { clearTimeout(iuHoldT); iuHoldT = null; const t = document.querySelector(".iu-bday"); if (t) t.remove(); };
document.addEventListener("mouseover", (ev) => {
  const av = iuHeroPhoto(ev.target);
  if (!av || artistKey(state.artistName || "") !== "iu" || iuHoldT || document.querySelector(".iu-bday")) return;
  iuHoldT = setTimeout(() => { iuHoldT = null; iuBdayShow(av); }, 1400);
});
document.addEventListener("mouseout", (ev) => {
  const av = iuHeroPhoto(ev.target);
  if (!av || (ev.relatedTarget && av.contains(ev.relatedTarget))) return;
  iuBdayHide();
});
document.addEventListener("touchstart", (ev) => {
  const av = iuHeroPhoto(ev.target); if (!av || artistKey(state.artistName || "") !== "iu") return;
  iuBdayHide();
  iuHoldT = setTimeout(() => { iuHoldT = null; iuBdayShow(av); setTimeout(iuBdayHide, 2600); }, 700);
}, { passive: true });
document.addEventListener("touchend", () => { if (iuHoldT) { clearTimeout(iuHoldT); iuHoldT = null; } }, { passive: true });
document.addEventListener("touchmove", () => { if (iuHoldT) { clearTimeout(iuHoldT); iuHoldT = null; } }, { passive: true });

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

// search: her other names add a hidden result, the "Arquivo da IU" (about her: discography, acting, trivia, quiz)
function iuSecretItem(q) {
  const t = normText(q).trim();
  if (!t || t === "iu" || iuAlias(q) !== "iu") return null;
  return { kind: "secret", label: "💜 Arquivo da IU", sub: "Discografia, atuação, curiosidades e quiz", open: iuOpenAll };
}

// ---------------------------------------------------------------- Arquivo da IU: about her, not about the site
// [year, title, kind, highlight track]
const IU_DISCO = [
  ["2008", "Lost and Found", "Mini-álbum", "Lost Child (미아)"],
  ["2009", "Growing Up", "Álbum", "Boo"],
  ["2009", "IU...IM", "Mini-álbum", "Marshmallow"],
  ["2010", "Real", "Mini-álbum", "Good Day (좋은 날)"],
  ["2011", "Real+", "Single álbum", "Only I Didn't Know (나만 몰랐던 이야기)"],
  ["2011", "Last Fantasy", "Álbum", "You and I (너랑 나)"],
  ["2011", "I□U", "Mini-álbum japonês", ""],
  ["2012", "Good Day", "Single japonês", ""],
  ["2012", "Spring of a Twenty Year Old (스무 살의 봄)", "Single álbum", "Every End of the Day (하루 끝)"],
  ["2012", "You & I", "Single japonês", ""],
  ["2013", "Can You Hear Me?", "Mini-álbum japonês", ""],
  ["2013", "Monday Afternoon", "Single japonês", ""],
  ["2013", "Modern Times", "Álbum", "The Red Shoes (분홍신)"],
  ["2013", "Modern Times – Epilogue", "Álbum", "Friday (금요일에 만나요)"],
  ["2014", "A Flower Bookmark (꽃갈피)", "Regravações", "My Old Story (나의 옛날이야기)"],
  ["2015", "Chat-Shire", "Mini-álbum", "Twenty-three (스물셋)"],
  ["2016", "Smash Hits", "Coletânea (Taiwan)", ""],
  ["2017", "Palette", "Álbum", "Palette (feat. G-Dragon)"],
  ["2017", "A Flower Bookmark 2 (꽃갈피 둘)", "Regravações", "Autumn Morning (가을 아침)"],
  ["2018", "Smash Hits 2 – The Stories Between U & I", "Coletânea (Taiwan)", ""],
  ["2019", "Love Poem", "Mini-álbum", "Blueming"],
  ["2021", "Lilac", "Álbum", "Lilac"],
  ["2021", "Pieces", "Mini-álbum (digital)", "Winter Sleep (겨울잠)"],
  ["2024", "The Winning", "Mini-álbum", "Shopper"],
  ["2025", "A Flower Bookmark 3 (꽃갈피 셋)", "Regravações", "Never Ending Story"],
];
const IU_SINGLES = [
  ["2010", "Nagging (잔소리, com Seulong)"], ["2017", "Through the Night (밤편지)"], ["2017", "Can't Love You Anymore (사랑이 잘, com Oh Hyuk)"],
  ["2018", "BBIBBI (삐삐)"], ["2019", "Love poem"], ["2020", "Eight (feat. SUGA)"], ["2021", "Celebrity"], ["2021", "Coin"],
  ["2021", "Strawberry Moon"], ["2024", "Love wins all"], ["2024", "Holssi (홀씨)"], ["2025", "Bye, Summer"],
  ["2026", "Unknown Planet"], ["2026", "Dear My Crazy Soulmate"],
];
// [year, title, kind, role]
const IU_ACTING = [
  ["2011", "Dream High (드림하이)", "Drama", "Kim Pil-suk"],
  ["2013", "You're the Best, Lee Soon-shin (최고다 이순신)", "Drama", "Lee Soon-shin"],
  ["2013", "Bel Ami (예쁜 남자)", "Drama", "Kim Bo-tong"],
  ["2015", "The Producers (프로듀사)", "Drama", "Cindy"],
  ["2016", "Moon Lovers: Scarlet Heart Ryeo (달의 연인)", "Drama", "Hae Soo"],
  ["2018", "My Mister (나의 아저씨)", "Drama", "Lee Ji-an"],
  ["2019", "Persona (페르소나)", "Filme (Netflix)", "quatro curtas com ela"],
  ["2019", "Hotel del Luna (호텔 델루나)", "Drama", "Jang Man-wol"],
  ["2022", "Broker (브로커)", "Filme", "Moon So-young"],
  ["2023", "Dream (드림)", "Filme", "Lee So-min"],
  ["2025", "When Life Gives You Tangerines (폭싹 속았수다)", "Série (Netflix)", "Oh Ae-sun jovem e Yang Geum-myeong"],
];
const IU_FACTS = [
  "O nome dela é Lee Ji-eun (이지은). Nasceu em 16 de maio de 1993, em Seul.",
  "\"IU\" vem de \"I and You\": eu e você nos tornamos um pela música.",
  "Foi reprovada em cerca de 20 audições, uma delas na JYP, e chegou a cair em golpes de agências falsas antes de entrar na LOEN.",
  "Treinou só cerca de 10 meses antes de estrear. Assinou com a LOEN aos 14 anos, em 2007.",
  "A estreia foi dura: em 18/09/2008, no M Countdown, com \"Lost Child\" (미아). Ela contou que ouviu alguém da plateia xingá-la logo no primeiro verso.",
  "A primeira vitória num programa musical não foi \"Good Day\", e sim \"Nagging\" (잔소리), dueto com Seulong, do 2AM, no Inkigayo, em 27/06/2010.",
  "As três notas altas (3단 고음) de \"Good Day\" (2010) viraram a marca dela e a fizeram ser chamada de \"a irmãzinha da nação\" (국민 여동생).",
  "UAENA (유애나) quer dizer \"U\" (você, o fã) + 애 (amor) + 나 (eu). Vem do nome do antigo fancafe dela e vale nos dois sentidos: os fãs amam a IU, e a IU ama os fãs.",
  "O fã-clube oficial só abriu em 2017, quase 9 anos depois da estreia. Até então, ela fazia fanmeetings sem ter fã-clube oficial.",
  "As doações que ela faz no aniversário e no aniversário de estreia saem no nome \"아이유애나\" (IU + UAENA), em nome dos fãs. Em 2025 foram 200 milhões de wons.",
  "Tem uma trilogia da idade: \"Twenty-three\" (aos 23, 2015), \"Palette\" (aos 25, 2017) e \"Eight\" (aos 28, 2020). Depois, \"Lilac\" (2021) foi a despedida dos 20 anos.",
  "\"dlwlrma\" é 이지금 (Lee Ji-geum) digitado num teclado em inglês, e é o nome do Instagram dela.",
  "Na turnê \"The Golden Hour\" (2022), cantou dentro de um balão de ar quente no Estádio Olímpico de Seul, onde foi a primeira cantora solo a fazer show.",
  "Não tem nenhum senso de direção: já se perdeu no próprio show e no Golden Disc Awards de 2022.",
];
let iuTab = "disco";
function iuOpenAll() {
  iuCloseAll(); iuQuiz = null;
  const m = document.createElement("div"); m.id = "iu-all"; m.className = "sc-back";
  m.innerHTML = `<div class="sc-box iu-all-box" role="dialog" aria-modal="true" aria-labelledby="iu-all-title">
    <div class="a-card-head"><h2 id="iu-all-title">💜 Arquivo da IU</h2><button class="icon-btn a-card-x" type="button" data-iu-all="close" aria-label="Fechar" title="Fechar (Esc)">×</button></div>
    <div class="iu-arch-hero"><span class="iu-arch-photo">${avatarHtml({ type: "artist", name: "IU", label: "IU" })}</span><div><b>IU · Lee Ji-eun (이지은)</b>
      <p>Cantora, compositora e atriz. Nasceu em 16/05/1993 e estreou em 18/09/2008. Fandom: UAENA (유애나).</p></div></div>
    <div class="iu-arch-acts"><button class="btn sm primary" type="button" data-iu-all="card">💜 Gerar card</button><a class="btn sm" href="#artista/IU" data-iu-all="go">IU no Lee Mujin Service</a></div>
    <div class="iu-arch-tabs" role="tablist">${[["disco", "Discografia"], ["acting", "Atuação"], ["facts", "Curiosidades"], ["quiz", "Quiz"]]
      .map(([v, l]) => `<button type="button" role="tab" data-iu-all="tab" data-v="${v}" aria-selected="${iuTab === v}">${l}</button>`).join("")}</div>
    <div class="iu-arch-body" data-iu-body>${iuTabHtml()}</div>
  </div>`;
  document.body.appendChild(m); document.documentElement.classList.add("sc-open");
  m.querySelector('[data-iu-all="close"]').focus();
  iuTabPaint();
}
// covers come from the site's image cache (album = the cover of its highlight track, iTunes); posters from /api/artwork
const iuTitle = (t) => t.replace(/ \(.*\)$/, "").replace(/:.*$/, "");
const iuPosters = {}; // title -> url | null
function iuPosterKind(k) { return /Filme/.test(k) ? "Filme" : /Série/.test(k) ? "Série" : "K-drama"; }
function iuTabPaint() {
  if (typeof hydrateArt === "function") hydrateArt();
  if (iuTab !== "acting") return;
  for (const [, t, k] of IU_ACTING) {
    const name = iuTitle(t); if (name in iuPosters) continue;
    iuPosters[name] = undefined;
    fetch("/api/artwork?" + new URLSearchParams({ poster: "1", kind: iuPosterKind(k), name }))
      .then((r) => (r.ok ? r.json() : null)).then((j) => { iuPosters[name] = j && j.url ? j.url : null; }, () => { delete iuPosters[name]; })
      .finally(() => { const el = document.querySelector(`#iu-all [data-iu-poster="${CSS.escape(name)}"]`); if (el && iuPosters[name]) el.innerHTML = `<img src="${esc(iuPosters[name])}" alt="" loading="lazy">`; });
  }
}
function iuTabHtml() {
  if (iuTab === "acting") return `<ol class="iu-arch-list iu-arch-pics">${IU_ACTING.map(([y, t, k, r]) => { const n = iuTitle(t), u = iuPosters[n];
    return `<li><span class="iu-arch-poster" data-iu-poster="${esc(n)}">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : `<i>${esc(initials(n))}</i>`}</span><div><span class="iu-arch-y">${y}</span><b>${esc(t)}</b><small>${esc(k)} · ${esc(r)}</small></div></li>`; }).join("")}</ol>`;
  if (iuTab === "facts") return `<ul class="iu-arch-facts">${IU_FACTS.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>`;
  if (iuTab === "quiz") return `<div class="iu-quiz" data-iu-quiz>${iuQuizHtml()}</div>`;
  return `<ol class="iu-arch-list iu-arch-pics">${IU_DISCO.map(([y, t, k, h]) => `<li><span class="iu-arch-cover">${avatarHtml({ type: "song", name: h ? iuTitle(h) : iuTitle(t), artist: "IU", label: iuTitle(t) })}</span><div><span class="iu-arch-y">${y}</span><b>${esc(t)}</b><small>${esc(k)}${h ? ` · destaque: ${spotifyLink(iuTitle(h), "IU")}` : ""}</small></div></li>`).join("")}</ol>
    <h3 class="iu-arch-h">Singles marcantes</h3><p class="iu-arch-chips">${IU_SINGLES.map(([y, t]) => `<span>${spotifyLink(t.replace(/ \(.*\)$/, ""), "IU")} <small>${y}</small></span>`).join("")}</p>`;
}
function iuTabSet(v) {
  iuTab = v; const m = $("#iu-all"); if (!m) return;
  for (const b of m.querySelectorAll('[data-iu-all="tab"]')) b.setAttribute("aria-selected", String(b.dataset.v === v));
  m.querySelector("[data-iu-body]").innerHTML = iuTabHtml();
  iuTabPaint();
}

// ---------------------------------------------------------------- Quiz da IU (5 questions drawn from these)
const IU_QUIZ = [
  ["Qual é o nome verdadeiro da IU?", "Lee Ji-eun (이지은)", ["Lee Ji-geum", "Kim Ji-eun", "Park Ji-eun"]],
  ["Qual é o nome do fandom da IU?", "UAENA (유애나)", ["Blink", "Once", "Dear"]],
  ["Em que ano a IU estreou?", "2008", ["2005", "2010", "2012"]],
  ["Qual foi a música de estreia da IU?", "Lost Child (미아)", ["Good Day", "Boo", "Marshmallow"]],
  ["Qual música tem o famoso \"3단 고음\" (as três notas altas)?", "Good Day (좋은 날)", ["Palette", "Blueming", "Celebrity"]],
  ["De onde vem o nome \"IU\"?", "De \"I and You\"", ["Das iniciais do nome dela", "De \"I Understand\"", "Do nome de uma música"]],
  ["O que é \"dlwlrma\"?", "O nome dela (이지금) digitado num teclado em inglês", ["O nome de um álbum", "O nome da gravadora", "Uma música de 2019"]],
  ["Em que dia é o aniversário da IU?", "16 de maio", ["18 de setembro", "24 de dezembro", "1º de março"]],
  ["Qual drama com a IU se passa em Jeju?", "When Life Gives You Tangerines", ["Hotel del Luna", "My Mister", "Moon Lovers"]],
  ["Em qual drama a IU comanda um hotel para fantasmas?", "Hotel del Luna", ["Dream High", "The Producers", "My Mister"]],
  ["Em \"My Mister\", qual é a personagem da IU?", "Lee Ji-an", ["Jang Man-wol", "Hae Soo", "Kim Pil-suk"]],
  ["Qual cantor do BTS produziu e canta em \"Eight\"?", "SUGA", ["RM", "Jin", "V"]],
  ["Com quem a IU canta em \"Palette\"?", "G-Dragon", ["SUGA", "Crush", "Taeyeon"]],
  ["Qual álbum de 2021 tem o nome de uma flor?", "Lilac", ["Palette", "Love Poem", "Modern Times"]],
  ["Qual é o nome dos álbuns de regravações da IU?", "A Flower Bookmark (꽃갈피)", ["Love Poem", "Chat-Shire", "Real"]],
  ["Qual filme de Hirokazu Kore-eda tem a IU no elenco?", "Broker", ["Parasita", "Dream", "Persona"]],
  ["Qual foi a primeira vitória da IU num programa musical?", "Nagging (com Seulong)", ["Good Day", "Lost Child", "You and I"]],
  ["Em que ano o fã-clube oficial da IU abriu?", "2017", ["2008", "2010", "2013"]],
  ["Que música fecha a trilogia da idade, depois de \"Twenty-three\" e \"Palette\"?", "Eight", ["Lilac", "Celebrity", "Blueming"]],
  ["O que quer dizer \"애\" em UAENA (유애나)?", "Amor", ["Você", "Eu", "Sempre"]],
  ["Em que ela cantou no Estádio Olímpico de Seul em 2022?", "Num balão de ar quente", ["Num barco", "Num piano gigante", "Numa roda-gigante"]],
];
const iuShuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const iuQuizMake = () => iuShuffle(IU_QUIZ).slice(0, 5).map(([q, a, w]) => ({ q, a, opts: iuShuffle([a, ...w]) }));
let iuQuiz = null; // { qs, i, score, picked }
const iuQuizBest = () => Number(lsGet("mujin_iu_quiz", "0")) || 0;
function iuQuizHtml() {
  const Q = iuQuiz, best = iuQuizBest();
  if (!Q) return `<p class="iu-quiz-intro">5 perguntas sorteadas sobre a IU: música, dramas e curiosidades.${best ? ` Seu recorde: <b>${best}/5</b>.` : ""}</p><button class="btn sm primary" type="button" data-iu-all="quiz">Fazer o quiz</button>`;
  if (Q.i >= Q.qs.length) {
    const msg = Q.score === 5 ? "UAENA de verdade! 💜" : Q.score >= 3 ? "Muito bem!" : "Dá para melhorar: veja as Curiosidades e tente de novo.";
    return `<p class="iu-quiz-end"><b>${Q.score}/5</b> ${esc(msg)}${best ? ` <small>Recorde: ${best}/5</small>` : ""}</p><button class="btn sm" type="button" data-iu-all="quiz">Jogar de novo</button>`;
  }
  const q = Q.qs[Q.i], done = Q.picked != null;
  return `<h3 class="iu-arch-h">Pergunta ${Q.i + 1} de ${Q.qs.length}</h3><p class="iu-quiz-q">${esc(q.q)}</p>
    <div class="iu-quiz-opts">${q.opts.map((o) => `<button type="button" class="iu-quiz-opt${done ? (o === q.a ? " right" : o === Q.picked ? " wrong" : "") : ""}" data-iu-all="qa" data-v="${esc(o)}"${done ? " disabled" : ""}>${esc(o)}</button>`).join("")}</div>
    ${done ? `<button class="btn sm primary" type="button" data-iu-all="qnext">${Q.i + 1 < Q.qs.length ? "Próxima" : "Ver resultado"}</button>` : ""}`;
}
function iuQuizRender() { const b = document.querySelector("#iu-all [data-iu-quiz]"); if (b) b.innerHTML = iuQuizHtml(); }
function iuQuizAct(act, v) {
  if (act === "quiz") iuQuiz = { qs: iuQuizMake(), i: 0, score: 0, picked: null };
  else if (act === "qa" && iuQuiz && iuQuiz.picked == null) { iuQuiz.picked = v; if (v === iuQuiz.qs[iuQuiz.i].a) iuQuiz.score++; }
  else if (act === "qnext" && iuQuiz) {
    iuQuiz.i++; iuQuiz.picked = null;
    if (iuQuiz.i >= iuQuiz.qs.length) {
      if (iuQuiz.score > iuQuizBest()) lsSet("mujin_iu_quiz", String(iuQuiz.score));
      if (iuQuiz.score === 5) iuFloat(["💜", "🤍", "💜", "✨"], window.innerWidth / 2, window.innerHeight * 0.6, 18);
    }
  }
  iuQuizRender();
  const f = document.querySelector("#iu-all [data-iu-quiz] button:not(:disabled)"); if (f && act !== "qa") f.focus();
}

// the archive as an image: a profile of her, lilac on dark like the other share images (drawn by agShot, agenda-export.js)
function iuCardParts() {
  const albums = IU_DISCO.filter((d) => d[2] === "Álbum"), best = iuQuizBest();
  const html = `<div class="agh-shot-head"><div><p>Central do Tohr · Arquivo da IU</p><h1>IU · 아이유</h1><p class="agh-shot-sub">Lee Ji-eun (이지은) · nascida em 16/05/1993 · estreia em 18/09/2008 · fandom UAENA</p></div><span class="iu-shot-mono">아이유</span></div>
    <div class="iu-shot-nums"><div><b>${new Date().getFullYear() - 2008}</b><small>anos de carreira</small></div><div><b>${albums.length}</b><small>álbuns de estúdio</small></div><div><b>${IU_DISCO.length - albums.length}</b><small>EPs, singles e outros discos</small></div><div><b>${IU_ACTING.length}</b><small>trabalhos como atriz</small></div></div>
    <div class="iu-shot-cols iu-shot-3">
      <div><h3>Álbuns</h3><ol>${albums.map(([y, t]) => `<li><span>${esc(t)}</span><b>${y}</b></li>`).join("")}</ol></div>
      <div><h3>Músicas marcantes</h3><ol>${[["2010", "Good Day"], ...IU_SINGLES.filter(([, t]) => /Night|Eight|Celebrity|Strawberry/.test(t))].slice(0, 5).map(([y, t]) => `<li><span>${esc(t.replace(/ \(.*\)$/, ""))}</span><b>${y}</b></li>`).join("")}</ol></div>
      <div><h3>Como atriz</h3><ol>${IU_ACTING.filter(([, t]) => /Dream High|Moon Lovers|My Mister|Hotel del Luna|Tangerines/.test(t)).map(([y, t]) => `<li><span>${esc(t.replace(/ \(.*\)$/, "").replace(/:.*$/, ""))}</span><b>${y}</b></li>`).join("")}</ol></div>
    </div>
    <p class="iu-shot-line">\"IU\" vem de \"I and You\": eu e você nos tornamos um pela música.${best ? `<br>Meu recorde no Quiz da IU: ${best}/5` : ""}</p>
    <p class="agh-shot-foot"><span>💜 UAENA</span><span>central-do-tohr.vercel.app</span></p>`;
  return { html, name: "Arquivo da IU.png", caption: "💜 IU (아이유): discografia, dramas e curiosidades no Arquivo da IU", url: location.origin + "/#artista/IU" };
}
// her photo as a data url (a picture from another site can't be drawn into the image otherwise); null if it fails
async function iuPhotoData() {
  const cur = typeof art !== "undefined" && art.get(artKey({ type: "artist", name: "IU" }));
  if (!cur || !cur.url) return null;
  try {
    const bl = await (await fetch(cur.url, { mode: "cors" })).blob();
    return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => ok(null); fr.readAsDataURL(bl); });
  } catch (e) { return null; }
}
async function iuShareCard(btn) {
  const parts = iuCardParts(), photo = iuPhotoData();
  const make = async () => { const ph = await photo; return agShot("agh-shot iu-shot", ph ? parts.html.replace('<span class="iu-shot-mono">아이유</span>', `<img class="iu-shot-photo" src="${ph}" alt="">`) : parts.html, parts.name, "#17121f"); };
  if (!isTouch()) { iuCloseAll(); agImgOpen(null, btn, { make, title: "Card da IU", alt: "Arquivo da IU: perfil da IU", caption: parts.caption, url: parts.url }); return; }
  btn.disabled = true; toast("Gerando a imagem…");
  try {
    const img = await make();
    if (agCanShareFile(img.file)) { try { await navigator.share({ files: [img.file], text: parts.caption + "\n" + parts.url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    agDownload(img); toast("Imagem salva.");
  } catch (e) { toast("Não foi possível gerar a imagem agora. Tente de novo."); }
  finally { btn.disabled = false; }
}
function iuCloseAll() { const m = $("#iu-all"); if (m) { m.remove(); document.documentElement.classList.remove("sc-open"); } }
document.addEventListener("click", (ev) => {
  const m = $("#iu-all"); if (!m) return;
  const card = ev.target.closest && ev.target.closest('[data-iu-all="card"]'); if (card) { iuShareCard(card); return; }
  const qz = ev.target.closest && ev.target.closest('[data-iu-all="quiz"], [data-iu-all="qa"], [data-iu-all="qnext"]'); if (qz) { iuQuizAct(qz.dataset.iuAll, qz.dataset.v); return; }
  const tb = ev.target.closest && ev.target.closest('[data-iu-all="tab"]'); if (tb) { iuTabSet(tb.dataset.v); return; }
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
