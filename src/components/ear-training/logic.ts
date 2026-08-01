/**
 * Ear training question generation. Pure functions — no React, no audio.
 * Playback data is precomputed per question so replays sound identical.
 */

import {
  CHORD_QUALITIES,
  INTERVAL_FULL_NAMES,
  chordPcs,
  chordSymbol,
  diatonicChords,
  midiToName,
  mod12,
  pcName,
  prefersFlat,
  type ChordQuality,
} from "@/lib/music/theory";

export type GameMode = "intervals" | "chord-quality" | "progressions";
export type Difficulty = "easy" | "medium" | "hard";

export const ROUND_LENGTH = 10;

export type Playback =
  | { kind: "melodic"; midi: number[] }
  | { kind: "harmonic"; midi: number[] }
  | { kind: "progression"; chords: number[][] };

export interface AnswerOption {
  id: string;
  label: string;
}

export interface EarQuestion {
  playback: Playback;
  options: AnswerOption[];
  answerId: string;
  answerLabel: string;
  /** One-line character description of the correct answer. */
  explanation: string;
  /** The concrete notes/symbol/key behind this question, shown in feedback. */
  detail: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pickFrom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---------------------------------------------------------------------------
// Intervals
// ---------------------------------------------------------------------------

const INTERVAL_POOLS: Record<Difficulty, number[]> = {
  easy: [0, 4, 7, 12],
  medium: [0, 3, 4, 5, 7, 9, 10, 12],
  hard: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
};

const INTERVAL_FLAVOR: Record<number, string> = {
  0: "Unison is the very same pitch played twice.",
  1: "A minor 2nd is the tightest, most dissonant step — think the Jaws theme.",
  2: "A major 2nd is a friendly whole step, like the start of a major scale.",
  3: "A minor 3rd sounds dark and wistful — the heart of minor chords.",
  4: "A major third sounds bright and happy — the heart of major chords.",
  5: "A perfect 4th sounds open and noble, like “Here Comes the Bride”.",
  6: "The tritone is maximally tense — medieval monks called it the devil's interval.",
  7: "A perfect 5th is strong and hollow, like the Star Wars theme.",
  8: "A minor 6th sounds bittersweet and cinematic.",
  9: "A major 6th leaps warmly, like the old NBC chimes.",
  10: "A minor 7th sounds jazzy and unresolved.",
  11: "A major 7th is dreamy, with a gentle dissonant rub at the top.",
  12: "An octave is the same note again, higher — “Somewhere Over the Rainbow”.",
};

function makeIntervalQuestion(difficulty: Difficulty, avoidAnswer?: string): EarQuestion {
  const pool = INTERVAL_POOLS[difficulty];
  let semitones = pickFrom(pool);
  if (avoidAnswer !== undefined && String(semitones) === avoidAnswer) semitones = pickFrom(pool);
  const root = randInt(48, 67);
  const notes = [root, root + semitones];
  // On Hard, half the questions play both notes at once (except unison).
  const harmonic = difficulty === "hard" && semitones !== 0 && Math.random() < 0.5;
  return {
    playback: harmonic ? { kind: "harmonic", midi: notes } : { kind: "melodic", midi: notes },
    options: pool.map((s) => ({ id: String(s), label: INTERVAL_FULL_NAMES[s] })),
    answerId: String(semitones),
    answerLabel: INTERVAL_FULL_NAMES[semitones],
    explanation: INTERVAL_FLAVOR[semitones],
    detail: `${midiToName(root)} → ${midiToName(root + semitones)}${harmonic ? " (played together)" : ""}`,
  };
}

// ---------------------------------------------------------------------------
// Chord quality
// ---------------------------------------------------------------------------

const QUALITY_POOLS: Record<Difficulty, ChordQuality[]> = {
  easy: ["major", "minor"],
  medium: ["major", "minor", "7", "maj7", "m7"],
  hard: ["major", "minor", "7", "maj7", "m7", "sus2", "sus4", "dim", "aug"],
};

const QUALITY_FLAVOR: Partial<Record<ChordQuality, string>> = {
  major: "Major chords sound bright, stable, and happy.",
  minor: "Minor chords sound sad, moody, and introspective.",
  "7": "Dominant 7ths sound bluesy and restless — they want to resolve somewhere.",
  maj7: "Major 7ths sound dreamy and mellow — bossa nova warmth.",
  m7: "Minor 7ths sound smooth and soulful — softer than plain minor.",
  sus2: "Sus2 chords sound open and airy — the 3rd is swapped for a 2nd.",
  sus4: "Sus4 chords feel suspended mid-air, begging to resolve.",
  dim: "Diminished chords sound tense and unstable — horror-movie stingers.",
  aug: "Augmented chords sound eerie and dreamlike — nothing feels settled.",
};

function makeQualityQuestion(difficulty: Difficulty, avoidAnswer?: string): EarQuestion {
  const pool = QUALITY_POOLS[difficulty];
  let quality = pickFrom(pool);
  if (avoidAnswer !== undefined && quality === avoidAnswer) quality = pickFrom(pool);
  const rootMidi = randInt(48, 59); // C3..B3
  const rootPc = mod12(rootMidi);
  const midi = chordPcs(rootPc, quality).map((pc) => rootMidi + mod12(pc - rootPc));
  return {
    playback: { kind: "harmonic", midi },
    options: pool.map((q) => ({ id: q, label: CHORD_QUALITIES[q].name })),
    answerId: quality,
    answerLabel: CHORD_QUALITIES[quality].name,
    explanation: QUALITY_FLAVOR[quality] ?? "",
    detail: `The chord was ${chordSymbol(rootPc, quality)}`,
  };
}

// ---------------------------------------------------------------------------
// Progressions
// ---------------------------------------------------------------------------

interface ProgressionDef {
  id: string;
  /** 0-indexed scale degrees. */
  degrees: number[];
  flavor: string;
}

const PROGRESSION_DEFS: ProgressionDef[] = [
  {
    id: "I-IV-V-I",
    degrees: [0, 3, 4, 0],
    flavor: "The classic three-chord loop — home, away, tension, home.",
  },
  {
    id: "I-V-vi-IV",
    degrees: [0, 4, 5, 3],
    flavor: "The modern pop anthem progression — hundreds of hits ride these four chords.",
  },
  {
    id: "I-vi-IV-V",
    degrees: [0, 5, 3, 4],
    flavor: "The 50s doo-wop progression — instant slow-dance nostalgia.",
  },
  {
    id: "ii-V-I-vi",
    degrees: [1, 4, 0, 5],
    flavor: "The jazz turnaround — smooth voice-leading that circles back home.",
  },
  {
    id: "I-iii-IV-V",
    degrees: [0, 2, 3, 4],
    flavor: "A gentle climb — the dreamy iii chord adds color on the way up.",
  },
  {
    id: "vi-IV-I-V",
    degrees: [5, 3, 0, 4],
    flavor: "Starts on the minor vi — emotional, cinematic pop.",
  },
];

const PROGRESSION_POOLS: Record<Difficulty, ProgressionDef[]> = {
  easy: PROGRESSION_DEFS.slice(0, 3),
  medium: PROGRESSION_DEFS.slice(0, 5),
  hard: PROGRESSION_DEFS,
};

const ROMANS = diatonicChords(0).map((d) => d.roman);

export function progressionLabel(degrees: number[]): string {
  return degrees.map((d) => ROMANS[d]).join(" – ");
}

function makeProgressionQuestion(difficulty: Difficulty, avoidAnswer?: string): EarQuestion {
  const pool = PROGRESSION_POOLS[difficulty];
  let def = pickFrom(pool);
  if (avoidAnswer !== undefined && def.id === avoidAnswer) def = pickFrom(pool);
  const keyPc = randInt(0, 11);
  const dia = diatonicChords(keyPc);
  const chords = def.degrees.map((deg) => {
    const c = dia[deg];
    const rootMidi = 48 + mod12(c.rootPc); // root in C3..B3
    const upper = chordPcs(c.rootPc, c.quality).map((pc) => rootMidi + mod12(pc - c.rootPc));
    return [rootMidi - 12, ...upper]; // add a bass root an octave below
  });
  const keyName = pcName(keyPc, prefersFlat(keyPc));
  return {
    playback: { kind: "progression", chords },
    options: pool.map((p) => ({ id: p.id, label: progressionLabel(p.degrees) })),
    answerId: def.id,
    answerLabel: progressionLabel(def.degrees),
    explanation: def.flavor,
    detail: `Played in the key of ${keyName} major`,
  };
}

// ---------------------------------------------------------------------------
// Round assembly
// ---------------------------------------------------------------------------

export function makeQuestion(mode: GameMode, difficulty: Difficulty, avoidAnswer?: string): EarQuestion {
  if (mode === "intervals") return makeIntervalQuestion(difficulty, avoidAnswer);
  if (mode === "chord-quality") return makeQualityQuestion(difficulty, avoidAnswer);
  return makeProgressionQuestion(difficulty, avoidAnswer);
}

/** Build a full round, discouraging back-to-back identical answers. */
export function makeRound(mode: GameMode, difficulty: Difficulty): EarQuestion[] {
  const out: EarQuestion[] = [];
  for (let i = 0; i < ROUND_LENGTH; i++) {
    out.push(makeQuestion(mode, difficulty, out[i - 1]?.answerId));
  }
  return out;
}
