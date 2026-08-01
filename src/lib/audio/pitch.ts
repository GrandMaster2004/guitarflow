/**
 * Monophonic pitch detection for the tuner.
 *
 * Uses a McLeod-style normalized autocorrelation (NSDF) with parabolic
 * interpolation around the best lag for sub-sample accuracy. Tuned for
 * guitar: low E (E2, 82.4 Hz) needs several periods inside the analysis
 * window, so feed this a buffer of at least 2048 samples at 44.1 kHz —
 * the tuner page uses 4096.
 */

/** Below this RMS the buffer is treated as silence. */
const RMS_THRESHOLD = 0.008;
/** Fundamental search range in Hz — covers drop tunings up to high frets. */
const MIN_FREQ = 60;
const MAX_FREQ = 1000;
/** Minimum NSDF peak value for a detection to count (rejects broadband noise). */
const CLARITY_THRESHOLD = 0.8;
/** A peak within this fraction of the global best is accepted (earliest wins). */
const PEAK_TOLERANCE = 0.9;

/**
 * Detect the fundamental frequency of a time-domain buffer.
 * Returns the frequency in Hz, or null when the signal is silence/noise.
 */
export function detectPitch(buf: Float32Array, sampleRate: number): number | null {
  const n = buf.length;
  if (n < 512) return null;

  // 1. Silence gate.
  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += buf[i] * buf[i];
  const rms = Math.sqrt(sumSq / n);
  if (rms < RMS_THRESHOLD) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / MAX_FREQ));
  const maxLag = Math.min(Math.floor(sampleRate / MIN_FREQ), n - 2);
  if (minLag >= maxLag) return null;

  // 2. Normalized square difference function (McLeod):
  //    nsdf[tau] = 2 * acf(tau) / (sum of squares over the overlap).
  //    Values live in [-1, 1]; a periodic signal peaks near 1 at its period.
  const nsdf = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let acf = 0;
    let norm = 0;
    for (let i = 0, j = tau; j < n; i++, j++) {
      acf += buf[i] * buf[j];
      norm += buf[i] * buf[i] + buf[j] * buf[j];
    }
    nsdf[tau] = norm > 0 ? (2 * acf) / norm : 0;
  }

  // 3. Peak picking: skip the initial self-correlated region, then collect the
  //    local maximum of every positively-correlated region. Choosing the first
  //    peak close to the global best avoids octave errors from harmonics.
  const peaks: number[] = [];
  let tau = 1;
  while (tau <= maxLag && nsdf[tau] > 0) tau++; // descend out of the lag-0 lobe
  while (tau <= maxLag) {
    while (tau <= maxLag && nsdf[tau] <= 0) tau++; // find positive crossing
    let bestTau = -1;
    let bestVal = -Infinity;
    while (tau <= maxLag && nsdf[tau] > 0) {
      if (nsdf[tau] > bestVal) {
        bestVal = nsdf[tau];
        bestTau = tau;
      }
      tau++;
    }
    if (bestTau >= minLag) peaks.push(bestTau);
  }
  if (peaks.length === 0) return null;

  let highest = -Infinity;
  for (const p of peaks) if (nsdf[p] > highest) highest = nsdf[p];
  if (highest < CLARITY_THRESHOLD) return null;

  let chosen = peaks[0];
  const threshold = highest * PEAK_TOLERANCE;
  for (const p of peaks) {
    if (nsdf[p] >= threshold) {
      chosen = p;
      break;
    }
  }

  // 4. Parabolic interpolation for sub-sample lag accuracy.
  const refinedLag = parabolicPeak(nsdf, chosen);
  const freq = sampleRate / refinedLag;
  if (freq < MIN_FREQ || freq > MAX_FREQ || !Number.isFinite(freq)) return null;
  return freq;
}

/**
 * Fit a parabola through (i-1, i, i+1) and return the interpolated peak
 * position. Falls back to the integer index at array edges or degenerate fits.
 */
function parabolicPeak(values: Float32Array, index: number): number {
  if (index <= 0 || index >= values.length - 1) return index;
  const a = values[index - 1];
  const b = values[index];
  const c = values[index + 1];
  const denom = a - 2 * b + c;
  if (denom === 0) return index;
  const shift = (0.5 * (a - c)) / denom;
  if (!Number.isFinite(shift) || Math.abs(shift) > 1) return index;
  return index + shift;
}
