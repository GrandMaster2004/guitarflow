/** Mechanical validation of the song library. Run:
 *  npx tsc scripts/verify-songs.ts --outDir .tmp-verify --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop && node .tmp-verify/scripts/verify-songs.js
 */
import { SONGS } from "../src/lib/data/songs";
import { getChordBySymbol } from "../src/lib/music/chords";
import { transposeSymbol } from "../src/lib/music/theory";

let problems = 0;
const slugs = new Set<string>();

for (const song of SONGS) {
  const where = song.slug;
  if (slugs.has(song.slug)) {
    problems++;
    console.log(`${where}: duplicate slug`);
  }
  slugs.add(song.slug);

  // Every chord in the header list must resolve to a playable voicing,
  // including after a few semitones of transposition either way.
  for (const c of song.chords) {
    if (!getChordBySymbol(c)) {
      problems++;
      console.log(`${where}: header chord "${c}" has no voicing`);
    }
    for (const t of [-3, -2, -1, 1, 2, 3]) {
      const tc = transposeSymbol(c, t);
      if (!getChordBySymbol(tc)) {
        problems++;
        console.log(`${where}: "${c}" transposed ${t} -> "${tc}" has no voicing`);
      }
    }
  }

  const used = new Set<string>();
  for (const section of song.sections) {
    for (const line of section.lines) {
      let prev = -1;
      for (const anchor of line.chords) {
        used.add(anchor.symbol);
        if (anchor.at < 0 || anchor.at > line.lyric.length) {
          problems++;
          console.log(`${where} [${section.name}]: anchor "${anchor.symbol}"@${anchor.at} outside lyric (len ${line.lyric.length}): "${line.lyric}"`);
        }
        if (anchor.at <= prev) {
          problems++;
          console.log(`${where} [${section.name}]: anchors out of order at ${anchor.at} in "${line.lyric}"`);
        }
        // Mid-word anchors are fine: the renderer snaps them to word starts.
        prev = anchor.at;
        if (!getChordBySymbol(anchor.symbol)) {
          problems++;
          console.log(`${where} [${section.name}]: lyric chord "${anchor.symbol}" has no voicing`);
        }
      }
    }
  }

  // Header chord list should cover every chord used in the lyrics.
  for (const c of used) {
    if (!song.chords.includes(c)) {
      problems++;
      console.log(`${where}: lyric uses "${c}" but header chords list omits it`);
    }
  }
}

console.log(`\nChecked ${SONGS.length} songs: ${problems} problems`);
