"use client";

/**
 * AI Chord Detection — upload a recording or capture a riff with the mic,
 * run an in-browser chromagram + template-matching analysis, and turn what
 * we hear into a chord timeline you can play and practice.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AudioLines,
  Clock3,
  KeyRound,
  Music2,
  Play,
  Repeat,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { PageHeader, Card, Button, Badge, EmptyState } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { AudioInput, type AudioInputMeta } from "@/components/ai/AudioInput";
import { ChordTimeline } from "@/components/ai/ChordTimeline";
import { decodeBlobToMono } from "@/components/ai/audio-utils";
import { computeChromagramAsync, detectChords, estimateKey, estimateTempo } from "@/lib/ai/chroma";
import { practiceChordsHref } from "@/lib/ai/coach";
import { getChordBySymbol, voicingMidiNotes } from "@/lib/music/chords";
import { playChordMidi } from "@/lib/audio/engine";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { cn, formatClock } from "@/lib/utils";
import type { ChordTimelineEvent } from "@/types";

const MAX_ANALYZE_SEC = 360; // cap analysis at 6 minutes

type Stage = "idle" | "decoding" | "analyzing" | "done";

interface AnalysisResult {
  sourceName: string;
  durationSec: number;
  trimmed: boolean;
  timeline: ChordTimelineEvent[];
  distinct: string[];
  keyName: string | null;
  tempo: number | null;
}

const HONEST_NOTE =
  "Works best on clean, single-instrument recordings — this analysis runs entirely in your browser.";

export default function ChordDetectionPage() {
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const signalRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const playTimerRef = useRef<number | null>(null);
  const logSession = usePracticeStore((s) => s.logSession);
  const leftHanded = useSettingsStore((s) => s.leftHanded);

  useEffect(
    () => () => {
      signalRef.current.cancelled = true;
      if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    },
    []
  );

  const reset = () => {
    signalRef.current.cancelled = true;
    setStage("idle");
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleAudio = async (blob: Blob, meta: AudioInputMeta) => {
    setError(null);
    setResult(null);
    setProgress(0);
    const signal = { cancelled: false };
    signalRef.current = signal;
    setStage("decoding");

    let decoded;
    try {
      decoded = await decodeBlobToMono(blob, MAX_ANALYZE_SEC);
    } catch {
      if (!signal.cancelled) {
        setError("Couldn't decode that audio. Try an MP3, WAV or OGG exported from another app.");
        setStage("idle");
      }
      return;
    }
    if (signal.cancelled) return;
    if (decoded.durationSec < 2) {
      setError("That clip is too short to analyze — give it at least a couple of seconds.");
      setStage("idle");
      return;
    }

    setStage("analyzing");
    let gram;
    try {
      gram = await computeChromagramAsync(decoded.samples, decoded.sampleRate, {
        onProgress: setProgress,
        signal,
      });
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      if (!signal.cancelled) {
        setError("Analysis failed unexpectedly. Try a shorter or cleaner recording.");
        setStage("idle");
      }
      return;
    }
    if (signal.cancelled) return;

    const timeline = detectChords(gram);
    const distinct: string[] = [];
    for (const ev of timeline) {
      if (!distinct.includes(ev.symbol)) distinct.push(ev.symbol);
    }
    setResult({
      sourceName: meta.name,
      durationSec: decoded.durationSec,
      trimmed: decoded.trimmed,
      timeline,
      distinct,
      keyName: estimateKey(gram.chroma)?.name ?? null,
      tempo: estimateTempo(),
    });
    setStage("done");

    // A real mic take is real playing time — uploads aren't practice.
    if (meta.source === "mic" && decoded.durationSec >= 10) {
      logSession({
        activity: "recording",
        durationSec: Math.round(decoded.durationSec),
        detail: "chord-detection",
      });
    }
  };

  const playSymbol = async (symbol: string) => {
    const def = getChordBySymbol(symbol);
    if (!def || def.voicings.length === 0) return;
    setPlaying(symbol);
    if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    playTimerRef.current = window.setTimeout(() => setPlaying(null), 1000);
    await playChordMidi(voicingMidiNotes(def.voicings[0]));
  };

  return (
    <>
      <PageHeader
        title="Chord Detection"
        subtitle="Upload a recording or capture a riff with your mic — GuitarFlow maps out the chords, right in your browser."
      />

      <div className="space-y-6">
        {stage === "idle" && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <AudioInput onAudio={(blob, meta) => void handleAudio(blob, meta)} />
            <p className="mt-4 flex items-start gap-2 text-xs text-ink-faint">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
              {HONEST_NOTE}
            </p>
          </motion.div>
        )}

        {error && stage === "idle" && (
          <Card className="flex items-start gap-3 border-danger/30 bg-danger/10" role="alert">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <p className="text-sm text-danger">{error}</p>
          </Card>
        )}

        {(stage === "decoding" || stage === "analyzing") && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Card className="space-y-4 p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 animate-pulse-glow place-items-center rounded-xl bg-primary/15 text-primary-soft">
                  <AudioLines className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {stage === "decoding" ? "Decoding audio…" : "Listening for chords…"}
                  </div>
                  <div className="text-xs text-ink-faint">
                    Framing the signal, running FFTs and matching chord templates — no servers involved.
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={reset} aria-label="Cancel analysis">
                  Cancel
                </Button>
              </div>
              <div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-[width] duration-200"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 text-right text-xs font-semibold text-ink-faint" aria-live="polite">
                  {stage === "decoding" ? "Preparing…" : `${Math.round(progress * 100)}%`}
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {stage === "done" && result && result.timeline.length === 0 && (
          <EmptyState
            icon={<Music2 className="h-10 w-10" />}
            title="No chords detected"
            description="We heard audio but couldn't lock onto clear chords. Try a cleaner take — one guitar, close to the mic, letting each chord ring for a beat or two."
            action={
              <Button variant="secondary" onClick={reset}>
                <RotateCcw className="h-4 w-4" /> Try again
              </Button>
            }
          />
        )}

        {stage === "done" && result && result.timeline.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            {/* Summary chips */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge color="neutral" className="max-w-full">
                <Music2 className="h-3 w-3 shrink-0" />
                <span className="truncate">{result.sourceName}</span>
              </Badge>
              <Badge color="neutral">
                <Clock3 className="h-3 w-3" /> {formatClock(result.durationSec)}
              </Badge>
              {result.keyName && (
                <Badge color="secondary">
                  <KeyRound className="h-3 w-3" /> Key: {result.keyName}
                </Badge>
              )}
              <Badge color="neutral">
                Tempo: {result.tempo !== null ? `${result.tempo} BPM` : "not estimated"}
              </Badge>
              {result.trimmed && <Badge color="accent">Analyzed the first 6:00</Badge>}
            </div>

            {/* Timeline */}
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold">Chord timeline</h2>
                <span className="text-xs text-ink-faint">Click a block to hear the chord</span>
              </div>
              <ChordTimeline
                timeline={result.timeline}
                durationSec={result.durationSec}
                onPlay={(s) => void playSymbol(s)}
                activeSymbol={playing}
              />
            </Card>

            {/* Distinct chords */}
            <section>
              <h2 className="mb-3 font-display text-lg font-bold">Detected chords</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {result.distinct.map((sym, i) => {
                  const def = getChordBySymbol(sym);
                  if (!def || def.voicings.length === 0) return null;
                  return (
                    <motion.div
                      key={sym}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 + i * 0.05 }}
                    >
                      <Card className={cn("flex flex-col items-center gap-2 p-4", playing === sym && "ring-1 ring-primary/50")}>
                        <div className="font-display text-lg font-bold">{sym}</div>
                        <ChordDiagram
                          voicing={def.voicings[0]}
                          rootPc={def.rootPc}
                          leftHanded={leftHanded}
                          className="w-full max-w-[110px]"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void playSymbol(sym)}
                          aria-label={`Play ${sym} chord`}
                        >
                          <Play className="h-3.5 w-3.5" /> Play
                        </Button>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Honest note + actions */}
            <Card className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2 text-xs text-ink-faint">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{HONEST_NOTE} Take the labels as a strong starting point, not gospel.</span>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Link
                  href={practiceChordsHref(result.distinct)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-primary to-primary-deep px-4 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.97]"
                >
                  <Repeat className="h-4 w-4" /> Practice this progression
                </Link>
                <Button variant="secondary" onClick={reset}>
                  <RotateCcw className="h-4 w-4" /> Analyze another
                </Button>
              </div>
            </Card>
          </motion.div>
        )}
      </div>
    </>
  );
}
