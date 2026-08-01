"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { Hand, Minus, Music4, Play, Plus, Square, Timer, Volume2 } from "lucide-react";
import { Button, Card, Segmented, Slider, Toggle } from "@/components/ui";
import { cn, formatClock } from "@/lib/utils";
import type { ClickTheme } from "@/lib/audio/engine";
import {
  MAX_BPM,
  MIN_BPM,
  TIME_SIGNATURES,
  TIME_SIGNATURE_IDS,
  tempoName,
  useMetronome,
  type Subdivision,
  type TimeSignatureId,
} from "./useMetronome";

// ---------------------------------------------------------------------------

const SIGNATURE_OPTIONS: { value: TimeSignatureId; label: string }[] =
  TIME_SIGNATURE_IDS.map((s) => ({ value: s, label: s }));

const SUBDIVISION_OPTIONS: { value: Subdivision; label: string }[] = [
  { value: "none", label: "Off" },
  { value: "eighths", label: "8ths" },
  { value: "triplets", label: "Triplets" },
  { value: "sixteenths", label: "16ths" },
];

const THEME_OPTIONS: { value: ClickTheme; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "wood", label: "Wood" },
  { value: "digital", label: "Digital" },
];

const PRESETS: { bpm: number; label: string }[] = [
  { bpm: 60, label: "Slow practice" },
  { bpm: 80, label: "Groove" },
  { bpm: 120, label: "Rock" },
  { bpm: 160, label: "Punk" },
];

function SettingRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
        {label}
      </div>
      {children}
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-border-strong bg-white/5 px-1.5 py-0.5 text-[11px] font-semibold text-ink">
      {children}
    </kbd>
  );
}

// ---------------------------------------------------------------------------

export function Metronome() {
  const m = useMetronome();
  const { toggle } = m;

  // Space toggles start/stop anywhere on the page (except while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        ((t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range") ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      void toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const sig = TIME_SIGNATURES[m.signature];
  const activeIsAccent =
    m.beatIndex >= 0 && m.accentFirst && sig.accents.includes(m.beatIndex);
  const pulseSec = Math.min(0.5, (60 / m.bpm) * 0.85);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* ------------------------------------------------ main panel */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <Card className="flex flex-col items-center gap-7 p-6 sm:p-8">
          {/* Pulse circle with tempo readout */}
          <div className="relative mt-1 grid h-60 w-60 place-items-center sm:h-72 sm:w-72">
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-6 rounded-full blur-3xl transition-colors duration-300",
                m.running
                  ? activeIsAccent
                    ? "bg-accent/25"
                    : "bg-primary/25"
                  : "bg-primary/10"
              )}
            />
            {m.running && (
              <motion.span
                key={m.beatCount}
                initial={{ scale: 1, opacity: 0.6 }}
                animate={{ scale: 1.3, opacity: 0 }}
                transition={{ duration: pulseSec, ease: "easeOut" }}
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-0 rounded-full border-2",
                  activeIsAccent ? "border-accent" : "border-primary"
                )}
              />
            )}
            <motion.div
              key={`core-${m.beatCount}`}
              initial={m.running ? { scale: activeIsAccent ? 1.06 : 1.03 } : false}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              className="glass-raised relative grid h-full w-full place-items-center rounded-full"
            >
              <div className="text-center">
                <div
                  className="font-display text-6xl font-bold tabular-nums tracking-tight sm:text-7xl"
                  aria-label={`${m.bpm} beats per minute`}
                >
                  {m.bpm}
                </div>
                <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-faint">
                  BPM
                </div>
                <div className="mt-2 text-sm font-semibold text-secondary">
                  {tempoName(m.bpm)}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Beat dots */}
          <div className="flex items-center gap-2.5 sm:gap-3" aria-hidden="true">
            {Array.from({ length: sig.beats }, (_, i) => {
              const accentDot = m.accentFirst && sig.accents.includes(i);
              const active = m.running && m.beatIndex === i;
              return (
                <motion.span
                  key={`${m.signature}-${i}`}
                  animate={{
                    scale: active ? 1.5 : 1,
                    opacity: m.running ? (active ? 1 : 0.55) : 0.4,
                  }}
                  transition={{ type: "spring", stiffness: 520, damping: 24 }}
                  className={cn(
                    "h-3 w-3 rounded-full sm:h-3.5 sm:w-3.5",
                    accentDot
                      ? active
                        ? "bg-accent ring-4 ring-accent/30"
                        : "bg-accent/50"
                      : active
                        ? "bg-primary ring-4 ring-primary/30"
                        : "bg-white/20"
                  )}
                />
              );
            })}
          </div>

          {/* Tempo controls */}
          <div className="flex w-full max-w-xl items-center gap-2 sm:gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => m.nudgeBpm(-5)}
              aria-label="Slow down by 5 BPM"
              className="shrink-0 px-2.5"
            >
              -5
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => m.nudgeBpm(-1)}
              aria-label="Slow down by 1 BPM"
              className="w-8 shrink-0 px-0"
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Slider
              value={m.bpm}
              min={MIN_BPM}
              max={MAX_BPM}
              onChange={m.setBpm}
              label="Tempo in BPM"
              className="flex-1"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => m.nudgeBpm(1)}
              aria-label="Speed up by 1 BPM"
              className="w-8 shrink-0 px-0"
            >
              <Plus className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => m.nudgeBpm(5)}
              aria-label="Speed up by 5 BPM"
              className="shrink-0 px-2.5"
            >
              +5
            </Button>
          </div>

          {/* Transport */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              size="lg"
              variant={m.running ? "danger" : "primary"}
              onClick={() => void m.toggle()}
              aria-label={m.running ? "Stop metronome" : "Start metronome"}
              className="min-w-32"
            >
              {m.running ? (
                <>
                  <Square className="h-4.5 w-4.5" /> Stop
                </>
              ) : (
                <>
                  <Play className="h-4.5 w-4.5" /> Start
                </>
              )}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={m.tap}
              aria-label="Tap tempo — tap along to set the BPM"
            >
              <Hand className="h-4.5 w-4.5" /> Tap tempo
            </Button>
          </div>

          <div className="flex items-center gap-2 text-sm text-ink-soft">
            {m.running ? (
              <>
                <Timer className="h-4 w-4 text-primary-soft" />
                <span className="tabular-nums font-semibold text-ink">
                  {formatClock(m.elapsedSec)}
                </span>
                <span className="text-ink-faint">elapsed</span>
              </>
            ) : (
              <span className="text-ink-faint">
                Press <Kbd>Space</Kbd> to start
              </span>
            )}
          </div>

          {/* Practice presets */}
          <div className="w-full max-w-xl border-t border-border pt-5">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
              Practice presets
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.bpm}
                  onClick={() => m.setBpm(p.bpm)}
                  aria-label={`Set tempo to ${p.bpm} BPM — ${p.label}`}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition-colors",
                    m.bpm === p.bpm
                      ? "bg-primary/20 text-primary-soft ring-primary/40"
                      : "bg-white/5 text-ink-soft ring-white/10 hover:bg-white/10 hover:text-ink"
                  )}
                >
                  <span className="tabular-nums">{p.bpm}</span>
                  <span className="mx-1.5 text-ink-faint">·</span>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </motion.div>

      {/* ------------------------------------------------ side panel */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut", delay: 0.08 }}
        className="space-y-6"
      >
        <Card className="space-y-5">
          <div className="flex items-center gap-2">
            <Music4 className="h-4 w-4 text-primary-soft" />
            <h2 className="font-display text-base font-semibold">Rhythm</h2>
          </div>
          <SettingRow label="Time signature">
            <Segmented
              options={SIGNATURE_OPTIONS}
              value={m.signature}
              onChange={m.setSignature}
            />
          </SettingRow>
          <SettingRow label="Subdivision">
            <Segmented
              options={SUBDIVISION_OPTIONS}
              value={m.subdivision}
              onChange={m.setSubdivision}
            />
          </SettingRow>
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Accent first beat</div>
              <div className="mt-0.5 text-xs text-ink-faint">
                {m.signature === "6/8"
                  ? "6/8 accents beats 1 and 4"
                  : "Beat 1 gets a brighter click"}
              </div>
            </div>
            <Toggle
              checked={m.accentFirst}
              onChange={m.setAccentFirst}
              label="Accent first beat"
            />
          </div>
        </Card>

        <Card className="space-y-5">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-primary-soft" />
            <h2 className="font-display text-base font-semibold">Sound</h2>
          </div>
          <SettingRow label="Click theme">
            <Segmented options={THEME_OPTIONS} value={m.theme} onChange={m.setTheme} />
          </SettingRow>
          <p className="text-xs text-ink-faint">
            Volume follows your master volume in Settings.
          </p>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-primary-soft" />
            <h2 className="font-display text-base font-semibold">Session</h2>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink-soft">
              {m.running ? "Practicing…" : "Not running"}
            </span>
            <span className="font-display text-2xl font-bold tabular-nums">
              {formatClock(m.elapsedSec)}
            </span>
          </div>
          <p className="text-xs text-ink-faint">
            Runs of 10 seconds or more are logged to your practice history when you
            stop.
          </p>
        </Card>
      </motion.div>
    </div>
  );
}
