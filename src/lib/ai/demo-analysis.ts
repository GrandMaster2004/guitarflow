/**
 * Demo-mode chord analysis generator.
 *
 * Real backend audio analysis is out of scope for this build, so this module
 * produces a DETERMINISTIC, musically-plausible SyncedSongAnalysis from a
 * YouTube video id. The same id always yields the same key, tempo and chord
 * timeline, so the experience feels like a stable "analysis" of that video.
 *
 * The output shape is exactly what a production pipeline would emit, so a
 * real analyzer can replace `generateDemoAnalysis` inside /api/analyze
 * without touching any UI code.
 */

import type { ChordTimelineEvent, SyncedSongAnalysis } from "@/types";
import { diatonicChords, pcName, prefersFlat } from "@/lib/music/theory";
import { getChordBySymbol } from "@/lib/music/chords";

// ---------------------------------------------------------------------------
// Deterministic PRNG (string hash seed + mulberry32)
// ---------------------------------------------------------------------------

/** FNV-1a 32-bit string hash — stable across sessions and platforms. */
function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Tiny fast seeded PRNG returning floats in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Classic progression patterns (scale degrees 1-7 into diatonicChords)
// ---------------------------------------------------------------------------

interface ProgressionPattern {
  name: string;
  /** 4-bar verse loop, as major-scale degrees. */
  verse: number[];
  /** 4-bar chorus loop, as major-scale degrees. */
  chorus: number[];
}

/** Six classic pop/rock progressions. Degrees 1-6 only (vii° avoided). */
const PATTERNS: ProgressionPattern[] = [
  { name: "Axis of Awesome", verse: [1, 5, 6, 4], chorus: [6, 4, 1, 5] },
  { name: "'50s Doo-Wop", verse: [1, 6, 4, 5], chorus: [4, 5, 1, 6] },
  { name: "Pachelbel Canon", verse: [1, 5, 6, 3], chorus: [4, 1, 4, 5] },
  { name: "Emotional Minor", verse: [6, 4, 1, 5], chorus: [1, 5, 6, 4] },
  { name: "Folk Standard", verse: [1, 4, 1, 5], chorus: [4, 1, 5, 1] },
  { name: "Pop-Punk Drive", verse: [1, 5, 4, 5], chorus: [6, 5, 4, 5] },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

/**
 * Build a deterministic demo analysis for a video id.
 *
 * - Key: any of the 12 major keys
 * - Tempo: 70-140 BPM
 * - Timeline: bar-length chord events (4 beats each) covering ~durationSec,
 *   alternating a verse pattern and a chorus pattern every 8 bars.
 *
 * Every chord in the result is guaranteed playable — events whose symbol has
 * no voicing in the chord database are filtered out (in practice the diatonic
 * major/minor chords used here always resolve).
 */
export function generateDemoAnalysis(videoId: string, durationSec = 210): SyncedSongAnalysis {
  const rand = mulberry32(hashString(videoId));

  const keyPc = Math.floor(rand() * 12);
  const tempo = 70 + Math.floor(rand() * 71); // 70-140 BPM
  const pattern = PATTERNS[Math.floor(rand() * PATTERNS.length)];
  const dia = diatonicChords(keyPc);

  const barSec = (60 / tempo) * 4; // one chord per 4/4 bar
  const timeline: ChordTimelineEvent[] = [];
  let t = 0;
  let bar = 0;
  while (t < durationSec - barSec / 2) {
    // Section-like variation: 8 bars of verse, 8 bars of chorus, repeat.
    const inChorus = Math.floor(bar / 8) % 2 === 1;
    const loop = inChorus ? pattern.chorus : pattern.verse;
    const degree = loop[bar % loop.length];
    timeline.push({
      timeSec: round2(t),
      symbol: dia[degree - 1].symbol,
      durationSec: round2(barSec),
    });
    t += barSec;
    bar += 1;
  }

  // Safety net: keep only chords the voicing database can actually play.
  const playable = timeline.filter((ev) => getChordBySymbol(ev.symbol) !== null);

  return {
    videoId,
    title: `Synced chords · ${videoId}`,
    key: `${pcName(keyPc, prefersFlat(keyPc))} major`,
    tempo,
    timeline: playable,
  };
}

// ---------------------------------------------------------------------------
// Bundled offline demo song
// ---------------------------------------------------------------------------

/**
 * "House of the Rising Sun" progression in 6/8 — the classic Am arpeggio
 * study. Fully offline: no video, the player drives a local clock and can
 * strum each chord through the audio engine.
 */
function buildDemoSong(): SyncedSongAnalysis {
  // 6/8 feel: ~52 dotted-quarter BPM -> one 6/8 bar lasts ~2.3s.
  const BAR = 2.3;
  const LOOP = ["Am", "C", "D", "F", "Am", "E", "Am", "E"];
  const timeline: ChordTimelineEvent[] = [];
  let t = 0;
  const push = (symbol: string, dur: number) => {
    timeline.push({ timeSec: round2(t), symbol, durationSec: round2(dur) });
    t += dur;
  };

  push("Am", BAR); // pickup bar
  for (let rep = 0; rep < 5; rep++) {
    for (const symbol of LOOP) push(symbol, BAR);
  }
  push("Am", BAR * 2); // final hold

  return {
    videoId: "demo-house-rising",
    title: "Demo: House of the Rising Sun progression",
    key: "A minor",
    tempo: 78, // felt pulse for the beat indicator
    timeline: timeline.filter((ev) => getChordBySymbol(ev.symbol) !== null),
  };
}

export const DEMO_SONG: SyncedSongAnalysis = buildDemoSong();
