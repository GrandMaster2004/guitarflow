"use client";

/**
 * Progression Trainer — running practice view.
 *
 * Timing model: one 250ms setInterval tick compares performance.now() against
 * an absolute deadline (no chained full-length timeouts, so no drift). The
 * deadline advances by exactly one interval per switch; if the tab was
 * suspended we resynchronize to now + interval.
 *
 * Chord order is a small queue: `queueRef` always holds what's coming next
 * (so the "up next" preview is truthful even in random/shuffle modes) and
 * `historyRef` lets Prev walk backwards in any mode.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Pause,
  Play,
  Repeat,
  Square,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { voicingMidiNotes, type ChordDefinition } from "@/lib/music/chords";
import { CHORD_QUALITIES, pcName, prefersFlat } from "@/lib/music/theory";
import { playChordMidi, speak } from "@/lib/audio/engine";
import { useSettingsStore } from "@/store/settings";
import { cn, formatClock } from "@/lib/utils";
import { CountdownRing } from "./CountdownRing";
import { MODE_LABELS, type RunResult, type TrainerConfig, type TrainerMode } from "./types";

const TICK_MS = 250;

/** "Am" -> "A minor", "F#m7" -> "F sharp minor 7th" — for the voice countdown. */
function spokenChordName(def: ChordDefinition): string {
  const root = pcName(def.rootPc, prefersFlat(def.rootPc));
  const accidental = root.length > 1 ? (root[1] === "#" ? " sharp" : " flat") : "";
  return `${root[0]}${accidental} ${CHORD_QUALITIES[def.quality].name.toLowerCase()}`;
}

/** Fisher–Yates permutation of 0..n-1, optionally avoiding a given first element. */
function shuffledOrder(n: number, avoidFirst?: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (n > 1 && avoidFirst !== undefined && order[0] === avoidFirst) {
    const k = 1 + Math.floor(Math.random() * (n - 1));
    [order[0], order[k]] = [order[k], order[0]];
  }
  return order;
}

/** Deterministic-per-mode next index (random avoids immediate repeats). */
function nextIndexOf(mode: TrainerMode, n: number, idx: number): number {
  if (mode === "reverse") return (idx - 1 + n) % n;
  if (mode === "random") {
    if (n <= 1) return 0;
    let r = Math.floor(Math.random() * (n - 1));
    if (r >= idx) r += 1;
    return r;
  }
  return (idx + 1) % n; // auto + manual
}

export function PracticeView({
  config,
  onStop,
}: {
  config: TrainerConfig;
  onStop: (result: RunResult) => void;
}) {
  const { chords, secondsPerChord, mode } = config;
  const n = chords.length;
  const timed = mode !== "manual";
  const intervalMs = secondsPerChord * 1000;

  const leftHanded = useSettingsStore((s) => s.leftHanded);
  const voiceCount = useSettingsStore((s) => s.voiceCount);
  const autoPlayChords = useSettingsStore((s) => s.autoPlayChords);
  const voiceRef = useRef(voiceCount);
  voiceRef.current = voiceCount;
  const audioRef = useRef(autoPlayChords);
  audioRef.current = autoPlayChords;
  const onStopRef = useRef(onStop);
  onStopRef.current = onStop;

  // Seed the starting chord + upcoming queue once, before first paint.
  const [seed] = useState(() => {
    let cur = 0;
    let queue: number[] = [];
    if (mode === "reverse") cur = n - 1;
    if (mode === "shuffle") {
      const order = shuffledOrder(n);
      cur = order[0];
      queue = order.slice(1);
    }
    if (queue.length === 0) queue = [nextIndexOf(mode, n, cur)];
    return { cur, queue };
  });

  const [currentIdx, setCurrentIdx] = useState(seed.cur);
  const [nextIdx, setNextIdx] = useState(seed.queue[0] ?? seed.cur);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(intervalMs);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [canPrev, setCanPrev] = useState(false);

  const currentIdxRef = useRef(seed.cur);
  const queueRef = useRef<number[]>(seed.queue);
  const historyRef = useRef<number[]>([]);
  const stepRef = useRef(0);
  const pausedRef = useRef(false);
  const deadlineRef = useRef(0);
  const remainAtPauseRef = useRef(intervalMs);
  const elapsedAccRef = useRef(0);
  const lastTickRef = useRef(0);
  const lastSpokenSecRef = useRef(-1);
  const startedAtRef = useRef(Date.now());
  const initedRef = useRef(false);

  const ensureQueue = useCallback(
    (after: number) => {
      if (queueRef.current.length > 0) return;
      if (mode === "shuffle") queueRef.current.push(...shuffledOrder(n, after));
      else queueRef.current.push(nextIndexOf(mode, n, after));
    },
    [mode, n]
  );

  const announceChord = useCallback(
    (def: ChordDefinition) => {
      if (audioRef.current) {
        void playChordMidi(voicingMidiNotes(def.voicings[0]), {
          strumMs: 26,
          durationSec: timed ? Math.min(secondsPerChord * 0.85, 2.4) : 1.8,
        });
      }
      // Queue after any in-flight countdown number instead of clobbering it.
      if (voiceRef.current) speak(spokenChordName(def), { interrupt: false });
    },
    [secondsPerChord, timed]
  );

  const advance = useCallback(
    (viaTimer: boolean) => {
      const cur = currentIdxRef.current;
      ensureQueue(cur);
      const next = queueRef.current.shift() as number;
      historyRef.current.push(cur);
      currentIdxRef.current = next;
      ensureQueue(next);
      stepRef.current += 1;

      setCurrentIdx(next);
      setNextIdx(queueRef.current[0] ?? next);
      setStep(stepRef.current);
      setCanPrev(true);

      if (timed) {
        lastSpokenSecRef.current = -1;
        if (!viaTimer) {
          if (pausedRef.current) remainAtPauseRef.current = intervalMs;
          else deadlineRef.current = performance.now() + intervalMs;
        }
        setRemainingMs(intervalMs);
      }
      announceChord(chords[next]);
    },
    [announceChord, chords, ensureQueue, intervalMs, timed]
  );

  const goPrev = useCallback(() => {
    if (historyRef.current.length === 0) return;
    const cur = currentIdxRef.current;
    queueRef.current.unshift(cur);
    const prev = historyRef.current.pop() as number;
    currentIdxRef.current = prev;
    stepRef.current += 1;

    setCurrentIdx(prev);
    setNextIdx(queueRef.current[0] ?? prev);
    setStep(stepRef.current);
    setCanPrev(historyRef.current.length > 0);

    if (timed) {
      lastSpokenSecRef.current = -1;
      if (pausedRef.current) remainAtPauseRef.current = intervalMs;
      else deadlineRef.current = performance.now() + intervalMs;
      setRemainingMs(intervalMs);
    }
    announceChord(chords[prev]);
  }, [announceChord, chords, intervalMs, timed]);

  const togglePause = useCallback(() => {
    if (!timed) return;
    const now = performance.now();
    if (pausedRef.current) {
      pausedRef.current = false;
      deadlineRef.current = now + Math.max(0, remainAtPauseRef.current);
      setPaused(false);
    } else {
      pausedRef.current = true;
      remainAtPauseRef.current = deadlineRef.current - now;
      setPaused(true);
    }
  }, [timed]);

  const stop = useCallback(() => {
    onStopRef.current({
      durationSec: Math.round(elapsedAccRef.current / 1000),
      switches: stepRef.current,
      startedAt: startedAtRef.current,
    });
  }, []);

  // One-time start: arm the deadline and announce the first chord.
  useEffect(() => {
    if (initedRef.current) return;
    initedRef.current = true;
    const now = performance.now();
    deadlineRef.current = now + intervalMs;
    lastTickRef.current = now;
    startedAtRef.current = Date.now();
    announceChord(chords[currentIdxRef.current]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The master tick: session clock + countdown + switch scheduling.
  useEffect(() => {
    const id = setInterval(() => {
      const now = performance.now();
      if (!pausedRef.current) {
        elapsedAccRef.current += now - lastTickRef.current;
        setElapsedMs(elapsedAccRef.current);
      }
      lastTickRef.current = now;
      if (!timed || pausedRef.current) return;

      const remaining = deadlineRef.current - now;
      if (remaining <= 0) {
        deadlineRef.current += intervalMs;
        // Resynchronize after long gaps (e.g. background tab throttling).
        if (deadlineRef.current <= now) deadlineRef.current = now + intervalMs;
        advance(true);
        return;
      }
      setRemainingMs(remaining);
      const secs = Math.ceil(remaining / 1000);
      if (secs !== lastSpokenSecRef.current) {
        lastSpokenSecRef.current = secs;
        if (voiceRef.current && secs >= 1 && secs <= 3 && secs < secondsPerChord) {
          speak(String(secs));
        }
      }
    }, TICK_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (timed) togglePause();
        else advance(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        advance(false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "Escape") {
        e.preventDefault();
        stop();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, goPrev, togglePause, stop, timed]);

  const cur = chords[currentIdx];
  const next = chords[nextIdx];
  const secsLeft = Math.ceil(remainingMs / 1000);
  const urgent = timed && !paused && secsLeft <= 3;

  return (
    <div className="space-y-5">
      {/* Status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge color="primary">{MODE_LABELS[mode]} mode</Badge>
          {timed && <Badge color="neutral">{secondsPerChord}s per chord</Badge>}
        </div>
        <div className="flex items-center gap-4">
          <span
            className="flex items-center gap-1.5 text-sm tabular-nums text-ink-soft"
            aria-label="Session time"
          >
            <Clock3 className="h-4 w-4 text-ink-faint" />
            {formatClock(elapsedMs / 1000)}
          </span>
          <span
            className="flex items-center gap-1.5 text-sm tabular-nums text-ink-soft"
            aria-label={`${step} chord changes`}
          >
            <Repeat className="h-4 w-4 text-ink-faint" />
            {step}
          </span>
          <Button variant="danger" size="sm" onClick={stop} aria-label="Stop practice">
            <Square className="h-3.5 w-3.5" />
            Stop
          </Button>
        </div>
      </div>

      {/* Stage */}
      <Card className="relative overflow-hidden px-4 py-8 sm:p-10">
        {/* Ambient glow — re-blooms on every switch */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <motion.div
            key={`glow-${step}`}
            initial={{ opacity: 0.9, scale: 1.15 }}
            animate={{ opacity: 0.5, scale: 1 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
            className="absolute left-1/2 top-1/2 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/20 blur-3xl"
          />
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-secondary/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-primary-deep/20 blur-3xl" />
        </div>

        <div className="relative flex flex-col items-center gap-8 lg:flex-row lg:justify-center lg:gap-16">
          {/* Current chord */}
          <motion.div
            key={`chord-${step}`}
            initial={{ scale: 1.1, opacity: 0.2 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 22 }}
            className="flex flex-col items-center"
          >
            <div
              aria-live="polite"
              className="text-gradient font-display text-7xl font-bold leading-none tracking-tight sm:text-8xl"
            >
              {cur.symbol}
            </div>
            <div className="mt-2 text-sm font-medium text-ink-faint">{cur.qualityName}</div>
            <ChordDiagram
              voicing={cur.voicings[0]}
              rootPc={cur.rootPc}
              leftHanded={leftHanded}
              className="mt-4 w-48 sm:w-56"
            />
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {cur.notes.map((note, i) => (
                <span
                  key={`${note}-${i}`}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-xs font-semibold",
                    i === 0 ? "bg-accent/15 text-accent" : "bg-white/5 text-ink-soft"
                  )}
                >
                  {note}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Timer / manual advance + next preview */}
          <div className="flex flex-row flex-wrap items-center justify-center gap-6 sm:gap-10 lg:flex-col lg:gap-8">
            {timed ? (
              <CountdownRing
                key={`ring-${step}`}
                totalMs={intervalMs}
                remainingMs={remainingMs}
                paused={paused}
                urgent={urgent}
              />
            ) : (
              <button
                onClick={() => advance(false)}
                aria-label="Next chord"
                className="group grid h-36 w-36 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/10 transition-all hover:bg-primary/20 active:scale-95"
              >
                <span className="flex flex-col items-center gap-1 text-primary-soft">
                  <ArrowRight className="h-9 w-9 transition-transform group-hover:translate-x-1" />
                  <span className="text-xs font-bold uppercase tracking-widest">Next</span>
                </span>
              </button>
            )}

            <div
              className={cn(
                "relative rounded-2xl border p-3 pr-5 transition-colors",
                urgent ? "border-accent/40 bg-accent/5" : "border-border bg-white/[0.03]"
              )}
            >
              <div className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">
                Up next
              </div>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={`next-${step}`}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="mt-1 flex items-center gap-3"
                >
                  <ChordDiagram
                    voicing={next.voicings[0]}
                    rootPc={next.rootPc}
                    leftHanded={leftHanded}
                    showFingers={false}
                    animate={false}
                    className="w-20"
                  />
                  <div>
                    <div className="font-display text-2xl font-bold">{next.symbol}</div>
                    <div className="text-xs text-ink-faint">{next.qualityName}</div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </Card>

      {/* Progression strip */}
      <div
        className="flex flex-wrap items-center justify-center gap-2"
        role="list"
        aria-label="Progression"
      >
        {chords.map((c, i) => {
          const active = i === currentIdx;
          return (
            <div
              key={`${c.id}-${i}`}
              role="listitem"
              aria-current={active || undefined}
              className={cn(
                "relative rounded-xl px-3.5 py-2 font-display text-sm font-bold transition-colors",
                active ? "text-ink" : "text-ink-faint"
              )}
            >
              {active && (
                <motion.span
                  layoutId="progression-active"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-primary/20 ring-1 ring-primary/50"
                />
              )}
              <span className="relative">{c.symbol}</span>
            </div>
          );
        })}
      </div>

      {/* Controls + shortcut legend */}
      <div className="flex flex-col items-center gap-3 pt-1">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Button variant="secondary" onClick={goPrev} disabled={!canPrev} aria-label="Previous chord">
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>
          {timed ? (
            <>
              <Button
                size="lg"
                onClick={togglePause}
                aria-label={paused ? "Resume practice" : "Pause practice"}
                className="min-w-32"
              >
                {paused ? (
                  <>
                    <Play className="h-5 w-5" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-5 w-5" />
                    Pause
                  </>
                )}
              </Button>
              <Button variant="secondary" onClick={() => advance(false)} aria-label="Skip to next chord">
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button size="lg" onClick={() => advance(false)} aria-label="Next chord" className="min-w-36">
              <ArrowRight className="h-5 w-5" />
              Next chord
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-ink-faint">
          <span className="flex items-center gap-1">
            <Kbd>Space</Kbd>
            {timed ? "Pause / Resume" : "Next chord"}
          </span>
          <span className="flex items-center gap-1">
            <Kbd>←</Kbd>
            <Kbd>→</Kbd>
            Prev / Next
          </span>
          <span className="flex items-center gap-1">
            <Kbd>Esc</Kbd>
            Stop
          </span>
        </div>
      </div>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-border-strong bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-soft">
      {children}
    </kbd>
  );
}
