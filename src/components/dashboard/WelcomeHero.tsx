"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Grid3x3, Play, Sparkles } from "lucide-react";

const primaryCta =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-primary to-primary-deep px-5 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.97]";
const secondaryCta =
  "glass inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-ink transition-colors hover:bg-white/10";

/** Hero panel shown to brand-new users with no practice history yet. */
export function WelcomeHero() {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="glass-raised relative overflow-hidden rounded-card p-6 sm:p-10"
    >
      {/* Ambient glow decorations */}
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-secondary/15 blur-3xl" />

      <div className="relative max-w-2xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary-soft ring-1 ring-primary/25">
          <Sparkles className="h-3 w-3" />
          Welcome to GuitarFlow
        </span>
        <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          Every great guitarist <span className="text-gradient">started with one chord.</span>
        </h2>
        <p className="mt-3 max-w-xl text-sm text-ink-soft sm:text-base">
          Learn chords that ring clean, drill smooth changes, and build a daily habit that sticks.
          Ten focused minutes a day is all it takes to get moving.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/practice" className={primaryCta} aria-label="Start your first practice session">
            <Play className="h-4 w-4" />
            Start practicing
          </Link>
          <Link href="/chords" className={secondaryCta} aria-label="Explore the chord library">
            <Grid3x3 className="h-4 w-4" />
            Explore chords
          </Link>
        </div>
      </div>
    </motion.section>
  );
}
