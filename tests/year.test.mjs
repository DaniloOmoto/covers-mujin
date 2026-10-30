// Retrospectiva: counts only the episodes watched in the lives of that year.
import { test } from "node:test";
import assert from "node:assert/strict";
import { yearStats, liveYears } from "../api/_year.js";

const eps = [
  { id: "a", guest: "IVE Rei", liveDate: "2026-03-01", seq: 1, covers: [{ artist: "IU", song: "Blueming" }, { artist: "IU", song: "Good Day" }, { artist: "Crush", song: "Beautiful" }] },
  { id: "b", guest: "NMIXX", liveDate: "2026-04-10", seq: 2, covers: [{ artist: "IU", song: "Blueming" }, { artist: "Crush", song: "Beautiful" }, { artist: "Zion.T", song: "Beautiful", feat: true }, { artist: "Taeyeon", song: "Fine" }] },
  { id: "c", guest: "ive rei", liveDate: "2026-05-01", seq: 3, covers: [{ artist: "Taeyeon", song: "Fine" }] },
  { id: "d", guest: "Old", liveDate: "2025-12-30", seq: 0, covers: [{ artist: "Crush", song: "Beautiful" }, { artist: "Crush", song: "Beautiful" }, { artist: "Crush", song: "Beautiful" }] },
  { id: "e", guest: "No date", covers: [{ artist: "IU", song: "Blueming" }] },
];

test("retrospectiva: totais, artista, convidado e música do ano", () => {
  const s = yearStats("2026", eps);
  assert.equal(s.episodes, 3);
  assert.equal(s.songs, 7); // feats are not songs
  assert.equal(s.lives, 3);
  assert.equal(s.artists, 4); // IU, Crush, Zion.T, Taeyeon
  assert.deepEqual([s.topArtist.name, s.topArtist.n], ["IU", 3]);
  // "IVE Rei" and "ive rei" are the same guest: 3 + 1 songs
  assert.deepEqual([s.topGuest.name, s.topGuest.n, s.topGuest.eps], ["IVE Rei", 4, 2]);
  // three songs were sung twice: the first one sung wins the tie
  assert.deepEqual([s.topSong.title, s.topSong.artist, s.topSong.n, s.topSong.key], ["Blueming", "IU", 2, "iu|blueming"]);
});

test("retrospectiva: ano sem lives e lista de anos", () => {
  assert.equal(yearStats("2024", eps), null);
  assert.equal(yearStats("abc", eps), null);
  assert.deepEqual(liveYears(eps), ["2026", "2025"]);
  // a year where no song was repeated has no "most repeated song"
  assert.equal(yearStats("2025", [{ liveDate: "2025-01-01", covers: [{ artist: "A", song: "x" }] }]).topSong, null);
});
