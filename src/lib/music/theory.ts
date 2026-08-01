/**
 * GuitarFlow music theory engine.
 * Pitch classes are integers 0-11 where 0 = C.
 * Strings are indexed 0-5 from low E (6th string) to high E (1st string).
 */

export const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

/** Roots that conventionally use flat spelling. */
const FLAT_ROOTS = new Set([5, 10, 3, 8, 1]); // F, Bb, Eb, Ab, Db

export type NoteName = string;

/** Standard tuning, low E to high E, as MIDI note numbers. */
export const STANDARD_TUNING_MIDI = [40, 45, 50, 55, 59, 64] as const; // E2 A2 D3 G3 B3 E4
export const STRING_NAMES = ["E", "A", "D", "G", "B", "e"] as const;
export const STRING_LABELS = ["6th (E)", "5th (A)", "4th (D)", "3rd (G)", "2nd (B)", "1st (e)"] as const;

export function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

/** Name a pitch class. Prefers sharps unless preferFlat. */
export function pcName(pc: number, preferFlat = false): NoteName {
  return preferFlat ? FLAT_NAMES[mod12(pc)] : SHARP_NAMES[mod12(pc)];
}

/** Whether chords/scales rooted at this pitch class conventionally spell with flats. */
export function prefersFlat(rootPc: number): boolean {
  return FLAT_ROOTS.has(mod12(rootPc));
}

/** Parse a note name like "C#", "Db", "F" into a pitch class. Returns -1 if invalid. */
export function parseNote(name: string): number {
  const m = name.trim().match(/^([A-Ga-g])(bb|##|b|#)?$/);
  if (!m) return -1;
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let pc = base[m[1].toUpperCase()];
  if (m[2] === "#") pc += 1;
  else if (m[2] === "##") pc += 2;
  else if (m[2] === "b") pc -= 1;
  else if (m[2] === "bb") pc -= 2;
  return mod12(pc);
}

/** MIDI note number -> frequency in Hz. a4 lets users pick 440/442 reference. */
export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** Frequency in Hz -> fractional MIDI note number. */
export function freqToMidi(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4);
}

/** MIDI note -> name with octave, e.g. 40 -> "E2". */
export function midiToName(midi: number, preferFlat = false): string {
  const pc = mod12(midi);
  const octave = Math.floor(midi / 12) - 1;
  return `${pcName(pc, preferFlat)}${octave}`;
}

/** Pitch class of a fretted note. */
export function fretToPc(stringIndex: number, fret: number): number {
  return mod12(STANDARD_TUNING_MIDI[stringIndex] + fret);
}

/** MIDI note of a fretted note. */
export function fretToMidi(stringIndex: number, fret: number): number {
  return STANDARD_TUNING_MIDI[stringIndex] + fret;
}

// ---------------------------------------------------------------------------
// Intervals
// ---------------------------------------------------------------------------

export const INTERVAL_NAMES: Record<number, string> = {
  0: "R",
  1: "b2",
  2: "2",
  3: "b3",
  4: "3",
  5: "4",
  6: "b5",
  7: "5",
  8: "#5",
  9: "6",
  10: "b7",
  11: "7",
  14: "9",
  17: "11",
  21: "13",
};

export const INTERVAL_FULL_NAMES: Record<number, string> = {
  0: "Unison",
  1: "Minor 2nd",
  2: "Major 2nd",
  3: "Minor 3rd",
  4: "Major 3rd",
  5: "Perfect 4th",
  6: "Tritone",
  7: "Perfect 5th",
  8: "Minor 6th",
  9: "Major 6th",
  10: "Minor 7th",
  11: "Major 7th",
  12: "Octave",
};

/** Label an interval (in semitones from root, may exceed 12) for chord tones. */
export function intervalLabel(semitones: number): string {
  if (INTERVAL_NAMES[semitones]) return INTERVAL_NAMES[semitones];
  return INTERVAL_NAMES[mod12(semitones)] ?? String(semitones);
}

/**
 * Label an interval as a scale degree. Same as chord-tone labels except
 * 8 semitones reads "b6" (minor 6th) rather than the chord-oriented "#5".
 */
export function scaleDegreeLabel(semitones: number): string {
  const s = mod12(semitones);
  return s === 8 ? "b6" : intervalLabel(s);
}

// ---------------------------------------------------------------------------
// Chord qualities
// ---------------------------------------------------------------------------

export type ChordQuality =
  | "major"
  | "minor"
  | "5"
  | "7"
  | "maj7"
  | "m7"
  | "sus2"
  | "sus4"
  | "7sus4"
  | "dim"
  | "dim7"
  | "m7b5"
  | "aug"
  | "6"
  | "m6"
  | "add9"
  | "9"
  | "maj9"
  | "m9"
  | "11"
  | "13";

export interface QualityInfo {
  /** Suffix used in chord symbols, e.g. "" for major, "m" for minor. */
  suffix: string;
  /** Human readable name. */
  name: string;
  /** Intervals in semitones from root (may exceed 12 for extensions). */
  intervals: number[];
  /** Category used for library filtering. */
  category: "basic" | "seventh" | "suspended" | "extended" | "altered" | "power";
}

export const CHORD_QUALITIES: Record<ChordQuality, QualityInfo> = {
  major: { suffix: "", name: "Major", intervals: [0, 4, 7], category: "basic" },
  minor: { suffix: "m", name: "Minor", intervals: [0, 3, 7], category: "basic" },
  "5": { suffix: "5", name: "Power Chord", intervals: [0, 7], category: "power" },
  "7": { suffix: "7", name: "Dominant 7th", intervals: [0, 4, 7, 10], category: "seventh" },
  maj7: { suffix: "maj7", name: "Major 7th", intervals: [0, 4, 7, 11], category: "seventh" },
  m7: { suffix: "m7", name: "Minor 7th", intervals: [0, 3, 7, 10], category: "seventh" },
  sus2: { suffix: "sus2", name: "Suspended 2nd", intervals: [0, 2, 7], category: "suspended" },
  sus4: { suffix: "sus4", name: "Suspended 4th", intervals: [0, 5, 7], category: "suspended" },
  "7sus4": { suffix: "7sus4", name: "Dominant 7th Sus 4", intervals: [0, 5, 7, 10], category: "suspended" },
  dim: { suffix: "dim", name: "Diminished", intervals: [0, 3, 6], category: "altered" },
  dim7: { suffix: "dim7", name: "Diminished 7th", intervals: [0, 3, 6, 9], category: "altered" },
  m7b5: { suffix: "m7b5", name: "Half-Diminished", intervals: [0, 3, 6, 10], category: "altered" },
  aug: { suffix: "aug", name: "Augmented", intervals: [0, 4, 8], category: "altered" },
  "6": { suffix: "6", name: "Major 6th", intervals: [0, 4, 7, 9], category: "extended" },
  m6: { suffix: "m6", name: "Minor 6th", intervals: [0, 3, 7, 9], category: "extended" },
  add9: { suffix: "add9", name: "Added 9th", intervals: [0, 4, 7, 14], category: "extended" },
  "9": { suffix: "9", name: "Dominant 9th", intervals: [0, 4, 7, 10, 14], category: "extended" },
  maj9: { suffix: "maj9", name: "Major 9th", intervals: [0, 4, 7, 11, 14], category: "extended" },
  m9: { suffix: "m9", name: "Minor 9th", intervals: [0, 3, 7, 10, 14], category: "extended" },
  "11": { suffix: "11", name: "Dominant 11th", intervals: [0, 4, 7, 10, 14, 17], category: "extended" },
  "13": { suffix: "13", name: "Dominant 13th", intervals: [0, 4, 7, 10, 14, 21], category: "extended" },
};

export const ALL_QUALITIES = Object.keys(CHORD_QUALITIES) as ChordQuality[];

/** Chord symbol, e.g. (9, "minor") -> "Am". */
export function chordSymbol(rootPc: number, quality: ChordQuality, preferFlat?: boolean): string {
  const flat = preferFlat ?? prefersFlat(rootPc);
  return pcName(rootPc, flat) + CHORD_QUALITIES[quality].suffix;
}

/** Parse a chord symbol like "C", "Am", "F#m7", "Bbmaj7", "G/B" (slash bass ignored for quality). */
export function parseChordSymbol(symbol: string): { rootPc: number; quality: ChordQuality; bassPc?: number } | null {
  const s = symbol.trim();
  const slash = s.split("/");
  const main = slash[0];
  const m = main.match(/^([A-Ga-g])(b|#)?(.*)$/);
  if (!m) return null;
  const rootPc = parseNote(m[1] + (m[2] ?? ""));
  if (rootPc < 0) return null;
  const rawSuffix = (m[3] ?? "").trim();
  // Sort by suffix length desc so "maj7" wins over "7", "m7b5" over "m7".
  const bySuffix = [...ALL_QUALITIES].sort(
    (a, b) => CHORD_QUALITIES[b].suffix.length - CHORD_QUALITIES[a].suffix.length
  );
  let quality: ChordQuality | null = null;
  const aliases: Record<string, ChordQuality> = {
    "": "major",
    maj: "major",
    M: "major",
    min: "minor",
    "-": "minor",
    M7: "maj7",
    "Δ7": "maj7",
    "min7": "m7",
    "ø": "m7b5",
    "m7♭5": "m7b5",
    "+": "aug",
    "°": "dim",
    "o": "dim",
  };
  if (rawSuffix in aliases) {
    quality = aliases[rawSuffix];
  } else {
    for (const q of bySuffix) {
      if (CHORD_QUALITIES[q].suffix === rawSuffix) {
        quality = q;
        break;
      }
    }
  }
  if (quality === null) return null;
  let bassPc: number | undefined;
  if (slash[1]) {
    const b = parseNote(slash[1]);
    if (b >= 0) bassPc = b;
  }
  return { rootPc, quality, bassPc };
}

/** Pitch classes of a chord. */
export function chordPcs(rootPc: number, quality: ChordQuality): number[] {
  return CHORD_QUALITIES[quality].intervals.map((i) => mod12(rootPc + i));
}

/** Note names of a chord with sensible spelling. */
export function chordNoteNames(rootPc: number, quality: ChordQuality): string[] {
  const flat = prefersFlat(rootPc);
  return chordPcs(rootPc, quality).map((pc) => pcName(pc, flat));
}

/** Transpose a chord symbol by semitones, e.g. ("Am", 2) -> "Bm". */
export function transposeSymbol(symbol: string, semitones: number): string {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return symbol;
  const newRoot = mod12(parsed.rootPc + semitones);
  let out = chordSymbol(newRoot, parsed.quality);
  if (parsed.bassPc !== undefined) {
    out += "/" + pcName(mod12(parsed.bassPc + semitones), prefersFlat(newRoot));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Scales
// ---------------------------------------------------------------------------

export type ScaleId =
  | "major"
  | "natural-minor"
  | "harmonic-minor"
  | "melodic-minor"
  | "major-pentatonic"
  | "minor-pentatonic"
  | "blues"
  | "dorian"
  | "phrygian"
  | "lydian"
  | "mixolydian"
  | "locrian";

export interface ScaleInfo {
  id: ScaleId;
  name: string;
  intervals: number[];
  category: "essential" | "pentatonic" | "mode" | "minor";
  description: string;
}

export const SCALES: Record<ScaleId, ScaleInfo> = {
  major: {
    id: "major",
    name: "Major (Ionian)",
    intervals: [0, 2, 4, 5, 7, 9, 11],
    category: "essential",
    description: "The foundation of Western music — bright, happy, resolved.",
  },
  "natural-minor": {
    id: "natural-minor",
    name: "Natural Minor (Aeolian)",
    intervals: [0, 2, 3, 5, 7, 8, 10],
    category: "essential",
    description: "The relative minor — melancholic, emotional, dramatic.",
  },
  "harmonic-minor": {
    id: "harmonic-minor",
    name: "Harmonic Minor",
    intervals: [0, 2, 3, 5, 7, 8, 11],
    category: "minor",
    description: "Minor with a raised 7th — exotic, classical, neoclassical metal.",
  },
  "melodic-minor": {
    id: "melodic-minor",
    name: "Melodic Minor",
    intervals: [0, 2, 3, 5, 7, 9, 11],
    category: "minor",
    description: "Minor with raised 6th and 7th — jazzy, smooth, sophisticated.",
  },
  "major-pentatonic": {
    id: "major-pentatonic",
    name: "Major Pentatonic",
    intervals: [0, 2, 4, 7, 9],
    category: "pentatonic",
    description: "Five friendly notes — country, pop, and feel-good solos.",
  },
  "minor-pentatonic": {
    id: "minor-pentatonic",
    name: "Minor Pentatonic",
    intervals: [0, 3, 5, 7, 10],
    category: "pentatonic",
    description: "The rock and blues workhorse — the first scale every guitarist solos with.",
  },
  blues: {
    id: "blues",
    name: "Blues",
    intervals: [0, 3, 5, 6, 7, 10],
    category: "pentatonic",
    description: "Minor pentatonic plus the 'blue note' — instant attitude.",
  },
  dorian: {
    id: "dorian",
    name: "Dorian",
    intervals: [0, 2, 3, 5, 7, 9, 10],
    category: "mode",
    description: "Minor with a bright 6th — funky, jazzy, Santana-flavored.",
  },
  phrygian: {
    id: "phrygian",
    name: "Phrygian",
    intervals: [0, 1, 3, 5, 7, 8, 10],
    category: "mode",
    description: "Dark and Spanish-sounding — flamenco and metal love it.",
  },
  lydian: {
    id: "lydian",
    name: "Lydian",
    intervals: [0, 2, 4, 6, 7, 9, 11],
    category: "mode",
    description: "Major with a raised 4th — dreamy, floating, film-score magic.",
  },
  mixolydian: {
    id: "mixolydian",
    name: "Mixolydian",
    intervals: [0, 2, 4, 5, 7, 9, 10],
    category: "mode",
    description: "Major with a flat 7th — bluesy rock and dominant grooves.",
  },
  locrian: {
    id: "locrian",
    name: "Locrian",
    intervals: [0, 1, 3, 5, 6, 8, 10],
    category: "mode",
    description: "The darkest mode — diminished, unstable, rarely home base.",
  },
};

export const ALL_SCALE_IDS = Object.keys(SCALES) as ScaleId[];

/** Pitch classes of a scale. */
export function scalePcs(rootPc: number, scaleId: ScaleId): number[] {
  return SCALES[scaleId].intervals.map((i) => mod12(rootPc + i));
}

/** Note names of a scale. */
export function scaleNoteNames(rootPc: number, scaleId: ScaleId): string[] {
  const flat = prefersFlat(rootPc);
  return scalePcs(rootPc, scaleId).map((pc) => pcName(pc, flat));
}

// ---------------------------------------------------------------------------
// Keys and diatonic chords
// ---------------------------------------------------------------------------

const MAJOR_KEY_QUALITIES: ChordQuality[] = ["major", "minor", "minor", "major", "major", "minor", "dim"];
const ROMAN = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];

export interface DiatonicChord {
  symbol: string;
  rootPc: number;
  quality: ChordQuality;
  roman: string;
  degree: number;
}

/** The seven diatonic chords of a major key. */
export function diatonicChords(keyPc: number): DiatonicChord[] {
  const scale = scalePcs(keyPc, "major");
  return scale.map((pc, i) => ({
    symbol: chordSymbol(pc, MAJOR_KEY_QUALITIES[i], prefersFlat(keyPc)),
    rootPc: pc,
    quality: MAJOR_KEY_QUALITIES[i],
    roman: ROMAN[i],
    degree: i + 1,
  }));
}

/**
 * Guess the major key of a set of chord symbols by diatonic fit.
 * Returns the best key pitch class and a 0-1 confidence.
 */
export function guessKey(symbols: string[]): { keyPc: number; confidence: number } {
  const parsed = symbols.map(parseChordSymbol).filter((p): p is NonNullable<typeof p> => p !== null);
  if (parsed.length === 0) return { keyPc: 0, confidence: 0 };
  let best = { keyPc: 0, score: -1 };
  for (let key = 0; key < 12; key++) {
    const dia = diatonicChords(key);
    let score = 0;
    for (const p of parsed) {
      const match = dia.find((d) => d.rootPc === p.rootPc);
      if (!match) continue;
      // Same root in key: partial credit; matching triad family: full credit.
      const majFam: ChordQuality[] = ["major", "maj7", "7", "sus2", "sus4", "add9", "6", "9", "maj9", "5", "13", "11", "7sus4"];
      const minFam: ChordQuality[] = ["minor", "m7", "m6", "m9", "5"];
      const family = majFam.includes(p.quality) ? "major" : minFam.includes(p.quality) ? "minor" : "other";
      if (family === match.quality) score += 1;
      else if (family === "other") score += 0.5;
      else score += 0.25;
      // Bonus for tonic emphasis (first chord is often the key).
      if (p.rootPc === key && parsed[0] === p) score += 0.5;
    }
    if (score > best.score) best = { keyPc: key, score };
  }
  return { keyPc: best.keyPc, confidence: Math.min(1, best.score / (parsed.length + 0.5)) };
}

/** Suggest capo positions that turn a progression into open-chord shapes. */
export function capoSuggestions(symbols: string[]): { capo: number; shapes: string[] }[] {
  const OPEN_FRIENDLY = new Set(["C", "A", "G", "E", "D", "Am", "Em", "Dm", "C7", "A7", "G7", "E7", "D7", "B7", "Am7", "Em7", "Dm7", "Cmaj7", "Fmaj7", "Gmaj7", "Amaj7", "Dmaj7"]);
  const out: { capo: number; shapes: string[] }[] = [];
  for (let capo = 0; capo <= 7; capo++) {
    const shapes = symbols.map((s) => transposeSymbol(s, -capo));
    const friendly = shapes.filter((s) => OPEN_FRIENDLY.has(s)).length;
    if (friendly === symbols.length && symbols.length > 0) {
      out.push({ capo, shapes });
    }
  }
  return out;
}
