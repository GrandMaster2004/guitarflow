"use client";

/**
 * Progression Trainer — setup view.
 * Pick chords (search, quick-add, presets), reorder them, choose tempo + mode,
 * then start practicing.
 */

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  ListMusic,
  Megaphone,
  MousePointerClick,
  Play,
  Plus,
  Repeat,
  Shuffle,
  Sparkles,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge, Button, Card, Segmented, Toggle } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { getChordBySymbol } from "@/lib/music/chords";
import { guessKey, pcName, prefersFlat } from "@/lib/music/theory";
import { useSettingsStore } from "@/store/settings";
import { cn } from "@/lib/utils";
import { makeChip, MAX_CHORDS, MIN_CHORDS, type Chip, type TrainerMode } from "./types";

const QUICK_CHORDS = [
  "C", "G", "D", "A", "E", "F",
  "Am", "Em", "Dm",
  "B7", "G7", "C7", "A7", "D7", "E7",
  "Cadd9", "Asus2", "Dsus4",
  "Am7", "Em7", "Dm7", "Fmaj7", "Cmaj7",
];

const PRESETS: { name: string; hint: string; chords: string[] }[] = [
  { name: "Axis of Awesome", hint: "I–V–vi–IV", chords: ["C", "G", "Am", "F"] },
  { name: "50s", hint: "I–vi–IV–V", chords: ["C", "Am", "F", "G"] },
  { name: "Blues", hint: "I7–IV7–V7", chords: ["A7", "D7", "E7"] },
  { name: "Pop-punk", hint: "I–V–vi–IV in G", chords: ["G", "D", "Em", "C"] },
  { name: "Andalusian", hint: "i–bVII–bVI–V", chords: ["Am", "G", "F", "E"] },
  { name: "Jazz ii-V-I", hint: "ii7–V7–Imaj7", chords: ["Dm7", "G7", "Cmaj7"] },
];

const MODES: { id: TrainerMode; label: string; desc: string; icon: LucideIcon }[] = [
  { id: "auto", label: "Auto", desc: "Loops in order", icon: Repeat },
  { id: "manual", label: "Manual", desc: "You advance", icon: MousePointerClick },
  { id: "random", label: "Random", desc: "Any chord next", icon: Dices },
  { id: "reverse", label: "Reverse", desc: "Loops backwards", icon: Undo2 },
  { id: "shuffle", label: "Shuffle", desc: "New order every loop", icon: Shuffle },
];

const TEMPO_OPTIONS = [2, 3, 4, 6, 8];

export interface SetupViewProps {
  chips: Chip[];
  onChipsChange: (chips: Chip[]) => void;
  seconds: number;
  onSecondsChange: (s: number) => void;
  mode: TrainerMode;
  onModeChange: (m: TrainerMode) => void;
  onStart: () => void;
}

export function SetupView({
  chips,
  onChipsChange,
  seconds,
  onSecondsChange,
  mode,
  onModeChange,
  onStart,
}: SetupViewProps) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const voiceCount = useSettingsStore((s) => s.voiceCount);
  const setVoiceCount = useSettingsStore((s) => s.setVoiceCount);
  const autoPlayChords = useSettingsStore((s) => s.autoPlayChords);
  const setAutoPlayChords = useSettingsStore((s) => s.setAutoPlayChords);
  const leftHanded = useSettingsStore((s) => s.leftHanded);

  const defs = useMemo(
    () => chips.map((chip) => ({ chip, def: getChordBySymbol(chip.symbol) })),
    [chips]
  );
  const symbols = useMemo(() => chips.map((c) => c.symbol), [chips]);
  const keyGuess = useMemo(
    () => (symbols.length >= MIN_CHORDS ? guessKey(symbols) : null),
    [symbols]
  );

  const atMax = chips.length >= MAX_CHORDS;
  const canStart = chips.length >= MIN_CHORDS;

  function addSymbol(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (atMax) {
      setError(`Max ${MAX_CHORDS} chords — remove one first.`);
      return;
    }
    const def = getChordBySymbol(trimmed);
    if (!def) {
      setError(`"${trimmed}" isn't a chord we recognize — try C, F#m7 or Bbmaj7.`);
      return;
    }
    setError(null);
    setQuery("");
    onChipsChange([...chips, makeChip(def.symbol)]);
  }

  function removeChip(id: string) {
    setError(null);
    onChipsChange(chips.filter((c) => c.id !== id));
  }

  function moveChip(id: string, dir: -1 | 1) {
    const i = chips.findIndex((c) => c.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= chips.length) return;
    const next = [...chips];
    [next[i], next[j]] = [next[j], next[i]];
    onChipsChange(next);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Left column: progression builder */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="min-w-0 space-y-6"
      >
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-primary-soft" />
              <h2 className="font-display text-base font-semibold">Your progression</h2>
            </div>
            <div className="flex items-center gap-2">
              {keyGuess && keyGuess.confidence >= 0.5 && (
                <Badge color="accent">
                  Key of {pcName(keyGuess.keyPc, prefersFlat(keyGuess.keyPc))}
                </Badge>
              )}
              <span className="text-xs tabular-nums text-ink-faint">
                {chips.length}/{MAX_CHORDS}
              </span>
            </div>
          </div>

          {/* Selected chips */}
          <div className="mb-4 flex min-h-12 flex-wrap items-center gap-2">
            <AnimatePresence initial={false}>
              {chips.map((chip, i) => (
                <motion.div
                  key={chip.id}
                  layout
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: "spring", stiffness: 500, damping: 34 }}
                  className="glass-raised flex items-center gap-0.5 rounded-xl py-1 pl-1 pr-1"
                >
                  <button
                    onClick={() => moveChip(chip.id, -1)}
                    disabled={i === 0}
                    aria-label={`Move ${chip.symbol} left`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-ink-faint transition-colors hover:bg-white/10 hover:text-ink disabled:opacity-20 disabled:hover:bg-transparent"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-1 font-display text-sm font-bold">{chip.symbol}</span>
                  <button
                    onClick={() => moveChip(chip.id, 1)}
                    disabled={i === chips.length - 1}
                    aria-label={`Move ${chip.symbol} right`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-ink-faint transition-colors hover:bg-white/10 hover:text-ink disabled:opacity-20 disabled:hover:bg-transparent"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => removeChip(chip.id)}
                    aria-label={`Remove ${chip.symbol}`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-ink-faint transition-colors hover:bg-danger/15 hover:text-danger"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
            {chips.length === 0 && (
              <span className="text-sm text-ink-faint">
                Add chords below to build a progression…
              </span>
            )}
          </div>

          {/* Search / add */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addSymbol(query);
            }}
            className="flex gap-2"
          >
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (error) setError(null);
              }}
              placeholder='Type a chord symbol, e.g. "F#m7"'
              aria-label="Add a chord by symbol"
              spellCheck={false}
              autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-white/5 px-3.5 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-primary/50"
            />
            <Button
              type="submit"
              variant="secondary"
              aria-label="Add chord"
              disabled={!query.trim() || atMax}
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </form>
          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-2 text-xs text-danger"
                role="alert"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          {/* Quick add */}
          <div className="mt-5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-ink-faint">
              Quick add
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHORDS.map((sym) => (
                <button
                  key={sym}
                  onClick={() => addSymbol(sym)}
                  disabled={atMax}
                  aria-label={`Add ${sym} chord`}
                  className="rounded-full border border-border bg-white/5 px-3 py-1 text-xs font-semibold text-ink-soft transition-colors hover:border-primary/40 hover:text-primary-soft disabled:opacity-30"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* Presets */}
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <h2 className="font-display text-base font-semibold">Preset progressions</h2>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {PRESETS.map((p) => {
              const active = symbols.join(" ") === p.chords.join(" ");
              return (
                <button
                  key={p.name}
                  onClick={() => onChipsChange(p.chords.map(makeChip))}
                  aria-label={`Use preset ${p.name}: ${p.chords.join(", ")}`}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    active
                      ? "border-primary/50 bg-primary/10"
                      : "border-border bg-white/[0.03] hover:border-border-strong hover:bg-white/[0.06]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{p.name}</span>
                    <span className="shrink-0 text-[10px] text-ink-faint">{p.hint}</span>
                  </div>
                  <div className="mt-1 font-display text-xs font-semibold text-primary-soft">
                    {p.chords.join(" · ")}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Shape preview */}
        {chips.length > 0 && (
          <Card>
            <h2 className="mb-3 font-display text-base font-semibold">
              Shapes you&apos;ll practice
            </h2>
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">
              {defs.map(({ chip, def }) =>
                def ? (
                  <div key={chip.id} className="flex flex-col items-center">
                    <ChordDiagram
                      voicing={def.voicings[0]}
                      rootPc={def.rootPc}
                      leftHanded={leftHanded}
                      showFingers={false}
                      animate={false}
                      className="w-full max-w-20"
                    />
                    <span className="mt-1 text-xs font-semibold text-ink-soft">{def.symbol}</span>
                  </div>
                ) : null
              )}
            </div>
          </Card>
        )}
      </motion.div>

      {/* Right column: session settings */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.08, ease: "easeOut" }}
      >
        <Card className="space-y-6 lg:sticky lg:top-8">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-widest text-ink-faint">
                Time per chord
              </label>
              {mode !== "manual" && (
                <span className="text-xs text-ink-faint">
                  ~{Math.round(60 / seconds)} changes/min
                </span>
              )}
            </div>
            <Segmented
              options={TEMPO_OPTIONS.map((v) => ({ value: v, label: `${v}s` }))}
              value={seconds}
              onChange={onSecondsChange}
              className={cn("w-full justify-between", mode === "manual" && "pointer-events-none opacity-40")}
            />
            {mode === "manual" && (
              <p className="mt-1.5 text-[11px] text-ink-faint">
                No timer in manual mode — you set the pace.
              </p>
            )}
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-ink-faint">
              Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MODES.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => onModeChange(m.id)}
                    aria-pressed={active}
                    aria-label={`${m.label} mode — ${m.desc}`}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors",
                      m.id === "shuffle" && "col-span-2",
                      active
                        ? "border-primary/50 bg-primary/10"
                        : "border-border bg-white/[0.03] hover:border-border-strong hover:bg-white/[0.06]"
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <m.icon
                        className={cn("h-4 w-4", active ? "text-primary-soft" : "text-ink-faint")}
                      />
                      {m.label}
                    </span>
                    <span className="text-[11px] text-ink-faint">{m.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-ink-soft">
                <Volume2 className="h-4 w-4 shrink-0 text-ink-faint" />
                Chord audio on switch
              </span>
              <Toggle
                checked={autoPlayChords}
                onChange={setAutoPlayChords}
                label="Chord audio on switch"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-ink-soft">
                <Megaphone className="h-4 w-4 shrink-0 text-ink-faint" />
                Voice countdown
              </span>
              <Toggle checked={voiceCount} onChange={setVoiceCount} label="Voice countdown" />
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <Button
              size="lg"
              className="w-full"
              disabled={!canStart}
              onClick={onStart}
              aria-label="Start practice"
            >
              <Play className="h-5 w-5" />
              Start Practice
            </Button>
            <p className="mt-2 text-center text-xs text-ink-faint" aria-live="polite">
              {canStart
                ? `${chips.length} chords · ${mode === "manual" ? "your pace" : `${seconds}s each`} · ${MODES.find((m) => m.id === mode)?.label}`
                : `Add at least ${MIN_CHORDS} chords to start.`}
            </p>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
