"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Mic,
  MicOff,
  PartyPopper,
  Play,
  RotateCcw,
  ShieldAlert,
  Volume2,
} from "lucide-react";
import { Badge, Button, Card, PageHeader, Segmented } from "@/components/ui";
import { TunerGauge } from "@/components/tuner/TunerGauge";
import { StringRow } from "@/components/tuner/StringRow";
import { detectPitch } from "@/lib/audio/pitch";
import { playNoteMidi } from "@/lib/audio/engine";
import {
  freqToMidi,
  midiToFreq,
  midiToName,
  mod12,
  pcName,
  STANDARD_TUNING_MIDI,
  STRING_LABELS,
} from "@/lib/music/theory";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { formatClock } from "@/lib/utils";

type MicState = "idle" | "requesting" | "live" | "denied" | "error";
type TunerMode = "auto" | "manual";

interface Reading {
  /** Smoothed detected frequency in Hz. */
  freq: number;
  /** MIDI note on display: nearest chromatic note (auto) or string target (manual). */
  midi: number;
  /** Cents offset from the displayed note, clamped to ±50. */
  cents: number;
  /** Closest open string when the pitch is within a semitone of one. */
  closestString: number | null;
}

const IN_TUNE_CENTS = 5;
const HOLD_MS = 950;
const DETECT_INTERVAL_MS = 50;
const SILENCE_FRAMES = 6;
const SMOOTHING_WINDOW = 5;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export default function TunerPage() {
  const a4Setting = useSettingsStore((s) => s.a4);
  const setA4 = useSettingsStore((s) => s.setA4);

  // Persisted settings hydrate after mount — render the 440 default until then.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const a4 = mounted ? a4Setting : 440;

  const [micState, setMicState] = useState<MicState>("idle");
  const [mode, setMode] = useState<TunerMode>("auto");
  const [selected, setSelected] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const [tuned, setTuned] = useState<boolean[]>(() => Array.from({ length: 6 }, () => false));
  const [celebrate, setCelebrate] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Refs mirroring reactive state for use inside the detection loop.
  const modeRef = useRef(mode);
  const selectedRef = useRef(selected);
  const a4Ref = useRef(a4);
  const tunedRef = useRef(tuned);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  useEffect(() => {
    a4Ref.current = a4;
  }, [a4]);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recentRef = useRef<number[]>([]);
  const silenceRef = useRef(0);
  const holdRef = useRef<{ idx: number; since: number } | null>(null);
  /** Start of the current practice segment (reset after each log). */
  const startedAtRef = useRef<number | null>(null);
  /** When the mic was enabled, for the elapsed readout. */
  const micSinceRef = useRef<number | null>(null);
  const hadPitchRef = useRef(false);

  /** Log the current segment as tuner practice (>=10s and real pitch heard). */
  const logSegment = useCallback(() => {
    const startedAt = startedAtRef.current;
    if (startedAt === null || !hadPitchRef.current) return;
    const durationSec = Math.round((Date.now() - startedAt) / 1000);
    if (durationSec >= 10) {
      usePracticeStore.getState().logSession({
        activity: "tuner",
        durationSec,
        startedAt,
        detail: "standard-tuning",
      });
    }
    startedAtRef.current = Date.now();
    hadPitchRef.current = false;
  }, []);

  const markTuned = useCallback(
    (idx: number) => {
      if (tunedRef.current[idx]) return;
      const next = tunedRef.current.map((t, i) => (i === idx ? true : t));
      tunedRef.current = next;
      setTuned(next);
      if (next.every(Boolean)) {
        setCelebrate(true);
        logSegment();
      }
    },
    [logSegment]
  );

  const handleDetection = useCallback(
    (raw: number | null) => {
      if (raw === null) {
        silenceRef.current += 1;
        if (silenceRef.current > SILENCE_FRAMES) {
          recentRef.current = [];
          holdRef.current = null;
          setReading((r) => (r === null ? r : null));
        }
        return;
      }
      silenceRef.current = 0;
      hadPitchRef.current = true;

      // Median of the last few detections keeps the display steady.
      const recent = recentRef.current;
      recent.push(raw);
      if (recent.length > SMOOTHING_WINDOW) recent.shift();
      const freq = median(recent);

      const midiFloat = freqToMidi(freq, a4Ref.current);

      let closest = 0;
      for (let i = 1; i < STANDARD_TUNING_MIDI.length; i++) {
        if (
          Math.abs(midiFloat - STANDARD_TUNING_MIDI[i]) <
          Math.abs(midiFloat - STANDARD_TUNING_MIDI[closest])
        ) {
          closest = i;
        }
      }
      const closestString =
        Math.abs(midiFloat - STANDARD_TUNING_MIDI[closest]) <= 1 ? closest : null;

      const manual = modeRef.current === "manual";
      const targetString = manual ? selectedRef.current : closest;
      const stringCents = (midiFloat - STANDARD_TUNING_MIDI[targetString]) * 100;

      const displayMidi = manual ? STANDARD_TUNING_MIDI[targetString] : Math.round(midiFloat);
      const rawCents = manual ? stringCents : (midiFloat - displayMidi) * 100;
      const cents = Math.max(-50, Math.min(50, rawCents));

      // Holding a string inside the green zone for ~1s marks it tuned.
      if (Math.abs(stringCents) <= IN_TUNE_CENTS) {
        const now = performance.now();
        const hold = holdRef.current;
        if (hold && hold.idx === targetString) {
          if (now - hold.since >= HOLD_MS) markTuned(targetString);
        } else {
          holdRef.current = { idx: targetString, since: now };
        }
      } else {
        holdRef.current = null;
      }

      setReading({ freq, midi: displayMidi, cents, closestString });
    },
    [markTuned]
  );

  const stopMic = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
    logSegment();
    startedAtRef.current = null;
    micSinceRef.current = null;
    recentRef.current = [];
    silenceRef.current = 0;
    holdRef.current = null;
    setReading(null);
    setElapsed(0);
    setMicState("idle");
  }, [logSegment]);

  // Full teardown when leaving the page.
  const disposedRef = useRef(false);
  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      stopMic();
    };
  }, [stopMic]);

  const enableMic = useCallback(async () => {
    if (streamRef.current || micState === "requesting") return;
    setMicState("requesting");
    let stream: MediaStream | null = null;
    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setMicState("error");
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      // The user may have navigated away while the permission prompt was open.
      if (disposedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      if (disposedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close().catch(() => undefined);
        return;
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      streamRef.current = stream;
      ctxRef.current = ctx;
      startedAtRef.current = Date.now();
      micSinceRef.current = Date.now();
      hadPitchRef.current = false;
      recentRef.current = [];
      silenceRef.current = 0;
      holdRef.current = null;
      tunedRef.current = Array.from({ length: 6 }, () => false);
      setTuned(tunedRef.current);
      setCelebrate(false);
      setReading(null);
      setElapsed(0);
      setMicState("live");

      const buf = new Float32Array(analyser.fftSize);
      let last = 0;
      const loop = (t: number) => {
        rafRef.current = requestAnimationFrame(loop);
        if (t - last < DETECT_INTERVAL_MS) return;
        last = t;
        analyser.getFloatTimeDomainData(buf);
        handleDetection(detectPitch(buf, ctx.sampleRate));
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      // `stream` covers failures before streamRef is assigned (e.g. ctx.resume throwing).
      stream?.getTracks().forEach((t) => t.stop());
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      const name = err instanceof DOMException ? err.name : "";
      setMicState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
    }
  }, [handleDetection, micState]);

  // Elapsed-time readout while the mic is live.
  useEffect(() => {
    if (micState !== "live") return;
    const id = window.setInterval(() => {
      if (micSinceRef.current !== null) {
        setElapsed(Math.floor((Date.now() - micSinceRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [micState]);

  const onSelectString = useCallback((i: number) => {
    setMode("manual");
    setSelected(i);
    holdRef.current = null;
  }, []);

  const resetTuned = useCallback(() => {
    tunedRef.current = Array.from({ length: 6 }, () => false);
    setTuned(tunedRef.current);
    setCelebrate(false);
    holdRef.current = null;
  }, []);

  const playReference = useCallback((midi: number) => {
    void playNoteMidi(midi, 2);
  }, []);

  const inTune = reading !== null && Math.abs(reading.cents) <= IN_TUNE_CENTS;
  const noteName = reading ? pcName(mod12(reading.midi)) : null;
  const octave = reading ? Math.floor(reading.midi / 12) - 1 : null;
  const tunedCount = tuned.filter(Boolean).length;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Tuner"
        subtitle="Tune with your microphone — pitch is detected locally in your browser, in real time."
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">A4</span>
          {mounted ? (
            <Segmented
              options={[
                { value: 440, label: "440 Hz" },
                { value: 442, label: "442 Hz" },
              ]}
              value={a4}
              onChange={setA4}
            />
          ) : (
            <div className="glass h-[34px] w-[136px] rounded-xl" aria-hidden />
          )}
        </div>
      </PageHeader>

      {micState !== "live" && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05, ease: "easeOut" }}
        >
          {micState === "denied" ? (
            <Card className="border-danger/30">
              <div className="flex items-start gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold">Microphone access is blocked</h2>
                  <p className="mt-1 text-sm text-ink-soft">
                    GuitarFlow needs the mic to hear your strings. Nothing is recorded — audio is
                    analyzed on your device only. To allow access:
                  </p>
                  <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
                    <li>Click the lock or permissions icon in your browser&apos;s address bar.</li>
                    <li>
                      Set <span className="font-semibold text-ink">Microphone</span> to{" "}
                      <span className="font-semibold text-ink">Allow</span>.
                    </li>
                    <li>Reload the page if the change doesn&apos;t apply right away.</li>
                  </ol>
                  <div className="mt-4">
                    <Button onClick={() => void enableMic()} aria-label="Try enabling the microphone again">
                      <Mic className="h-4 w-4" />
                      Try again
                    </Button>
                  </div>
                  <p className="mt-3 text-xs text-ink-faint">
                    No mic handy? Use the reference tones below to tune by ear.
                  </p>
                </div>
              </div>
            </Card>
          ) : micState === "error" ? (
            <Card className="border-danger/30">
              <div className="flex items-start gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold">Couldn&apos;t access the microphone</h2>
                  <p className="mt-1 text-sm text-ink-soft">
                    Make sure a microphone is connected and that you&apos;re on a secure (https)
                    connection, then try again. You can always tune by ear with the reference tones
                    below.
                  </p>
                  <div className="mt-4">
                    <Button onClick={() => void enableMic()} aria-label="Try enabling the microphone again">
                      <Mic className="h-4 w-4" />
                      Try again
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="flex flex-col items-center px-6 py-14 text-center">
              <span className="relative grid h-16 w-16 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
                <span className="absolute inset-0 animate-pulse-glow rounded-2xl bg-primary/10" aria-hidden />
                <Mic className="relative h-8 w-8" />
              </span>
              <h2 className="mt-5 font-display text-xl font-bold">Ready to get in tune?</h2>
              <p className="mt-2 max-w-md text-sm text-ink-soft">
                Enable your microphone and pluck a string. Everything is analyzed locally in your
                browser — no audio is recorded or uploaded.
              </p>
              <Button
                size="lg"
                className="mt-6"
                onClick={() => void enableMic()}
                disabled={micState === "requesting"}
                aria-label="Enable microphone"
              >
                <Mic className="h-5 w-5" />
                {micState === "requesting" ? "Waiting for permission…" : "Enable microphone"}
              </Button>
            </Card>
          )}
        </motion.div>
      )}

      {micState === "live" && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="grid gap-5 lg:grid-cols-5"
        >
          {/* Gauge + note readout */}
          <Card className="lg:col-span-3">
            <div className="flex items-center justify-between gap-3">
              <Badge color="success">
                <span className="h-1.5 w-1.5 animate-pulse-glow rounded-full bg-success" aria-hidden />
                Live · {formatClock(elapsed)}
              </Badge>
              <Button variant="ghost" size="sm" onClick={stopMic} aria-label="Stop microphone">
                <MicOff className="h-4 w-4" />
                Stop
              </Button>
            </div>

            <div className="mt-5 flex min-h-28 flex-col items-center justify-center text-center">
              {reading && noteName !== null ? (
                <>
                  <div className="font-display text-6xl font-bold leading-none sm:text-7xl">
                    <span className={inTune ? "text-success" : "text-gradient"}>{noteName}</span>
                    <span className="ml-1 align-super text-2xl font-semibold text-ink-faint">
                      {octave}
                    </span>
                  </div>
                  <div className="mt-3 text-sm tabular-nums text-ink-soft">
                    {reading.freq.toFixed(1)} Hz
                    <span className="mx-2 text-ink-faint">·</span>
                    {reading.cents >= 0 ? "+" : "−"}
                    {Math.abs(Math.round(reading.cents))} cents
                  </div>
                </>
              ) : (
                <>
                  <div className="font-display text-3xl font-semibold text-ink-faint">Listening…</div>
                  <div className="mt-2 text-sm text-ink-faint">
                    Pluck a string near your microphone.
                  </div>
                </>
              )}
            </div>

            <div className="mt-2">
              <TunerGauge cents={reading ? reading.cents : null} />
            </div>

            {mode === "manual" && (
              <p className="mt-3 text-center text-xs text-ink-faint">
                Target {midiToName(STANDARD_TUNING_MIDI[selected])} ·{" "}
                {midiToFreq(STANDARD_TUNING_MIDI[selected], a4).toFixed(1)} Hz
              </p>
            )}
          </Card>

          {/* String selection */}
          <Card className="lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold">Strings</h2>
              <div className="flex items-center gap-1.5">
                <Segmented<TunerMode>
                  options={[
                    { value: "auto", label: "Auto" },
                    { value: "manual", label: "Manual" },
                  ]}
                  value={mode}
                  onChange={(m) => {
                    setMode(m);
                    holdRef.current = null;
                  }}
                />
                <Button variant="ghost" size="sm" onClick={resetTuned} aria-label="Reset tuned strings">
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-ink-faint">
              {mode === "auto"
                ? "Play any string — the tuner finds it automatically."
                : `Tuning the ${STRING_LABELS[selected]} string.`}
            </p>

            <div className="mt-4">
              <StringRow
                a4={a4}
                mode={mode}
                selected={selected}
                active={reading?.closestString ?? null}
                tuned={tuned}
                onSelect={onSelectString}
              />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-xs text-ink-faint">
                Hold a string in tune for a second to lock it in.
              </span>
              <Badge color={tunedCount === 6 ? "success" : "neutral"}>{tunedCount}/6 tuned</Badge>
            </div>

            <AnimatePresence>
              {celebrate && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 300, damping: 22 }}
                  className="mt-4 flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4"
                >
                  <motion.span
                    initial={{ rotate: -14, scale: 0.6 }}
                    animate={{ rotate: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 12, delay: 0.1 }}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/20 text-success"
                    aria-hidden
                  >
                    <PartyPopper className="h-5 w-5" />
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm font-bold text-success">
                      All six strings in tune!
                    </div>
                    <div className="text-xs text-ink-soft">Beautiful. Your guitar is ready to play.</div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={resetTuned}>
                    Tune again
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </Card>
        </motion.div>
      )}

      {/* Reference tones — mic-free fallback */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.12, ease: "easeOut" }}
      >
        <Card className="mt-5">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-secondary" aria-hidden />
            <h2 className="font-display text-base font-semibold">Reference tones</h2>
          </div>
          <p className="mt-1 text-xs text-ink-faint">
            No microphone? Play each open string and match it by ear.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {STANDARD_TUNING_MIDI.map((midi, i) => (
              <button
                key={midi}
                type="button"
                onClick={() => playReference(midi)}
                aria-label={`Play reference tone ${midiToName(midi)} for the ${STRING_LABELS[i]} string`}
                className="group flex flex-col items-center gap-1 rounded-xl border border-border bg-white/[0.03] px-2 py-3 transition-all hover:border-secondary/40 hover:bg-secondary/10 active:scale-[0.97]"
              >
                <Play className="h-3.5 w-3.5 text-ink-faint transition-colors group-hover:text-secondary" aria-hidden />
                <span className="font-display text-base font-bold leading-none">{midiToName(midi)}</span>
                <span className="text-[10px] text-ink-faint">{STRING_LABELS[i].split(" ")[0]} string</span>
              </button>
            ))}
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
