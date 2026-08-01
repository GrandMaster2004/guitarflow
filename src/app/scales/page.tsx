"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Lightbulb, ListMusic, Play, Waves } from "lucide-react";
import { Badge, Button, Card, PageHeader, Segmented } from "@/components/ui";
import { Fretboard, type FretboardMarker } from "@/components/fretboard/Fretboard";
import { RootPicker } from "@/components/scales/RootPicker";
import {
  buildScaleSequence,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  CATEGORY_TIPS,
  scaleFormula,
  type ScaleCategory,
} from "@/components/scales/scale-utils";
import {
  ALL_SCALE_IDS,
  fretToPc,
  scaleDegreeLabel,
  mod12,
  pcName,
  prefersFlat,
  SCALES,
  scaleNoteNames,
  scalePcs,
  type ScaleId,
} from "@/lib/music/theory";
import { playSequenceMidi } from "@/lib/audio/engine";
import { usePracticeStore } from "@/store/practice";
import { cn } from "@/lib/utils";

const NUM_FRETS = 15;
const NOTE_DUR = 0.32;
const NOTE_GAP = 0.08;

const sectionMotion = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay: 0.06 * i, ease: "easeOut" as const },
});

export default function ScalesPage() {
  const [rootPc, setRootPc] = useState(9); // A
  const [scaleId, setScaleId] = useState<ScaleId>("minor-pentatonic");
  const [category, setCategory] = useState<ScaleCategory>("pentatonic");
  const [labelMode, setLabelMode] = useState<"notes" | "intervals">("notes");
  const [activePc, setActivePc] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const timeoutsRef = useRef<number[]>([]);
  const loggedRef = useRef(false);
  const logSession = usePracticeStore((s) => s.logSession);

  const scale = SCALES[scaleId];
  const flat = prefersFlat(rootPc);
  const rootName = pcName(rootPc, flat);
  const noteNames = scaleNoteNames(rootPc, scaleId);
  const formula = scaleFormula(scale.intervals);
  const scalesInCategory = ALL_SCALE_IDS.filter((id) => SCALES[id].category === category);

  const markers = useMemo<FretboardMarker[]>(() => {
    const inScale = new Set(scalePcs(rootPc, scaleId));
    const out: FretboardMarker[] = [];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= NUM_FRETS; f++) {
        const pc = fretToPc(s, f);
        if (!inScale.has(pc)) continue;
        out.push({
          string: s,
          fret: f,
          label: labelMode === "notes" ? pcName(pc, flat) : scaleDegreeLabel(mod12(pc - rootPc)),
          variant: activePc !== null && pc === activePc ? "secondary" : pc === rootPc ? "root" : "primary",
        });
      }
    }
    return out;
  }, [rootPc, scaleId, labelMode, activePc, flat]);

  // Cancel any pending highlight steps when the selection changes or on unmount.
  useEffect(() => {
    const timeouts = timeoutsRef.current;
    return () => {
      timeouts.forEach((t) => window.clearTimeout(t));
    };
  }, []);
  useEffect(() => {
    timeoutsRef.current.forEach((t) => window.clearTimeout(t));
    timeoutsRef.current.length = 0; // keep the same array reference for the unmount cleanup
    setActivePc(null);
    setIsPlaying(false);
  }, [rootPc, scaleId]);

  function selectCategory(cat: ScaleCategory) {
    setCategory(cat);
    if (SCALES[scaleId].category !== cat) {
      const first = ALL_SCALE_IDS.find((id) => SCALES[id].category === cat);
      if (first) setScaleId(first);
    }
  }

  async function handlePlay() {
    if (isPlaying) return;
    const seq = buildScaleSequence(rootPc, scaleId);
    setIsPlaying(true);
    await playSequenceMidi(seq, NOTE_DUR, NOTE_GAP);
    const stepMs = (NOTE_DUR + NOTE_GAP) * 1000;
    seq.forEach((midi, i) => {
      timeoutsRef.current.push(window.setTimeout(() => setActivePc(mod12(midi)), Math.round(i * stepMs)));
    });
    timeoutsRef.current.push(
      window.setTimeout(() => {
        setActivePc(null);
        setIsPlaying(false);
      }, Math.round(seq.length * stepMs))
    );
    if (!loggedRef.current) {
      loggedRef.current = true;
      logSession({ activity: "scale", detail: scaleId, durationSec: 30 });
    }
  }

  return (
    <div>
      <PageHeader
        title="Scale Library"
        subtitle="Every essential scale mapped across the whole neck — pick a root, hear it, and learn where it lives."
      />

      {/* Root + scale pickers */}
      <motion.div {...sectionMotion(0)}>
        <Card className="mb-6">
          <div className="mb-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">Root note</div>
            <RootPicker value={rootPc} onChange={setRootPc} ariaPrefix="Set root note" />
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Scale</div>
              <Segmented
                options={CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
                value={category}
                onChange={selectCategory}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {scalesInCategory.map((id) => {
                const s = SCALES[id];
                const active = id === scaleId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setScaleId(id)}
                    aria-label={`Select ${s.name} scale`}
                    aria-pressed={active}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-all active:scale-[0.98]",
                      active
                        ? "border-primary/50 bg-primary/15 ring-1 ring-primary/40"
                        : "border-border bg-white/[0.03] hover:border-border-strong hover:bg-white/[0.06]"
                    )}
                  >
                    <div className={cn("text-sm font-semibold", active ? "text-primary-soft" : "text-ink")}>
                      {s.name}
                    </div>
                    <div className="mt-1 line-clamp-2 text-xs text-ink-faint">{s.description}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Full-neck fretboard */}
      <motion.div {...sectionMotion(1)}>
        <Card className="mb-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold">
                {rootName} <span className="text-gradient">{scale.name}</span>
              </h2>
              <p className="mt-0.5 text-xs text-ink-faint">
                {noteNames.length} notes · {markers.length} positions across frets 0–{NUM_FRETS}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                options={[
                  { value: "notes" as const, label: "Notes" },
                  { value: "intervals" as const, label: "Intervals" },
                ]}
                value={labelMode}
                onChange={setLabelMode}
              />
              <Button onClick={handlePlay} disabled={isPlaying} aria-label="Play scale up and down one octave">
                <Play className="h-4 w-4" />
                {isPlaying ? "Playing…" : "Play scale"}
              </Button>
            </div>
          </div>

          <Fretboard numFrets={NUM_FRETS} markers={markers} />

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-faint">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-accent" /> Root
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Scale tone
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-secondary" /> Now playing
            </span>
          </div>
        </Card>
      </motion.div>

      {/* Info + practice tip */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <motion.div {...sectionMotion(2)}>
          <Card className="h-full">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary-soft">
                <ListMusic className="h-4.5 w-4.5" />
              </span>
              <h3 className="font-display text-lg font-semibold">
                {rootName} {scale.name}
              </h3>
              <Badge color={category === "pentatonic" ? "secondary" : category === "mode" ? "accent" : "primary"}>
                {CATEGORY_LABELS[scale.category]}
              </Badge>
            </div>

            <p className="mb-5 text-sm text-ink-soft">{scale.description}</p>

            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">Scale notes</div>
            <div className="mb-5 flex flex-wrap gap-1.5">
              {scale.intervals.map((iv, i) => (
                <div
                  key={iv}
                  className={cn(
                    "flex min-w-12 flex-col items-center rounded-xl px-3 py-2 ring-1",
                    iv === 0 ? "bg-accent/10 ring-accent/30" : "bg-white/5 ring-white/10"
                  )}
                >
                  <span className={cn("font-display text-base font-bold", iv === 0 ? "text-accent" : "text-ink")}>
                    {noteNames[i]}
                  </span>
                  <span className="text-[10px] font-semibold text-ink-faint">{scaleDegreeLabel(iv)}</span>
                </div>
              ))}
            </div>

            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">Step formula</div>
            <div className="flex flex-wrap items-center gap-1">
              {formula.map((step, i) => (
                <span key={i} className="inline-flex items-center gap-1">
                  <span className="rounded-lg bg-secondary/10 px-2 py-1 text-xs font-bold text-secondary ring-1 ring-secondary/25">
                    {step}
                  </span>
                  {i < formula.length - 1 && <span className="text-ink-faint">·</span>}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-ink-faint">W = whole step (2 frets) · H = half step (1 fret)</p>
          </Card>
        </motion.div>

        <motion.div {...sectionMotion(3)}>
          <Card className="h-full border-accent/15 bg-accent/[0.04]">
            <div className="mb-3 flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent">
                <Lightbulb className="h-4.5 w-4.5" />
              </span>
              <h3 className="font-display text-lg font-semibold">Practice tip</h3>
            </div>
            <p className="text-sm text-ink-soft">{CATEGORY_TIPS[scale.category]}</p>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-white/[0.04] p-3 text-xs text-ink-faint ring-1 ring-white/5">
              <Waves className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" />
              <span>
                Tap <span className="font-semibold text-ink-soft">Play scale</span> and watch the highlight travel the
                neck — then shadow it on your guitar, one string at a time.
              </span>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

