"use client";

/**
 * Horizontal chord timeline: detected chord events laid out on a time axis.
 * Blocks are buttons — clicking one plays the chord (handled by the parent).
 */

import { motion } from "framer-motion";
import type { ChordTimelineEvent } from "@/types";
import { parseChordSymbol } from "@/lib/music/theory";
import { cn, formatClock } from "@/lib/utils";

const BLOCK_STYLES = [
  "bg-primary/20 ring-primary/40 text-primary-soft hover:bg-primary/30",
  "bg-secondary/15 ring-secondary/40 text-secondary hover:bg-secondary/25",
  "bg-accent/15 ring-accent/40 text-accent hover:bg-accent/25",
];

function tickStep(durationSec: number): number {
  const steps = [1, 2, 5, 10, 15, 30, 60];
  return steps.find((s) => durationSec / s <= 12) ?? 120;
}

export function ChordTimeline({
  timeline,
  durationSec,
  onPlay,
  activeSymbol,
}: {
  timeline: ChordTimelineEvent[];
  durationSec: number;
  onPlay: (symbol: string) => void;
  activeSymbol?: string | null;
}) {
  if (timeline.length === 0) return null;

  const width = Math.max(560, Math.min(4000, durationSec * 56));
  const pps = width / Math.max(durationSec, 0.01);
  const step = tickStep(durationSec);
  const ticks: number[] = [];
  for (let t = 0; t <= Math.floor(durationSec); t += step) ticks.push(t);

  return (
    <div className="overflow-x-auto pb-2">
      <div className="relative h-24" style={{ width }}>
        {/* Time axis */}
        <div className="absolute inset-x-0 top-6 border-t border-border" />
        {ticks.map((t) => (
          <div key={t} className="absolute top-0 flex flex-col items-center" style={{ left: t * pps }}>
            <span className="text-[10px] font-medium text-ink-faint">{formatClock(t)}</span>
            <span className="mt-0.5 h-2 w-px bg-white/20" />
          </div>
        ))}

        {/* Chord blocks */}
        {timeline.map((ev, i) => {
          const parsed = parseChordSymbol(ev.symbol);
          const style = BLOCK_STYLES[(parsed?.rootPc ?? 0) % BLOCK_STYLES.length];
          return (
            <motion.button
              key={`${ev.timeSec}-${i}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.02, 0.5), duration: 0.25 }}
              onClick={() => onPlay(ev.symbol)}
              title={`${ev.symbol} · ${formatClock(ev.timeSec)}–${formatClock(ev.timeSec + ev.durationSec)}`}
              aria-label={`Play ${ev.symbol} chord, from ${formatClock(ev.timeSec)} for ${Math.max(1, Math.round(ev.durationSec))} seconds`}
              className={cn(
                "absolute top-9 flex h-12 items-center justify-center rounded-lg px-1 text-xs font-bold ring-1 transition-all hover:brightness-125 active:scale-95",
                style,
                activeSymbol === ev.symbol && "ring-2"
              )}
              style={{ left: ev.timeSec * pps, width: Math.max(ev.durationSec * pps - 2, 30) }}
            >
              <span className="truncate">{ev.symbol}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
