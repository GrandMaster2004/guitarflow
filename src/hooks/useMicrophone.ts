"use client";

/**
 * Reusable microphone capture hook.
 *
 * Owns the getUserMedia stream + AudioContext + AnalyserNode lifecycle:
 * permission states, an optional band-pass filter chain ahead of the
 * analyser, StrictMode-safe teardown, and cleanup on unmount so no stream
 * or context ever leaks. Consumers read `analyser` (non-null while active)
 * and run their own analysis loop — see usePitchDetection/useChordListener.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export type MicState = "idle" | "requesting" | "active" | "denied" | "unsupported" | "error";

export interface MicOptions {
  /** AnalyserNode fftSize (power of two). Default 4096. */
  fftSize?: number;
  /** Optional high-pass cutoff in Hz applied before analysis (kills rumble). */
  highpassHz?: number;
  /** Optional low-pass cutoff in Hz applied before analysis (kills hiss). */
  lowpassHz?: number;
}

export interface Microphone {
  state: MicState;
  /** Non-null while state === "active". */
  analyser: AnalyserNode | null;
  /** Sample rate of the active context (0 when inactive). */
  sampleRate: number;
  /** Request permission and start capturing. Resolves true on success. */
  start: () => Promise<boolean>;
  stop: () => void;
}

export function useMicrophone(options: MicOptions = {}): Microphone {
  const [state, setState] = useState<MicState>("idle");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [sampleRate, setSampleRate] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const disposedRef = useRef(false);
  const startingRef = useRef(false);
  // Options are read once per start() call; keep the latest without
  // retriggering callbacks when an inline object literal is passed.
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const stop = useCallback(() => {
    startingRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
    setAnalyser(null);
    setSampleRate(0);
    setState("idle");
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    if (streamRef.current || startingRef.current) return streamRef.current !== null;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return false;
    }
    startingRef.current = true;
    setState("requesting");
    let stream: MediaStream | null = null;
    try {
      // Raw signal: browser DSP (echo cancellation etc.) mangles pitch content.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      // The user may have navigated away while the permission prompt was open.
      if (disposedRef.current || !startingRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      if (disposedRef.current || !startingRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close().catch(() => undefined);
        return false;
      }

      const { fftSize = 4096, highpassHz, lowpassHz } = optionsRef.current;
      const source = ctx.createMediaStreamSource(stream);
      const node = ctx.createAnalyser();
      node.fftSize = fftSize;
      node.smoothingTimeConstant = 0;

      let tail: AudioNode = source;
      if (highpassHz) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = highpassHz;
        tail.connect(hp);
        tail = hp;
      }
      if (lowpassHz) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = lowpassHz;
        tail.connect(lp);
        tail = lp;
      }
      tail.connect(node);

      streamRef.current = stream;
      ctxRef.current = ctx;
      startingRef.current = false;
      setAnalyser(node);
      setSampleRate(ctx.sampleRate);
      setState("active");
      return true;
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop());
      startingRef.current = false;
      const name = err instanceof DOMException ? err.name : "";
      setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
      return false;
    }
  }, []);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      stop();
    };
  }, [stop]);

  return { state, analyser, sampleRate, start, stop };
}
