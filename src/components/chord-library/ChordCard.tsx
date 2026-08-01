"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import type { ChordDefinition } from "@/lib/music/chords";
import { Card } from "@/components/ui";
import { ChordDiagram } from "@/components/fretboard/ChordDiagram";
import { BookmarkStar } from "./BookmarkStar";
import { DifficultyBadge } from "./DifficultyBadge";

/** Compact library-grid card linking to the chord's detail page. */
export function ChordCard({
  chord,
  leftHanded = false,
  index = 0,
}: {
  chord: ChordDefinition;
  leftHanded?: boolean;
  index?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut", delay: Math.min(index * 0.015, 0.25) }}
      className="relative"
    >
      <Card className="h-full p-4 ring-1 ring-transparent transition-shadow hover:ring-primary/30">
        <div className="pr-8">
          <div className="truncate font-display text-xl font-bold">{chord.symbol}</div>
          <div className="truncate text-xs text-ink-faint">{chord.qualityName}</div>
        </div>
        <ChordDiagram
          voicing={chord.voicings[0]}
          rootPc={chord.rootPc}
          showFingers={false}
          leftHanded={leftHanded}
          animate={false}
          className="mx-auto mt-1 w-full max-w-[120px]"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <DifficultyBadge difficulty={chord.difficulty} />
          <span className="truncate text-[11px] text-ink-faint">{chord.notes.join(" · ")}</span>
        </div>
      </Card>
      <Link
        href={`/chords/${chord.id}`}
        aria-label={`${chord.symbol} — ${chord.qualityName} chord details`}
        className="absolute inset-0 rounded-card"
      />
      <BookmarkStar id={chord.id} name={chord.symbol} className="absolute right-2.5 top-2.5 z-10" />
    </motion.div>
  );
}
