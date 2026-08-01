"use client";

import { motion } from "framer-motion";
import { Badge, Card } from "@/components/ui";
import { usePracticeStore, secondsByDay } from "@/store/practice";
import { cn, formatDuration } from "@/lib/utils";

/** Parse a local "YYYY-MM-DD" date key without timezone surprises. */
function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}

/**
 * Last-7-days practice minutes as a mini bar chart.
 * Goal-met days are green; the dashed line marks the daily goal so the
 * state is readable without relying on color alone.
 */
export function WeeklyChart() {
  const sessions = usePracticeStore((s) => s.sessions);
  const dailyGoalMin = usePracticeStore((s) => s.dailyGoalMin);

  const days = secondsByDay(sessions, 7);
  const weekTotal = days.reduce((sum, d) => sum + d.seconds, 0);
  const minutes = days.map((d) => d.seconds / 60);
  const maxVal = Math.max(dailyGoalMin * 1.25, ...minutes, 1);
  const goalPct = (dailyGoalMin / maxVal) * 100;

  const summary = days
    .map((d, i) => {
      const wd = parseDateKey(d.date).toLocaleDateString(undefined, { weekday: "long" });
      return `${wd}: ${Math.round(minutes[i] ?? 0)} minutes`;
    })
    .join(", ");

  return (
    <Card>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">Last 7 days</h2>
          <p className="mt-0.5 text-xs text-ink-faint">
            {weekTotal > 0 ? `${formatDuration(weekTotal)} of practice this week` : "No practice logged yet this week"}
          </p>
        </div>
        <Badge color="accent">Goal · {dailyGoalMin} min/day</Badge>
      </div>

      <div role="img" aria-label={`Practice minutes for the last 7 days. ${summary}`}>
        <div className="relative h-32 sm:h-36">
          {/* Daily goal line — secondary (non-color) encoding for goal-met days */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-accent/50"
            style={{ bottom: `${goalPct}%` }}
          >
            <span className="absolute -top-4 right-0 text-[9px] font-semibold uppercase tracking-wider text-accent/80">
              goal
            </span>
          </div>

          <div className="flex h-full items-end gap-1.5 sm:gap-2">
            {days.map((d, i) => {
              const min = minutes[i] ?? 0;
              const met = dailyGoalMin > 0 && min >= dailyGoalMin;
              const heightPct = Math.min(100, (min / maxVal) * 100);
              const weekday = parseDateKey(d.date).toLocaleDateString(undefined, { weekday: "short" });
              return (
                <div key={d.date} className="flex h-full flex-1 items-end justify-center">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(heightPct, 2)}%` }}
                    transition={{ duration: 0.5, delay: i * 0.04, ease: "easeOut" }}
                    title={`${weekday} — ${Math.round(min)} min${met ? " · goal met" : ""}`}
                    className={cn(
                      "w-full max-w-9 rounded-t",
                      met ? "bg-success/85" : min > 0 ? "bg-primary/65" : "bg-white/[0.07]"
                    )}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-2 flex gap-1.5 sm:gap-2" aria-hidden>
          {days.map((d, i) => {
            const isToday = i === days.length - 1;
            return (
              <div
                key={d.date}
                className={cn(
                  "flex-1 text-center text-[10px] font-medium",
                  isToday ? "font-semibold text-ink" : "text-ink-faint"
                )}
              >
                {isToday
                  ? "Today"
                  : parseDateKey(d.date).toLocaleDateString(undefined, { weekday: "short" })}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
