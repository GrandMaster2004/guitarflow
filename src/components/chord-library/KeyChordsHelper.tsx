"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Music2 } from "lucide-react";
import { diatonicChords, pcName, prefersFlat } from "@/lib/music/theory";
import { chordId } from "@/lib/music/chords";
import { Card } from "@/components/ui";
import { cn } from "@/lib/utils";
import { RootPills } from "./RootPills";

/**
 * "Chords of the key" helper — pick a major key and jump straight to any of
 * its seven diatonic chords.
 */
export function KeyChordsHelper({ className }: { className?: string }) {
  const [keyPc, setKeyPc] = useState<number | "all">(0);
  const pc = keyPc === "all" ? 0 : keyPc;
  const chords = useMemo(() => diatonicChords(pc), [pc]);

  return (
    <Card className={className}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary/10 text-secondary">
            <Music2 className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold">Chords of the key</h2>
            <p className="text-xs text-ink-faint">
              The seven diatonic chords of {pcName(pc, prefersFlat(pc))} major
            </p>
          </div>
        </div>
        <RootPills value={pc} onChange={setKeyPc} label="Key" />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {chords.map((d, i) => (
          <motion.span
            key={`${pc}-${d.degree}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut", delay: i * 0.03 }}
          >
            <Link
              href={`/chords/${chordId(d.rootPc, d.quality)}`}
              aria-label={`${d.symbol} — ${d.roman} chord of ${pcName(pc, prefersFlat(pc))} major`}
              className={cn(
                "group flex min-w-16 flex-col items-center rounded-xl px-3 py-2 transition-colors",
                "glass hover:bg-white/10"
              )}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint transition-colors group-hover:text-secondary">
                {d.roman}
              </span>
              <span className="font-display text-sm font-bold">{d.symbol}</span>
            </Link>
          </motion.span>
        ))}
      </div>
    </Card>
  );
}
