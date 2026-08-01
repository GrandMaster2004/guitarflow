"use client";

/** GitHub-style practice heat grid: 7 weekday rows x 12 week columns. */

import { Fragment, useMemo } from "react";
import { motion } from "framer-motion";
import type { PracticeSession } from "@/types";
import { cn, dateKey, formatDuration } from "@/lib/utils";
import { MONTHS_SHORT, WEEKDAYS_SHORT } from "./charts";

const LEVELS = [
  "bg-white/5",
  "bg-primary/25",
  "bg-primary/45",
  "bg-primary/70",
  "bg-primary",
] as const;

function levelFor(minutes: number): number {
  if (minutes <= 0) return 0;
  if (minutes < 5) return 1;
  if (minutes < 15) return 2;
  if (minutes < 30) return 3;
  return 4;
}

const WEEKS = 12;
const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];

interface Cell {
  key: string;
  date: Date;
  inFuture: boolean;
}

export function StreakCalendar({ sessions }: { sessions: PracticeSession[] }) {
  const secondsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) map.set(s.date, (map.get(s.date) ?? 0) + s.durationSec);
    return map;
  }, [sessions]);

  const { weeks, todayKey, monthHints } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const mondayOffset = (today.getDay() + 6) % 7; // 0 = Monday
    const currentMonday = new Date(today);
    currentMonday.setDate(today.getDate() - mondayOffset);

    const cols: Cell[][] = [];
    for (let w = WEEKS - 1; w >= 0; w--) {
      const col: Cell[] = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(currentMonday);
        dt.setDate(currentMonday.getDate() - w * 7 + d);
        col.push({ key: dateKey(dt), date: dt, inFuture: dt.getTime() > today.getTime() });
      }
      cols.push(col);
    }

    const hints: string[] = cols.map((col, i) => {
      const month = col[0].date.getMonth();
      const prev = i > 0 ? cols[i - 1][0].date.getMonth() : -1;
      return i === 0 || month !== prev ? MONTHS_SHORT[month] : "";
    });

    return { weeks: cols, todayKey: dateKey(today), monthHints: hints };
  }, []);

  const activeDays = useMemo(() => {
    let count = 0;
    for (const col of weeks) {
      for (const c of col) {
        if (!c.inFuture && (secondsByDate.get(c.key) ?? 0) > 0) count++;
      }
    }
    return count;
  }, [weeks, secondsByDate]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      <div
        role="img"
        aria-label={`Practice heatmap for the last 12 weeks: ${activeDays} active days`}
        className="grid gap-1"
        style={{ gridTemplateColumns: `auto repeat(${WEEKS}, minmax(0, 1fr))` }}
      >
        {/* Month hint row */}
        <div aria-hidden />
        {monthHints.map((hint, w) => (
          <div key={`m-${w}`} className="truncate pb-0.5 text-[10px] text-ink-faint" aria-hidden>
            {hint}
          </div>
        ))}

        {/* Weekday rows */}
        {ROW_LABELS.map((label, d) => (
          <Fragment key={`row-${d}`}>
            <div
              className="flex items-center pr-1.5 text-[10px] leading-none text-ink-faint"
              aria-hidden
            >
              {label}
            </div>
            {weeks.map((col, w) => {
              const cell = col[d];
              if (cell.inFuture) {
                return <div key={cell.key} className="aspect-square w-full opacity-0" aria-hidden />;
              }
              const secs = secondsByDate.get(cell.key) ?? 0;
              const minutes = Math.floor(secs / 60);
              const isToday = cell.key === todayKey;
              const label2 = `${WEEKDAYS_SHORT[cell.date.getDay()]} ${MONTHS_SHORT[cell.date.getMonth()]} ${cell.date.getDate()}`;
              return (
                <div
                  key={cell.key}
                  title={`${label2} — ${secs > 0 ? formatDuration(secs) : "No practice"}`}
                  className={cn(
                    "aspect-square w-full rounded-[4px]",
                    LEVELS[levelFor(minutes)],
                    isToday &&
                      (secs > 0 ? "ring-2 ring-accent" : "ring-1 ring-white/30")
                  )}
                />
              );
            })}
          </Fragment>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center justify-end gap-1.5 text-[10px] text-ink-faint">
        <span className="mr-0.5">Less</span>
        {LEVELS.map((cls) => (
          <span key={cls} className={cn("h-2.5 w-2.5 rounded-[3px]", cls)} aria-hidden />
        ))}
        <span className="ml-0.5">More</span>
      </div>
    </motion.div>
  );
}
