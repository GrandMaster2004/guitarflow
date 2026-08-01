/**
 * Pure helpers for the scale library and fretboard explorer.
 * No React, no browser APIs — safe to import anywhere.
 */

import { SCALES, mod12, type ScaleId, type ScaleInfo } from "@/lib/music/theory";

export type ScaleCategory = ScaleInfo["category"];

/** Display order for scale categories. */
export const CATEGORY_ORDER: ScaleCategory[] = ["essential", "pentatonic", "minor", "mode"];

export const CATEGORY_LABELS: Record<ScaleCategory, string> = {
  essential: "Essential",
  pentatonic: "Pentatonic",
  minor: "Minor",
  mode: "Modes",
};

/** A short practice suggestion per scale category. */
export const CATEGORY_TIPS: Record<ScaleCategory, string> = {
  essential:
    "Play it slowly with the metronome at 60 BPM and say every note name out loud — fretboard knowledge sticks fastest when you name what you play.",
  pentatonic:
    "Practice with the blues backing in A — five notes, zero wrong ones. Bend into the notes and let phrases breathe.",
  minor:
    "Loop one octave and always resolve your phrase on the root so your ear learns the pull of the raised degrees.",
  mode: "Let the open root string drone underneath while you play — the mode's unique color only shows against its root.",
};

/**
 * Whole/half-step formula from the scale intervals.
 * Successive semitone gaps (wrapping to the octave): 1 = H, 2 = W, 3 = W+H.
 */
export function scaleFormula(intervals: number[]): string[] {
  const steps: string[] = [];
  for (let i = 0; i < intervals.length; i++) {
    const next = i + 1 < intervals.length ? intervals[i + 1] : intervals[0] + 12;
    const gap = next - intervals[i];
    steps.push(gap === 1 ? "H" : gap === 2 ? "W" : gap === 3 ? "W+H" : `${gap}st`);
  }
  return steps;
}

/**
 * One octave of the scale ascending then descending, as MIDI notes,
 * starting from the first root at or above MIDI 45 (A2).
 */
export function buildScaleSequence(rootPc: number, scaleId: ScaleId): number[] {
  const base = 45 + mod12(rootPc - mod12(45)); // first midi >= 45 with this pitch class
  const ascending = [...SCALES[scaleId].intervals.map((i) => base + i), base + 12];
  // Mirror back down, without repeating the top note, ending on the root.
  return [...ascending, ...ascending.slice(0, -1).reverse()];
}
