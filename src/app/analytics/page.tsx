"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Clock,
  Ear,
  Gauge,
  Grid3x3,
} from "lucide-react";
import { Card, PageHeader, Segmented, StatCard } from "@/components/ui";
import { usePracticeStore, secondsByDay } from "@/store/practice";
import type { PracticeActivity, PracticeSession } from "@/types";
import { dateKey, formatDuration } from "@/lib/utils";
import { ChartEmptyOverlay, DayBarChart, ScoreSpark } from "@/components/analytics/charts";
import { ActivityBreakdown } from "@/components/analytics/ActivityBreakdown";
import { MasterySection } from "@/components/analytics/MasterySection";
import { MonthlyCompare } from "@/components/analytics/MonthlyCompare";
import { StreakCalendar } from "@/components/analytics/StreakCalendar";

type Range = 7 | 30 | 90;

const RANGE_OPTIONS: { value: Range; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

function Section({
  delay = 0,
  className,
  children,
}: {
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: "easeOut" }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

function CardTitle({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="flex items-center gap-2 font-display text-base font-semibold">
        <span className="text-primary-soft" aria-hidden>
          {icon}
        </span>
        {title}
      </h2>
      {hint && <span className="text-xs text-ink-faint">{hint}</span>}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass h-24 animate-pulse rounded-card" />
        ))}
      </div>
      <div className="glass h-72 animate-pulse rounded-card" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass h-64 animate-pulse rounded-card" />
        <div className="glass h-64 animate-pulse rounded-card" />
      </div>
      <div className="glass h-56 animate-pulse rounded-card" />
    </div>
  );
}

export default function AnalyticsPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [range, setRange] = useState<Range>(7);

  const sessions = usePracticeStore((s) => s.sessions);
  const chordMastery = usePracticeStore((s) => s.chordMastery);
  const dailyGoalMin = usePracticeStore((s) => s.dailyGoalMin);

  // Sessions whose local date falls inside the selected range (inclusive of today).
  const rangeSessions = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - (range - 1));
    const startKey = dateKey(start);
    return sessions.filter((s) => s.date >= startKey);
  }, [sessions, range]);

  const byDay = useMemo(
    () =>
      secondsByDay(sessions, range).map((d) => ({
        date: d.date,
        minutes: Math.round(d.seconds / 60),
      })),
    [sessions, range]
  );

  const totalSec = useMemo(
    () => rangeSessions.reduce((sum, s) => sum + s.durationSec, 0),
    [rangeSessions]
  );
  const activeDays = useMemo(
    () => new Set(rangeSessions.map((s) => s.date)).size,
    [rangeSessions]
  );
  const avgSec = rangeSessions.length > 0 ? totalSec / rangeSessions.length : 0;

  const activitySeconds = useMemo(() => {
    const out: Partial<Record<PracticeActivity, number>> = {};
    for (const s of rangeSessions) out[s.activity] = (out[s.activity] ?? 0) + s.durationSec;
    return out;
  }, [rangeSessions]);

  const earScores = useMemo(
    () =>
      rangeSessions
        .filter(
          (s): s is PracticeSession & { score: number } =>
            s.activity === "ear-training" && typeof s.score === "number"
        )
        .sort((a, b) => a.startedAt - b.startedAt)
        .map((s) => s.score),
    [rangeSessions]
  );
  const last10Scores = earScores.slice(-10);
  const avgScore =
    earScores.length > 0
      ? Math.round(earScores.reduce((a, b) => a + b, 0) / earScores.length)
      : 0;
  const bestScore = earScores.length > 0 ? Math.round(Math.max(...earScores)) : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Analytics"
        subtitle="How your practice is adding up — time, consistency, and mastery."
      >
        <Segmented<Range> options={RANGE_OPTIONS} value={range} onChange={setRange} />
      </PageHeader>

      {!mounted ? (
        <LoadingSkeleton />
      ) : (
        <div className="space-y-6" key={range}>
          {/* Stat row */}
          <Section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Total time"
              value={totalSec > 0 ? formatDuration(totalSec) : "0m"}
              hint={`last ${range} days`}
              icon={<Clock className="h-5 w-5" />}
            />
            <StatCard
              label="Sessions"
              value={rangeSessions.length}
              hint={`last ${range} days`}
              icon={<Activity className="h-5 w-5" />}
            />
            <StatCard
              label="Active days"
              value={`${activeDays}/${range}`}
              hint="days with practice"
              icon={<CalendarCheck className="h-5 w-5" />}
            />
            <StatCard
              label="Avg session"
              value={avgSec > 0 ? formatDuration(avgSec) : "0m"}
              hint="per session"
              icon={<Gauge className="h-5 w-5" />}
            />
          </Section>

          {/* Practice time by day */}
          <Section delay={0.05}>
            <Card className="relative">
              <CardTitle
                icon={<BarChart3 className="h-4 w-4" />}
                title="Practice time by day"
                hint={`Goal: ${dailyGoalMin}m/day`}
              />
              <div className="relative">
                <ChartEmptyOverlay show={totalSec === 0} />
                <DayBarChart days={byDay} goalMin={dailyGoalMin} />
              </div>
            </Card>
          </Section>

          {/* Activity breakdown + chord mastery */}
          <Section delay={0.1} className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardTitle
                icon={<Activity className="h-4 w-4" />}
                title="Time by activity"
                hint={`last ${range} days`}
              />
              <ActivityBreakdown seconds={activitySeconds} />
            </Card>
            <Card className="lg:col-span-3">
              <CardTitle
                icon={<Grid3x3 className="h-4 w-4" />}
                title="Chord mastery"
                hint="all time · top 12 by reps"
              />
              <MasterySection chordMastery={chordMastery} />
            </Card>
          </Section>

          {/* Streak calendar */}
          <Section delay={0.15}>
            <Card>
              <CardTitle
                icon={<CalendarDays className="h-4 w-4" />}
                title="Consistency"
                hint="last 12 weeks"
              />
              <StreakCalendar sessions={sessions} />
            </Card>
          </Section>

          {/* Ear training + monthly comparison */}
          <Section delay={0.2} className="grid gap-6 lg:grid-cols-2">
            <Card className="relative">
              <CardTitle
                icon={<Ear className="h-4 w-4" />}
                title="Ear training progress"
                hint={`last ${range} days`}
              />
              {earScores.length === 0 ? (
                <div className="grid h-40 place-items-center text-sm text-ink-faint">
                  No ear training yet
                </div>
              ) : (
                <div>
                  <div className="mb-4 flex gap-8">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                        Average
                      </div>
                      <div className="mt-0.5 font-display text-2xl font-bold text-secondary">
                        {avgScore}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                        Best
                      </div>
                      <div className="mt-0.5 font-display text-2xl font-bold text-success">
                        {bestScore}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                        Rounds
                      </div>
                      <div className="mt-0.5 font-display text-2xl font-bold">
                        {earScores.length}
                      </div>
                    </div>
                  </div>
                  <ScoreSpark scores={last10Scores} />
                </div>
              )}
            </Card>
            <Card>
              <CardTitle
                icon={<CalendarCheck className="h-4 w-4" />}
                title="This month"
              />
              <MonthlyCompare sessions={sessions} />
            </Card>
          </Section>
        </div>
      )}
    </div>
  );
}
