"use client";

/** Horizontal bar breakdown of practice time by activity type. */

import { motion } from "framer-motion";
import {
  AudioLines,
  Ear,
  Grid3x3,
  Mic2,
  Music,
  Repeat,
  Timer,
  Waves,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import type { PracticeActivity } from "@/types";
import { formatDuration } from "@/lib/utils";

/** Fixed color-per-activity so filters never repaint survivors. */
export const ACTIVITY_META: Record<
  PracticeActivity,
  { label: string; icon: LucideIcon; color: string }
> = {
  progression: { label: "Progressions", icon: Repeat, color: "var(--color-primary)" },
  "chord-library": { label: "Chord Library", icon: Grid3x3, color: "var(--color-secondary)" },
  tuner: { label: "Tuner", icon: Mic2, color: "var(--color-accent)" },
  metronome: { label: "Metronome", icon: Timer, color: "var(--color-success)" },
  song: { label: "Songs", icon: Music, color: "var(--color-primary)" },
  scale: { label: "Scales", icon: Waves, color: "var(--color-secondary)" },
  "ear-training": { label: "Ear Training", icon: Ear, color: "var(--color-accent)" },
  "youtube-sync": { label: "YouTube Sync", icon: Youtube, color: "var(--color-success)" },
  recording: { label: "Recording", icon: AudioLines, color: "var(--color-primary)" },
};

export function ActivityBreakdown({
  seconds,
}: {
  seconds: Partial<Record<PracticeActivity, number>>;
}) {
  const rows = (Object.entries(seconds) as [PracticeActivity, number][])
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1]);
  const max = rows.length > 0 ? rows[0][1] : 0;

  if (rows.length === 0) {
    return (
      <div className="grid h-44 place-items-center text-sm text-ink-faint">No practice yet</div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`Practice time by activity: ${rows
        .map(([a, s]) => `${ACTIVITY_META[a].label} ${formatDuration(s)}`)
        .join(", ")}`}
      className="space-y-3.5"
    >
      {rows.map(([activity, secs], i) => {
        const meta = ACTIVITY_META[activity];
        const Icon = meta.icon;
        const pct = max > 0 ? secs / max : 0;
        return (
          <div
            key={activity}
            className="flex items-center gap-3"
            title={`${meta.label} — ${formatDuration(secs)}`}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 ring-1 ring-white/10">
              <Icon className="h-4 w-4" style={{ color: meta.color }} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate font-medium text-ink-soft">{meta.label}</span>
                <span className="shrink-0 tabular-nums text-ink-faint">
                  {formatDuration(secs)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/5">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: meta.color, originX: 0, width: `${pct * 100}%` }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: 0.55,
                    delay: 0.1 + i * 0.06,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
