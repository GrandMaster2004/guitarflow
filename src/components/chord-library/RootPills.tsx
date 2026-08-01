"use client";

import { pcName } from "@/lib/music/theory";
import { cn } from "@/lib/utils";

const ALL_ROOTS = Array.from({ length: 12 }, (_, i) => i);

/** Pill row for picking a root pitch class (optionally with an "All" pill). */
export function RootPills({
  value,
  onChange,
  includeAll = false,
  label = "Root note",
  className,
}: {
  value: number | "all";
  onChange: (v: number | "all") => void;
  includeAll?: boolean;
  label?: string;
  className?: string;
}) {
  const pills: (number | "all")[] = includeAll ? ["all", ...ALL_ROOTS] : ALL_ROOTS;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)} role="group" aria-label={label}>
      {pills.map((p) => {
        const active = value === p;
        return (
          <button
            key={String(p)}
            type="button"
            aria-pressed={active}
            aria-label={p === "all" ? `${label}: all` : `${label}: ${pcName(p)}`}
            onClick={() => onChange(p)}
            className={cn(
              "h-8 min-w-8 rounded-full px-2.5 text-xs font-semibold transition-colors",
              active
                ? "bg-primary text-white shadow-md shadow-primary/30"
                : "glass text-ink-soft hover:bg-white/10 hover:text-ink"
            )}
          >
            {p === "all" ? "All" : pcName(p)}
          </button>
        );
      })}
    </div>
  );
}
