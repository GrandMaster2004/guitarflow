"use client";

/** Chord mastery chips (top 12 by reps) + weak spots needing attention. */

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Target } from "lucide-react";
import type { ChordMastery } from "@/types";
import { cn, formatDuration } from "@/lib/utils";
import { parseDateKey } from "./charts";

/** Intensity steps — static class names so Tailwind can see them. */
const INTENSITY = [
  "bg-primary/10 ring-primary/15",
  "bg-primary/15 ring-primary/20",
  "bg-primary/25 ring-primary/25",
  "bg-primary/35 ring-primary/35",
  "bg-primary/45 ring-primary/45",
] as const;

const SYMBOL_SIZE = ["text-base", "text-base", "text-lg", "text-lg", "text-xl"] as const;

function daysSince(key: string): number {
  const then = parseDateKey(key).getTime();
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((now.getTime() - then) / 86400_000));
}

export function MasterySection({
  chordMastery,
}: {
  chordMastery: Record<string, ChordMastery>;
}) {
  const entries = Object.entries(chordMastery);

  if (entries.length === 0) {
    return (
      <div className="grid h-44 place-items-center text-center text-sm text-ink-faint">
        <div>
          No chords practiced yet.
          <Link href="/chords" className="ml-1.5 font-semibold text-primary-soft hover:underline">
            Explore the chord library
          </Link>
        </div>
      </div>
    );
  }

  const top = [...entries].sort((a, b) => b[1].reps - a[1].reps).slice(0, 12);
  const maxReps = top.length > 0 ? top[0][1].reps : 1;

  const weak = entries
    .map(([symbol, m]) => ({ symbol, ...m, stale: daysSince(m.lastPracticed) }))
    .filter((m) => m.reps <= 2 || m.stale > 14)
    .sort((a, b) => a.reps - b.reps || b.stale - a.stale)
    .slice(0, 6);

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      {/* Top chords */}
      <div className="lg:col-span-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {top.map(([symbol, m], i) => {
            const idx = Math.min(
              INTENSITY.length - 1,
              Math.floor((m.reps / Math.max(maxReps, 1)) * (INTENSITY.length - 0.001))
            );
            return (
              <motion.div
                key={symbol}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, delay: 0.05 + i * 0.03, ease: "easeOut" }}
                title={`${symbol} — ${m.reps} reps, ${formatDuration(m.seconds)}`}
                className={cn(
                  "rounded-xl px-3 py-2.5 ring-1",
                  INTENSITY[idx]
                )}
              >
                <div className={cn("font-display font-bold leading-tight", SYMBOL_SIZE[idx])}>
                  {symbol}
                </div>
                <div className="mt-0.5 text-[11px] tabular-nums text-ink-soft">
                  {m.reps} {m.reps === 1 ? "rep" : "reps"} · {formatDuration(m.seconds)}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Weak spots */}
      <div className="lg:col-span-2">
        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">
          <Target className="h-3.5 w-3.5 text-danger" aria-hidden />
          Weak spots
        </h3>
        {weak.length === 0 ? (
          <div className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success ring-1 ring-success/20">
            Nothing rusty — every chord is fresh. Keep it up!
          </div>
        ) : (
          <ul className="space-y-2">
            {weak.map((w, i) => (
              <motion.li
                key={w.symbol}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: 0.1 + i * 0.04, ease: "easeOut" }}
                className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-white/10"
              >
                <div className="min-w-0">
                  <span className="font-display text-sm font-bold">{w.symbol}</span>
                  <span className="ml-2 text-[11px] text-ink-faint">
                    {w.reps <= 2
                      ? `only ${w.reps} ${w.reps === 1 ? "rep" : "reps"}`
                      : `${w.stale}d since practiced`}
                  </span>
                </div>
                <Link
                  href={`/practice?chords=${encodeURIComponent(w.symbol)}`}
                  aria-label={`Practice ${w.symbol}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary-soft ring-1 ring-primary/25 transition-colors hover:bg-primary/25"
                >
                  Practice
                  <ArrowRight className="h-3 w-3" aria-hidden />
                </Link>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
