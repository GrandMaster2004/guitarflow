"use client";

/** This calendar month vs the previous one, with up/down deltas. */

import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { PracticeSession } from "@/types";
import { cn, formatDuration } from "@/lib/utils";
import { MONTHS_LONG } from "./charts";

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function aggregate(sessions: PracticeSession[], key: string) {
  let seconds = 0;
  let count = 0;
  const days = new Set<string>();
  for (const s of sessions) {
    if (s.date.startsWith(key)) {
      seconds += s.durationSec;
      count += 1;
      days.add(s.date);
    }
  }
  return { seconds, count, days: days.size };
}

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (prev <= 0 && cur <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-faint">
        <Minus className="h-3.5 w-3.5" aria-hidden />
        —
      </span>
    );
  }
  if (prev <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
        New
      </span>
    );
  }
  const pct = Math.round(((cur - prev) / prev) * 100);
  const up = pct > 0;
  const flat = pct === 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-semibold tabular-nums",
        flat ? "text-ink-faint" : up ? "text-success" : "text-danger"
      )}
      aria-label={`${up ? "Up" : flat ? "Flat" : "Down"} ${Math.abs(pct)} percent versus last month`}
    >
      {flat ? (
        <Minus className="h-3.5 w-3.5" aria-hidden />
      ) : up ? (
        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <TrendingDown className="h-3.5 w-3.5" aria-hidden />
      )}
      {up ? "+" : ""}
      {pct}%
    </span>
  );
}

export function MonthlyCompare({ sessions }: { sessions: PracticeSession[] }) {
  const now = new Date();
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const cur = aggregate(sessions, monthKey(now));
  const prev = aggregate(sessions, monthKey(prevDate));

  const metrics = [
    {
      label: "Practice time",
      value: cur.seconds > 0 ? formatDuration(cur.seconds) : "0m",
      hint: prev.seconds > 0 ? `vs ${formatDuration(prev.seconds)}` : "vs 0m",
      curN: cur.seconds,
      prevN: prev.seconds,
    },
    {
      label: "Sessions",
      value: String(cur.count),
      hint: `vs ${prev.count}`,
      curN: cur.count,
      prevN: prev.count,
    },
    {
      label: "Active days",
      value: String(cur.days),
      hint: `vs ${prev.days}`,
      curN: cur.days,
      prevN: prev.days,
    },
  ];

  return (
    <div>
      <p className="mb-4 text-xs text-ink-faint">
        <span className="font-semibold text-ink-soft">{MONTHS_LONG[now.getMonth()]}</span> compared
        to {MONTHS_LONG[prevDate.getMonth()]}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {metrics.map((m) => (
          <div key={m.label} className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
              {m.label}
            </div>
            <div className="mt-1 truncate font-display text-xl font-bold sm:text-2xl">
              {m.value}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Delta cur={m.curN} prev={m.prevN} />
              <span className="text-[11px] text-ink-faint">{m.hint}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
