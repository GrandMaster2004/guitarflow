"use client";

/**
 * The six open strings of standard tuning as selectable tiles.
 * - manual mode: the selected string is highlighted (primary)
 * - auto mode: the string closest to the detected pitch lights up (secondary)
 * - strings held in tune get a green "tuned" check badge
 */

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { midiToFreq, midiToName, STANDARD_TUNING_MIDI, STRING_LABELS } from "@/lib/music/theory";

export function StringRow({
  a4,
  mode,
  selected,
  active,
  tuned,
  onSelect,
}: {
  a4: number;
  mode: "auto" | "manual";
  /** Selected string index (0 = low E), used in manual mode. */
  selected: number;
  /** Closest detected string index in auto mode, or null. */
  active: number | null;
  tuned: boolean[];
  onSelect: (index: number) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {STANDARD_TUNING_MIDI.map((midi, i) => {
        const isSelected = mode === "manual" && selected === i;
        const isActive = mode === "auto" && active === i;
        const isTuned = tuned[i];
        return (
          <button
            key={midi}
            type="button"
            onClick={() => onSelect(i)}
            aria-label={`Tune the ${STRING_LABELS[i]} string, target ${midiToName(midi)}`}
            aria-pressed={isSelected}
            className={cn(
              "relative flex flex-col items-center rounded-xl border px-1.5 py-3 transition-all active:scale-[0.97]",
              isTuned
                ? "border-success/40 bg-success/10"
                : isSelected
                  ? "border-primary/50 bg-primary/15 shadow-lg shadow-primary/10"
                  : isActive
                    ? "border-secondary/40 bg-secondary/10"
                    : "border-border bg-white/[0.03] hover:border-border-strong hover:bg-white/[0.06]"
            )}
          >
            {isTuned && (
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-success text-bg shadow"
                aria-hidden
              >
                <Check className="h-3 w-3" strokeWidth={3.5} />
              </motion.span>
            )}
            <span
              className={cn(
                "font-display text-lg font-bold leading-none",
                isTuned ? "text-success" : isSelected ? "text-primary-soft" : isActive ? "text-secondary" : "text-ink"
              )}
            >
              {midiToName(midi)}
            </span>
            <span className="mt-1 text-[10px] font-medium text-ink-faint">
              {STRING_LABELS[i].split(" ")[0]}
            </span>
            <span className="text-[10px] tabular-nums text-ink-faint">
              {midiToFreq(midi, a4).toFixed(1)} Hz
            </span>
          </button>
        );
      })}
    </div>
  );
}
