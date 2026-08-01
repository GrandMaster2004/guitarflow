"use client";

/**
 * Karaoke chord lane — a horizontally scrolling timeline of chord blocks.
 * Block width is proportional to duration; the track auto-scrolls so the
 * current chord always sits under a fixed playhead line. Tapping a block
 * seeks to it, or marks A/B points while loop-selection mode is active.
 */

import { cn, formatClock } from "@/lib/utils";
import type { ChordTimelineEvent } from "@/types";

const PX_PER_SEC = 54;
const PLAYHEAD_X = 88;

export interface LoopRange {
  aIdx: number;
  bIdx: number;
  startSec: number;
  endSec: number;
}

export function ChordLane({
  timeline,
  time,
  currentIndex,
  loop,
  selecting,
  pendingA,
  onBlockTap,
}: {
  timeline: ChordTimelineEvent[];
  time: number;
  currentIndex: number;
  loop: LoopRange | null;
  /** Loop-selection mode active (taps set A/B instead of seeking). */
  selecting: boolean;
  /** Index of the first tapped block while selecting, if any. */
  pendingA: number | null;
  onBlockTap: (index: number) => void;
}) {
  const last = timeline[timeline.length - 1];
  const totalSec = last ? last.timeSec + last.durationSec : 0;

  return (
    <div
      className="glass relative h-28 overflow-hidden rounded-card"
      role="group"
      aria-label="Chord timeline"
    >
      {/* Scrolling track */}
      <div
        className="absolute inset-y-0"
        style={{
          width: totalSec * PX_PER_SEC + PLAYHEAD_X * 2,
          transform: `translateX(${PLAYHEAD_X - time * PX_PER_SEC}px)`,
          transition: "transform 130ms linear",
          willChange: "transform",
        }}
      >
        {/* Loop range wash */}
        {loop && (
          <div
            aria-hidden
            className="absolute inset-y-2 rounded-lg border-x-2 border-accent/50 bg-accent/10"
            style={{
              left: loop.startSec * PX_PER_SEC,
              width: (loop.endSec - loop.startSec) * PX_PER_SEC,
            }}
          />
        )}

        {timeline.map((ev, i) => {
          const isCurrent = i === currentIndex;
          const isPast = i < currentIndex;
          const inLoop = loop !== null && i >= loop.aIdx && i <= loop.bIdx;
          const isPendingMark = selecting && pendingA === i;
          return (
            <button
              key={`${ev.timeSec}-${i}`}
              onClick={() => onBlockTap(i)}
              aria-label={
                selecting
                  ? `Set loop point at ${ev.symbol}, ${formatClock(ev.timeSec)}`
                  : `Seek to ${ev.symbol} at ${formatClock(ev.timeSec)}`
              }
              className={cn(
                "absolute top-1/2 flex h-16 -translate-y-1/2 items-center justify-center rounded-lg border font-display text-sm font-bold transition-[background-color,border-color,color,scale] duration-150",
                isCurrent
                  ? "z-10 scale-y-110 border-primary bg-primary/25 text-ink shadow-lg shadow-primary/25"
                  : isPast
                    ? "border-border bg-white/[0.02] text-ink-faint"
                    : "border-border bg-white/[0.05] text-ink-soft hover:border-border-strong hover:text-ink",
                inLoop && !isCurrent && "border-accent/40",
                isPendingMark && "border-accent bg-accent/20 text-accent",
                selecting && "cursor-crosshair"
              )}
              style={{
                left: ev.timeSec * PX_PER_SEC + 1.5,
                width: Math.max(30, ev.durationSec * PX_PER_SEC - 3),
              }}
            >
              <span className="truncate px-1">{ev.symbol}</span>
              {isPendingMark && (
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 rounded bg-accent px-1 text-[9px] font-bold text-black">
                  A
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Edge fades */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-bg/80 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-bg/80 to-transparent" />

      {/* Fixed playhead */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 z-20" style={{ left: PLAYHEAD_X }}>
        <div className="h-full w-px bg-secondary shadow-[0_0_12px_var(--color-secondary)]" />
        <div className="absolute -left-[5px] top-0 h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent border-t-secondary" />
      </div>

      {/* Clock readout */}
      <div className="pointer-events-none absolute bottom-1.5 left-2 z-20 rounded bg-bg/70 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink-faint">
        {formatClock(time)} / {formatClock(totalSec)}
      </div>

      {selecting && (
        <div className="pointer-events-none absolute right-2 top-1.5 z-20 rounded-full bg-accent/15 px-2.5 py-0.5 text-[10px] font-semibold text-accent ring-1 ring-accent/30">
          {pendingA === null ? "Tap a chord to set loop start" : "Now tap the loop end"}
        </div>
      )}
    </div>
  );
}
