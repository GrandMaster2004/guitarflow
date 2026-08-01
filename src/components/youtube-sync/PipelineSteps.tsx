"use client";

/**
 * Fake analysis pipeline animation shown while /api/analyze runs.
 * Steps march through pending -> active -> done over ~2.5s.
 */

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AudioWaveform, Check, FileAudio, Activity, ListMusic, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";
import { cn } from "@/lib/utils";

const STEPS = [
  { icon: FileAudio, label: "Extracting audio" },
  { icon: AudioWaveform, label: "Analyzing harmony" },
  { icon: Activity, label: "Detecting beats" },
  { icon: ListMusic, label: "Building timeline" },
] as const;

const STEP_MS = 620; // 4 steps ≈ 2.5s

export function PipelineSteps({ videoId }: { videoId: string }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStep((s) => (s >= STEPS.length ? s : s + 1));
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <Card className="mx-auto max-w-lg p-8">
        <div className="mb-6 text-center">
          <div className="font-display text-lg font-bold">
            Analyzing <span className="text-gradient">{videoId}</span>
          </div>
          <p className="mt-1 text-xs text-ink-faint">
            Demo pipeline — deterministic analysis generated from the video id
          </p>
        </div>

        <ol className="space-y-3">
          {STEPS.map((s, i) => {
            const state = i < step ? "done" : i === step ? "active" : "pending";
            return (
              <motion.li
                key={s.label}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08, duration: 0.3 }}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-4 py-2.5 transition-colors duration-300",
                  state === "done" && "border-success/25 bg-success/5",
                  state === "active" && "border-primary/40 bg-primary/10",
                  state === "pending" && "border-border bg-white/[0.02]"
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                    state === "done" && "bg-success/15 text-success",
                    state === "active" && "bg-primary/20 text-primary-soft",
                    state === "pending" && "bg-white/5 text-ink-faint"
                  )}
                >
                  {state === "done" ? (
                    <Check className="h-4 w-4" />
                  ) : state === "active" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <s.icon className="h-4 w-4" />
                  )}
                </span>
                <span
                  className={cn(
                    "text-sm font-semibold",
                    state === "done" ? "text-ink-soft" : state === "active" ? "text-ink" : "text-ink-faint"
                  )}
                >
                  {s.label}
                  {state === "active" && <span className="text-primary-soft">…</span>}
                </span>
              </motion.li>
            );
          })}
        </ol>

        {/* Progress bar */}
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/5">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-primary to-secondary"
            initial={{ width: "4%" }}
            animate={{ width: `${Math.min(100, ((step + 0.5) / STEPS.length) * 100)}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        </div>
      </Card>
    </motion.div>
  );
}
