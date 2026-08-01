"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Trophy } from "lucide-react";
import { Card } from "@/components/ui";
import { achievementStatuses, type AchievementStatus } from "@/lib/achievements";
import { usePracticeStore } from "@/store/practice";
import { formatDuration } from "@/lib/utils";

/** "1240/3600" reads badly for time-based achievements — format those as durations. */
function progressText(a: AchievementStatus): string {
  if (a.id.startsWith("hour-")) {
    return `${formatDuration(Math.min(a.current, a.target))} / ${formatDuration(a.target)}`;
  }
  return `${Math.min(Math.floor(a.current), a.target)}/${a.target}`;
}

/** The three locked achievements closest to unlocking, with progress bars. */
export function AchievementsPreview() {
  const sessions = usePracticeStore((s) => s.sessions);
  const chordMastery = usePracticeStore((s) => s.chordMastery);

  const next = achievementStatuses({ sessions, chordMastery })
    .filter((a) => !a.unlocked)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <Trophy className="h-4.5 w-4.5 text-accent" />
          Up next
        </h2>
        <Link
          href="/achievements"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-soft transition-colors hover:text-primary"
          aria-label="View all achievements"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {next.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-faint">
          Every achievement unlocked — you legend.
        </p>
      ) : (
        <ul className="space-y-4">
          {next.map((a, i) => (
            <li key={a.id} className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/5 text-base">
                {a.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-ink">{a.title}</span>
                  <span className="shrink-0 text-xs tabular-nums text-ink-faint">
                    {progressText(a)}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(a.pct * 100)}
                  aria-label={`${a.title} progress`}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${a.pct * 100}%` }}
                    transition={{ duration: 0.6, delay: 0.08 * i, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                  />
                </div>
                <p className="mt-1 text-[11px] text-ink-faint">{a.description}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
