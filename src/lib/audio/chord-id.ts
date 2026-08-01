/**
 * Live chord identification from microphone audio.
 *
 * Pipeline: AnalyserNode frequency data (dB) -> fold 70-1200 Hz bins into a
 * 12-bin chroma vector (magnitude-compressed, low-frequency-tilted so
 * fundamentals outweigh harmonics) -> cosine match against weighted
 * pitch-class templates for 10 chord qualities x 12 roots.
 *
 * Pure math over typed arrays — no Web Audio objects — so it stays unit
 * testable outside the browser. (Relative import keeps this file compilable
 * standalone by tsc for the DSP test harness.)
 */

import {
  chordNoteNames,
  chordSymbol,
  freqToMidi,
  mod12,
  type ChordQuality,
} from "../music/theory";

/** Frequency band folded into chroma. Above ~1.2 kHz it's mostly harmonics. */
const CHROMA_MIN_FREQ = 70;
const CHROMA_MAX_FREQ = 1200;
/** Chroma bins quieter than this fraction of the peak are zeroed as noise. */
const CHROMA_NOISE_GATE = 0.06;
/** Similarity below which we refuse to name a chord at all. */
const MIN_SIMILARITY = 0.55;
/** Confidence (0-100) below which the UI should ask for another strum. */
export const CONFIDENT_THRESHOLD = 60;

/** Qualities the identifier can name, with per-interval template weights.
 *  Root is weighted highest so enharmonic-equivalent sets (Csus2 vs Gsus4,
 *  the three spellings of an aug triad) resolve to the strongest bass note. */
const ID_QUALITIES: { quality: ChordQuality; weights: [number, number][] }[] = [
  { quality: "major", weights: [[0, 1], [4, 0.85], [7, 0.9]] },
  { quality: "minor", weights: [[0, 1], [3, 0.85], [7, 0.9]] },
  { quality: "7", weights: [[0, 1], [4, 0.82], [7, 0.86], [10, 0.78]] },
  { quality: "maj7", weights: [[0, 1], [4, 0.82], [7, 0.86], [11, 0.78]] },
  { quality: "m7", weights: [[0, 1], [3, 0.82], [7, 0.86], [10, 0.78]] },
  { quality: "sus2", weights: [[0, 1], [2, 0.85], [7, 0.9]] },
  { quality: "sus4", weights: [[0, 1], [5, 0.85], [7, 0.9]] },
  { quality: "dim", weights: [[0, 1], [3, 0.85], [6, 0.85]] },
  { quality: "aug", weights: [[0, 1], [4, 0.85], [8, 0.85]] },
  { quality: "5", weights: [[0, 1], [7, 0.9]] },
];

export interface ChordGuess {
  rootPc: number;
  quality: ChordQuality;
  /** Display symbol, e.g. "Cmaj7". */
  symbol: string;
  /** Chord tones with sensible spelling, e.g. ["C", "E", "G"]. */
  notes: string[];
  /** Raw cosine similarity 0-1 against the template. */
  similarity: number;
}

export interface ChordIdentification {
  best: ChordGuess;
  /** Next-best distinct readings, strongest first (may be empty). */
  alternatives: ChordGuess[];
  /** 0-100 display confidence (similarity scaled by margin over rivals). */
  confidence: number;
  /** True when confidence >= CONFIDENT_THRESHOLD. */
  confident: boolean;
}

interface Template {
  rootPc: number;
  quality: ChordQuality;
  vector: Float32Array;
  /** Bitmask of the pitch classes in the chord, for same-set comparisons. */
  pcMask: number;
}

let templateCache: Template[] | null = null;

function templates(): Template[] {
  if (templateCache) return templateCache;
  const out: Template[] = [];
  for (let root = 0; root < 12; root++) {
    for (const { quality, weights } of ID_QUALITIES) {
      const vector = new Float32Array(12);
      let pcMask = 0;
      for (const [interval, w] of weights) {
        const pc = mod12(root + interval);
        vector[pc] = w;
        pcMask |= 1 << pc;
      }
      out.push({ rootPc: root, quality, vector, pcMask });
    }
  }
  templateCache = out;
  return out;
}

/**
 * Fold an AnalyserNode `getFloatFrequencyData` snapshot (dB values) into a
 * 12-bin chroma vector. Returns null when the band holds no usable energy.
 *
 * Magnitudes are square-root compressed so one loud partial can't drown the
 * rest, and tilted by 1/sqrt(f) so string fundamentals count more than their
 * upper harmonics (which would otherwise bias every chord toward its fifth).
 */
export function chromaFromSpectrum(
  freqDb: Float32Array,
  sampleRate: number,
  fftSize: number
): Float32Array | null {
  const chroma = new Float32Array(12);
  const binHz = sampleRate / fftSize;
  const lo = Math.max(1, Math.ceil(CHROMA_MIN_FREQ / binHz));
  const hi = Math.min(freqDb.length - 1, Math.floor(CHROMA_MAX_FREQ / binHz));
  let total = 0;
  for (let k = lo; k <= hi; k++) {
    const db = freqDb[k];
    if (!Number.isFinite(db) || db < -95) continue;
    const freq = k * binHz;
    const mag = Math.pow(10, db / 20);
    const pc = mod12(Math.round(freqToMidi(freq)));
    const contrib = Math.sqrt(mag) / Math.sqrt(freq / CHROMA_MIN_FREQ);
    chroma[pc] += contrib;
    total += contrib;
  }
  if (total <= 1e-6) return null;
  return normalizeChroma(chroma);
}

/** Max-normalize and gate a chroma vector in place; null if empty. */
export function normalizeChroma(chroma: Float32Array): Float32Array | null {
  let max = 0;
  for (let pc = 0; pc < 12; pc++) if (chroma[pc] > max) max = chroma[pc];
  if (max <= 1e-9) return null;
  for (let pc = 0; pc < 12; pc++) {
    chroma[pc] /= max;
    if (chroma[pc] < CHROMA_NOISE_GATE) chroma[pc] = 0;
  }
  return chroma;
}

/** Sum several chroma snapshots into one normalized vector; null if all empty. */
export function averageChroma(frames: Float32Array[]): Float32Array | null {
  if (frames.length === 0) return null;
  const sum = new Float32Array(12);
  for (const f of frames) {
    for (let pc = 0; pc < 12; pc++) sum[pc] += f[pc];
  }
  return normalizeChroma(sum);
}

/** Fraction of a pitch class's energy assumed to bleed onto its fifth via the
 *  3rd harmonic. Subtracted before matching so a root's harmonic can't make
 *  the fifth look like the strongest note (which would flip the root call on
 *  enharmonic-equivalent sets like Asus2 vs Esus4). */
const FIFTH_WHITEN = 0.25;

function whitenFifths(chroma: Float32Array): Float32Array {
  const out = new Float32Array(12);
  for (let pc = 0; pc < 12; pc++) {
    // Energy at pc may be 3rd-harmonic bleed from the note a fifth below (pc+5).
    out[pc] = Math.max(0, chroma[pc] - FIFTH_WHITEN * chroma[(pc + 5) % 12]);
  }
  return out;
}

function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < 12; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na <= 0 || nb <= 0) return 0;
  return dot / Math.sqrt(na * nb);
}

function toGuess(t: Template, similarity: number): ChordGuess {
  return {
    rootPc: t.rootPc,
    quality: t.quality,
    symbol: chordSymbol(t.rootPc, t.quality),
    notes: chordNoteNames(t.rootPc, t.quality),
    similarity,
  };
}

/**
 * Identify the chord a chroma vector most resembles.
 *
 * Confidence blends the winner's similarity with its margin over the best
 * rival that names a DIFFERENT pitch-class set: a C that only narrowly beats
 * Am7 is genuinely uncertain, but beating Gsus4 narrowly on a Csus2 chroma
 * just reflects the root call, which the template root weighting already
 * made — so same-set rivals don't count against confidence.
 */
export function identifyChord(rawChroma: Float32Array): ChordIdentification | null {
  const chroma = normalizeChroma(whitenFifths(rawChroma));
  if (!chroma) return null;
  const all = templates();
  const sims: { t: Template; sim: number }[] = [];
  for (const t of all) sims.push({ t, sim: cosine(chroma, t.vector) });
  sims.sort((a, b) => b.sim - a.sim);

  const best = sims[0];
  if (!best || best.sim < MIN_SIMILARITY) return null;

  let rival = 0;
  for (let i = 1; i < sims.length; i++) {
    if (sims[i].t.pcMask !== best.t.pcMask) {
      rival = sims[i].sim;
      break;
    }
  }

  const margin = Math.max(0, Math.min(1, (best.sim - rival) / 0.08));
  const confidence = Math.round(100 * best.sim * (0.55 + 0.45 * margin));

  // Root sanity: a chord whose root barely sounds is a dubious call.
  const rootStrength = chroma[best.t.rootPc];
  const penalized = rootStrength < 0.4 ? Math.round(confidence * 0.75) : confidence;

  const alternatives: ChordGuess[] = [];
  const seen = new Set<string>([`${best.t.rootPc}-${best.t.quality}`]);
  for (let i = 1; i < sims.length && alternatives.length < 3; i++) {
    const { t, sim } = sims[i];
    if (sim < MIN_SIMILARITY) break;
    const key = `${t.rootPc}-${t.quality}`;
    if (seen.has(key)) continue;
    seen.add(key);
    alternatives.push(toGuess(t, sim));
  }

  const conf = Math.max(0, Math.min(99, penalized));
  return {
    best: toGuess(best.t, best.sim),
    alternatives,
    confidence: conf,
    confident: conf >= CONFIDENT_THRESHOLD,
  };
}
