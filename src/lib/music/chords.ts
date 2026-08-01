/**
 * GuitarFlow chord voicing database.
 *
 * Voicings combine a curated library of open-position chords (accurate,
 * beginner-verified fingerings) with movable barre shapes (E-shape, A-shape,
 * and friends) that generate voicings for every root x quality combination.
 *
 * Fret arrays are ordered low E (6th string) -> high E (1st string).
 * -1 = muted, 0 = open. Finger numbers: 1=index 2=middle 3=ring 4=pinky.
 */

import {
  ChordQuality,
  CHORD_QUALITIES,
  ALL_QUALITIES,
  chordSymbol,
  chordNoteNames,
  fretToMidi,
  fretToPc,
  intervalLabel,
  mod12,
  parseChordSymbol,
  pcName,
  prefersFlat,
} from "./theory";

export type Difficulty = "beginner" | "intermediate" | "advanced";

export interface Barre {
  /** Fret the barre is on (absolute). */
  fret: number;
  /** String indexes covered, low E = 0 ... high e = 5. */
  fromString: number;
  toString: number;
  finger: number;
}

export interface ChordVoicing {
  /** Frets per string, low E -> high e. -1 muted, 0 open. */
  frets: number[];
  /** Finger per string, 0 = none (open/muted). */
  fingers: number[];
  /** First fret shown on the diagram (1 for open position). */
  baseFret: number;
  barres: Barre[];
  /** Label like "Open", "E-shape barre", "A-shape barre". */
  label: string;
  difficulty: Difficulty;
}

export interface ChordDefinition {
  /** Stable id like "C-major", "Fs-m7" (# encoded as s). */
  id: string;
  symbol: string;
  rootPc: number;
  quality: ChordQuality;
  qualityName: string;
  notes: string[];
  intervals: string[];
  voicings: ChordVoicing[];
  difficulty: Difficulty;
  category: string;
  commonMistakes: string[];
  usedIn: string[];
  related: string[]; // chord ids
}

// ---------------------------------------------------------------------------
// Curated open chords
// ---------------------------------------------------------------------------

interface OpenChordSpec {
  root: string;
  quality: ChordQuality;
  frets: number[];
  fingers: number[];
  barres?: Barre[];
  difficulty?: Difficulty;
}

const OPEN_CHORDS: OpenChordSpec[] = [
  // Majors
  { root: "C", quality: "major", frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  { root: "A", quality: "major", frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  { root: "G", quality: "major", frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  { root: "E", quality: "major", frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  { root: "D", quality: "major", frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  // Minors
  { root: "A", quality: "minor", frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  { root: "E", quality: "minor", frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  { root: "D", quality: "minor", frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  // Dominant 7ths
  { root: "C", quality: "7", frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },
  { root: "A", quality: "7", frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] },
  { root: "G", quality: "7", frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  { root: "E", quality: "7", frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  { root: "D", quality: "7", frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  { root: "B", quality: "7", frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },
  // Major 7ths
  { root: "C", quality: "maj7", frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
  { root: "A", quality: "maj7", frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 2, 1, 3, 0] },
  { root: "G", quality: "maj7", frets: [3, 2, 0, 0, 0, 2], fingers: [3, 1, 0, 0, 0, 2] },
  { root: "E", quality: "maj7", frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] },
  { root: "D", quality: "maj7", frets: [-1, -1, 0, 2, 2, 2], fingers: [0, 0, 0, 1, 1, 1], barres: [{ fret: 2, fromString: 3, toString: 5, finger: 1 }] },
  { root: "F", quality: "maj7", frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
  // Minor 7ths
  { root: "A", quality: "m7", frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
  { root: "E", quality: "m7", frets: [0, 2, 0, 0, 0, 0], fingers: [0, 2, 0, 0, 0, 0] },
  { root: "D", quality: "m7", frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], barres: [{ fret: 1, fromString: 4, toString: 5, finger: 1 }] },
  // Sus chords
  { root: "A", quality: "sus2", frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0] },
  { root: "D", quality: "sus2", frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0] },
  { root: "E", quality: "sus4", frets: [0, 2, 2, 2, 0, 0], fingers: [0, 1, 2, 3, 0, 0] },
  { root: "A", quality: "sus4", frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0] },
  { root: "D", quality: "sus4", frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3] },
  // Power chords (open)
  { root: "E", quality: "5", frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 2, 0, 0, 0] },
  { root: "A", quality: "5", frets: [-1, 0, 2, 2, -1, -1], fingers: [0, 0, 1, 2, 0, 0] },
  { root: "D", quality: "5", frets: [-1, -1, 0, 2, 3, -1], fingers: [0, 0, 0, 1, 2, 0] },
  // Extended / color chords
  { root: "C", quality: "add9", frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 2, 1, 0, 3, 0] },
  { root: "E", quality: "add9", frets: [0, 2, 2, 1, 0, 2], fingers: [0, 2, 3, 1, 0, 4] },
  { root: "A", quality: "add9", frets: [-1, 0, 2, 4, 2, 0], fingers: [0, 0, 1, 3, 2, 0] },
  { root: "C", quality: "6", frets: [-1, 3, 2, 2, 1, 0], fingers: [0, 4, 2, 3, 1, 0] },
  { root: "G", quality: "6", frets: [3, 2, 0, 0, 0, 0], fingers: [2, 1, 0, 0, 0, 0] },
  { root: "A", quality: "6", frets: [-1, 0, 2, 2, 2, 2], fingers: [0, 0, 1, 1, 1, 1], barres: [{ fret: 2, fromString: 2, toString: 5, finger: 1 }] },
  { root: "E", quality: "m6", frets: [0, 2, 2, 0, 2, 0], fingers: [0, 1, 2, 0, 3, 0] },
  { root: "A", quality: "m6", frets: [-1, 0, 2, 2, 1, 2], fingers: [0, 0, 2, 3, 1, 4] },
  { root: "A", quality: "9", frets: [-1, 0, 2, 4, 2, 3], fingers: [0, 0, 1, 3, 1, 2], difficulty: "advanced" },
  { root: "E", quality: "9", frets: [0, 2, 0, 1, 0, 2], fingers: [0, 2, 0, 1, 0, 3] },
  { root: "C", quality: "9", frets: [-1, 3, 2, 3, 3, 3], fingers: [0, 2, 1, 3, 3, 3], barres: [{ fret: 3, fromString: 3, toString: 5, finger: 3 }], difficulty: "advanced" },
  { root: "A", quality: "7sus4", frets: [-1, 0, 2, 0, 3, 0], fingers: [0, 0, 1, 0, 3, 0] },
  { root: "E", quality: "7sus4", frets: [0, 2, 0, 2, 0, 0], fingers: [0, 1, 0, 2, 0, 0] },
  { root: "D", quality: "aug", frets: [-1, -1, 0, 3, 3, 2], fingers: [0, 0, 0, 2, 3, 1] },
  { root: "A", quality: "aug", frets: [-1, 0, 3, 2, 2, 1], fingers: [0, 0, 4, 2, 3, 1] },
  { root: "E", quality: "aug", frets: [0, 3, 2, 1, 1, 0], fingers: [0, 4, 3, 1, 2, 0] },
  { root: "D", quality: "dim", frets: [-1, -1, 0, 1, 3, 1], fingers: [0, 0, 0, 1, 3, 2] },
  { root: "B", quality: "dim", frets: [-1, 2, 3, 4, 3, -1], fingers: [0, 1, 2, 4, 3, 0], difficulty: "advanced" },
  { root: "D", quality: "dim7", frets: [-1, -1, 0, 1, 0, 1], fingers: [0, 0, 0, 1, 0, 2] },
  { root: "B", quality: "m7b5", frets: [-1, 2, 3, 2, 3, -1], fingers: [0, 1, 3, 2, 4, 0], difficulty: "advanced" },
  { root: "A", quality: "m9", frets: [-1, 0, 5, 5, 0, 0], fingers: [0, 0, 3, 4, 0, 0], difficulty: "advanced" },
  { root: "C", quality: "maj9", frets: [-1, 3, 2, 4, 3, 0], fingers: [0, 2, 1, 4, 3, 0] },
  { root: "G", quality: "13", frets: [3, 2, 3, 0, 0, 0], fingers: [2, 1, 3, 0, 0, 0], difficulty: "advanced" },
  { root: "A", quality: "11", frets: [-1, 0, 0, 0, 2, 0], fingers: [0, 0, 0, 0, 1, 0] },
];

// ---------------------------------------------------------------------------
// Movable barre shapes
// ---------------------------------------------------------------------------

interface MovableShape {
  /** Which string carries the root: 0 = low E (E-shapes), 1 = A (A-shapes). */
  rootString: 0 | 1;
  quality: ChordQuality;
  /** Fret offsets relative to the shape's base fret. -1 = muted. */
  offsets: number[];
  fingers: number[];
  /** Barre covering, relative: [fromString, toString]. */
  barre?: [number, number];
  /** Fret offset of the barre from the base fret (default 0). */
  barreFretOffset?: number;
  /**
   * How many frets ABOVE the base fret the root sits on the root string
   * (default 0 — root at the base/barre fret). Lets shapes like the classic
   * 9th chord place chord tones below the root fret.
   */
  rootFretOffset?: number;
  label: string;
}

const MOVABLE_SHAPES: MovableShape[] = [
  // E-shapes (root on 6th string)
  { rootString: 0, quality: "major", offsets: [0, 2, 2, 1, 0, 0], fingers: [1, 3, 4, 2, 1, 1], barre: [0, 5], label: "E-shape barre" },
  { rootString: 0, quality: "minor", offsets: [0, 2, 2, 0, 0, 0], fingers: [1, 3, 4, 1, 1, 1], barre: [0, 5], label: "Em-shape barre" },
  { rootString: 0, quality: "7", offsets: [0, 2, 0, 1, 0, 0], fingers: [1, 3, 1, 2, 1, 1], barre: [0, 5], label: "E7-shape barre" },
  { rootString: 0, quality: "m7", offsets: [0, 2, 0, 0, 0, 0], fingers: [1, 3, 1, 1, 1, 1], barre: [0, 5], label: "Em7-shape barre" },
  { rootString: 0, quality: "maj7", offsets: [0, -1, 1, 1, 0, -1], fingers: [1, 0, 3, 4, 2, 0], label: "Emaj7-shape" },
  { rootString: 0, quality: "sus4", offsets: [0, 2, 2, 2, 0, 0], fingers: [1, 2, 3, 4, 1, 1], barre: [0, 5], label: "Esus4-shape barre" },
  { rootString: 0, quality: "7sus4", offsets: [0, 2, 0, 2, 0, 0], fingers: [1, 3, 1, 4, 1, 1], barre: [0, 5], label: "E7sus4-shape barre" },
  { rootString: 0, quality: "5", offsets: [0, 2, 2, -1, -1, -1], fingers: [1, 3, 4, 0, 0, 0], label: "Power chord (6th string)" },
  { rootString: 0, quality: "m6", offsets: [0, -1, 2, 0, 2, -1], fingers: [1, 0, 3, 1, 4, 0], label: "Em6-shape" },
  { rootString: 0, quality: "9", offsets: [0, -1, 0, 1, 0, 2], fingers: [1, 0, 1, 2, 1, 4], barre: [0, 4], label: "E9-shape" },
  { rootString: 0, quality: "13", offsets: [0, -1, 0, 1, 2, 2], fingers: [1, 0, 1, 2, 3, 4], label: "13-shape (6th string)" },
  // A-shapes (root on 5th string)
  { rootString: 1, quality: "major", offsets: [-1, 0, 2, 2, 2, 0], fingers: [0, 1, 3, 3, 3, 1], barre: [1, 5], label: "A-shape barre" },
  { rootString: 1, quality: "minor", offsets: [-1, 0, 2, 2, 1, 0], fingers: [0, 1, 3, 4, 2, 1], barre: [1, 5], label: "Am-shape barre" },
  { rootString: 1, quality: "7", offsets: [-1, 0, 2, 0, 2, 0], fingers: [0, 1, 3, 1, 4, 1], barre: [1, 5], label: "A7-shape barre" },
  { rootString: 1, quality: "m7", offsets: [-1, 0, 2, 0, 1, 0], fingers: [0, 1, 3, 1, 2, 1], barre: [1, 5], label: "Am7-shape barre" },
  { rootString: 1, quality: "maj7", offsets: [-1, 0, 2, 1, 2, 0], fingers: [0, 1, 3, 2, 4, 1], barre: [1, 5], label: "Amaj7-shape barre" },
  { rootString: 1, quality: "sus2", offsets: [-1, 0, 2, 2, 0, 0], fingers: [0, 1, 3, 4, 1, 1], barre: [1, 5], label: "Asus2-shape barre" },
  { rootString: 1, quality: "sus4", offsets: [-1, 0, 2, 2, 3, 0], fingers: [0, 1, 2, 3, 4, 1], barre: [1, 5], label: "Asus4-shape barre" },
  { rootString: 1, quality: "5", offsets: [-1, 0, 2, 2, -1, -1], fingers: [0, 1, 3, 4, 0, 0], label: "Power chord (5th string)" },
  { rootString: 1, quality: "6", offsets: [-1, 0, 2, 2, 2, 2], fingers: [0, 1, 3, 3, 3, 3], barre: [1, 5], label: "A6-shape barre" },
  { rootString: 1, quality: "m6", offsets: [-1, 0, 2, 2, 1, 2], fingers: [0, 1, 3, 3, 2, 4], label: "Am6-shape" },
  { rootString: 1, quality: "add9", offsets: [-1, 0, 2, 4, 2, -1], fingers: [0, 1, 2, 4, 3, 0], label: "Add9-shape (5th string)" },
  { rootString: 1, quality: "9", offsets: [-1, 1, 0, 1, 1, 1], rootFretOffset: 1, fingers: [0, 2, 1, 3, 3, 3], barre: [3, 5], barreFretOffset: 1, label: "9-shape (5th string)" },
  { rootString: 1, quality: "m9", offsets: [-1, 2, 0, 2, 2, 2], rootFretOffset: 2, fingers: [0, 2, 1, 3, 3, 3], barre: [3, 5], barreFretOffset: 2, label: "m9-shape (5th string)" },
  { rootString: 1, quality: "maj9", offsets: [-1, 1, 0, 2, 1, -1], rootFretOffset: 1, fingers: [0, 2, 1, 4, 3, 0], label: "Maj9-shape (5th string)" },
  { rootString: 1, quality: "dim", offsets: [-1, 0, 1, 2, 1, -1], fingers: [0, 1, 2, 4, 3, 0], label: "Dim-shape (5th string)" },
  { rootString: 1, quality: "dim7", offsets: [-1, 1, 2, 0, 2, -1], rootFretOffset: 1, fingers: [0, 2, 3, 1, 4, 0], label: "Dim7-shape (5th string)" },
  { rootString: 1, quality: "m7b5", offsets: [-1, 0, 1, 0, 1, -1], fingers: [0, 1, 3, 2, 4, 0], label: "m7b5-shape (5th string)" },
  { rootString: 1, quality: "aug", offsets: [-1, 0, 3, 2, 2, 1], fingers: [0, 1, 4, 2, 3, 1], label: "Aug-shape (5th string)" },
  { rootString: 1, quality: "11", offsets: [-1, 0, 0, 0, 2, 0], fingers: [0, 1, 1, 1, 2, 1], barre: [1, 5], label: "11-shape (5th string)" },
];

// ---------------------------------------------------------------------------
// Voicing generation
// ---------------------------------------------------------------------------

/** Open-string pitch classes per string index. */
const OPEN_PCS = [4, 9, 2, 7, 11, 4]; // E A D G B E

function estimateDifficulty(v: Omit<ChordVoicing, "difficulty">): Difficulty {
  const fretted = v.frets.filter((f) => f > 0);
  const fingerCount = new Set(v.fingers.filter((f) => f > 0)).size;
  const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
  if (v.barres.length > 0 && v.baseFret >= 1 && v.frets.some((f) => f > 0)) {
    // Full barres are the classic beginner wall.
    const barreWidth = v.barres[0] ? v.barres[0].toString - v.barres[0].fromString : 0;
    if (barreWidth >= 4) return "advanced";
    return "intermediate";
  }
  if (fingerCount >= 4 || span >= 4) return "advanced";
  if (fingerCount <= 3 && span <= 2) return "beginner";
  return "intermediate";
}

function openSpecToVoicing(spec: OpenChordSpec): ChordVoicing {
  const partial: Omit<ChordVoicing, "difficulty"> = {
    frets: spec.frets,
    fingers: spec.fingers,
    baseFret: 1,
    barres: spec.barres ?? [],
    label: "Open position",
  };
  return { ...partial, difficulty: spec.difficulty ?? estimateDifficulty(partial) };
}

function shapeToVoicing(shape: MovableShape, rootPc: number): ChordVoicing | null {
  const openPc = OPEN_PCS[shape.rootString];
  const rootOffset = shape.rootFretOffset ?? 0;
  let rootFret = mod12(rootPc - openPc);
  // The shape's base fret must sit at fret 1 or higher.
  if (rootFret - rootOffset < 1) rootFret += 12;
  const baseFretPos = rootFret - rootOffset;
  // Keep generated voicings within a playable range.
  if (baseFretPos > 12) return null;
  const frets = shape.offsets.map((o) => (o < 0 ? -1 : o + baseFretPos));
  const barres: Barre[] = shape.barre
    ? [
        {
          fret: baseFretPos + (shape.barreFretOffset ?? 0),
          fromString: shape.barre[0],
          toString: shape.barre[1],
          finger: shape.fingers[shape.barre[0]],
        },
      ]
    : [];
  const maxFret = Math.max(...frets);
  const baseFret = maxFret <= 4 ? 1 : Math.min(...frets.filter((f) => f > 0));
  const partial: Omit<ChordVoicing, "difficulty"> = {
    frets,
    fingers: shape.fingers.map((f, i) => (frets[i] < 0 ? 0 : f)),
    baseFret,
    barres,
    label: shape.label,
  };
  return { ...partial, difficulty: estimateDifficulty(partial) };
}

// ---------------------------------------------------------------------------
// Metadata: common mistakes and song usage for popular chords
// ---------------------------------------------------------------------------

const COMMON_MISTAKES: Partial<Record<ChordQuality, string[]>> = {
  major: [
    "Fingers touching adjacent strings and muting them — arch your knuckles.",
    "Pressing too far from the fret wire, causing buzz.",
    "Strumming muted strings marked with an X.",
  ],
  minor: [
    "Collapsing the first finger and muting the string below it.",
    "Confusing the minor shape with its major cousin — listen for the darker sound.",
  ],
  "7": [
    "Lifting the wrong finger from the major shape.",
    "Letting the 7th note get buried — it's the note that gives the chord its tension.",
  ],
  "5": [
    "Letting open strings ring — power chords need muting discipline.",
    "Too much gain hiding sloppy fretting; practice clean first.",
  ],
  sus2: ["Accidentally fretting the suspended note — it should ring open or clearly fretted."],
  sus4: ["Rushing back to the major chord — let the suspension breathe before resolving."],
  maj7: ["Strumming the low strings marked X — maj7 chords get muddy fast."],
  m7: ["Flattening the barre finger unevenly, losing the high strings."],
};

const USED_IN: Record<string, string[]> = {
  "C-major": ["Let It Be — The Beatles", "No Woman No Cry — Bob Marley", "Imagine — John Lennon"],
  "G-major": ["Knockin' on Heaven's Door — Bob Dylan", "Sweet Home Alabama — Lynyrd Skynyrd", "Ring of Fire — Johnny Cash"],
  "D-major": ["Wish You Were Here — Pink Floyd", "Free Fallin' — Tom Petty", "Horse With No Name — America"],
  "A-major": ["Stand By Me — Ben E. King", "Twist and Shout — The Beatles"],
  "E-major": ["Wonderful Tonight — Eric Clapton", "Folsom Prison Blues — Johnny Cash"],
  "A-minor": ["Stairway to Heaven — Led Zeppelin", "House of the Rising Sun — Traditional", "Losing My Religion — R.E.M."],
  "E-minor": ["Zombie — The Cranberries", "Nothing Else Matters — Metallica", "Wonderwall — Oasis"],
  "D-minor": ["Ain't No Sunshine — Bill Withers", "Sultans of Swing — Dire Straits"],
  "F-major": ["Hey Jude — The Beatles", "Hallelujah — Leonard Cohen"],
  "B-minor": ["Hotel California — Eagles", "With or Without You — U2"],
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function chordId(rootPc: number, quality: ChordQuality): string {
  return `${pcName(rootPc).replace("#", "s")}-${quality}`;
}

/** Parse an id like "Cs-m7" back into root + quality. Returns null if invalid. */
export function parseChordId(id: string): { rootPc: number; quality: ChordQuality } | null {
  const dash = id.indexOf("-");
  if (dash < 0) return null;
  const rootStr = id.slice(0, dash).replace("s", "#");
  const quality = id.slice(dash + 1) as ChordQuality;
  const rootPc = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].indexOf(rootStr);
  if (rootPc < 0 || !(quality in CHORD_QUALITIES)) return null;
  return { rootPc, quality };
}

function relatedChords(rootPc: number, quality: ChordQuality): string[] {
  const rel: string[] = [];
  if (quality === "major") {
    rel.push(chordId(mod12(rootPc + 9), "minor")); // relative minor
    rel.push(chordId(rootPc, "7"), chordId(rootPc, "maj7"), chordId(rootPc, "sus4"));
  } else if (quality === "minor") {
    rel.push(chordId(mod12(rootPc + 3), "major")); // relative major
    rel.push(chordId(rootPc, "m7"), chordId(rootPc, "major"));
  } else {
    const base = CHORD_QUALITIES[quality].intervals.includes(3) ? "minor" : "major";
    rel.push(chordId(rootPc, base as ChordQuality));
  }
  return rel.slice(0, 4);
}

/** Build the full definition for one chord. */
export function getChord(rootPc: number, quality: ChordQuality): ChordDefinition {
  const rootName = pcName(rootPc);
  const voicings: ChordVoicing[] = [];

  for (const spec of OPEN_CHORDS) {
    if (spec.quality === quality && parseNotePc(spec.root) === mod12(rootPc)) {
      voicings.push(openSpecToVoicing(spec));
    }
  }
  for (const shape of MOVABLE_SHAPES) {
    if (shape.quality !== quality) continue;
    const v = shapeToVoicing(shape, rootPc);
    if (v) voicings.push(v);
  }

  const qi = CHORD_QUALITIES[quality];
  const flat = prefersFlat(rootPc);
  const id = chordId(rootPc, quality);
  const difficulty = voicings.length
    ? voicings.reduce<Difficulty>(
        (best, v) => (DIFF_ORDER[v.difficulty] < DIFF_ORDER[best] ? v.difficulty : best),
        "advanced"
      )
    : "advanced";

  return {
    id,
    symbol: chordSymbol(rootPc, quality, flat),
    rootPc,
    quality,
    qualityName: qi.name,
    notes: chordNoteNames(rootPc, quality),
    intervals: qi.intervals.map(intervalLabel),
    voicings,
    difficulty,
    category: qi.category,
    commonMistakes: COMMON_MISTAKES[quality] ?? [
      "Muted or buzzing strings — check finger arch and thumb position.",
      "Squeezing too hard — use the minimum pressure for a clean tone.",
    ],
    usedIn: USED_IN[id] ?? [],
    related: relatedChords(rootPc, quality),
  };
}

const DIFF_ORDER: Record<Difficulty, number> = { beginner: 0, intermediate: 1, advanced: 2 };

function parseNotePc(name: string): number {
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let pc = base[name[0].toUpperCase()];
  if (name[1] === "#") pc += 1;
  if (name[1] === "b") pc -= 1;
  return mod12(pc);
}

/** Every chord in the library: 12 roots x all qualities. */
export function getAllChords(): ChordDefinition[] {
  const out: ChordDefinition[] = [];
  for (let root = 0; root < 12; root++) {
    for (const q of ALL_QUALITIES) {
      const def = getChord(root, q);
      if (def.voicings.length > 0) out.push(def);
    }
  }
  return out;
}

/** Look up a chord from a symbol like "Am7". Returns null for unknown symbols. */
export function getChordBySymbol(symbol: string): ChordDefinition | null {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return null;
  const def = getChord(parsed.rootPc, parsed.quality);
  return def.voicings.length ? def : null;
}

/** MIDI notes of a voicing (for audio playback), low to high. */
export function voicingMidiNotes(v: ChordVoicing): number[] {
  const notes: number[] = [];
  for (let s = 0; s < 6; s++) {
    if (v.frets[s] >= 0) notes.push(fretToMidi(s, v.frets[s]));
  }
  return notes;
}

/** Pitch class each string sounds in a voicing (-1 for muted). */
export function voicingPcs(v: ChordVoicing): number[] {
  return v.frets.map((f, s) => (f < 0 ? -1 : fretToPc(s, f)));
}
