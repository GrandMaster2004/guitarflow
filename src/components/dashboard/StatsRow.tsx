"use client";

import { motion } from "framer-motion";
import { Clock, Flame, Grid3x3, Target } from "lucide-react";
import { Card, StatCard } from "@/components/ui";
import {
  usePracticeStore,
  currentStreak,
  secondsByDay,
  totalPracticeSeconds,
} from "@/store/practice";
import { cn, formatDuration } from "@/lib/utils";

/** Four headline stats: today's goal progress, streak, total time, chords practiced. */
export function StatsRow() {
  const sessions = usePracticeStore((s) => s.sessions);
  const chordMastery = usePracticeStore((s) => s.chordMastery);
  const dailyGoalMin = usePracticeStore((s) => s.dailyGoalMin);

  const todaySec = secondsByDay(sessions, 1)[0]?.seconds ?? 0;
  const goalSec = Math.max(1, dailyGoalMin * 60);
  const pct = Math.min(1, todaySec / goalSec);
  const goalMet = todaySec >= goalSec;
  const streak = currentStreak(sessions);
  const totalSec = totalPracticeSeconds(sessions);
  const chordCount = Object.keys(chordMastery).length;

  return (
    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {/* Today vs daily goal — custom card with a progress bar */}
      <Card className="flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Today</div>
            <div className="mt-1.5 font-display text-2xl font-bold sm:text-3xl">
              {formatDuration(todaySec)}
            </div>
          </div>
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
              goalMet ? "bg-success/15 text-success" : "bg-primary/15 text-primary-soft"
            )}
          >
            <Target className="h-5 w-5" />
          </span>
        </div>
        <div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct * 100)}
            aria-label="Progress toward today's practice goal"
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct * 100}%` }}
              transition={{ duration: 0.7, ease: "easeOut" }}
              className={cn(
                "h-full rounded-full",
                goalMet ? "bg-success" : "bg-gradient-to-r from-primary to-secondary"
              )}
            />
          </div>
          <div className="mt-1.5 text-xs text-ink-faint">
            {goalMet
              ? "Daily goal reached — nice work!"
              : `${Math.round(pct * 100)}% of your ${dailyGoalMin} min goal`}
          </div>
        </div>
      </Card>

      <StatCard
        label="Streak"
        value={streak}
        hint={streak === 1 ? "day in a row" : "days in a row"}
        icon={<Flame className="h-5 w-5" />}
      />
      <StatCard
        label="Total time"
        value={formatDuration(totalSec)}
        hint="all-time practice"
        icon={<Clock className="h-5 w-5" />}
      />
      <StatCard
        label="Chords"
        value={chordCount}
        hint={chordCount === 1 ? "chord practiced" : "chords practiced"}
        icon={<Grid3x3 className="h-5 w-5" />}
      />
    </div>
  );
}
