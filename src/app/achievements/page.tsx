"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Award, CheckCircle2, Crown, Medal, Trophy } from "lucide-react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { achievementStatuses, type AchievementStatus } from "@/lib/achievements";
import { usePracticeStore } from "@/store/practice";
import type { ChordMastery, PracticeSession } from "@/types";
import { cn, formatDuration } from "@/lib/utils";

const EMPTY_SESSIONS: PracticeSession[] = [];
const EMPTY_MASTERY: Record<string, ChordMastery> = {};

type Tier = AchievementStatus["tier"];

const TIER_RANK: Record<Tier, number> = { gold: 0, silver: 1, bronze: 2 };

const TIER_STYLES: Record<
  Tier,
  { ring: string; glow: string; bar: string; chip: string; badge: "accent" | "secondary"; label: string }
> = {
  gold: {
    ring: "ring-accent/60",
    glow: "shadow-lg shadow-accent/20",
    bar: "bg-accent",
    chip: "bg-accent/15",
    badge: "accent",
    label: "Gold",
  },
  silver: {
    ring: "ring-secondary/50",
    glow: "shadow-lg shadow-secondary/15",
    bar: "bg-secondary",
    chip: "bg-secondary/15",
    badge: "secondary",
    label: "Silver",
  },
  bronze: {
    ring: "ring-accent/25",
    glow: "shadow-lg shadow-accent/10",
    bar: "bg-accent/60",
    chip: "bg-accent/10",
    badge: "accent",
    label: "Bronze",
  },
};

function progressLabel(a: AchievementStatus): string {
  if (a.id.startsWith("hour-")) {
    return `${formatDuration(Math.min(a.current, a.target))} / ${formatDuration(a.target)}`;
  }
  return `${Math.min(Math.floor(a.current), a.target)} / ${a.target}`;
}

function AchievementCard({ a, index }: { a: AchievementStatus; index: number }) {
  const t = TIER_STYLES[a.tier];
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.6), ease: "easeOut" }}
      aria-label={`${a.title}: ${a.unlocked ? "unlocked" : "locked"}, ${progressLabel(a)}`}
      className={cn(
        "relative overflow-hidden rounded-card p-5 glass",
        a.unlocked ? cn("ring-1", t.ring, t.glow) : "opacity-60 grayscale"
      )}
    >
      {/* Shine sweep on unlocked cards */}
      {a.unlocked && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(105deg, transparent 42%, rgba(255,255,255,0.08) 50%, transparent 58%)",
          }}
          initial={{ x: "-120%" }}
          animate={{ x: "120%" }}
          transition={{
            duration: 1.8,
            delay: 1 + index * 0.4,
            repeat: Infinity,
            repeatDelay: 7,
            ease: "easeInOut",
          }}
        />
      )}

      <div className="flex items-start gap-4">
        <span
          className={cn(
            "grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl ring-1 ring-white/10",
            a.unlocked ? t.chip : "bg-white/5"
          )}
          aria-hidden
        >
          {a.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-base font-bold leading-snug">
              {a.title}
              {a.unlocked && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />
              )}
            </h3>
            <Badge color={t.badge} className="shrink-0">
              {t.label}
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">{a.description}</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between text-[11px]">
          <span className={a.unlocked ? "font-semibold text-success" : "text-ink-faint"}>
            {a.unlocked ? "Unlocked" : "Progress"}
          </span>
          <span className="tabular-nums font-semibold text-ink-soft">{progressLabel(a)}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
          <motion.div
            className={cn("h-full rounded-full", t.bar)}
            style={{ originX: 0 }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: Math.max(a.pct, a.current > 0 ? 0.02 : 0) }}
            transition={{
              duration: 0.7,
              delay: 0.2 + Math.min(index * 0.03, 0.5),
              ease: [0.22, 1, 0.36, 1],
            }}
          />
        </div>
      </div>
    </motion.article>
  );
}

export default function AchievementsPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const rawSessions = usePracticeStore((s) => s.sessions);
  const rawMastery = usePracticeStore((s) => s.chordMastery);
  const sessions = mounted ? rawSessions : EMPTY_SESSIONS;
  const chordMastery = mounted ? rawMastery : EMPTY_MASTERY;

  const statuses = useMemo(
    () => achievementStatuses({ sessions, chordMastery }),
    [sessions, chordMastery]
  );

  const sorted = useMemo(
    () =>
      [...statuses].sort((a, b) => {
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        if (a.unlocked) {
          return TIER_RANK[a.tier] - TIER_RANK[b.tier] || a.title.localeCompare(b.title);
        }
        return b.pct - a.pct || TIER_RANK[a.tier] - TIER_RANK[b.tier];
      }),
    [statuses]
  );

  const unlocked = statuses.filter((s) => s.unlocked);
  const tierCount = (tier: Tier) => ({
    unlocked: unlocked.filter((s) => s.tier === tier).length,
    total: statuses.filter((s) => s.tier === tier).length,
  });
  const gold = tierCount("gold");
  const silver = tierCount("silver");
  const bronze = tierCount("bronze");
  const pctComplete =
    statuses.length > 0 ? Math.round((unlocked.length / statuses.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={<span className="text-gradient-warm">Achievements</span>}
        subtitle="Milestones on your guitar journey — earn them all."
      />

      {/* Header stats */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="mb-8 grid grid-cols-2 gap-4 xl:grid-cols-4"
      >
        <StatCard
          label="Unlocked"
          value={`${unlocked.length}/${statuses.length}`}
          hint={`${pctComplete}% complete`}
          icon={<Trophy className="h-5 w-5" />}
        />
        <StatCard
          label="Gold"
          value={`${gold.unlocked}/${gold.total}`}
          icon={<Crown className="h-5 w-5 text-accent" />}
        />
        <StatCard
          label="Silver"
          value={`${silver.unlocked}/${silver.total}`}
          icon={<Medal className="h-5 w-5 text-secondary" />}
        />
        <StatCard
          label="Bronze"
          value={`${bronze.unlocked}/${bronze.total}`}
          icon={<Award className="h-5 w-5 text-accent/60" />}
        />
      </motion.div>

      {/* Achievement grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((a, i) => (
          <AchievementCard key={a.id} a={a} index={i} />
        ))}
      </div>
    </div>
  );
}
