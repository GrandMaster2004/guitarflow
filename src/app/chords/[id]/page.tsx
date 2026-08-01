"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Guitar,
  Layers,
  Link2,
  ListMusic,
  Play,
  Repeat,
  Turtle,
} from "lucide-react";
import {
  getChord,
  parseChordId,
  voicingMidiNotes,
  type ChordDefinition,
  type ChordVoicing,
} from "@/lib/music/chords";
import { chordPcs, fretToPc, mod12, pcName, prefersFlat } from "@/lib/music/theory";
import { playChordMidi } from "@/lib/audio/engine";
import { Button, Card, PageHeader, EmptyState } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { Fretboard, type FretboardMarker } from "@/components/fretboard/Fretboard";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { BookmarkStar } from "@/components/chord-library/BookmarkStar";
import { DifficultyBadge } from "@/components/chord-library/DifficultyBadge";
import { useMounted } from "@/components/chord-library/useMounted";
import { cn } from "@/lib/utils";

export default function ChordDetailPage() {
  const params = useParams<{ id: string }>();
  const idParam = params ? params.id : undefined;
  const rawId = typeof idParam === "string" ? decodeURIComponent(idParam) : "";

  const chord = useMemo(() => {
    if (!rawId) return null;
    const parsed = parseChordId(rawId);
    if (!parsed) return null;
    const def = getChord(parsed.rootPc, parsed.quality);
    return def.voicings.length > 0 ? def : null;
  }, [rawId]);

  if (!chord) {
    return (
      <div className="mx-auto max-w-2xl pt-8">
        <EmptyState
          icon={<Guitar className="h-10 w-10" />}
          title="Chord not found"
          description="That chord id doesn't match anything in the library. It may have been mistyped or the link is out of date."
          action={
            <Link
              href="/chords"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-primary to-primary-deep px-4 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to the Chord Library
            </Link>
          }
        />
      </div>
    );
  }

  // Key by id so voicing selection and play-logging reset when navigating
  // between chords (e.g. via related-chord chips).
  return <ChordDetail key={chord.id} chord={chord} />;
}

function ChordDetail({ chord }: { chord: ChordDefinition }) {
  const mounted = useMounted();
  const leftHandedSetting = useSettingsStore((s) => s.leftHanded);
  const leftHanded = mounted && leftHandedSetting;
  const logSession = usePracticeStore((s) => s.logSession);

  const [voicingIdx, setVoicingIdx] = useState(0);
  const loggedRef = useRef(false);
  const voicing: ChordVoicing = chord.voicings[Math.min(voicingIdx, chord.voicings.length - 1)];

  const play = async (strumMs: number, durationSec: number) => {
    await playChordMidi(voicingMidiNotes(voicing), { strumMs, durationSec });
    if (!loggedRef.current) {
      loggedRef.current = true;
      logSession({ activity: "chord-library", durationSec: 15, chords: [chord.symbol] });
    }
  };

  const flat = prefersFlat(chord.rootPc);

  /** Every chord tone across the first 12 frets of all six strings. */
  const neckMarkers = useMemo<FretboardMarker[]>(() => {
    const tonePcs = new Set(chordPcs(chord.rootPc, chord.quality));
    const rootPc = mod12(chord.rootPc);
    const markers: FretboardMarker[] = [];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= 12; f++) {
        const pc = fretToPc(s, f);
        if (!tonePcs.has(pc)) continue;
        markers.push({
          string: s,
          fret: f,
          label: pcName(pc, flat),
          variant: pc === rootPc ? "root" : "primary",
        });
      }
    }
    return markers;
  }, [chord, flat]);

  const related = useMemo(
    () =>
      chord.related
        .map((id) => {
          const parsed = parseChordId(id);
          if (!parsed) return null;
          const def = getChord(parsed.rootPc, parsed.quality);
          if (def.voicings.length === 0) return null;
          return { id, symbol: def.symbol, qualityName: def.qualityName };
        })
        .filter((r): r is { id: string; symbol: string; qualityName: string } => r !== null),
    [chord]
  );

  const practiceHref = `/practice?chords=${encodeURIComponent(chord.symbol)}`;
  const fretsSummary = (v: ChordVoicing) => v.frets.map((f) => (f < 0 ? "x" : String(f))).join(" ");

  return (
    <div>
      <Link
        href="/chords"
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg text-sm text-ink-faint transition-colors hover:text-ink-soft"
      >
        <ArrowLeft className="h-4 w-4" />
        Chord Library
      </Link>

      <PageHeader
        title={<span className="text-gradient">{chord.symbol}</span>}
        subtitle={`${chord.qualityName} chord`}
      >
        <DifficultyBadge difficulty={chord.difficulty} />
        <BookmarkStar id={chord.id} name={chord.symbol} />
      </PageHeader>

      {/* Notes with interval labels */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }}
        className="mb-6 flex flex-wrap gap-2"
        aria-label="Chord tones"
      >
        {chord.notes.map((note, i) => (
          <div
            key={`${note}-${i}`}
            className={cn(
              "min-w-14 rounded-xl px-3.5 py-2 text-center",
              i === 0 ? "bg-accent/10 ring-1 ring-accent/30" : "glass"
            )}
          >
            <div className={cn("font-display text-base font-bold", i === 0 && "text-accent")}>
              {note}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
              {chord.intervals[i]}
            </div>
          </div>
        ))}
      </motion.div>

      {/* Voicing diagram + voicing list */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: 0.1 }}
        className="grid gap-5 lg:grid-cols-5"
      >
        <Card className="flex flex-col items-center gap-4 lg:col-span-2">
          <ChordDiagram
            key={`${voicingIdx}-${leftHanded}`}
            voicing={voicing}
            rootPc={chord.rootPc}
            showFingers
            leftHanded={leftHanded}
            animate
            className="w-full max-w-[250px]"
          />
          <div className="text-center">
            <div className="text-sm font-semibold">{voicing.label}</div>
            <div className="mt-0.5 font-mono text-xs tracking-wide text-ink-faint">
              {fretsSummary(voicing)}
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => play(30, 1.8)} aria-label={`Play ${chord.symbol}`}>
              <Play className="h-4 w-4" />
              Play
            </Button>
            <Button
              variant="secondary"
              onClick={() => play(120, 2.6)}
              aria-label={`Slow strum ${chord.symbol}`}
            >
              <Turtle className="h-4 w-4" />
              Slow strum
            </Button>
          </div>
          <Link
            href={practiceHref}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-primary to-primary-deep px-4 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Repeat className="h-4 w-4" />
            Practice this chord
          </Link>
        </Card>

        <Card className="lg:col-span-3">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary-soft">
              <Layers className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-base font-bold">Voicings</h2>
            <span className="text-xs text-ink-faint">({chord.voicings.length})</span>
          </div>
          <ul className="space-y-2">
            {chord.voicings.map((v, i) => {
              const active = i === Math.min(voicingIdx, chord.voicings.length - 1);
              return (
                <li key={`${v.label}-${i}`}>
                  <button
                    type="button"
                    aria-pressed={active}
                    aria-label={`Select voicing: ${v.label}`}
                    onClick={() => setVoicingIdx(i)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                      active
                        ? "border-primary/40 bg-primary/10"
                        : "border-border hover:bg-white/5"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{v.label}</div>
                      <div className="mt-0.5 font-mono text-xs tracking-wide text-ink-faint">
                        {fretsSummary(v)}
                        {v.baseFret > 1 ? ` · fret ${v.baseFret}` : ""}
                      </div>
                    </div>
                    <DifficultyBadge difficulty={v.difficulty} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </motion.div>

      {/* Chord tones across the neck */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: 0.16 }}
        className="mt-5"
      >
        <Card>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary/10 text-secondary">
              <Guitar className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-base font-bold">Across the neck</h2>
          </div>
          <p className="mb-3 text-xs text-ink-faint">
            Every place the notes of {chord.symbol} live in the first 12 frets — amber dots mark the
            root.
          </p>
          <Fretboard numFrets={12} markers={neckMarkers} />
        </Card>
      </motion.div>

      {/* Info cards */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: 0.22 }}
        className="mt-5 grid gap-5 lg:grid-cols-3"
      >
        <Card>
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
              <AlertTriangle className="h-4.5 w-4.5" />
            </span>
            <h2 className="font-display text-base font-bold">Common mistakes</h2>
          </div>
          <ul className="space-y-2.5">
            {chord.commonMistakes.map((m, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-ink-soft">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-danger/60" />
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </Card>

        {chord.usedIn.length > 0 && (
          <Card>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-success/10 text-success">
                <ListMusic className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-base font-bold">Used in songs</h2>
            </div>
            <ul className="space-y-2.5">
              {chord.usedIn.map((song, i) => (
                <li key={i} className="flex gap-2.5 text-sm text-ink-soft">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-success/60" />
                  <span>{song}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {related.length > 0 && (
          <Card>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary-soft">
                <Link2 className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-base font-bold">Related chords</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {related.map((r) => (
                <Link
                  key={r.id}
                  href={`/chords/${r.id}`}
                  aria-label={`${r.symbol} — ${r.qualityName} chord`}
                  className="glass rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors hover:bg-white/10 hover:text-primary-soft"
                >
                  {r.symbol}
                </Link>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-faint">
              Relatives, extensions, and neighbors worth learning next.
            </p>
          </Card>
        )}
      </motion.div>
    </div>
  );
}
