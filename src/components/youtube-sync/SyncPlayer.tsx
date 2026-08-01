"use client";

/**
 * SyncPlayer — the karaoke chord-sync player.
 *
 * One transport (usePlayerTime) drives everything: the YouTube iframe (or the
 * offline demo panel), the auto-scrolling chord lane, the big current-chord
 * display, the next-chord countdown and the A-B loop. Practice time is logged
 * to the practice store when the user leaves after >= 30s of play.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  FlaskConical,
  Guitar,
  HelpCircle,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import type { SyncedSongAnalysis } from "@/types";
import { capoSuggestions, mod12, parseNote, pcName, prefersFlat, transposeSymbol } from "@/lib/music/theory";
import { getChordBySymbol, voicingMidiNotes, type ChordDefinition } from "@/lib/music/chords";
import { ensureAudio, playChordMidi } from "@/lib/audio/engine";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { Badge, Button, Card, Segmented, Toggle } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { cn, formatClock } from "@/lib/utils";
import { ChordLane, type LoopRange } from "./ChordLane";
import { usePlayerTime } from "./usePlayerTime";

const SPEEDS = [0.5, 0.75, 1, 1.25] as const;

/** Transpose a key label like "C major" / "A minor" by n semitones. */
function transposeKeyLabel(key: string, semitones: number): string {
  if (semitones === 0) return key;
  const m = key.match(/^([A-Ga-g][b#]?)(.*)$/);
  if (!m) return key;
  const pc = parseNote(m[1]);
  if (pc < 0) return key;
  const npc = mod12(pc + semitones);
  return pcName(npc, prefersFlat(npc)) + m[2];
}

export function SyncPlayer({
  analysis,
  mode,
  onExit,
}: {
  analysis: SyncedSongAnalysis;
  /** "youtube" embeds the video; "demo" renders the offline gradient panel. */
  mode: "youtube" | "demo";
  onExit: () => void;
}) {
  const leftHanded = useSettingsStore((s) => s.leftHanded);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const lastEvent = analysis.timeline[analysis.timeline.length - 1];
  const durationSec = lastEvent ? lastEvent.timeSec + lastEvent.durationSec : 0;

  const transport = usePlayerTime({
    iframeRef: mode === "youtube" ? iframeRef : undefined,
    durationSec,
  });
  const { time, playing, rate } = transport;

  // -- Transpose ---------------------------------------------------------------
  const [transpose, setTranspose] = useState(0);
  const tl = useMemo(
    () =>
      transpose === 0
        ? analysis.timeline
        : analysis.timeline.map((ev) => ({ ...ev, symbol: transposeSymbol(ev.symbol, transpose) })),
    [analysis.timeline, transpose]
  );

  // -- Current / next chord ------------------------------------------------------
  const idx = useMemo(() => {
    let i = -1;
    for (let k = 0; k < tl.length; k++) {
      if (tl[k].timeSec <= time + 1e-4) i = k;
      else break;
    }
    return i;
  }, [tl, time]);

  const cur = idx >= 0 ? tl[idx] : null;
  const next = idx + 1 < tl.length ? tl[idx + 1] : null;
  const curSymbol = cur?.symbol ?? null;
  const curDef = useMemo(() => (curSymbol ? getChordBySymbol(curSymbol) : null), [curSymbol]);

  const beatSec = 60 / Math.max(40, analysis.tempo);
  const beatsToNext = next ? (next.timeSec - time) / beatSec : Infinity;
  const countdown = playing && next && beatsToNext <= 3 && beatsToNext > 0 ? Math.ceil(beatsToNext) : null;

  // -- Distinct chords / capo ------------------------------------------------------
  const distinctDefs = useMemo(() => {
    const seen = new Set<string>();
    const out: { symbol: string; def: ChordDefinition | null }[] = [];
    for (const ev of tl) {
      if (seen.has(ev.symbol)) continue;
      seen.add(ev.symbol);
      out.push({ symbol: ev.symbol, def: getChordBySymbol(ev.symbol) });
    }
    return out;
  }, [tl]);

  const capo = useMemo(() => {
    const symbols = distinctDefs.map((d) => d.symbol);
    const options = capoSuggestions(symbols);
    return {
      openAlready: options.some((o) => o.capo === 0),
      first: options.find((o) => o.capo > 0) ?? null,
    };
  }, [distinctDefs]);

  // -- A-B loop -------------------------------------------------------------------
  const [selecting, setSelecting] = useState(false);
  const [pendingA, setPendingA] = useState<number | null>(null);
  const [loop, setLoop] = useState<LoopRange | null>(null);

  const handleBlockTap = useCallback(
    (i: number) => {
      const ev = tl[i];
      if (!ev) return;
      if (!selecting) {
        transport.seek(ev.timeSec);
        return;
      }
      if (pendingA === null) {
        setPendingA(i);
        return;
      }
      const aIdx = Math.min(pendingA, i);
      const bIdx = Math.max(pendingA, i);
      const a = tl[aIdx];
      const b = tl[bIdx];
      setLoop({ aIdx, bIdx, startSec: a.timeSec, endSec: b.timeSec + b.durationSec });
      setSelecting(false);
      setPendingA(null);
      transport.seek(a.timeSec);
    },
    [tl, selecting, pendingA, transport]
  );

  useEffect(() => {
    if (!loop) return;
    // Seek well before the end-of-timeline stop can fire (the clock ticks every
    // ~250ms, so a tight margin loses the race when B is the last chord).
    if (playing && time >= loop.endSec - 0.3) {
      transport.seek(loop.startSec);
      return;
    }
    // If the end-stop won anyway (B at the very end), restart the loop.
    if (!playing && loop.endSec >= durationSec - 0.5 && time >= durationSec && durationSec > 0) {
      transport.seek(loop.startSec);
      transport.play();
    }
  }, [time, loop, playing, transport, durationSec]);

  // -- Demo-mode chord strumming ------------------------------------------------
  const [strumOn, setStrumOn] = useState(true);
  const tlRef = useRef(tl);
  tlRef.current = tl;
  useEffect(() => {
    if (mode !== "demo" || !strumOn || !playing || idx < 0) return;
    const ev = tlRef.current[idx];
    const def = ev ? getChordBySymbol(ev.symbol) : null;
    const voicing = def?.voicings[0];
    if (ev && voicing) {
      void playChordMidi(voicingMidiNotes(voicing), {
        strumMs: 30,
        durationSec: Math.min(2.6, ev.durationSec + 0.4),
      });
    }
  }, [idx, mode, strumOn, playing]);

  // -- Transport handlers ---------------------------------------------------------
  const handlePlay = useCallback(() => {
    // Audio must start from a user gesture — warm the engine before demo strums.
    if (mode === "demo") void ensureAudio();
    transport.play();
  }, [mode, transport]);

  const togglePlay = useCallback(() => {
    if (playing) transport.pause();
    else handlePlay();
  }, [playing, transport, handlePlay]);

  // Space bar play/pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || el?.isContentEditable) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  // -- Practice logging (on leave, >= 30s of play) ---------------------------------
  const playedSecRef = useRef(0);
  const playStartRef = useRef<number | null>(null);
  const symbolsRef = useRef<string[]>([]);
  symbolsRef.current = distinctDefs.map((d) => d.symbol);
  const videoIdRef = useRef(analysis.videoId);
  videoIdRef.current = analysis.videoId;

  useEffect(() => {
    if (playing) {
      playStartRef.current = Date.now();
    } else if (playStartRef.current !== null) {
      playedSecRef.current += (Date.now() - playStartRef.current) / 1000;
      playStartRef.current = null;
    }
  }, [playing]);

  const flushLog = useCallback(() => {
    let total = playedSecRef.current;
    if (playStartRef.current !== null) {
      total += (Date.now() - playStartRef.current) / 1000;
      playStartRef.current = Date.now(); // restart segment so a later flush can't double-count
    }
    playedSecRef.current = 0;
    if (total >= 30) {
      usePracticeStore.getState().logSession({
        activity: "youtube-sync",
        durationSec: Math.round(total),
        detail: videoIdRef.current,
        chords: symbolsRef.current,
      });
    }
  }, []);

  useEffect(() => {
    window.addEventListener("beforeunload", flushLog);
    return () => {
      window.removeEventListener("beforeunload", flushLog);
      flushLog();
    };
  }, [flushLog]);

  // -------------------------------------------------------------------------------

  const keyLabel = transposeKeyLabel(analysis.key, transpose);
  const embedOrigin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="space-y-5"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button variant="ghost" size="sm" onClick={onExit} aria-label="Back to analysis input">
          <ArrowLeft className="h-4 w-4" />
          New analysis
        </Button>
        <h2 className="min-w-0 flex-1 truncate font-display text-base font-bold sm:text-lg">{analysis.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="group relative inline-flex">
            <Badge color="accent" className="cursor-help">
              <FlaskConical className="h-3 w-3" />
              Demo analysis
              <HelpCircle className="h-3 w-3 opacity-70" />
            </Badge>
            <button
              aria-label="About demo analysis"
              className="absolute inset-0 rounded-full opacity-0"
              tabIndex={0}
            />
            <span
              role="tooltip"
              className="pointer-events-none absolute right-0 top-full z-30 mt-2 w-72 max-w-[85vw] rounded-xl border border-border-strong bg-surface p-3 text-left text-xs leading-relaxed text-ink-soft opacity-0 shadow-2xl transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
            >
              This timeline is generated deterministically from the video id. A production audio backend
              (yt-dlp extraction + chromagram/HMM chord recognition, or a multimodal audio model) plugs
              straight into <span className="font-mono text-secondary">POST /api/analyze</span> and returns
              the exact same timeline format — no UI changes needed.
            </span>
          </span>
          <Badge color="neutral">{keyLabel}</Badge>
          <Badge color="neutral">{analysis.tempo} BPM</Badge>
        </div>
      </div>

      {/* Video / demo panel + current chord */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card className="overflow-hidden p-0">
          {mode === "youtube" ? (
            <div className="relative aspect-video w-full bg-black">
              <iframe
                ref={iframeRef}
                src={`https://www.youtube.com/embed/${analysis.videoId}?enablejsapi=1&playsinline=1&rel=0${
                  embedOrigin ? `&origin=${encodeURIComponent(embedOrigin)}` : ""
                }`}
                title={analysis.title}
                className="absolute inset-0 h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <DemoVisual title={analysis.title} time={time} playing={playing} beatSec={beatSec} />
          )}
        </Card>

        {/* Current + next chord */}
        <Card className="flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Now playing</div>
            <div className="flex items-center gap-2 text-xs text-ink-faint">
              <motion.span
                aria-hidden
                className="h-2 w-2 rounded-full bg-secondary"
                animate={playing ? { scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] } : { scale: 1, opacity: 0.3 }}
                transition={
                  playing ? { duration: beatSec, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }
                }
              />
              {analysis.tempo} BPM
            </div>
          </div>

          <div className="flex min-h-36 items-center justify-center gap-6">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`${idx}-${curSymbol ?? "none"}`}
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14, scale: 0.94 }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="flex items-center gap-6"
              >
                <div className="relative">
                  <motion.span
                    aria-hidden
                    className="absolute -inset-4 rounded-full bg-primary/15 blur-xl"
                    animate={playing ? { opacity: [0.35, 0.8, 0.35] } : { opacity: 0.2 }}
                    transition={
                      playing ? { duration: beatSec, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }
                    }
                  />
                  <div className="relative font-display text-5xl font-bold tracking-tight sm:text-6xl">
                    {curSymbol ?? "—"}
                  </div>
                </div>
                {curDef?.voicings[0] && (
                  <ChordDiagram
                    voicing={curDef.voicings[0]}
                    rootPc={curDef.rootPc}
                    leftHanded={leftHanded}
                    animate={false}
                    className="w-24 shrink-0 sm:w-28"
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-white/[0.03] px-4 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Up next</span>
            <span className="font-display text-xl font-bold text-ink-soft">{next?.symbol ?? "End"}</span>
            <span className="w-14 text-right">
              {countdown !== null ? (
                <motion.span
                  key={countdown}
                  initial={{ scale: 1.5, opacity: 0.4 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 24 }}
                  className="inline-block rounded-full bg-secondary/15 px-2.5 py-0.5 text-xs font-bold text-secondary ring-1 ring-secondary/30"
                >
                  in {countdown}
                </motion.span>
              ) : (
                <span className="text-xs tabular-nums text-ink-faint">
                  {next ? formatClock(Math.max(0, next.timeSec - time)) : "—"}
                </span>
              )}
            </span>
          </div>
        </Card>
      </div>

      {/* Karaoke chord lane */}
      <ChordLane
        timeline={tl}
        time={time}
        currentIndex={idx}
        loop={loop}
        selecting={selecting}
        pendingA={pendingA}
        onBlockTap={handleBlockTap}
      />

      {/* Controls */}
      <Card className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => transport.seek(0)}
            aria-label="Restart from the beginning"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <button
            onClick={togglePlay}
            aria-label={playing ? "Pause" : "Play"}
            className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-deep text-white shadow-lg shadow-primary/30 transition-transform hover:brightness-110 active:scale-95"
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <span className="ml-1 font-mono text-xs tabular-nums text-ink-faint">
            {formatClock(time)} / {formatClock(durationSec)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Speed</span>
          <Segmented
            options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))}
            value={rate as (typeof SPEEDS)[number]}
            onChange={(v) => transport.setRate(v)}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
            Transpose
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTranspose((t) => Math.max(-6, t - 1))}
            disabled={transpose <= -6}
            aria-label="Transpose down one semitone"
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="w-8 text-center font-mono text-sm font-bold tabular-nums text-ink">
            {transpose > 0 ? `+${transpose}` : transpose}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTranspose((t) => Math.min(6, t + 1))}
            disabled={transpose >= 6}
            aria-label="Transpose up one semitone"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {loop ? (
            <Button variant="danger" size="sm" onClick={() => setLoop(null)} aria-label="Clear A-B loop">
              <X className="h-3.5 w-3.5" />
              Clear loop
            </Button>
          ) : selecting ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelecting(false);
                setPendingA(null);
              }}
              aria-label="Cancel loop selection"
              className="ring-1 ring-accent/50"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelecting(true)}
              aria-label="Set A-B loop: tap two chord blocks"
            >
              <Repeat className="h-3.5 w-3.5" />
              Loop section
            </Button>
          )}
          {loop && (
            <span className="text-xs tabular-nums text-accent">
              {formatClock(loop.startSec)} – {formatClock(loop.endSec)}
            </span>
          )}
        </div>

        {mode === "demo" && (
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-4 w-4 text-ink-faint" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Strum chords</span>
            <Toggle checked={strumOn} onChange={setStrumOn} label="Strum chords on change" />
          </div>
        )}

        <span className="ml-auto hidden text-[11px] text-ink-faint sm:block">
          Space <span className="text-ink-soft">play/pause</span> · tap a block to seek
        </span>
      </Card>

      {/* Capo + chord inventory */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent">
              <Guitar className="h-4 w-4" />
            </span>
            <div className="text-sm font-bold">Capo suggestion</div>
          </div>
          {capo.openAlready ? (
            <p className="text-sm text-ink-soft">
              These shapes are already open-chord friendly — <span className="text-success">no capo needed</span>.
            </p>
          ) : capo.first ? (
            <div className="space-y-2.5">
              <p className="text-sm text-ink-soft">
                Put a capo on <span className="font-bold text-accent">fret {capo.first.capo}</span> and play easy
                open shapes:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[...new Set(capo.first.shapes)].map((shape) => (
                  <Badge key={shape} color="accent">
                    {shape}
                  </Badge>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink-soft">
              No capo position turns this progression into open shapes — great barre-chord practice instead.
            </p>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/15 text-primary-soft">
              <Music2 className="h-4 w-4" />
            </span>
            <div className="text-sm font-bold">Chords in this song</div>
            <span className="ml-auto text-xs text-ink-faint">tap to hear</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {distinctDefs.map(({ symbol, def }) => {
              const voicing = def?.voicings[0];
              return (
                <button
                  key={symbol}
                  onClick={() => {
                    if (voicing) void playChordMidi(voicingMidiNotes(voicing));
                  }}
                  aria-label={`Play ${symbol}`}
                  className={cn(
                    "flex flex-col items-center rounded-xl border border-border bg-white/[0.03] px-2 pb-1 pt-1.5 transition-colors hover:border-primary/40 hover:bg-primary/10",
                    curSymbol === symbol && "border-primary/50 bg-primary/10"
                  )}
                >
                  <span className="font-display text-xs font-bold">{symbol}</span>
                  {voicing && def && (
                    <ChordDiagram
                      voicing={voicing}
                      rootPc={def.rootPc}
                      showFingers={false}
                      leftHanded={leftHanded}
                      animate={false}
                      className="w-14"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------

/** Offline demo "video" — a stylized animated gradient panel with the clock. */
function DemoVisual({
  title,
  time,
  playing,
  beatSec,
}: {
  title: string;
  time: number;
  playing: boolean;
  beatSec: number;
}) {
  return (
    <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden bg-bg-soft">
      {/* Drifting glow blobs */}
      <motion.div
        aria-hidden
        className="absolute -left-12 -top-16 h-64 w-64 rounded-full bg-primary/25 blur-3xl"
        animate={{ x: [0, 34, 0], y: [0, 22, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="absolute -bottom-20 -right-12 h-72 w-72 rounded-full bg-secondary/20 blur-3xl"
        animate={{ x: [0, -28, 0], y: [0, -18, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-3xl"
        animate={{ scale: [1, 1.25, 1] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      />

      <motion.span
        aria-hidden
        className="relative mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-primary to-secondary shadow-xl shadow-primary/30"
        animate={playing ? { scale: [1, 1.08, 1] } : { scale: 1 }}
        transition={playing ? { duration: beatSec, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
      >
        <Guitar className="h-8 w-8 text-white" />
      </motion.span>

      <div className="relative max-w-[85%] text-center font-display text-lg font-bold sm:text-xl">{title}</div>
      <div className="relative mt-1 text-xs text-ink-faint">Built-in offline demo · 6/8 feel</div>
      <div className="relative mt-4 font-mono text-2xl font-bold tabular-nums text-ink-soft">
        {formatClock(time)}
      </div>
    </div>
  );
}
