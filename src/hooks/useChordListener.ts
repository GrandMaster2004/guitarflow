"use client";

/**
 * One-shot chord capture: open the mic, wait for a strum, analyze it, name it.
 *
 * State machine: idle -> requesting -> listening (armed, watching RMS for a
 * strum onset) -> analyzing (skip the attack transient, average several
 * spectrum snapshots into chroma) -> result. The mic is released as soon as
 * a result is ready, so the indicator light never lingers. Used by the Chord
 * Identifier page and the Progression Trainer's mic button.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  averageChroma,
  chromaFromSpectrum,
  identifyChord,
  type ChordIdentification,
} from "@/lib/audio/chord-id";
import { useMicrophone, type MicState } from "@/hooks/useMicrophone";

export type ChordListenPhase =
  | "idle"
  | "requesting"
  | "listening"
  | "analyzing"
  | "result"
  | "denied"
  | "unsupported"
  | "error";

export interface ChordListener {
  phase: ChordListenPhase;
  /** Set when phase === "result". Null means "heard a strum, couldn't name it". */
  result: ChordIdentification | null;
  /** Begin (or restart) a listen. Must be called from a user gesture. */
  start: () => void;
  /** Stop listening and drop any pending capture. */
  cancel: () => void;
}

/** Big FFT: 2.9 Hz bins at 48 kHz, enough to separate low-string semitones. */
const FFT_SIZE = 16384;
/** Absolute RMS floor for a strum onset. */
const ONSET_RMS = 0.02;
/** ...or this multiple of the tracked ambient noise floor, whichever is higher. */
const ONSET_FLOOR_RATIO = 3.5;
/** Let the pick attack (broadband noise) pass before sampling the spectrum. */
const ATTACK_SETTLE_MS = 170;
/** Spacing between spectrum snapshots and how many to average. */
const CAPTURE_EVERY_MS = 130;
const CAPTURE_FRAMES = 6;
/** Give up on a capture that never accumulates enough usable frames. */
const CAPTURE_TIMEOUT_MS = 1600;

export function useChordListener(onResult?: (r: ChordIdentification | null) => void): ChordListener {
  const mic = useMicrophone({ fftSize: FFT_SIZE, highpassHz: 55 });
  const [phase, setPhase] = useState<ChordListenPhase>("idle");
  const [result, setResult] = useState<ChordIdentification | null>(null);

  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  /** True from start() until a result lands or the listen is cancelled. */
  const sessionRef = useRef(false);

  const micStop = mic.stop;

  const start = useCallback(() => {
    sessionRef.current = true;
    setResult(null);
    setPhase("requesting");
    void mic.start();
  }, [mic.start]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = useCallback(() => {
    sessionRef.current = false;
    micStop();
    setResult(null);
    setPhase("idle");
  }, [micStop]);

  // Surface permission/support failures from the mic as terminal phases.
  useEffect(() => {
    const failed: MicState[] = ["denied", "unsupported", "error"];
    if (failed.includes(mic.state) && sessionRef.current) {
      sessionRef.current = false;
      setPhase(mic.state as ChordListenPhase);
    }
  }, [mic.state]);

  // The capture loop — runs whenever the mic is live and a session is open.
  useEffect(() => {
    const analyser = mic.analyser;
    if (!analyser || mic.sampleRate <= 0 || !sessionRef.current) return;

    setPhase("listening");
    const timeBuf = new Float32Array(analyser.fftSize);
    const freqBuf = new Float32Array(analyser.frequencyBinCount);
    const frames: Float32Array[] = [];
    let stage: "armed" | "capturing" = "armed";
    let noiseFloor = 0.008;
    let onsetAt = 0;
    let lastCapture = 0;
    let raf = 0;

    const finalize = () => {
      cancelAnimationFrame(raf);
      const avg = averageChroma(frames);
      const id = avg ? identifyChord(avg) : null;
      sessionRef.current = false;
      micStop();
      setResult(id);
      setPhase("result");
      onResultRef.current?.(id);
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      analyser.getFloatTimeDomainData(timeBuf);
      // RMS over the freshest ~2048 samples (tail of the analyser window).
      let sumSq = 0;
      const n = timeBuf.length;
      for (let i = n - 2048; i < n; i++) sumSq += timeBuf[i] * timeBuf[i];
      const rms = Math.sqrt(sumSq / 2048);

      if (stage === "armed") {
        // Track ambient level: follow drops immediately, rises only slowly,
        // so a strum registers as an onset but a noisy room doesn't.
        noiseFloor = rms < noiseFloor ? rms : noiseFloor * 1.01 + 1e-5;
        if (rms > Math.max(ONSET_RMS, noiseFloor * ONSET_FLOOR_RATIO)) {
          stage = "capturing";
          onsetAt = t;
          lastCapture = 0;
          setPhase("analyzing");
        }
        return;
      }

      // capturing
      if (t - onsetAt < ATTACK_SETTLE_MS) return;
      if (t - lastCapture >= CAPTURE_EVERY_MS) {
        lastCapture = t;
        analyser.getFloatFrequencyData(freqBuf);
        const chroma = chromaFromSpectrum(freqBuf, mic.sampleRate, analyser.fftSize);
        if (chroma) frames.push(chroma);
      }
      if (frames.length >= CAPTURE_FRAMES || t - onsetAt > CAPTURE_TIMEOUT_MS) finalize();
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mic.analyser, mic.sampleRate, micStop]);

  return { phase, result, start, cancel };
}
