"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Compass, Eraser, MousePointerClick, Search, Target } from "lucide-react";
import { Button, Card, PageHeader, Segmented, Toggle } from "@/components/ui";
import { Fretboard, type FretboardMarker } from "@/components/fretboard/Fretboard";
import { RootPicker } from "@/components/scales/RootPicker";
import {
  fretToMidi,
  fretToPc,
  INTERVAL_FULL_NAMES,
  scaleDegreeLabel,
  midiToFreq,
  midiToName,
  mod12,
  pcName,
  prefersFlat,
  STRING_LABELS,
} from "@/lib/music/theory";
import { playNoteMidi } from "@/lib/audio/engine";
import { useSettingsStore } from "@/store/settings";
import { cn } from "@/lib/utils";

const NUM_FRETS = 15;

type Mode = "explore" | "note" | "intervals";

interface Pos {
  string: number;
  fret: number;
}

const MODE_HELP: Record<Mode, string> = {
  explore: "Tap any fret to hear it and pin a marker — tap the same spot again to remove it.",
  note: "Pick a pitch below (or tap the board once) and every place that note lives lights up.",
  intervals: "Your first tap sets the root (amber). Every note after it is labeled by its interval from that root.",
};

const samePos = (a: Pos, b: Pos) => a.string === b.string && a.fret === b.fret;

export default function FretboardPage() {
  const [mode, setMode] = useState<Mode>("explore");
  const [pinned, setPinned] = useState<Pos[]>([]);
  const [root, setRoot] = useState<Pos | null>(null);
  const [selectedPc, setSelectedPc] = useState<number | null>(null);
  const [lastNote, setLastNote] = useState<Pos | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [showStringNames, setShowStringNames] = useState(true);
  const [showFretNumbers, setShowFretNumbers] = useState(true);

  const a4 = useSettingsStore((s) => s.a4);

  const rootPc = root ? fretToPc(root.string, root.fret) : null;

  const markers = useMemo<FretboardMarker[]>(() => {
    const out: FretboardMarker[] = [];
    // Ghost layer first so labeled markers draw on top.
    if (showAll) {
      for (let s = 0; s < 6; s++) {
        for (let f = 0; f <= NUM_FRETS; f++) {
          out.push({ string: s, fret: f, variant: "faint" });
        }
      }
    }
    if (mode === "note") {
      if (selectedPc !== null) {
        const flat = prefersFlat(selectedPc);
        for (let s = 0; s < 6; s++) {
          for (let f = 0; f <= NUM_FRETS; f++) {
            if (fretToPc(s, f) === selectedPc) {
              out.push({ string: s, fret: f, variant: "primary", label: pcName(selectedPc, flat) });
            }
          }
        }
      }
    } else {
      for (const p of pinned) {
        const pc = fretToPc(p.string, p.fret);
        const useInterval = mode === "intervals" && rootPc !== null;
        out.push({
          string: p.string,
          fret: p.fret,
          variant: "primary",
          label: useInterval ? scaleDegreeLabel(mod12(pc - rootPc)) : pcName(pc),
        });
      }
      if (mode === "intervals" && root) {
        out.push({ string: root.string, fret: root.fret, variant: "root", label: "R" });
      }
    }
    return out;
  }, [showAll, mode, selectedPc, pinned, root, rootPc]);

  const highlightedCount =
    mode === "note" && selectedPc !== null
      ? markers.filter((m) => m.variant === "primary").length
      : pinned.length + (mode === "intervals" && root ? 1 : 0);

  function togglePin(pos: Pos) {
    setPinned((prev) => (prev.some((p) => samePos(p, pos)) ? prev.filter((p) => !samePos(p, pos)) : [...prev, pos]));
  }

  function handleFretClick(string: number, fret: number) {
    void playNoteMidi(fretToMidi(string, fret));
    const pos = { string, fret };
    setLastNote(pos);
    if (mode === "explore") {
      togglePin(pos);
    } else if (mode === "note") {
      const pc = fretToPc(string, fret);
      setSelectedPc((prev) => (prev === pc ? null : pc));
    } else {
      if (!root) setRoot(pos);
      else if (samePos(root, pos)) setRoot(null);
      else togglePin(pos);
    }
  }

  function clearAll() {
    setPinned([]);
    setRoot(null);
    setSelectedPc(null);
    setLastNote(null);
  }

  // Last-note details for the side panel.
  const last = lastNote
    ? (() => {
        const midi = fretToMidi(lastNote.string, lastNote.fret);
        const pc = mod12(midi);
        const sharp = midiToName(midi, false);
        const flat = midiToName(midi, true);
        return {
          midi,
          pc,
          sharp,
          flat,
          hasEnharmonic: sharp !== flat,
          freq: midiToFreq(midi, a4),
          stringLabel: STRING_LABELS[lastNote.string],
          fret: lastNote.fret,
          interval: rootPc !== null ? mod12(pc - rootPc) : null,
        };
      })()
    : null;

  return (
    <div>
      <PageHeader
        title="Fretboard Explorer"
        subtitle="A playground for the neck — tap frets to hear notes, hunt down octaves, and map intervals by ear and eye."
      >
        <Button variant="secondary" onClick={clearAll} aria-label="Clear all markers">
          <Eraser className="h-4 w-4" />
          Clear
        </Button>
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Mode controls */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            <Card>
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  options={[
                    { value: "explore" as const, label: "Explore" },
                    { value: "note" as const, label: "Find a note" },
                    { value: "intervals" as const, label: "Intervals" },
                  ]}
                  value={mode}
                  onChange={setMode}
                />
                <p className="min-w-0 flex-1 basis-52 text-xs text-ink-faint">{MODE_HELP[mode]}</p>
              </div>

              <AnimatePresence initial={false}>
                {mode === "note" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="pt-4">
                      <RootPicker value={selectedPc} onChange={(pc) => setSelectedPc((prev) => (prev === pc ? null : pc))} ariaPrefix="Highlight note" />
                    </div>
                  </motion.div>
                )}
                {mode === "intervals" && root && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="flex items-center gap-2 pt-4 text-xs text-ink-soft">
                      <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                      Root: <span className="font-semibold text-accent">{midiToName(fretToMidi(root.string, root.fret))}</span>
                      <span className="text-ink-faint">— tap it again to clear</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          </motion.div>

          {/* The board */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06, ease: "easeOut" }}
          >
            <Card>
              <Fretboard
                numFrets={NUM_FRETS}
                markers={markers}
                onFretClick={handleFretClick}
                showStringNames={showStringNames}
                showFretNumbers={showFretNumbers}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-faint">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-accent" /> Root
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Pinned / found
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-white/25" /> All notes
                  </span>
                </div>
                <span>
                  {highlightedCount === 0
                    ? "Nothing pinned yet"
                    : `${highlightedCount} ${highlightedCount === 1 ? "position" : "positions"} lit`}
                </span>
              </div>
            </Card>
          </motion.div>
        </div>

        <div className="space-y-6">
          {/* Last note details */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12, ease: "easeOut" }}
          >
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-secondary/10 text-secondary">
                  <Target className="h-4.5 w-4.5" />
                </span>
                <h2 className="font-display text-lg font-semibold">Note details</h2>
              </div>

              {last ? (
                <div>
                  <div className="mb-4 flex items-end gap-3">
                    <span className="font-display text-5xl font-bold text-gradient">{last.sharp}</span>
                    {last.hasEnharmonic && (
                      <span className="pb-1.5 text-sm text-ink-faint">
                        also written <span className="font-semibold text-ink-soft">{last.flat}</span>
                      </span>
                    )}
                  </div>
                  <dl className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-ink-faint">Position</dt>
                      <dd className="font-semibold text-ink">
                        {last.stringLabel} string · {last.fret === 0 ? "open" : `fret ${last.fret}`}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-ink-faint">Frequency</dt>
                      <dd className="font-semibold text-ink">
                        {last.freq.toFixed(1)} Hz <span className="text-xs font-normal text-ink-faint">(A4 = {a4})</span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-ink-faint">MIDI note</dt>
                      <dd className="font-semibold text-ink">{last.midi}</dd>
                    </div>
                    {last.interval !== null && rootPc !== null && (
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-accent/10 px-3 py-2 ring-1 ring-accent/25">
                        <dt className="text-ink-soft">
                          From root <span className="font-semibold text-accent">{pcName(rootPc)}</span>
                        </dt>
                        <dd className="font-semibold text-accent">
                          {scaleDegreeLabel(last.interval)} · {INTERVAL_FULL_NAMES[last.interval]}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <MousePointerClick className="h-8 w-8 text-ink-faint" />
                  <p className="max-w-52 text-sm text-ink-faint">
                    Tap any fret on the board to hear it and see its details here.
                  </p>
                </div>
              )}
            </Card>
          </motion.div>

          {/* Display options */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.18, ease: "easeOut" }}
          >
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary-soft">
                  <Compass className="h-4.5 w-4.5" />
                </span>
                <h2 className="font-display text-lg font-semibold">Display</h2>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-ink-soft">All notes (ghost layer)</span>
                  <Toggle checked={showAll} onChange={setShowAll} label="Show every note faintly" />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-ink-soft">String names</span>
                  <Toggle checked={showStringNames} onChange={setShowStringNames} label="Show string names" />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-ink-soft">Fret numbers</span>
                  <Toggle checked={showFretNumbers} onChange={setShowFretNumbers} label="Show fret numbers" />
                </div>
              </div>
            </Card>
          </motion.div>

          {/* Micro help */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.24, ease: "easeOut" }}
          >
            <Card className={cn("border-secondary/15 bg-secondary/[0.04]")}>
              <div className="flex items-start gap-2.5 text-xs text-ink-soft">
                <Search className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <p>
                  Try this: switch to <span className="font-semibold text-ink">Find a note</span>, pick E, and spot the
                  pattern of octaves — then use <span className="font-semibold text-ink">Intervals</span> to build a
                  chord shape from any root you like.
                </p>
              </div>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

