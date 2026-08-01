"use client";

/**
 * Full song player: chord strip, transpose + capo, chords-over-lyrics,
 * auto-scroll, section practice focus, and practice logging.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Bookmark,
  Clock3,
  Guitar,
  KeyRound,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Repeat2,
  RotateCcw,
  Timer,
} from "lucide-react";
import { PageHeader, Card, Badge, Button, Segmented, EmptyState } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { getChordBySymbol, voicingMidiNotes } from "@/lib/music/chords";
import { transposeSymbol, capoSuggestions } from "@/lib/music/theory";
import { ensureAudio, playChordMidi, setMasterVolume } from "@/lib/audio/engine";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { getSong } from "@/lib/data/songs";
import type { Song, SongLine } from "@/types";

const DIFF_COLOR: Record<Song["difficulty"], "success" | "accent" | "danger"> = {
  beginner: "success",
  intermediate: "accent",
  advanced: "danger",
};

const FONT_SIZE: Record<string, string> = {
  S: "text-[13px] leading-7",
  M: "text-[15px] leading-8",
  L: "text-[17px] leading-9",
};

// ---------------------------------------------------------------------------

function useChordAudio() {
  return useCallback(async (symbol: string) => {
    const def = getChordBySymbol(symbol);
    const voicing = def?.voicings[0];
    if (!voicing) return;
    await ensureAudio();
    setMasterVolume(useSettingsStore.getState().volume);
    void playChordMidi(voicingMidiNotes(voicing), { strumMs: 28, durationSec: 1.6 });
  }, []);
}

/**
 * Snap a chord anchor to the nearest word start. Splitting a lyric mid-word
 * would let the inline-block segments wrap inside the word ("hear / t").
 */
function snapToWordStart(lyric: string, at: number): number {
  if (at <= 0) return 0;
  if (at >= lyric.length) return lyric.length;
  if (lyric[at - 1] === " ") return at;
  const prev = lyric.lastIndexOf(" ", at - 1) + 1;
  const nextSpace = lyric.indexOf(" ", at);
  const next = nextSpace === -1 ? lyric.length : nextSpace + 1;
  return at - prev <= next - at ? prev : next;
}

/** One lyric line with chord labels anchored above the text. */
function LyricChordLine({
  line,
  transform,
  onChordClick,
}: {
  line: SongLine;
  transform: (symbol: string) => string;
  onChordClick: (symbol: string) => void;
}) {
  // Split the lyric at chord anchor points; each segment carries the chord
  // that starts at its beginning. Inline-block segments keep the chord glued
  // to its syllable across line wraps.
  const segments = useMemo(() => {
    const anchors = [...line.chords]
      .sort((a, b) => a.at - b.at)
      .map((a) => ({ ...a, at: snapToWordStart(line.lyric, a.at) }));
    // Collisions after snapping: nudge the later anchor to the next word start.
    for (let i = 1; i < anchors.length; i++) {
      if (anchors[i].at <= anchors[i - 1].at) {
        const nextSpace = line.lyric.indexOf(" ", anchors[i - 1].at);
        anchors[i].at = nextSpace === -1 ? line.lyric.length : nextSpace + 1;
      }
    }
    const out: { text: string; chord?: string }[] = [];
    if (anchors.length === 0 || anchors[0].at > 0) {
      out.push({ text: line.lyric.slice(0, anchors[0]?.at ?? line.lyric.length) });
    }
    anchors.forEach((a, i) => {
      const end = anchors[i + 1]?.at ?? line.lyric.length;
      out.push({ text: line.lyric.slice(Math.min(a.at, line.lyric.length), end), chord: a.symbol });
    });
    return out;
  }, [line]);

  return (
    <div className="whitespace-pre-wrap font-mono">
      {segments.map((seg, i) => (
        <span key={i} className="inline-block align-bottom">
          <span className="block h-5 text-[0.8em]">
            {seg.chord && (
              <button
                onClick={() => onChordClick(transform(seg.chord!))}
                className="rounded px-0.5 font-sans font-bold text-primary-soft hover:bg-primary/15"
                aria-label={`Play ${transform(seg.chord)}`}
              >
                {transform(seg.chord)}
              </button>
            )}
          </span>
          <span className="text-ink-soft">{seg.text}</span>
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function SongView({ slug }: { slug: string }) {
  const song = getSong(slug);

  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [fontSize, setFontSize] = useState<"S" | "M" | "L">("M");
  const [focusSection, setFocusSection] = useState<number | null>(null);
  const [scrolling, setScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(1);
  const playChord = useChordAudio();

  const leftHanded = useSettingsStore((s) => s.leftHanded);
  const bookmarks = usePracticeStore((s) => s.bookmarks);
  const toggleBookmark = usePracticeStore((s) => s.toggleBookmark);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Practice tracking: touch on mount, log once after 30s of page time.
  const loggedRef = useRef(false);
  const openedAtRef = useRef(0);
  useEffect(() => {
    if (!song) return;
    openedAtRef.current = performance.now();
    usePracticeStore.getState().touchSong(song.slug);
    const maybeLog = () => {
      const dur = Math.round((performance.now() - openedAtRef.current) / 1000);
      if (!loggedRef.current && dur >= 30) {
        loggedRef.current = true;
        usePracticeStore.getState().logSession({
          activity: "song",
          detail: song.slug,
          chords: song.chords,
          durationSec: dur,
        });
      }
    };
    const id = window.setInterval(maybeLog, 5000);
    return () => {
      window.clearInterval(id);
      maybeLog();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song?.slug]);

  // Auto-scroll via rAF; user wheel/touch pauses it.
  const scrollingRef = useRef(false);
  scrollingRef.current = scrolling;
  useEffect(() => {
    if (!scrolling) return;
    let raf = 0;
    let carry = 0;
    const step = () => {
      carry += 0.35 * scrollSpeed;
      if (carry >= 1) {
        const px = Math.floor(carry);
        carry -= px;
        window.scrollBy(0, px);
        const doc = document.documentElement;
        if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
          setScrolling(false);
          return;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const stop = () => setScrolling(false);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [scrolling, scrollSpeed]);

  // All hooks above run unconditionally; bail out only afterwards.
  const displaySymbol = useCallback(
    (symbol: string) => transposeSymbol(symbol, transpose - capo),
    [transpose, capo]
  );

  const displayedChords = useMemo(
    () => (song ? song.chords.map(displaySymbol) : []),
    [song, displaySymbol]
  );

  const suggestions = useMemo(() => {
    if (!song) return [];
    const current = song.chords.map((c) => transposeSymbol(c, transpose));
    return capoSuggestions(current).filter((s) => s.capo > 0).slice(0, 3);
  }, [song, transpose]);

  if (!song) {
    return (
      <EmptyState
        icon={<Music className="h-10 w-10" />}
        title="Song not found"
        description="That song isn't in the library."
        action={
          <Link href="/songs">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" /> Back to songs
            </Button>
          </Link>
        }
      />
    );
  }

  const bookmarked = mounted && bookmarks.includes(song.slug);

  return (
    <div>
      <PageHeader
        title={song.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{song.artist}</span>
            <span className="text-ink-faint">{song.year}</span>
          </span>
        }
      >
        <Button
          variant="secondary"
          size="sm"
          aria-label={bookmarked ? "Remove bookmark" : "Bookmark song"}
          onClick={() => toggleBookmark(song.slug)}
        >
          <Bookmark className={bookmarked ? "h-4 w-4 fill-accent text-accent" : "h-4 w-4"} />
          {bookmarked ? "Saved" : "Save"}
        </Button>
        <Link href="/songs">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" /> Library
          </Button>
        </Link>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge color={DIFF_COLOR[song.difficulty]}>{song.difficulty}</Badge>
        <Badge color="neutral">
          <Music className="h-3 w-3" /> {song.genre}
        </Badge>
        <Badge color="neutral">
          <KeyRound className="h-3 w-3" /> {song.key}
        </Badge>
        <Badge color="neutral">
          <Clock3 className="h-3 w-3" /> {song.tempo} BPM · {song.timeSignature}
        </Badge>
        <Badge color={capo > 0 ? "accent" : "neutral"}>
          <Guitar className="h-3 w-3" /> {capo > 0 ? `Capo ${capo}` : song.capo > 0 ? `Capo ${song.capo} suggested` : "No capo"}
        </Badge>
        {song.strummingPattern && (
          <Badge color="secondary">
            <Timer className="h-3 w-3" /> {song.strummingPattern}
          </Badge>
        )}
      </div>

      {/* Controls */}
      <Card className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Transpose</span>
          <Button variant="secondary" size="sm" aria-label="Transpose down" onClick={() => setTranspose((t) => t - 1)}>
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="w-8 text-center font-display text-sm font-bold">
            {transpose > 0 ? `+${transpose}` : transpose}
          </span>
          <Button variant="secondary" size="sm" aria-label="Transpose up" onClick={() => setTranspose((t) => t + 1)}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
          {(transpose !== 0 || capo !== 0) && (
            <Button
              variant="ghost"
              size="sm"
              aria-label="Reset transpose and capo"
              onClick={() => {
                setTranspose(0);
                setCapo(0);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>

        {suggestions.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Capo ideas</span>
            {suggestions.map((s) => (
              <button
                key={s.capo}
                onClick={() => setCapo((c) => (c === s.capo ? 0 : s.capo))}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 transition-colors ${
                  capo === s.capo
                    ? "bg-accent/20 text-accent ring-accent/40"
                    : "bg-white/5 text-ink-soft ring-white/10 hover:bg-white/10"
                }`}
              >
                Capo {s.capo}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Text</span>
          <Segmented
            options={[
              { value: "S" as const, label: "S" },
              { value: "M" as const, label: "M" },
              { value: "L" as const, label: "L" },
            ]}
            value={fontSize}
            onChange={setFontSize}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={scrolling ? "danger" : "primary"}
            onClick={() => setScrolling((s) => !s)}
            aria-label={scrolling ? "Stop auto-scroll" : "Start auto-scroll"}
          >
            {scrolling ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            Auto-scroll
          </Button>
          <Segmented
            options={[0.5, 1, 1.5, 2].map((v) => ({ value: v, label: `${v}x` }))}
            value={scrollSpeed}
            onChange={setScrollSpeed}
          />
        </div>
      </Card>

      {/* Chord strip */}
      <div className="mb-8 overflow-x-auto pb-2">
        <div className="flex gap-3">
          {[...new Set(displayedChords)].map((sym) => {
            const def = getChordBySymbol(sym);
            if (!def) return null;
            return (
              <button
                key={sym}
                onClick={() => void playChord(sym)}
                className="glass w-24 shrink-0 rounded-card p-2 text-center transition-colors hover:bg-white/[0.08]"
                aria-label={`Play ${sym}`}
              >
                <div className="font-display text-sm font-bold text-primary-soft">{sym}</div>
                <ChordDiagram voicing={def.voicings[0]} rootPc={def.rootPc} animate={false} leftHanded={mounted && leftHanded} />
              </button>
            );
          })}
        </div>
      </div>

      {capo > 0 && (
        <p className="mb-4 text-sm text-accent">
          <Guitar className="mr-1 inline h-4 w-4" />
          Capo on fret {capo} — the shapes above are what you fret; the song still sounds in{" "}
          {song.key}
          {transpose !== 0 ? ` (transposed ${transpose > 0 ? "+" : ""}${transpose})` : ""}.
        </p>
      )}

      {/* Lyrics */}
      <div className="space-y-8">
        {song.sections.map((section, si) => {
          const dimmed = focusSection !== null && focusSection !== si;
          return (
            <motion.section
              key={si}
              animate={{ opacity: dimmed ? 0.25 : 1 }}
              transition={{ duration: 0.25 }}
            >
              <div className="mb-3 flex items-center gap-3">
                <span className="rounded-full bg-secondary/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-secondary ring-1 ring-secondary/25">
                  {section.name}
                </span>
                <button
                  onClick={() => setFocusSection((f) => (f === si ? null : si))}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 transition-colors ${
                    focusSection === si
                      ? "bg-primary/20 text-primary-soft ring-primary/40"
                      : "text-ink-faint ring-white/10 hover:text-ink-soft"
                  }`}
                  aria-pressed={focusSection === si}
                >
                  <Repeat2 className="h-3 w-3" />
                  {focusSection === si ? "Practicing" : "Practice"}
                </button>
              </div>
              <Card className={FONT_SIZE[fontSize]}>
                <div className="space-y-3">
                  {section.lines.map((line, li) => (
                    <LyricChordLine
                      key={li}
                      line={line}
                      transform={displaySymbol}
                      onChordClick={(sym) => void playChord(sym)}
                    />
                  ))}
                </div>
              </Card>
            </motion.section>
          );
        })}
      </div>
    </div>
  );
}
