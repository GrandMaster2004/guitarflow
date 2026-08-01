"use client";

/**
 * Drift-free metronome engine.
 *
 * A 25ms setInterval "scheduler" looks ahead 100ms against an accumulating
 * `nextBeatTime` (performance.now() clock). Every beat that falls inside the
 * lookahead window is committed via setTimeout at its exact wall-clock offset,
 * then `nextBeatTime += beatInterval` — BPM is re-read for every beat so tempo
 * changes take effect on the next beat without restarting, and error never
 * accumulates.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ensureAudio,
  playClick,
  setMasterVolume,
  type ClickTheme,
} from "@/lib/audio/engine";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";

// ---------------------------------------------------------------------------
// Definitions
// ---------------------------------------------------------------------------

export type TimeSignatureId = "2/4" | "3/4" | "4/4" | "5/4" | "6/8";
export type Subdivision = "none" | "eighths" | "triplets" | "sixteenths";

export interface TimeSignatureDef {
  /** Clicks per bar. */
  beats: number;
  /** 0-based beat indices that receive the accent click (when accents are on). */
  accents: number[];
}

export const TIME_SIGNATURE_IDS: TimeSignatureId[] = ["2/4", "3/4", "4/4", "5/4", "6/8"];

export const TIME_SIGNATURES: Record<TimeSignatureId, TimeSignatureDef> = {
  "2/4": { beats: 2, accents: [0] },
  "3/4": { beats: 3, accents: [0] },
  "4/4": { beats: 4, accents: [0] },
  "5/4": { beats: 5, accents: [0] },
  // 6/8 is felt in two: six eighth-note clicks with accents on beats 1 and 4.
  "6/8": { beats: 6, accents: [0, 3] },
};

/** Clicks per beat (1 = just the beat itself). */
export const SUBDIVISION_COUNTS: Record<Subdivision, number> = {
  none: 1,
  eighths: 2,
  triplets: 3,
  sixteenths: 4,
};

export const MIN_BPM = 30;
export const MAX_BPM = 240;

const LOOKAHEAD_MS = 100;
const SCHEDULER_TICK_MS = 25;
const TAP_RESET_MS = 2500;
const MAX_TAP_INTERVALS = 4;
const MIN_LOG_SEC = 10;

/** Italian tempo marking for a BPM value. */
export function tempoName(bpm: number): string {
  if (bpm < 66) return "Largo";
  if (bpm < 76) return "Adagio";
  if (bpm < 108) return "Andante";
  if (bpm < 120) return "Moderato";
  if (bpm < 168) return "Allegro";
  return "Presto";
}

function clampBpm(v: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(v)));
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useMetronome() {
  const [bpm, setBpmState] = useState(100);
  const [signature, setSignatureState] = useState<TimeSignatureId>("4/4");
  const [subdivision, setSubdivisionState] = useState<Subdivision>("none");
  const [accentFirst, setAccentFirstState] = useState(true);
  const [theme, setThemeState] = useState<ClickTheme>("classic");
  const [running, setRunning] = useState(false);
  /** Beat position within the bar (0-based), -1 when stopped. */
  const [beatIndex, setBeatIndex] = useState(-1);
  /** Monotonic beat counter — key animations to it so they re-trigger. */
  const [beatCount, setBeatCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const logSession = usePracticeStore((s) => s.logSession);

  // Live mirrors of the settings so the scheduler always reads fresh values
  // without re-creating any timers.
  const bpmRef = useRef(bpm);
  const sigRef = useRef(signature);
  const subdivRef = useRef(subdivision);
  const accentRef = useRef(accentFirst);
  const themeRef = useRef(theme);

  const runningRef = useRef(false);
  const nextBeatTimeRef = useRef(0);
  const beatInBarRef = useRef(0);
  const startedAtRef = useRef(0);
  const schedulerIdRef = useRef<number | null>(null);
  const elapsedIdRef = useRef<number | null>(null);
  const pendingRef = useRef<Set<number>>(new Set());
  const tapTimesRef = useRef<number[]>([]);

  // --- setters that keep refs in sync ---------------------------------------

  const setBpm = useCallback((v: number) => {
    const clamped = clampBpm(v);
    bpmRef.current = clamped;
    setBpmState(clamped);
  }, []);

  const nudgeBpm = useCallback((delta: number) => setBpm(bpmRef.current + delta), [setBpm]);

  const setSignature = useCallback((sig: TimeSignatureId) => {
    sigRef.current = sig;
    beatInBarRef.current = 0; // restart the bar so accents realign
    setSignatureState(sig);
  }, []);

  const setSubdivision = useCallback((s: Subdivision) => {
    subdivRef.current = s;
    setSubdivisionState(s);
  }, []);

  const setAccentFirst = useCallback((v: boolean) => {
    accentRef.current = v;
    setAccentFirstState(v);
  }, []);

  const setTheme = useCallback((t: ClickTheme) => {
    themeRef.current = t;
    setThemeState(t);
  }, []);

  // --- scheduler -------------------------------------------------------------

  /** Fire `fn` at the given performance.now() timestamp (skipped if stopped). */
  const scheduleAt = useCallback((time: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      pendingRef.current.delete(id);
      if (runningRef.current) fn();
    }, Math.max(0, time - performance.now()));
    pendingRef.current.add(id);
  }, []);

  const schedulerTick = useCallback(() => {
    const now = performance.now();
    // If the tab was throttled (background) the clock may have fallen far
    // behind — resync instead of firing a burst of catch-up clicks.
    if (nextBeatTimeRef.current < now - 400) {
      nextBeatTimeRef.current = now + 50;
    }
    const horizon = now + LOOKAHEAD_MS;
    while (nextBeatTimeRef.current < horizon) {
      const beatTime = nextBeatTimeRef.current;
      // Re-read live settings for every beat: changes apply on the next beat.
      const beatInterval = 60_000 / bpmRef.current;
      const sig = TIME_SIGNATURES[sigRef.current];
      const idx = beatInBarRef.current % sig.beats;
      const accent = accentRef.current && sig.accents.includes(idx);
      const clickTheme = themeRef.current;

      scheduleAt(beatTime, () => {
        void playClick(clickTheme, accent ? "accent" : "beat");
        setBeatIndex(idx);
        setBeatCount((c) => c + 1);
      });

      const subs = SUBDIVISION_COUNTS[subdivRef.current];
      for (let k = 1; k < subs; k += 1) {
        scheduleAt(beatTime + (k * beatInterval) / subs, () => {
          void playClick(clickTheme, "sub");
        });
      }

      beatInBarRef.current = (idx + 1) % sig.beats;
      nextBeatTimeRef.current = beatTime + beatInterval;
    }
  }, [scheduleAt]);

  // --- transport ---------------------------------------------------------------

  const start = useCallback(async () => {
    if (runningRef.current) return;
    await ensureAudio(); // must originate from a user gesture
    setMasterVolume(useSettingsStore.getState().volume);

    runningRef.current = true;
    setRunning(true);
    setElapsedSec(0);
    beatInBarRef.current = 0;
    startedAtRef.current = Date.now();
    nextBeatTimeRef.current = performance.now() + 120; // short lead-in

    schedulerTick();
    schedulerIdRef.current = window.setInterval(schedulerTick, SCHEDULER_TICK_MS);
    elapsedIdRef.current = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);
  }, [schedulerTick]);

  const stop = useCallback(() => {
    if (!runningRef.current) return;
    runningRef.current = false;
    setRunning(false);
    setBeatIndex(-1);

    if (schedulerIdRef.current !== null) {
      window.clearInterval(schedulerIdRef.current);
      schedulerIdRef.current = null;
    }
    if (elapsedIdRef.current !== null) {
      window.clearInterval(elapsedIdRef.current);
      elapsedIdRef.current = null;
    }
    pendingRef.current.forEach((id) => window.clearTimeout(id));
    pendingRef.current.clear();

    const durationSec = Math.round((Date.now() - startedAtRef.current) / 1000);
    setElapsedSec(durationSec);
    if (durationSec >= MIN_LOG_SEC) {
      logSession({
        activity: "metronome",
        durationSec,
        startedAt: startedAtRef.current,
        detail: `${bpmRef.current} BPM · ${sigRef.current}`,
      });
    }
  }, [logSession]);

  const toggle = useCallback(async () => {
    if (runningRef.current) stop();
    else await start();
  }, [start, stop]);

  // Stop (and log, if long enough) when the component unmounts.
  useEffect(() => {
    return () => stop();
  }, [stop]);

  // --- tap tempo ---------------------------------------------------------------

  const tap = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    const last = taps[taps.length - 1];
    if (taps.length > 0 && now - last > TAP_RESET_MS) taps.length = 0;
    taps.push(now);
    if (taps.length > MAX_TAP_INTERVALS + 1) taps.shift();
    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i += 1) sum += taps[i] - taps[i - 1];
      setBpm(60_000 / (sum / (taps.length - 1)));
    }
  }, [setBpm]);

  return {
    bpm,
    setBpm,
    nudgeBpm,
    signature,
    setSignature,
    subdivision,
    setSubdivision,
    accentFirst,
    setAccentFirst,
    theme,
    setTheme,
    running,
    beatIndex,
    beatCount,
    elapsedSec,
    start,
    stop,
    toggle,
    tap,
  };
}
