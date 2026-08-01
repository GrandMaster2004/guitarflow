/**
 * GuitarFlow chroma analysis — real, dependency-free client-side DSP.
 *
 * Pipeline: frame the signal (8192-sample windows, ~0.25s hop) -> Hann window
 * -> radix-2 FFT -> fold bin magnitudes (60-2000 Hz) into 12 pitch classes ->
 * per-frame normalisation -> chord template matching -> smoothed timeline.
 *
 * Everything here is pure math over Float32Array samples; audio decoding and
 * playback live elsewhere (see components/ai/audio-utils and lib/audio/engine).
 */

import { chordSymbol, freqToMidi, mod12, pcName, prefersFlat } from "@/lib/music/theory";
import type { ChordQuality } from "@/lib/music/theory";
import type { ChordTimelineEvent } from "@/types";

export interface Chromagram {
  /** Frame start times in seconds. */
  times: number[];
  /** One 12-vector per frame (pitch-class energy, max-normalised; all zeros = silence). */
  chroma: number[][];
}

const WINDOW_SIZE = 8192; // power of two — required by the radix-2 FFT below
const MIN_FREQ = 60;
const MAX_FREQ = 2000;
const SILENCE_RMS = 1e-4;
const SIM_THRESHOLD = 0.6;
const MIN_EVENT_SEC = 0.4;

// ---------------------------------------------------------------------------
// FFT
// ---------------------------------------------------------------------------

/**
 * In-place iterative radix-2 Cooley–Tukey FFT.
 * Array length must be a power of two.
 */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  // Bit-reversal permutation.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  // Butterfly stages.
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const vRe = re[b] * curRe - im[b] * curIm;
        const vIm = re[b] * curIm + im[b] * curRe;
        re[b] = re[a] - vRe;
        im[b] = im[a] - vIm;
        re[a] += vRe;
        im[a] += vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Chromagram
// ---------------------------------------------------------------------------

interface FrameContext {
  samples: Float32Array;
  sampleRate: number;
  hop: number;
  frameCount: number;
  hann: Float64Array;
  /** FFT bin index -> pitch class, or -1 if outside 60-2000 Hz. */
  binPc: Int8Array;
  re: Float64Array;
  im: Float64Array;
}

function createContext(samples: Float32Array, sampleRate: number, hopSec: number): FrameContext {
  const hop = Math.max(1, Math.round(hopSec * sampleRate));
  const frameCount =
    samples.length >= WINDOW_SIZE ? Math.floor((samples.length - WINDOW_SIZE) / hop) + 1 : 1;
  const hann = new Float64Array(WINDOW_SIZE);
  for (let i = 0; i < WINDOW_SIZE; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (WINDOW_SIZE - 1)));
  }
  const half = WINDOW_SIZE / 2;
  const binPc = new Int8Array(half).fill(-1);
  for (let k = 1; k < half; k++) {
    const freq = (k * sampleRate) / WINDOW_SIZE;
    if (freq < MIN_FREQ || freq > MAX_FREQ) continue;
    // freqToMidi-style folding: fractional MIDI -> nearest semitone -> pitch class.
    binPc[k] = mod12(Math.round(freqToMidi(freq)));
  }
  return {
    samples,
    sampleRate,
    hop,
    frameCount,
    hann,
    binPc,
    re: new Float64Array(WINDOW_SIZE),
    im: new Float64Array(WINDOW_SIZE),
  };
}

/** Analyze one frame into a max-normalised 12-vector (all zeros for silence). */
function analyzeFrame(ctx: FrameContext, frame: number): number[] {
  const { samples, hop, hann, binPc, re, im } = ctx;
  const start = frame * hop;
  let energy = 0;
  for (let i = 0; i < WINDOW_SIZE; i++) {
    const s = start + i < samples.length ? samples[start + i] : 0;
    energy += s * s;
    re[i] = s * hann[i];
    im[i] = 0;
  }
  const out = new Array<number>(12).fill(0);
  const rms = Math.sqrt(energy / WINDOW_SIZE);
  if (rms < SILENCE_RMS) return out; // silent frame

  fft(re, im);
  const half = WINDOW_SIZE / 2;
  for (let k = 1; k < half; k++) {
    const pc = binPc[k];
    if (pc < 0) continue;
    out[pc] += Math.sqrt(re[k] * re[k] + im[k] * im[k]); // weight by magnitude
  }
  let max = 0;
  for (let pc = 0; pc < 12; pc++) if (out[pc] > max) max = out[pc];
  if (max <= 1e-9) return new Array<number>(12).fill(0);
  for (let pc = 0; pc < 12; pc++) out[pc] /= max;
  return out;
}

/** Compute a chromagram synchronously. Blocks the thread — prefer the async variant in UI code. */
export function computeChromagram(
  samples: Float32Array,
  sampleRate: number,
  hopSec = 0.25
): Chromagram {
  const ctx = createContext(samples, sampleRate, hopSec);
  const times: number[] = [];
  const chroma: number[][] = [];
  for (let f = 0; f < ctx.frameCount; f++) {
    times.push((f * ctx.hop) / sampleRate);
    chroma.push(analyzeFrame(ctx, f));
  }
  return { times, chroma };
}

/**
 * Chunked chromagram computation that yields to the event loop between frame
 * batches so the UI stays responsive, with progress callbacks and cancellation.
 */
export async function computeChromagramAsync(
  samples: Float32Array,
  sampleRate: number,
  opts: {
    hopSec?: number;
    onProgress?: (fraction: number) => void;
    /** Flip `cancelled` to true to abort; throws an Error named "AbortError". */
    signal?: { cancelled: boolean };
  } = {}
): Promise<Chromagram> {
  const { hopSec = 0.25, onProgress, signal } = opts;
  const ctx = createContext(samples, sampleRate, hopSec);
  const times: number[] = [];
  const chroma: number[][] = [];
  const BATCH = 12;
  for (let f = 0; f < ctx.frameCount; f += BATCH) {
    if (signal?.cancelled) {
      const err = new Error("Chromagram analysis cancelled");
      err.name = "AbortError";
      throw err;
    }
    const end = Math.min(f + BATCH, ctx.frameCount);
    for (let i = f; i < end; i++) {
      times.push((i * ctx.hop) / sampleRate);
      chroma.push(analyzeFrame(ctx, i));
    }
    onProgress?.(end / ctx.frameCount);
    // Yield to the event loop so progress renders and input stays responsive.
    await new Promise((r) => setTimeout(r, 0));
  }
  return { times, chroma };
}

// ---------------------------------------------------------------------------
// Chord detection (template matching)
// ---------------------------------------------------------------------------

interface ChordTemplate {
  symbol: string;
  vector: number[];
}

/** Interval weights: root 1.0, third 0.8, fifth 0.9, seventh 0.7. */
const TEMPLATE_QUALITIES: { quality: ChordQuality; weights: [number, number][] }[] = [
  { quality: "major", weights: [[0, 1], [4, 0.8], [7, 0.9]] },
  { quality: "minor", weights: [[0, 1], [3, 0.8], [7, 0.9]] },
  { quality: "7", weights: [[0, 1], [4, 0.8], [7, 0.9], [10, 0.7]] },
];

let templateCache: ChordTemplate[] | null = null;

function chordTemplates(): ChordTemplate[] {
  if (templateCache) return templateCache;
  const out: ChordTemplate[] = [];
  for (let root = 0; root < 12; root++) {
    for (const { quality, weights } of TEMPLATE_QUALITIES) {
      const vector = new Array<number>(12).fill(0);
      for (const [interval, w] of weights) vector[mod12(root + interval)] = w;
      out.push({ symbol: chordSymbol(root, quality), vector });
    }
  }
  templateCache = out;
  return out;
}

function cosine(a: number[], b: number[]): number {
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

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Match each frame against major/minor/7 templates for all 12 roots,
 * smooth labels over ~3 frames, and merge runs into timeline events.
 * Events shorter than 0.4s are dropped.
 */
export function detectChords(gram: Chromagram): ChordTimelineEvent[] {
  const { times, chroma } = gram;
  const n = chroma.length;
  if (n === 0) return [];
  const templates = chordTemplates();

  // Per-frame best template (or -1 for silence / no confident match).
  const labels = chroma.map((frame) => {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += frame[i];
    if (sum <= 0) return -1;
    let best = -1;
    let bestSim = SIM_THRESHOLD;
    for (let t = 0; t < templates.length; t++) {
      const sim = cosine(frame, templates[t].vector);
      if (sim > bestSim) {
        bestSim = sim;
        best = t;
      }
    }
    return best;
  });

  // Median/mode filter over a 3-frame window: a lone dissenting frame between
  // two agreeing neighbours takes the neighbours' label.
  const smoothed = labels.map((label, i) => {
    const prev = i > 0 ? labels[i - 1] : label;
    const next = i < n - 1 ? labels[i + 1] : label;
    if (prev === next && prev !== label) return prev;
    return label;
  });

  const hop = times.length > 1 ? times[1] - times[0] : 0.25;

  // Merge consecutive identical labels into events.
  const events: ChordTimelineEvent[] = [];
  let runStart = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || smoothed[i] !== smoothed[runStart]) {
      const label = smoothed[runStart];
      const durationSec = (i - runStart) * hop;
      if (label >= 0 && durationSec >= MIN_EVENT_SEC) {
        events.push({
          timeSec: round2(times[runStart]),
          symbol: templates[label].symbol,
          durationSec: round2(durationSec),
        });
      }
      runStart = i;
    }
  }

  // Re-join identical neighbours that only got separated by dropped noise.
  const merged: ChordTimelineEvent[] = [];
  for (const e of events) {
    const prev = merged[merged.length - 1];
    if (prev && prev.symbol === e.symbol && e.timeSec - (prev.timeSec + prev.durationSec) < hop * 2.5) {
      prev.durationSec = round2(e.timeSec + e.durationSec - prev.timeSec);
    } else {
      merged.push({ ...e });
    }
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Key + tempo estimation
// ---------------------------------------------------------------------------

/** Krumhansl-Kessler major key profile (C major). */
const KRUMHANSL_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  if (da <= 0 || db <= 0) return 0;
  return num / Math.sqrt(da * db);
}

/**
 * Estimate the (major) key by correlating summed chroma against the
 * Krumhansl major profile at all 12 rotations.
 */
export function estimateKey(chroma: number[][]): { keyPc: number; name: string } | null {
  if (chroma.length === 0) return null;
  const sum = new Array<number>(12).fill(0);
  for (const frame of chroma) {
    for (let pc = 0; pc < 12; pc++) sum[pc] += frame[pc];
  }
  if (sum.every((v) => v <= 0)) return null;
  let bestPc = 0;
  let bestCorr = -Infinity;
  for (let key = 0; key < 12; key++) {
    const rotated = new Array<number>(12);
    for (let pc = 0; pc < 12; pc++) rotated[pc] = KRUMHANSL_MAJOR[mod12(pc - key)];
    const corr = pearson(sum, rotated);
    if (corr > bestCorr) {
      bestCorr = corr;
      bestPc = key;
    }
  }
  return { keyPc: bestPc, name: `${pcName(bestPc, prefersFlat(bestPc))} major` };
}

/**
 * Honest placeholder: real beat tracking (onset detection + tempogram
 * autocorrelation) is beyond this in-browser analyzer, and a made-up BPM
 * would be worse than none. The UI shows "not estimated" for null.
 */
export function estimateTempo(): number | null {
  return null;
}
