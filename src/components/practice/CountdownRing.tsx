"use client";

/**
 * SVG countdown ring for the progression trainer.
 * The parent remounts this (key per chord switch) so the ring snaps back to
 * full and plays its entrance "pulse" on every switch; within an interval the
 * 250ms ticks are smoothed by a CSS transition on the stroke offset.
 */

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const R = 52;
const CIRC = 2 * Math.PI * R;

export function CountdownRing({
  totalMs,
  remainingMs,
  paused,
  urgent,
}: {
  totalMs: number;
  remainingMs: number;
  paused: boolean;
  urgent: boolean;
}) {
  const frac = Math.max(0, Math.min(1, remainingMs / totalMs));
  const secs = Math.max(0, Math.ceil(remainingMs / 1000));

  return (
    <motion.div
      initial={{ scale: 1.1, opacity: 0.5 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 18 }}
      className={cn("relative h-36 w-36 shrink-0 transition-opacity", paused && "opacity-50")}
      role="timer"
      aria-label={`${secs} seconds until next chord`}
    >
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx={60} cy={60} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={7} />
        <circle
          cx={60}
          cy={60}
          r={R}
          fill="none"
          stroke={urgent ? "var(--color-accent)" : "var(--color-primary)"}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.26s linear, stroke 0.3s ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="flex flex-col items-center">
          <motion.span
            key={secs}
            initial={urgent ? { scale: 1.45, opacity: 0.4 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 24 }}
            className={cn(
              "font-display text-4xl font-bold tabular-nums leading-none",
              urgent ? "text-accent" : "text-ink"
            )}
          >
            {secs}
          </motion.span>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-ink-faint">
            {paused ? "Paused" : "sec"}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
