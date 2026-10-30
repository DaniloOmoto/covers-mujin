// ---------- hidden things about IU (아이유, Lee Ji-eun) ----------
// Spoilers for whoever maintains the site (the README lists them too):
//  • type "iu" or "dlwlrma" anywhere (her Instagram name; it is 이지금 typed on an English keyboard) -> purple hearts
//  • type "uaena" (her fandom, 유애나) or "lilac" (her 2021 song) -> the site turns lilac, saved in this browser until it is turned off (type it again, or click the badge)
//  • on IU's artist page, click her photo three times -> the "3단 고음" of 좋은 날 (Good Day, 2010): notes float up and
//    the excerpt in assets/audio plays (three clicks again stop it)
//  • on 16/05 (her birthday, 1993) and 18/09 (debut with 미아 "Lost Child", 2008) a small note shows in the top bar
//  • the search understands 아이유, 이지은, Lee Ji-eun and dlwlrma as IU
//  • a message in the browser console
const IU_ALIASES = ["아이유", "이지은", "lee ji eun", "lee jieun", "dlwlrma", "이지금", "uaena", "유애나"];
let iuAliasSet = null; // compared after normText, which also splits Korean syllables into letters
const iuAlias = (q) => { iuAliasSet = iuAliasSet || new Set(IU_ALIASES.map((x) => normText(x))); return iuAliasSet.has(normText(q).trim().replace(/-/g, " ")) ? "iu" : q; };
const iuCalm = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

// little things floating up from a point (hearts, notes)
function iuFloat(chars, x, y, n) {
  if (iuCalm()) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "iu-float"; s.setAttribute("aria-hidden", "true");
    s.textContent = chars[i % chars.length];
    s.style.left = x + (Math.random() - 0.5) * 160 + "px";
    s.style.top = y + (Math.random() - 0.5) * 40 + "px";
    s.style.animationDelay = (i * 70) + "ms";
    s.style.fontSize = 16 + Math.round(Math.random() * 16) + "px";
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 2600 + i * 70);
  }
}

// words typed outside of the text fields
let iuTyped = "";
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.key.length !== 1) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((ev.target && ev.target.tagName) || "") || (ev.target && ev.target.isContentEditable)) return;
  iuTyped = (iuTyped + ev.key.toLowerCase()).slice(-12);
  if (iuTyped.endsWith("dlwlrma")) {
    iuTyped = "";
    iuFloat(["💜", "🤍", "💜", "✨"], window.innerWidth / 2, window.innerHeight * 0.7, 22);
    toast("💜 dlwlrma! É 이지금 digitado no teclado em inglês. Achou um segredo da IU.");
  } else if (iuTyped.endsWith("iu")) {
    iuTyped = "";
    iuFloat(["💜", "🤍", "💜", "✨"], window.innerWidth / 2, window.innerHeight * 0.7, 16);
    toast("💜 IU! Tente também dlwlrma ou uaena.");
  } else if (iuTyped.endsWith("uaena") || iuTyped.endsWith("lilac")) {
    const word = iuTyped.endsWith("lilac") ? "lilac" : "uaena";
    iuTyped = "";
    const on = iuMode(!document.documentElement.hasAttribute("data-iu"));
    if (on) iuFloat(word === "lilac" ? ["🌸", "💜", "🌸"] : ["💜"], window.innerWidth / 2, window.innerHeight * 0.7, word === "lilac" ? 16 : 10);
    toast(!on ? "Modo UAENA desligado." : word === "lilac" ? "🌸 LILAC (2021)! O site ficou lilás 💜 (digite lilac de novo para desligar)" : "Modo UAENA ligado 💜 (digite uaena de novo para desligar)");
  }
});

// lilac mode: the colors come from css (:root[data-iu]); a badge in the top bar shows it is on and turns it off
function iuMode(on) {
  document.documentElement.toggleAttribute("data-iu", on);
  lsSet("mujin_uaena", on ? "1" : "");
  let b = document.querySelector(".iu-mode");
  if (on && !b) {
    b = document.createElement("button"); b.type = "button"; b.className = "iu-mode"; b.textContent = "💜 Modo UAENA";
    b.title = "Clique para desligar"; b.addEventListener("click", () => { iuMode(false); toast("Modo UAENA desligado."); });
    const crumbs = $(".crumbs"); if (crumbs) crumbs.insertBefore(b, $("#gs-open"));
  } else if (!on && b) b.remove();
  return on;
}

// the high note itself: a 28-second excerpt of 좋은 날 (assets/audio), loaded only when asked.
// Three clicks again while it plays stop it. If the file can't play, the browser makes three rising notes instead.
let iuAudio = null;
function iuPlayHighNote() {
  if (iuAudio && !iuAudio.paused) { iuAudio.pause(); iuAudio.currentTime = 0; toast("Pausado."); return false; }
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
  if (!iuPlayHighNote()) return; // it was playing: stopped
  const r = av.getBoundingClientRect();
  // three notes, each one higher: the famous three-step high note
  ["♪", "♫", "♬"].forEach((c, i) => setTimeout(() => iuFloat([c], r.left + r.width / 2 + (i - 1) * 40, r.top - i * 30, 3), i * 380));
  av.classList.add("iu-sing"); setTimeout(() => av.classList.remove("iu-sing"), 1300);
  toast("🎤 3단 고음! As três notas altas seguidas de 좋은 날 (Good Day, 2010). Três cliques de novo para parar.");
});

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
if (lsGet("mujin_uaena", "") === "1") iuMode(true);

try {
  console.log("%c💜 IU · 아이유 · dlwlrma", "color:#a78bfa;font-size:16px;font-weight:700");
  console.log("Tem segredos da IU escondidos neste site. Tente digitar o nome do Instagram dela em qualquer lugar da página.");
} catch (e) {}
