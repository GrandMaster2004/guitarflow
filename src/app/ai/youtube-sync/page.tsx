"use client";

/**
 * AI YouTube Chord Sync — paste a YouTube link, get a beat-synced chord
 * timeline and play along karaoke-style. This build ships a first-class
 * demo-mode analysis (deterministic per video id); a production audio
 * pipeline plugs into POST /api/analyze without any UI changes.
 */

import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import {
  AudioWaveform,
  FlaskConical,
  Link2,
  ListMusic,
  Music,
  Play,
  Repeat,
  Sparkles,
  Youtube,
} from "lucide-react";
import type { SyncedSongAnalysis } from "@/types";
import { DEMO_SONG } from "@/lib/ai/demo-analysis";
import { PageHeader, Card, Button, Badge } from "@/components/ui";
import { PipelineSteps } from "@/components/youtube-sync/PipelineSteps";
import { SyncPlayer } from "@/components/youtube-sync/SyncPlayer";

type Stage = "input" | "analyzing" | "player";

/** Extract a YouTube video id from watch/short/embed/youtu.be URLs or a bare id. */
function extractVideoId(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const patterns = [
    /(?:^|\.)youtube\.com\/watch\?(?:[^#]*&)?v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s; // bare video id
  return null;
}

const MIN_PIPELINE_MS = 2600; // let the pipeline animation breathe

export default function YouTubeSyncPage() {
  const [stage, setStage] = useState<Stage>("input");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<SyncedSongAnalysis | null>(null);
  const [mode, setMode] = useState<"youtube" | "demo">("youtube");
  const [analyzingId, setAnalyzingId] = useState("");

  const handleAnalyze = useCallback(async () => {
    const videoId = extractVideoId(url);
    if (!videoId) {
      setError(
        "That doesn't look like a YouTube link. Try youtube.com/watch?v=…, youtu.be/… or a Shorts URL."
      );
      return;
    }
    setError(null);
    setAnalyzingId(videoId);
    setStage("analyzing");
    try {
      const [result] = await Promise.all([
        fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId }),
        }).then((res) => {
          if (!res.ok) throw new Error(`Analyze failed (${res.status})`);
          return res.json() as Promise<SyncedSongAnalysis & { demo?: boolean }>;
        }),
        new Promise((resolve) => setTimeout(resolve, MIN_PIPELINE_MS)),
      ]);
      if (!result.timeline || result.timeline.length === 0) throw new Error("Empty timeline");
      setAnalysis(result);
      setMode("youtube");
      setStage("player");
    } catch {
      setError("Analysis failed — please check the link and try again.");
      setStage("input");
    }
  }, [url]);

  const handleLoadDemo = useCallback(() => {
    setError(null);
    setAnalysis(DEMO_SONG);
    setMode("demo");
    setStage("player");
  }, []);

  const handleExit = useCallback(() => {
    setAnalysis(null);
    setStage("input");
  }, []);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={
          <>
            YouTube <span className="text-gradient">Chord Sync</span>
          </>
        }
        subtitle="Paste any YouTube link — AI maps the chords onto a beat-synced timeline you can play along with, karaoke-style."
      >
        <Badge color="accent">
          <FlaskConical className="h-3 w-3" />
          Demo mode
        </Badge>
      </PageHeader>

      {stage === "input" && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="space-y-5"
        >
          {/* URL input */}
          <Card className="p-6 sm:p-8">
            <label htmlFor="yt-url" className="mb-2 block text-sm font-semibold text-ink">
              YouTube link
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Youtube className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ink-faint" />
                <input
                  id="yt-url"
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleAnalyze();
                  }}
                  placeholder="https://www.youtube.com/watch?v=…"
                  spellCheck={false}
                  aria-label="YouTube video URL"
                  aria-invalid={error !== null}
                  className="h-11 w-full rounded-xl border border-border bg-white/[0.04] pl-11 pr-3 text-sm text-ink placeholder:text-ink-faint focus:border-primary/50"
                />
              </div>
              <Button onClick={() => void handleAnalyze()} className="h-11 sm:px-6" aria-label="Analyze video chords">
                <Sparkles className="h-4 w-4" />
                Analyze
              </Button>
            </div>
            {error ? (
              <p role="alert" className="mt-2.5 text-sm text-danger">
                {error}
              </p>
            ) : (
              <p className="mt-2.5 text-xs text-ink-faint">
                Supports youtube.com/watch, youtu.be short links and Shorts. Demo build: the chord timeline
                is generated deterministically from the video id.
              </p>
            )}

            {/* Feature strip */}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {[
                { icon: ListMusic, title: "Karaoke chord lane", text: "Chord blocks scroll under a fixed playhead, synced to the beat." },
                { icon: Repeat, title: "A-B loop practice", text: "Tap two chords to loop the tricky section until it sticks." },
                { icon: AudioWaveform, title: "Transpose & capo", text: "Shift the whole timeline and get instant capo suggestions." },
              ].map((f, i) => (
                <motion.div
                  key={f.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.08, duration: 0.35 }}
                  className="rounded-xl border border-border bg-white/[0.03] p-4"
                >
                  <f.icon className="mb-2 h-5 w-5 text-primary-soft" />
                  <div className="text-sm font-bold">{f.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-faint">{f.text}</p>
                </motion.div>
              ))}
            </div>
          </Card>

          {/* Offline demo card */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.35 }}
          >
            <Card className="relative overflow-hidden p-6 sm:p-8">
              <div
                aria-hidden
                className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/15 blur-3xl"
              />
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/25">
                      <Music className="h-4.5 w-4.5 text-white" />
                    </span>
                    <h3 className="font-display text-lg font-bold">No URL? Try the built-in demo</h3>
                  </div>
                  <p className="mt-2 max-w-xl text-sm text-ink-soft">
                    A fully offline take on the <span className="text-ink">House of the Rising Sun</span>{" "}
                    progression (Am · C · D · F · Am · E · Am, 6/8 feel). The app strums each chord as the
                    timeline plays — no video needed.
                  </p>
                </div>
                <Button variant="secondary" onClick={handleLoadDemo} aria-label="Load the built-in demo song">
                  <Play className="h-4 w-4" />
                  Load demo song
                </Button>
              </div>
            </Card>
          </motion.div>

          {/* How a real pipeline plugs in */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.35 }}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-ink-faint"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>
              Architecture note: the player only consumes{" "}
              <span className="font-mono text-ink-soft">POST /api/analyze → SyncedSongAnalysis</span>. Swap the
              demo generator for a real audio pipeline (yt-dlp + chromagram/HMM, or a multimodal audio model)
              and everything on this page keeps working.
            </span>
          </motion.div>
        </motion.div>
      )}

      {stage === "analyzing" && <PipelineSteps videoId={analyzingId} />}

      {stage === "player" && analysis && (
        <SyncPlayer key={`${mode}-${analysis.videoId}`} analysis={analysis} mode={mode} onExit={handleExit} />
      )}
    </div>
  );
}
