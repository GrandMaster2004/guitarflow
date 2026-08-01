"use client";

/**
 * Chord Progression Trainer — orchestrates setup -> practice -> summary.
 * Reads ?chords=C,Am,F,G to prefill (must be rendered inside <Suspense>
 * because of useSearchParams).
 */

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, ListMusic, RotateCcw } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { getChordBySymbol, type ChordDefinition } from "@/lib/music/chords";
import { CHORD_QUALITIES, diatonicChords, mod12 } from "@/lib/music/theory";
import { ensureAudio, setMasterVolume } from "@/lib/audio/engine";
import { useSettingsStore } from "@/store/settings";
import { usePracticeStore } from "@/store/practice";
import { formatClock } from "@/lib/utils";
import { SetupView } from "./SetupView";
import { PracticeView } from "./PracticeView";
import {
  makeChip,
  MAX_CHORDS,
  MIN_CHORDS,
  type Chip,
  type RunResult,
  type SessionSummary,
  type TrainerConfig,
  type TrainerMode,
} from "./types";

type Phase = "setup" | "running" | "summary";

const DEFAULT_PROGRESSION = ["C", "G", "Am", "F"];

export function ProgressionTrainer() {
  const searchParams = useSearchParams();

  // Persisted stores hydrate after mount — render a skeleton until then.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [chips, setChips] = useState<Chip[]>(() => {
    const param = searchParams.get("chords");
    const wanted = param
      ? param.split(",").map((s) => s.trim()).filter(Boolean)
      : DEFAULT_PROGRESSION;
    const valid: string[] = [];
    for (const sym of wanted) {
      if (valid.length >= MAX_CHORDS) break;
      const def = getChordBySymbol(sym);
      if (def) valid.push(def.symbol);
    }
    // Deep links like /practice?chords=F carry a single chord ("practice this
    // chord"), but transitions need partners — build a progression around it.
    if (valid.length === 1) {
      const def = getChordBySymbol(valid[0]);
      if (def) {
        const minorish = CHORD_QUALITIES[def.quality].intervals.includes(3);
        // Use the chord's major key (relative major for minor chords) and add
        // its I, IV, V — the classic company for practicing changes.
        const keyPc = minorish ? mod12(def.rootPc + 3) : def.rootPc;
        const dia = diatonicChords(keyPc);
        for (const deg of [0, 3, 4]) {
          const sym = dia[deg]?.symbol;
          if (sym && !valid.includes(sym) && valid.length < 4 && getChordBySymbol(sym)) {
            valid.push(sym);
          }
        }
      }
    }
    return (valid.length > 0 ? valid : DEFAULT_PROGRESSION).map(makeChip);
  });
  const [seconds, setSeconds] = useState(4);
  const [mode, setMode] = useState<TrainerMode>("auto");

  const [phase, setPhase] = useState<Phase>("setup");
  const [runConfig, setRunConfig] = useState<TrainerConfig | null>(null);
  const [runId, setRunId] = useState(0);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const logSession = usePracticeStore((s) => s.logSession);

  const startPractice = useCallback(
    async (existing?: TrainerConfig) => {
      const config: TrainerConfig = existing ?? {
        chords: chips
          .map((c) => getChordBySymbol(c.symbol))
          .filter((d): d is ChordDefinition => d !== null),
        secondsPerChord: seconds,
        mode,
      };
      if (config.chords.length < MIN_CHORDS) return;
      // Audio may only start from a user gesture — this runs from a click.
      await ensureAudio();
      setMasterVolume(useSettingsStore.getState().volume);
      setRunConfig(config);
      setRunId((r) => r + 1);
      setPhase("running");
    },
    [chips, seconds, mode]
  );

  const handleStop = useCallback(
    (result: RunResult) => {
      const symbols = (runConfig?.chords ?? []).map((c) => c.symbol);
      const logged = result.durationSec >= 10;
      if (logged) {
        logSession({
          activity: "progression",
          chords: symbols,
          durationSec: result.durationSec,
          startedAt: result.startedAt,
        });
      }
      setSummary({
        durationSec: result.durationSec,
        switches: result.switches,
        symbols,
        logged,
      });
      setPhase("summary");
    },
    [runConfig, logSession]
  );

  if (!mounted) return <TrainerSkeleton />;

  return (
    <AnimatePresence mode="wait">
      {phase === "setup" && (
        <motion.div
          key="setup"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16, transition: { duration: 0.18 } }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          <SetupView
            chips={chips}
            onChipsChange={setChips}
            seconds={seconds}
            onSecondsChange={setSeconds}
            mode={mode}
            onModeChange={setMode}
            onStart={() => void startPractice()}
          />
        </motion.div>
      )}

      {phase === "running" && runConfig && (
        <motion.div
          key={`run-${runId}`}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          <PracticeView config={runConfig} onStop={handleStop} />
        </motion.div>
      )}

      {phase === "summary" && summary && (
        <motion.div
          key="summary"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16, transition: { duration: 0.18 } }}
          transition={{ duration: 0.32, ease: "easeOut" }}
        >
          <SummaryCard
            summary={summary}
            onAgain={() => void startPractice(runConfig ?? undefined)}
            onEdit={() => setPhase("setup")}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------

function SummaryCard({
  summary,
  onAgain,
  onEdit,
}: {
  summary: SessionSummary;
  onAgain: () => void;
  onEdit: () => void;
}) {
  const stats = [
    { label: "Duration", value: formatClock(summary.durationSec) },
    { label: "Chord changes", value: String(summary.switches) },
    { label: "Chords", value: String(summary.symbols.length) },
  ];
  return (
    <Card className="mx-auto max-w-xl p-8 text-center sm:p-10">
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.1 }}
        className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/30"
      >
        <CheckCircle2 className="h-7 w-7 text-white" />
      </motion.div>
      <h2 className="mt-5 font-display text-3xl font-bold">Session complete</h2>
      <p className="mt-1.5 text-sm text-ink-soft">
        {summary.switches > 0
          ? `You made ${summary.switches} chord ${summary.switches === 1 ? "change" : "changes"} in ${formatClock(summary.durationSec)}.`
          : "A quick warm-up — try a longer run next time."}
      </p>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-white/[0.03] px-2 py-3">
            <div className="text-gradient font-display text-2xl font-bold">{s.value}</div>
            <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
              {s.label}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-1.5">
        {summary.symbols.map((sym, i) => (
          <Badge key={`${sym}-${i}`} color="neutral">
            {sym}
          </Badge>
        ))}
      </div>

      <div className="mt-4">
        {summary.logged ? (
          <Badge color="success">Logged to your practice history</Badge>
        ) : (
          <span className="text-xs text-ink-faint">
            Sessions under 10 seconds aren&apos;t logged.
          </span>
        )}
      </div>

      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button onClick={onAgain} aria-label="Practice the same progression again">
          <RotateCcw className="h-4 w-4" />
          Practice again
        </Button>
        <Button variant="secondary" onClick={onEdit} aria-label="Change chords and settings">
          <ListMusic className="h-4 w-4" />
          Change chords
        </Button>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------

/** Skeleton shown while the store hydrates / search params suspend. */
export function TrainerSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" aria-hidden>
      <div className="space-y-6">
        <div className="glass h-64 animate-pulse rounded-card" />
        <div className="glass h-44 animate-pulse rounded-card" />
      </div>
      <div className="glass h-[28rem] animate-pulse rounded-card" />
    </div>
  );
}
