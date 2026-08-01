"use client";

/** Twelve pitch-class pill buttons, spelled the way each root conventionally reads. */

import { pcName, prefersFlat } from "@/lib/music/theory";
import { cn } from "@/lib/utils";

export function RootPicker({
  value,
  onChange,
  ariaPrefix = "Select root",
  className,
}: {
  /** Selected pitch class 0-11, or null for none. */
  value: number | null;
  onChange: (pc: number) => void;
  /** Prefix for each button's aria-label, e.g. "Highlight note". */
  ariaPrefix?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {Array.from({ length: 12 }, (_, pc) => {
        const name = pcName(pc, prefersFlat(pc));
        const active = value === pc;
        return (
          <button
            key={pc}
            type="button"
            onClick={() => onChange(pc)}
            aria-label={`${ariaPrefix} ${name}`}
            aria-pressed={active}
            className={cn(
              "h-9 min-w-9 rounded-xl px-2.5 text-sm font-semibold transition-all active:scale-95",
              active
                ? "bg-gradient-to-br from-primary to-primary-deep text-white shadow-lg shadow-primary/25"
                : "glass text-ink-soft hover:bg-white/10 hover:text-ink"
            )}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
