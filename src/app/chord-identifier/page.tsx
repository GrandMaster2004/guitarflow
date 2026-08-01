"use client";

/**
 * Chord Identifier — strum a chord, the app names it.
 *
 * One-shot listen flow (useChordListener): request mic -> wait for a strum ->
 * average a few chroma snapshots -> template match -> show the call with a
 * confidence score. Identified chords collect into a progression that hands
 * off to the Progression Trainer via its ?chords= deep link.
 */

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  AudioWaveform,
  Ear,
  ListMusic,
  Mic,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { useChordListener } from "@/hooks/useChordListener";
import type { ChordGuess } from "@/lib/audio/chord-id";
import { practiceChordsHref } from "@/lib/ai/coach";
import { getChordBySymbol } from "@/lib/music/chords";
import { useSettingsStore } from "@/store/settings";
import { MAX_CHORDS, MIN_CHORDS } from "@/components/practice/types";
import { cn } from "@/lib/utils";

const SUPPORTED = "major, minor, 7, maj7, m7, sus2, sus4, dim, aug and power (5) chords";

function confidenceColor(confidence: number): "success" | "accent" | "danger" {
  if (confidence >= 80) return "success";
  if (confidence >= 60) return "accent";
  return "danger";
}

export default function ChordIdentifierPage() {
  const router = useRouter();
  const listener = useChordListener();
  const leftHanded = useSettingsStore((s) => s.leftHanded);

  const [progression, setProgression] = useState<string[]>([]);
  /** A user-promoted alternative reading of the current strum. */
  const [override, setOverride] = useState<ChordGuess | null>(null);
  useEffect(() => {
    if (listener.phase !== "result") setOverride(null);
  }, [listener.phase]);

  const { phase, result } = listener;
  const shown = override ?? result?.best ?? null;
  const shownDef = useMemo(() => (shown ? getChordBySymbol(shown.symbol) : null), [shown]);
  const confident = result !== null && result.confident;

  const atMax = progression.length >= MAX_CHORDS;
  const canPractice = progression.length >= MIN_CHORDS;

  const addToProgression = () => {
    if (!shown || atMax) return;
    setProgression((p) => [...p, shown.symbol]);
  };

  const busy = phase === "requesting" || phase === "listening" || phase === "analyzing";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Chord Identifier"
        subtitle="Strum a chord and GuitarFlow names it — analyzed locally in your browser, nothing is recorded."
      />

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Listening / result card */}
        <Card className="flex min-h-[420px] flex-col lg:col-span-3">
          {phase === "denied" ? (
            <div className="flex flex-1 items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold">Microphone access is blocked</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  GuitarFlow needs the mic to hear your chord. Audio is analyzed on your device
                  only. Click the lock icon in the address bar, set{" "}
                  <span className="font-semibold text-ink">Microphone</span> to{" "}
                  <span className="font-semibold text-ink">Allow</span>, then try again.
                </p>
                <div className="mt-4">
                  <Button onClick={listener.start} aria-label="Try enabling the microphone again">
                    <Mic className="h-4 w-4" />
                    Try again
                  </Button>
                </div>
              </div>
            </div>
          ) : phase === "unsupported" ? (
            <div className="flex flex-1 items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold">
                  This browser can&apos;t access a microphone
                </h2>
                <p className="mt-1 text-sm text-ink-soft">
                  Your browser doesn&apos;t support microphone capture (or the page isn&apos;t served
                  over https). Try a current version of Chrome, Edge, Firefox or Safari.
                </p>
              </div>
            </div>
          ) : phase === "error" ? (
            <div className="flex flex-1 items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger/15 text-danger">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold">Couldn&apos;t access the microphone</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  Make sure a microphone is connected and that you&apos;re on a secure (https)
                  connection, then try again.
                </p>
                <div className="mt-4">
                  <Button onClick={listener.start} aria-label="Try enabling the microphone again">
                    <Mic className="h-4 w-4" />
                    Try again
                  </Button>
                </div>
              </div>
            </div>
          ) : phase === "result" && result !== null && confident && shown ? (
            /* ---- Confident detection ---- */
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              className="flex flex-1 flex-col items-center justify-center text-center"
            >
              <div className="text-xs font-semibold uppercase tracking-widest text-ink-faint">
                Detected chord
              </div>
              <div className="mt-3 font-display text-6xl font-bold leading-none sm:text-7xl">
                <span className="text-gradient">{shown.symbol}</span>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Badge color={confidenceColor(result.confidence)}>
                  Confidence: {result.confidence}%
                </Badge>
                {override && <Badge color="neutral">your pick</Badge>}
              </div>

              <div className="mt-5">
                <div className="text-xs font-semibold uppercase tracking-widest text-ink-faint">
                  Notes
                </div>
                <div className="mt-2 flex items-center justify-center gap-2">
                  {shown.notes.map((n, i) => (
                    <span key={`${n}-${i}`} className="flex items-center gap-2">
                      {i > 0 && <span className="text-ink-faint">•</span>}
                      <span className="glass-raised rounded-lg px-2.5 py-1 font-display text-sm font-bold">
                        {n}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              {shownDef && shownDef.voicings.length > 0 && (
                <ChordDiagram
                  voicing={shownDef.voicings[0]}
                  rootPc={shownDef.rootPc}
                  leftHanded={leftHanded}
                  showFingers={false}
                  className="mt-5 w-full max-w-36"
                />
              )}

              {result.alternatives.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink-faint">
                  <span>Not quite right?</span>
                  {result.alternatives.map((alt) => (
                    <button
                      key={alt.symbol}
                      type="button"
                      onClick={() => setOverride(alt)}
                      className={cn(
                        "rounded-full border border-border bg-white/5 px-2.5 py-0.5 font-semibold text-ink-soft transition-colors hover:border-primary/40 hover:text-primary-soft",
                        override?.symbol === alt.symbol && "border-primary/50 text-primary-soft"
                      )}
                      aria-label={`Use ${alt.symbol} instead`}
                    >
                      {alt.symbol}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                <Button
                  onClick={addToProgression}
                  disabled={atMax}
                  aria-label={`Add ${shown.symbol} to progression`}
                >
                  <Plus className="h-4 w-4" />
                  Add to Progression
                </Button>
                <Button variant="secondary" onClick={listener.start} aria-label="Listen again">
                  <Ear className="h-4 w-4" />
                  Listen Again
                </Button>
                <Button variant="ghost" onClick={listener.cancel} aria-label="Clear detection">
                  <X className="h-4 w-4" />
                  Clear
                </Button>
              </div>
              {atMax && (
                <p className="mt-2 text-xs text-ink-faint">
                  Progression is full ({MAX_CHORDS} chords) — remove one to add more.
                </p>
              )}
            </motion.div>
          ) : phase === "result" ? (
            /* ---- Heard something, not confident ---- */
            <motion.div
              key="unsure"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-1 flex-col items-center justify-center text-center"
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent">
                <AudioWaveform className="h-7 w-7" />
              </span>
              <h2 className="mt-4 font-display text-xl font-bold">
                Unable to confidently identify this chord.
              </h2>
              <p className="mt-2 max-w-sm text-sm text-ink-soft">
                Please strum again — one firm, even strum, letting all the strings ring.
              </p>
              {result && (
                <p className="mt-3 text-xs text-ink-faint">
                  Best guess: <span className="font-semibold text-ink-soft">{result.best.symbol}</span>{" "}
                  · {result.confidence}%
                </p>
              )}
              <div className="mt-6 flex items-center gap-2">
                <Button onClick={listener.start} aria-label="Listen again">
                  <Ear className="h-4 w-4" />
                  Listen Again
                </Button>
                <Button variant="ghost" onClick={listener.cancel} aria-label="Clear">
                  <X className="h-4 w-4" />
                  Clear
                </Button>
              </div>
            </motion.div>
          ) : busy ? (
            /* ---- Listening / analyzing ---- */
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <span className="relative grid h-16 w-16 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
                <span
                  className="absolute inset-0 animate-pulse-glow rounded-2xl bg-primary/10"
                  aria-hidden
                />
                {phase === "analyzing" ? (
                  <AudioWaveform className="relative h-8 w-8" />
                ) : (
                  <Ear className="relative h-8 w-8" />
                )}
              </span>
              <h2 className="mt-5 font-display text-xl font-bold" aria-live="polite">
                {phase === "requesting"
                  ? "Waiting for permission…"
                  : phase === "analyzing"
                    ? "Heard it — analyzing…"
                    : "Listening…"}
              </h2>
              <p className="mt-2 max-w-sm text-sm text-ink-soft">
                {phase === "analyzing"
                  ? "Let the chord ring while it's measured."
                  : "Strum one chord, firmly and evenly, close to your microphone."}
              </p>
              {phase !== "requesting" && (
                <div className="mt-2 flex h-6 items-end gap-1" aria-hidden>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <motion.span
                      key={i}
                      className="w-1 rounded-full bg-primary-soft"
                      animate={{ height: [6, 18, 6] }}
                      transition={{
                        duration: 0.9,
                        repeat: Infinity,
                        delay: i * 0.12,
                        ease: "easeInOut",
                      }}
                    />
                  ))}
                </div>
              )}
              <Button
                variant="ghost"
                className="mt-6"
                onClick={listener.cancel}
                aria-label="Stop listening"
              >
                <X className="h-4 w-4" />
                Cancel
              </Button>
            </div>
          ) : (
            /* ---- Idle ---- */
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <span className="relative grid h-16 w-16 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
                <span
                  className="absolute inset-0 animate-pulse-glow rounded-2xl bg-primary/10"
                  aria-hidden
                />
                <Mic className="relative h-8 w-8" />
              </span>
              <h2 className="mt-5 font-display text-xl font-bold">What chord is that?</h2>
              <p className="mt-2 max-w-md text-sm text-ink-soft">
                Start listening, strum once, and get the chord name with its notes and confidence.
                Recognizes {SUPPORTED}.
              </p>
              <Button size="lg" className="mt-6" onClick={listener.start} aria-label="Start listening">
                <Mic className="h-5 w-5" />
                Start Listening
              </Button>
            </div>
          )}
        </Card>

        {/* Progression builder */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-primary-soft" />
              <h2 className="font-display text-base font-semibold">Your progression</h2>
            </div>
            <span className="text-xs tabular-nums text-ink-faint">
              {progression.length}/{MAX_CHORDS}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-ink-faint">
            Add identified chords here, then send them to the Progression Trainer.
          </p>

          <div className="mt-4 flex min-h-12 flex-wrap items-center gap-2">
            <AnimatePresence initial={false}>
              {progression.map((symbol, i) => (
                <motion.span
                  key={`${symbol}-${i}`}
                  layout
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: "spring", stiffness: 500, damping: 34 }}
                  className="glass-raised flex items-center gap-1 rounded-xl py-1 pl-3 pr-1"
                >
                  <span className="font-display text-sm font-bold">{symbol}</span>
                  <button
                    type="button"
                    onClick={() => setProgression((p) => p.filter((_, j) => j !== i))}
                    aria-label={`Remove ${symbol} from progression`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-ink-faint transition-colors hover:bg-danger/15 hover:text-danger"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
            {progression.length === 0 && (
              <span className="text-sm text-ink-faint">Nothing here yet — identify a chord first.</span>
            )}
          </div>

          <div className="mt-5 space-y-2 border-t border-border pt-4">
            <Button
              className="w-full"
              disabled={!canPractice}
              onClick={() => router.push(practiceChordsHref(progression))}
              aria-label="Practice this progression in the trainer"
            >
              Practice these chords
              <ArrowRight className="h-4 w-4" />
            </Button>
            {!canPractice && (
              <p className="text-center text-xs text-ink-faint">
                Add at least {MIN_CHORDS} chords to practice.
              </p>
            )}
            {progression.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => setProgression([])}
                aria-label="Clear the progression"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear all
              </Button>
            )}
          </div>
        </Card>
      </div>

      {/* Tips */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.12, ease: "easeOut" }}
      >
        <Card className="mt-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="font-display text-base font-semibold">Getting a clean read</h2>
          </div>
          <ul className="mt-3 grid gap-2 text-sm text-ink-soft sm:grid-cols-3">
            <li className="rounded-xl border border-border bg-white/[0.03] p-3">
              <span className="font-semibold text-ink">One firm strum.</span> Strum all the strings
              evenly and let the chord ring — don&apos;t re-strum while it&apos;s analyzing.
            </li>
            <li className="rounded-xl border border-border bg-white/[0.03] p-3">
              <span className="font-semibold text-ink">Get close and quiet.</span> Play near the mic
              in a quiet room; background music confuses the analysis.
            </li>
            <li className="rounded-xl border border-border bg-white/[0.03] p-3">
              <span className="font-semibold text-ink">In tune helps.</span> An out-of-tune guitar
              lands between notes — run the tuner first for best results.
            </li>
          </ul>
        </Card>
      </motion.div>
    </div>
  );
}
