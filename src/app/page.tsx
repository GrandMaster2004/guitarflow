"use client";

import { motion } from "framer-motion";
import { PageHeader } from "@/components/ui";
import { usePracticeStore, currentStreak, secondsByDay } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { useMounted } from "@/components/dashboard/useMounted";
import { useAuth } from "@/components/auth/AuthProvider";
import { WelcomeHero } from "@/components/dashboard/WelcomeHero";
import { StatsRow } from "@/components/dashboard/StatsRow";
import { ContinueLearning } from "@/components/dashboard/ContinueLearning";
import { WeeklyChart } from "@/components/dashboard/WeeklyChart";
import { RecentSongs } from "@/components/dashboard/RecentSongs";
import { AchievementsPreview } from "@/components/dashboard/AchievementsPreview";

function greetingForHour(hour: number): string {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function motivationLine(streak: number, todayMin: number, goalMin: number, hour: number): string {
  if (goalMin > 0 && todayMin >= goalMin) {
    return "Daily goal complete — everything from here is bonus tone.";
  }
  if (todayMin > 0) {
    return `${Math.round(todayMin)} minutes in already — a little more and today's goal is yours.`;
  }
  if (streak >= 2) {
    return `You're on a ${streak}-day streak. A few minutes today keeps the flame alive.`;
  }
  if (hour < 12) return "Start the day with a few clean chord changes.";
  if (hour < 18) return "A quick session now beats a long one you skip.";
  return "Wind down with your guitar — ten focused minutes counts.";
}

function DashboardSkeleton() {
  return (
    <div aria-hidden className="animate-pulse space-y-6">
      <div className="space-y-3 pt-1">
        <div className="h-9 w-72 max-w-full rounded-xl bg-white/5" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-white/5" />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-card bg-white/5" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <div className="h-64 rounded-card bg-white/5" />
          <div className="h-56 rounded-card bg-white/5" />
        </div>
        <div className="space-y-4">
          <div className="h-64 rounded-card bg-white/5" />
          <div className="h-56 rounded-card bg-white/5" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const mounted = useMounted();
  const sessions = usePracticeStore((s) => s.sessions);
  const dailyGoalMin = usePracticeStore((s) => s.dailyGoalMin);
  const userName = useSettingsStore((s) => s.userName);
  const { user } = useAuth();

  // Time-of-day and persisted-store values differ between server and client:
  // render a skeleton until mounted so hydration always matches.
  if (!mounted) return <DashboardSkeleton />;

  const hour = new Date().getHours();
  const streak = currentStreak(sessions);
  const todayMin = (secondsByDay(sessions, 1)[0]?.seconds ?? 0) / 60;
  // Local display name wins, then the account name, then a friendly fallback.
  const name = userName.trim() || user?.name.trim().split(/\s+/)[0] || "guitarist";
  const isNewUser = sessions.length === 0;

  const section = (delay: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, delay, ease: "easeOut" as const },
  });

  return (
    <div>
      <PageHeader
        title={
          <>
            {greetingForHour(hour)}, <span className="text-gradient">{name}</span>
          </>
        }
        subtitle={motivationLine(streak, todayMin, dailyGoalMin, hour)}
      />

      <div className="space-y-6">
        {isNewUser && <WelcomeHero />}

        <motion.div {...section(0.05)}>
          <StatsRow />
        </motion.div>

        <div className="grid items-start gap-4 sm:gap-6 xl:grid-cols-3">
          <div className="space-y-4 sm:space-y-6 xl:col-span-2">
            <motion.div {...section(0.1)}>
              <ContinueLearning />
            </motion.div>
            <motion.div {...section(0.15)}>
              <WeeklyChart />
            </motion.div>
          </div>
          <div className="space-y-4 sm:space-y-6">
            <motion.div {...section(0.2)}>
              <AchievementsPreview />
            </motion.div>
            <motion.div {...section(0.25)}>
              <RecentSongs />
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
