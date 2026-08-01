"use client";

/**
 * Continuous pitch-detection loop over an active AnalyserNode.
 *
 * Runs YIN (lib/audio/pitch) on time-domain snapshots at ~25 FPS and hands
 * every frame (result or null) to `onFrame`. The callback lives in a ref so
 * consumers can pass inline closures without restarting the loop; the loop
 * itself starts/stops with the analyser.
 */

import { useEffect, useRef } from "react";
import { detectPitch, type PitchResult } from "@/lib/audio/pitch";

export interface PitchDetectionOptions {
  /** Minimum ms between detections. Default 40 (~25 FPS). */
  intervalMs?: number;
  /** Frames with clarity below this are reported as null. Default 0.5. */
  minClarity?: number;
}

export function usePitchDetection(
  analyser: AnalyserNode | null,
  sampleRate: number,
  onFrame: (result: PitchResult | null) => void,
  options: PitchDetectionOptions = {}
): void {
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!analyser || sampleRate <= 0) return;
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const { intervalMs = 40, minClarity = 0.5 } = optionsRef.current;
      if (t - last < intervalMs) return;
      last = t;
      analyser.getFloatTimeDomainData(buf);
      const result = detectPitch(buf, sampleRate);
      onFrameRef.current(result !== null && result.clarity >= minClarity ? result : null);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [analyser, sampleRate]);
}
