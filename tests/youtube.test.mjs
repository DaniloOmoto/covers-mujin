// Reading the songs of an episode from its YouTube description (real descriptions of EP.31, EP.238 and EP.30).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChapters, parseTitle, latinName, hasHangul } from "../api/_youtube.js";

const ep238 = `#크러쉬 #Crush
#이무진 #LEEMUJIN

00:00 삐그덕 (Feat. 아이유)
05:09 이런 엔딩 (원곡: 아이유)
18:13 미워 (Ego) (원곡: 크러쉬)
31:24 When You Fall (원곡: 샘킴 (Feat. CHAI))

최상의 라이브로 최고의 만족을 드립니다, ＜리무진서비스＞`;

test("youtube: capítulos com covers, músicas próprias e feats", () => {
  const c = parseChapters(ep238);
  assert.equal(c.length, 4);
  assert.deepEqual(c[0], { time: "00:00", song: "삐그덕", cover: false, artist: null, feats: ["아이유"] });
  assert.deepEqual(c[1], { time: "05:09", song: "이런 엔딩", cover: true, artist: "아이유", feats: [] });
  assert.deepEqual(c[2], { time: "18:13", song: "미워 (Ego)", cover: true, artist: "크러쉬", feats: [] });
  assert.deepEqual(c[3], { time: "31:24", song: "When You Fall", cover: true, artist: "샘킴", feats: ["CHAI"] });
});

test("youtube: outros formatos de linha", () => {
  const c = parseChapters("00:00 black coffee\n06:40 Cookie (원곡: 뉴진스)\n1:14:15 상상\n24:57 GANADARA (원곡: 박재범)\nlinha sem tempo");
  assert.deepEqual(c.map((x) => [x.song, x.cover, x.artist]), [["black coffee", false, null], ["Cookie", true, "뉴진스"], ["상상", false, null], ["GANADARA", true, "박재범"]]);
  assert.equal(c[2].time, "1:14:15");
  assert.deepEqual(parseChapters("03:30 그게 나야 (원곡：김동률)")[0].artist, "김동률"); // full-width colon
  assert.deepEqual(parseChapters(""), []);
});

test("youtube: título do vídeo", () => {
  assert.deepEqual(parseTitle("[리무진서비스] EP.238 크러쉬 | Crush | 삐그덕, 이런 엔딩, 미워 (Ego), When You Fall"), { num: 238, guestKo: "크러쉬", guest: "Crush", isMujin: true });
  assert.deepEqual(parseTitle("[리무진서비스] EP.30 비투비 이창섭 | BTOB LEE CHANGSUB | SURRENDER, 그게 나야"), { num: 30, guestKo: "비투비 이창섭", guest: "BTOB LEE CHANGSUB", isMujin: true });
  assert.equal(parseTitle("크러쉬 Crush - 미워 Ego (Leemujin Service ver.)").num, null);
});

test("youtube: nome romanizado do Deezer", () => {
  assert.equal(latinName([{ name: "박재범 & Ugly Duck" }, { name: "Jay Park" }, { name: "박재범" }]), "Jay Park");
  assert.equal(latinName([{ name: "성시경" }, { name: "Sung Si Kyung" }]), "Sung Si Kyung");
  assert.equal(latinName([{ name: "김건모" }]), null);
  assert.equal(hasHangul("IU"), false);
  assert.equal(hasHangul("아이유"), true);
});

test("youtube: título internacional pelo iTunes", async () => {
  const { pickIntl, cleanIntlTitle } = await import("../api/_youtube.js");
  // 이런 엔딩 (IU): versions by other artists and piano covers are skipped
  assert.deepEqual(pickIntl([{ artistName: "Flow Music", trackName: "Ending Scene [Piano]" }, { artistName: "IU", trackName: "Ending Scene" }], ["IU", "아이유"]), { title: "Ending Scene", artist: "IU" });
  // 비상 (임재범): the Korean-titled versions come first; the remaster and the live one don't count
  assert.deepEqual(pickIntl([{ artistName: "Lim Jae Beum", trackName: "비상 (2021 Remaster Version)" }, { artistName: "Lim Jae Beum", trackName: "비상 (2013 Live Version)" }, { artistName: "Lim Jae Beum", trackName: "The Flight" }], ["Lim Jae Beum", "임재범"]), { title: "The Flight", artist: "Lim Jae Beum" });
  // a duet listed under two names still counts as the artist
  assert.equal(pickIntl([{ artistName: "Kim Dong Ryul", trackName: "That’s How I Am (2021 Remastered)" }], ["Kim Dong Ryul"]).title, "That’s How I Am");
  assert.equal(pickIntl([{ artistName: "SAM KIM", trackName: "When You Fall (feat. CHAI)" }], ["Sam Kim", "샘킴"]).title, "When You Fall");
  // nothing by the artist, or only Korean titles: no suggestion
  assert.equal(pickIntl([{ artistName: "Yoon Jong Shin & Sung Si Kyung", trackName: "내일 할 일" }], ["Sung Si Kyung"]), null);
  assert.equal(pickIntl([{ artistName: "Other", trackName: "Ending Scene" }], ["IU"]), null);
  assert.equal(cleanIntlTitle("Good Day (Instrumental Ver.)"), "Good Day");
});
