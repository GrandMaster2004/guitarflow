"use client";

/**
 * AI Practice Coach — a rule-based coach over your real local practice data:
 * consistency, activity balance, chord mastery, prioritized suggestions and a
 * rotating weekly plan. Everything is computed on-device.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Ear,
  Flame,
  Guitar,
  Layers,
  Mic2,
  Music,
  RefreshCw,
  Repeat,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Waves,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHeader, Card, Button, Badge } from "@/components/ui";
import { useMounted } from "@/components/ai/useMounted";
import {
  ACTIVITY_LABELS,
  CORE_ACTIVITIES,
  analyzePractice,
  buildStarterPlan,
  buildWeeklyPlan,
  practiceChordsHref,
  type CoachReport,
  type PlanDay,
} from "@/lib/ai/coach";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { cn, dateKey, formatDuration } from "@/lib/utils";

/** Suggestion icons arrive as strings from the engine — resolve them here. */
const ICONS: Record<string, LucideIcon> = {
  Mic2,
  Repeat,
  Ear,
  Flame,
  RefreshCw,
  Timer,
  Target,
  TrendingUp,
  Waves,
  Music,
  CalendarClock,
  Layers,
  Sparkles,
};

const LINK_BUTTON_PRIMARY =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-primary to-primary-deep px-4 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.97]";
const LINK_BUTTON_SECONDARY =
  "glass inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-ink transition-all hover:bg-white/10 active:scale-[0.97]";

export default function CoachPage() {
  const mounted = useMounted();
  const sessions = usePracticeStore((s) => s.sessions);
  const chordMastery = usePracticeStore((s) => s.chordMastery);
  const dailyGoalMin = usePracticeStore((s) => s.dailyGoalMin);
  const userName = useSettingsStore((s) => s.userName);
  const [seed, setSeed] = useState(0);

  const report = useMemo(
    () => (mounted && sessions.length > 0 ? analyzePractice(sessions, chordMastery, dailyGoalMin) : null),
    [mounted, sessions, chordMastery, dailyGoalMin]
  );
  const plan = useMemo(
    () => (!mounted ? [] : report ? buildWeeklyPlan(report, seed) : buildStarterPlan()),
    [mounted, report, seed]
  );
  const todayKey = mounted ? dateKey() : "";

  return (
    <>
      <PageHeader
        title="Practice Coach"
        subtitle="A coach that studies your real practice data — all on this device — and tells you exactly what to play next."
      >
        {mounted && report && (
          <Button variant="secondary" onClick={() => setSeed((s) => s + 1)} aria-label="Regenerate weekly plan">
            <RefreshCw className="h-4 w-4" /> Regenerate plan
          </Button>
        )}
      </PageHeader>

      {!mounted ? (
        <SkeletonState />
      ) : report ? (
        <ReportView report={report} plan={plan} todayKey={todayKey} userName={userName} seed={seed} />
      ) : (
        <OnboardingView plan={plan} todayKey={todayKey} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Loading placeholder (pre-hydration)
// ---------------------------------------------------------------------------

function SkeletonState() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="glass h-24 animate-pulse rounded-card" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="glass h-48 animate-pulse rounded-card" />
        <div className="glass h-48 animate-pulse rounded-card" />
        <div className="glass h-48 animate-pulse rounded-card" />
      </div>
      <div className="glass h-40 animate-pulse rounded-card" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Onboarding (no sessions yet)
// ---------------------------------------------------------------------------

function OnboardingView({ plan, todayKey }: { plan: PlanDay[]; todayKey: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-8">
      <Card className="glass-raised flex flex-col items-center gap-4 px-6 py-12 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
          <Sparkles className="h-7 w-7" />
        </span>
        <h2 className="font-display text-2xl font-bold">Your coach is listening for your first notes</h2>
        <p className="max-w-md text-sm text-ink-soft">
          Practice a few times and your coach wakes up — it studies your streaks, chord mastery and
          session balance to build advice that&apos;s actually about you.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/practice" className={LINK_BUTTON_PRIMARY}>
            <Repeat className="h-4 w-4" /> Start practicing
          </Link>
          <Link href="/tuner" className={LINK_BUTTON_SECONDARY}>
            <Mic2 className="h-4 w-4" /> Tune up first
          </Link>
        </div>
      </Card>

      <section>
        <h2 className="mb-1 font-display text-xl font-bold">Starter plan for brand-new players</h2>
        <p className="mb-4 text-sm text-ink-faint">
          No data needed — this first week works for every absolute beginner.
        </p>
        <PlanGrid plan={plan} todayKey={todayKey} />
      </section>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Full report
// ---------------------------------------------------------------------------

function ReportView({
  report,
  plan,
  todayKey,
  userName,
  seed,
}: {
  report: CoachReport;
  plan: PlanDay[];
  todayKey: string;
  userName: string;
  seed: number;
}) {
  return (
    <div className="space-y-8">
      {/* Headline */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <Card className="glass-raised flex items-start gap-4 p-6">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary to-secondary text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-ink-faint">
              Coach&apos;s read{userName ? ` for ${userName}` : ""}
            </div>
            <p className="mt-1 font-display text-lg font-semibold sm:text-xl">{report.headline}</p>
          </div>
        </Card>
      </motion.div>

      {/* Consistency / balance / chords */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <ConsistencyCard report={report} />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <BalanceCard report={report} />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="md:col-span-2 xl:col-span-1"
        >
          <ChordsCard report={report} />
        </motion.div>
      </div>

      {/* Suggestions */}
      <section>
        <h2 className="mb-3 font-display text-xl font-bold">What to work on</h2>
        <div className="space-y-2.5">
          {report.suggestions.map((s, i) => {
            const Icon = ICONS[s.icon] ?? Sparkles;
            return (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.05 }}
              >
                <Link href={s.href} className="block" aria-label={`${s.title} — open`}>
                  <Card className="flex items-center gap-4 transition-colors hover:bg-white/[0.07]">
                    <span
                      className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
                        s.priority <= 1 ? "bg-accent/15 text-accent" : "bg-primary/15 text-primary-soft"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{s.title}</span>
                        {s.priority <= 1 && <Badge color="accent">Do first</Badge>}
                      </div>
                      <p className="mt-0.5 text-sm text-ink-faint">{s.detail}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Weekly plan */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">Your week ahead</h2>
          <span className="text-xs text-ink-faint">
            {report.dailyGoalMin} min/day · built from your last {report.consistency.daysConsidered} days
          </span>
        </div>
        <motion.div key={seed} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
          <PlanGrid plan={plan} todayKey={todayKey} />
        </motion.div>
      </section>

      <p className="text-xs text-ink-faint">
        Your coach is rule-based over practice data stored on this device — nothing leaves your browser.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function CardTitle({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-4 w-4 text-primary-soft" />
      <h3 className="text-sm font-bold uppercase tracking-wider text-ink-soft">{title}</h3>
    </div>
  );
}

function GoalRing({ rate, label }: { rate: number; label: string }) {
  const R = 30;
  const C = 2 * Math.PI * R;
  const clamped = Math.max(0, Math.min(1, rate));
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <svg
        viewBox="0 0 80 80"
        className="h-24 w-24"
        role="img"
        aria-label={`Daily goal hit on ${Math.round(clamped * 100)} percent of days`}
      >
        <circle cx={40} cy={40} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={8} />
        <motion.circle
          cx={40}
          cy={40}
          r={R}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - clamped) }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          transform="rotate(-90 40 40)"
        />
        <text x={40} y={45} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--color-ink)">
          {Math.round(clamped * 100)}%
        </text>
      </svg>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">{label}</span>
    </div>
  );
}

function ConsistencyCard({ report }: { report: CoachReport }) {
  const { streak, activeDaysLast14, goalHitDays, daysConsidered, goalHitRate } = report.consistency;
  return (
    <Card className="flex h-full flex-col gap-4">
      <CardTitle icon={CalendarDays} title="Consistency" />
      <div className="flex flex-1 items-center justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-baseline gap-2">
            <Flame className="h-4 w-4 self-center text-accent" />
            <span className="font-display text-3xl font-bold">{streak}</span>
            <span className="text-xs text-ink-faint">day streak</span>
          </div>
          <div className="text-sm text-ink-soft">
            <span className="font-semibold">{activeDaysLast14}</span>{" "}
            <span className="text-ink-faint">of last 14 days active</span>
          </div>
          <div className="text-xs text-ink-faint">
            Goal hit {goalHitDays} of {daysConsidered} day{daysConsidered === 1 ? "" : "s"}
          </div>
        </div>
        <GoalRing rate={goalHitRate} label="Goal days" />
      </div>
    </Card>
  );
}

function BalanceCard({ report }: { report: CoachReport }) {
  const max = Math.max(1, ...CORE_ACTIVITIES.map((a) => report.balance.seconds[a] ?? 0));
  return (
    <Card className="h-full">
      <CardTitle icon={Activity} title="Session balance" />
      <div className="mt-4 space-y-2.5">
        {CORE_ACTIVITIES.map((a) => {
          const sec = report.balance.seconds[a] ?? 0;
          const neglected = report.balance.neglected.includes(a);
          const pct = sec / max;
          return (
            <div key={a}>
              <div className="flex items-center justify-between text-xs">
                <span className={cn("font-medium", neglected ? "text-ink-faint" : "text-ink-soft")}>
                  {ACTIVITY_LABELS[a]}
                </span>
                <span className="text-ink-faint">{sec > 0 ? formatDuration(sec) : "not yet"}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/5">
                <motion.div
                  className={cn(
                    "h-full rounded-full",
                    neglected ? "bg-white/10" : "bg-gradient-to-r from-primary to-secondary"
                  )}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(pct * 100, sec > 0 ? 4 : 0)}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function ChordsCard({ report }: { report: CoachReport }) {
  return (
    <Card className="h-full">
      <CardTitle icon={Guitar} title="Chords needing love" />
      {report.weakChords.length === 0 ? (
        <p className="mt-4 text-sm text-ink-faint">
          Nothing is fading right now — your chord upkeep is on point.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {report.weakChords.map((w) => (
            <Link
              key={w.symbol}
              href={practiceChordsHref([w.symbol])}
              className="glass rounded-full px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:bg-primary/15 hover:text-primary-soft"
              aria-label={`Practice ${w.symbol}`}
            >
              {w.symbol}
              <span className="ml-1.5 text-[10px] font-medium text-ink-faint">
                {w.reps} rep{w.reps === 1 ? "" : "s"}
              </span>
            </Link>
          ))}
        </div>
      )}
      {report.weakChords.length > 1 && (
        <Link
          href={practiceChordsHref(report.weakChords.map((w) => w.symbol))}
          className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary-soft transition-colors hover:text-primary"
        >
          Drill them together <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
      {report.strongChords.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Strongest</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {report.strongChords.map((c) => (
              <Badge key={c.symbol} color="success">
                {c.symbol} · {c.reps}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Weekly plan grid
// ---------------------------------------------------------------------------

function PlanGrid({ plan, todayKey }: { plan: PlanDay[]; todayKey: string }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      {plan.map((day, i) => {
        const isToday = day.date === todayKey;
        return (
          <motion.div
            key={`${day.date}-${i}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04, duration: 0.3 }}
          >
            <Card className={cn("flex h-full flex-col gap-2 p-4", isToday && "ring-2 ring-primary/50")}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-faint">{day.weekday}</span>
                {isToday && <Badge color="primary">Today</Badge>}
              </div>
              <div className="font-display text-sm font-bold">{day.focus}</div>
              <Badge color="neutral" className="w-fit">
                {day.minutes} min
              </Badge>
              <ul className="mt-1 space-y-1.5">
                {day.items.map((item, j) => (
                  <li key={j}>
                    <Link
                      href={item.href}
                      className="group flex items-start gap-1.5 text-xs text-ink-soft transition-colors hover:text-ink"
                    >
                      <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-ink-faint group-hover:text-primary-soft" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
}
