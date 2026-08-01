"use client";

import Link from "next/link";
import { ChevronRight, Ear, Grid3x3, Mic2, Music, Play, Repeat, Timer } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui";
import { usePracticeStore } from "@/store/practice";
import type { PracticeActivity, PracticeSession } from "@/types";
import { cn } from "@/lib/utils";

type Tint = "primary" | "secondary" | "accent" | "success" | "danger";

const TINTS: Record<Tint, string> = {
  primary: "bg-primary/15 text-primary-soft",
  secondary: "bg-secondary/10 text-secondary",
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
};

interface ActivityCard {
  activity: PracticeActivity;
  href: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  tint: Tint;
}

const CARDS: ActivityCard[] = [
  {
    activity: "progression",
    href: "/practice",
    label: "Progression Trainer",
    desc: "Drill chord changes until they feel automatic.",
    icon: Repeat,
    tint: "primary",
  },
  {
    activity: "chord-library",
    href: "/chords",
    label: "Chord Library",
    desc: "Hundreds of voicings with diagrams and audio.",
    icon: Grid3x3,
    tint: "secondary",
  },
  {
    activity: "tuner",
    href: "/tuner",
    label: "Tuner",
    desc: "Tune up fast with mic-powered pitch detection.",
    icon: Mic2,
    tint: "success",
  },
  {
    activity: "metronome",
    href: "/metronome",
    label: "Metronome",
    desc: "Lock in your timing at any tempo and feel.",
    icon: Timer,
    tint: "accent",
  },
  {
    activity: "song",
    href: "/songs",
    label: "Songs",
    desc: "Play along with chord-over-lyric song sheets.",
    icon: Music,
    tint: "danger",
  },
  {
    activity: "ear-training",
    href: "/ear-training",
    label: "Ear Training",
    desc: "Learn to recognize intervals and chords by ear.",
    icon: Ear,
    tint: "primary",
  },
];

/** Activity launcher grid; surfaces the most recently practiced activity first. */
export function ContinueLearning() {
  const sessions = usePracticeStore((s) => s.sessions);

  const lastSession = sessions.reduce<PracticeSession | null>(
    (latest, s) => (!latest || s.startedAt > latest.startedAt ? s : latest),
    null
  );
  const lastActivity = lastSession?.activity ?? null;
  const continueCard = lastActivity ? CARDS.find((c) => c.activity === lastActivity) ?? null : null;
  const ordered = continueCard
    ? [continueCard, ...CARDS.filter((c) => c !== continueCard)]
    : CARDS;

  return (
    <section aria-labelledby="continue-learning-heading">
      <h2 id="continue-learning-heading" className="mb-3 font-display text-lg font-semibold">
        Continue learning
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {ordered.map((card) => {
          const isContinue = card === continueCard;
          return (
            <Link
              key={card.activity}
              href={card.href}
              aria-label={`${isContinue ? "Continue with " : "Open "}${card.label}`}
              className={cn(
                "group glass relative flex items-start gap-3.5 rounded-card p-4 transition-colors hover:bg-white/[0.07]",
                isContinue && "ring-1 ring-primary/30"
              )}
            >
              <span
                className={cn(
                  "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
                  TINTS[card.tint]
                )}
              >
                <card.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-ink">{card.label}</span>
                  {isContinue && (
                    <Badge color="accent">
                      <Play className="h-2.5 w-2.5" />
                      Continue
                    </Badge>
                  )}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-faint">
                  {card.desc}
                </span>
              </span>
              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink-soft" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
