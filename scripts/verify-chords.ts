/** Mechanical validation of the whole chord voicing database. Run:
 *  npx tsc scripts/verify-chords.ts --outDir .tmp-verify --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop && node .tmp-verify/scripts/verify-chords.js
 */
import { getAllChords, voicingPcs } from "../src/lib/music/chords";
import { chordPcs, pcName, mod12 } from "../src/lib/music/theory";

/**
 * Essential intervals per quality — tones a real voicing must sound.
 * Real guitar voicings routinely omit the 5th, and extended chords omit
 * lower extensions (9th in 11th chords; 9th/11th in 13th chords).
 */
const ESSENTIAL: Record<string, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  "5": [0, 7],
  "7": [0, 4, 10],
  maj7: [0, 4, 11],
  m7: [0, 3, 10],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  "7sus4": [0, 5, 10],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  aug: [0, 4, 8],
  "6": [0, 4, 9],
  m6: [0, 3, 9],
  add9: [0, 4, 2],
  "9": [0, 4, 10, 2],
  maj9: [0, 4, 11, 2],
  m9: [0, 3, 10, 2],
  "11": [0, 10, 5],
  "13": [0, 4, 10, 9],
};

let bad = 0;
let total = 0;
const chords = getAllChords();

for (const c of chords) {
  const expected = new Set(chordPcs(c.rootPc, c.quality));
  for (const v of c.voicings) {
    total++;
    const sounded = voicingPcs(v).filter((pc) => pc >= 0);
    const soundedSet = new Set(sounded);
    // 1) No wrong notes.
    const wrong = sounded.filter((pc) => !expected.has(pc));
    // 2) Root must be present.
    const hasRoot = soundedSet.has(mod12(c.rootPc));
    // 3) Essential tones present.
    const req = (ESSENTIAL[c.quality] ?? [...expected]).map((i) => mod12(c.rootPc + i));
    const missing = req.filter((pc) => !soundedSet.has(pc));
    if (wrong.length || !hasRoot || missing.length) {
      bad++;
      console.log(
        `${c.symbol.padEnd(8)} [${v.label}] frets=${v.frets.join(",")} ` +
          `sounded=${sounded.map((p) => pcName(p)).join(" ")} ` +
          (wrong.length ? `WRONG=${wrong.map((p) => pcName(p)).join(" ")} ` : "") +
          (!hasRoot ? "NO-ROOT " : "") +
          (missing.length ? `MISSING=${missing.map((p) => pcName(p)).join(" ")}` : "")
      );
    }
  }
}
console.log(`\nChecked ${total} voicings across ${chords.length} chords: ${bad} problems`);
