"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  AudioWaveform,
  Check,
  ChevronRight,
  Flame,
  ListMusic,
  Music2,
  Play,
  RotateCcw,
  Target,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge, Button, Card, Segmented } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ensureAudio, playChordMidi, playSequenceMidi, setMasterVolume } from "@/lib/audio/engine";
import { usePracticeStore } from "@/store/practice";
import { useSettingsStore } from "@/store/settings";
import { ROUND_LENGTH, makeRound, type Difficulty, type EarQuestion, type GameMode } from "./logic";
import { avgScore, useEarStatsStore, type ModeStats } from "./store";

// ---------------------------------------------------------------------------
// Meta
// ---------------------------------------------------------------------------

const MODE_META: Record<
  GameMode,
  { name: string; icon: LucideIcon; tagline: string; prompt: string }
> = {
  intervals: {
    name: "Intervals",
    icon: AudioWaveform,
    tagline: "Hear two notes and name the distance between them.",
    prompt: "What interval do you hear?",
  },
  "chord-quality": {
    name: "Chord Quality",
    icon: Music2,
    tagline: "Is that chord major, minor, or something spicier?",
    prompt: "What kind of chord is this?",
  },
  progressions: {
    name: "Progressions",
    icon: ListMusic,
    tagline: "Follow four chords and name the roman-numeral pattern.",
    prompt: "Which progression did you hear?",
  },
};

const MODE_ORDER: GameMode[] = ["intervals", "chord-quality", "progressions"];

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const DIFFICULTY_HINT: Record<Difficulty, string> = {
  easy: "A small pool of very distinct sounds — perfect for starting out.",
  medium: "A bigger answer pool with subtler differences.",
  hard: "Everything unlocked — intervals may even play both notes at once.",
};

type Phase = "menu" | "play" | "results";

interface RoundResult {
  pickedId: string;
  correct: boolean;
}

// ---------------------------------------------------------------------------
// Main game
// ---------------------------------------------------------------------------

export function EarTrainingGame() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [phase, setPhase] = useState<Phase>("menu");
  const [mode, setMode] = useState<GameMode>("intervals");
  const [questions, setQuestions] = useState<EarQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasHeard, setHasHeard] = useState(false);

  const timersRef = useRef<number[]>([]);
  const startRef = useRef(0);

  const stats = useEarStatsStore((s) => s.stats);
  const record = useEarStatsStore((s) => s.record);
  const logSession = usePracticeStore((s) => s.logSession);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // ---- audio ---------------------------------------------------------------

  const playQuestion = useCallback(
    async (q: EarQuestion) => {
      await ensureAudio();
      setMasterVolume(useSettingsStore.getState().volume);
      setIsPlaying(true);
      setHasHeard(true);
      let totalSec = 0;
      if (q.playback.kind === "melodic") {
        totalSec = await playSequenceMidi(q.playback.midi, 0.55, 0.16);
      } else if (q.playback.kind === "harmonic") {
        await playChordMidi(q.playback.midi, { strumMs: 14, durationSec: 1.6 });
        totalSec = 1.7;
      } else {
        const stepSec = 0.95;
        q.playback.chords.forEach((chord, i) => {
          const t = window.setTimeout(
            () => void playChordMidi(chord, { strumMs: 24, durationSec: 1.05 }),
            i * stepSec * 1000
          );
          timersRef.current.push(t);
        });
        totalSec = q.playback.chords.length * stepSec + 0.6;
      }
      const t = window.setTimeout(() => setIsPlaying(false), totalSec * 1000);
      timersRef.current.push(t);
    },
    []
  );

  // ---- round lifecycle -----------------------------------------------------

  const startRound = (m: GameMode) => {
    clearTimers();
    void ensureAudio(); // unlock the audio context inside this click gesture
    const qs = makeRound(m, difficulty);
    setMode(m);
    setQuestions(qs);
    setIndex(0);
    setPicked(null);
    setResults([]);
    setStreak(0);
    setBestStreak(0);
    setHasHeard(false);
    setIsPlaying(false);
    startRef.current = Date.now();
    setPhase("play");
    const t = window.setTimeout(() => void playQuestion(qs[0]), 500);
    timersRef.current.push(t);
  };

  const finishRound = useCallback(
    (m: GameMode, finalResults: RoundResult[]) => {
      const durationSec = Math.round((Date.now() - startRef.current) / 1000);
      const correctCount = finalResults.filter((r) => r.correct).length;
      const pct = Math.round((correctCount / ROUND_LENGTH) * 100);
      record(m, pct);
      if (durationSec >= 10) {
        logSession({ activity: "ear-training", durationSec, score: pct, detail: m });
      }
      setIsPlaying(false);
      setPhase("results");
    },
    [record, logSession]
  );

  const handleAnswer = (optionId: string) => {
    const question = questions[index];
    if (!question || picked !== null || !hasHeard) return;
    const correct = optionId === question.answerId;
    const nextResults = [...results, { pickedId: optionId, correct }];
    const nextStreak = correct ? streak + 1 : 0;
    setPicked(optionId);
    setResults(nextResults);
    setStreak(nextStreak);
    setBestStreak((b) => Math.max(b, nextStreak));
    const t = window.setTimeout(() => {
      if (index + 1 >= questions.length) {
        finishRound(mode, nextResults);
      } else {
        setIndex(index + 1);
        setPicked(null);
        setHasHeard(false);
        const t2 = window.setTimeout(() => void playQuestion(questions[index + 1]), 400);
        timersRef.current.push(t2);
      }
    }, 1200);
    timersRef.current.push(t);
  };

  const exitToMenu = () => {
    clearTimers();
    setIsPlaying(false);
    setPhase("menu");
  };

  // ---- render --------------------------------------------------------------

  const meta = MODE_META[mode];
  const question = questions[index];
  const correctCount = results.filter((r) => r.correct).length;

  return (
    <AnimatePresence mode="wait">
      {phase === "menu" && (
        <motion.div
          key="menu"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="space-y-5"
        >
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-faint">
                Difficulty
              </div>
              <p className="mt-1 text-sm text-ink-soft">{DIFFICULTY_HINT[difficulty]}</p>
            </div>
            <Segmented options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            {MODE_ORDER.map((m, i) => (
              <ModeCard
                key={m}
                mode={m}
                stats={mounted ? stats[m] : null}
                onStart={() => startRound(m)}
                index={i}
              />
            ))}
          </div>
        </motion.div>
      )}

      {phase === "play" && question && (
        <motion.div
          key="play"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          {/* Round header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={exitToMenu} aria-label="Exit round">
                <ArrowLeft className="h-4 w-4" />
                Exit
              </Button>
              <Badge color="primary">{meta.name}</Badge>
              <Badge color="neutral" className="capitalize">
                {difficulty}
              </Badge>
            </div>
            <div className="flex items-center gap-3">
              <AnimatePresence>{streak >= 3 && <StreakFire streak={streak} />}</AnimatePresence>
              <div
                className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft"
                aria-label={`Score: ${correctCount} of ${ROUND_LENGTH}`}
              >
                <Target className="h-4 w-4 text-secondary" />
                {correctCount}
                <span className="text-ink-faint">/{ROUND_LENGTH}</span>
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div
            className="mb-6 flex gap-1.5"
            role="progressbar"
            aria-label="Round progress"
            aria-valuemin={0}
            aria-valuemax={ROUND_LENGTH}
            aria-valuenow={results.length}
          >
            {Array.from({ length: ROUND_LENGTH }, (_, i) => {
              const r = results[i];
              return (
                <div
                  key={i}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors duration-300",
                    r
                      ? r.correct
                        ? "bg-success"
                        : "bg-danger"
                      : i === index
                        ? "animate-pulse-glow bg-primary"
                        : "bg-white/10"
                  )}
                />
              );
            })}
          </div>

          <Card className="p-6 sm:p-8">
            {/* Play button */}
            <div className="flex flex-col items-center text-center">
              <div className="relative">
                <AnimatePresence>
                  {isPlaying && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 0.75, scale: 1.05 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.35 }}
                      className="animate-pulse-glow absolute -inset-3 rounded-full bg-gradient-to-br from-primary via-secondary to-primary blur-xl"
                      aria-hidden
                    />
                  )}
                </AnimatePresence>
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.93 }}
                  transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  onClick={() => void playQuestion(question)}
                  disabled={isPlaying || picked !== null}
                  aria-label={hasHeard ? "Replay the sound" : "Play the sound"}
                  className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-deep text-white shadow-xl shadow-primary/30 disabled:opacity-70"
                >
                  {isPlaying ? (
                    <Volume2 className="animate-pulse-glow h-9 w-9" />
                  ) : hasHeard ? (
                    <RotateCcw className="h-8 w-8" />
                  ) : (
                    <Play className="h-9 w-9 translate-x-0.5" />
                  )}
                </motion.button>
              </div>
              <div className="mt-4 text-xs font-semibold uppercase tracking-widest text-ink-faint">
                Question {index + 1} of {ROUND_LENGTH}
              </div>
              <h2 className="mt-1 font-display text-lg font-semibold">{meta.prompt}</h2>
              <p className={cn("mt-1 text-xs text-ink-faint", hasHeard && "invisible")}>
                Tap play to hear it
              </p>
            </div>

            {/* Answers */}
            <div
              className={cn(
                "mt-6 grid gap-2.5",
                mode === "progressions"
                  ? "grid-cols-1 sm:grid-cols-2"
                  : question.options.length <= 4
                    ? "grid-cols-2"
                    : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
              )}
            >
              {question.options.map((opt) => (
                <AnswerButton
                  key={opt.id}
                  label={opt.label}
                  state={
                    picked === null
                      ? "idle"
                      : opt.id === question.answerId
                        ? "correct"
                        : opt.id === picked
                          ? "wrong"
                          : "dimmed"
                  }
                  locked={picked !== null || !hasHeard}
                  onPick={() => handleAnswer(opt.id)}
                />
              ))}
            </div>

            {/* Feedback */}
            <div className="mt-6 min-h-24">
              <AnimatePresence mode="wait">
                {picked !== null && (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className={cn(
                      "mx-auto max-w-lg rounded-xl px-4 py-3 text-center ring-1",
                      picked === question.answerId
                        ? "bg-success/10 ring-success/30"
                        : "bg-danger/10 ring-danger/30"
                    )}
                    role="status"
                  >
                    <div
                      className={cn(
                        "flex items-center justify-center gap-1.5 text-sm font-bold",
                        picked === question.answerId ? "text-success" : "text-danger"
                      )}
                    >
                      {picked === question.answerId ? (
                        <>
                          <Check className="h-4 w-4" /> Correct!
                        </>
                      ) : (
                        <>
                          <X className="h-4 w-4" /> It was {question.answerLabel}
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">{question.explanation}</p>
                    <p className="mt-0.5 text-[11px] text-ink-faint">{question.detail}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </Card>
        </motion.div>
      )}

      {phase === "results" && (
        <motion.div
          key="results"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="space-y-5"
        >
          <ResultsSummary
            mode={mode}
            correctCount={correctCount}
            bestStreak={bestStreak}
            onPlayAgain={() => startRound(mode)}
            onChangeMode={exitToMenu}
          />
          <ReviewList questions={questions} results={results} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function ModeCard({
  mode,
  stats,
  onStart,
  index,
}: {
  mode: GameMode;
  stats: ModeStats | null;
  onStart: () => void;
  index: number;
}) {
  const meta = MODE_META[mode];
  const played = stats !== null && stats.plays > 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.07 * index, ease: "easeOut" }}
      className="h-full"
    >
      <button
        onClick={onStart}
        aria-label={`Start a ${meta.name} round`}
        className="glass group flex h-full w-full flex-col rounded-card p-5 text-left transition-all hover:bg-white/[0.07] hover:ring-1 hover:ring-primary/40"
      >
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/25">
          <meta.icon className="h-5 w-5 text-white" />
        </span>
        <h3 className="mt-4 font-display text-lg font-semibold">{meta.name}</h3>
        <p className="mt-1 flex-1 text-sm text-ink-soft">{meta.tagline}</p>

        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-center">
          <MiniStat label="Plays" value={stats ? String(stats.plays) : "—"} />
          <MiniStat label="Best" value={played ? `${stats.best}%` : "—"} />
          <MiniStat label="Avg" value={played ? `${avgScore(stats)}%` : "—"} />
        </dl>

        <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary-soft transition-transform group-hover:translate-x-0.5">
          Start round <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </button>
    </motion.div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-display text-sm font-bold text-ink">{value}</dd>
    </div>
  );
}

type AnswerState = "idle" | "correct" | "wrong" | "dimmed";

function AnswerButton({
  label,
  state,
  locked,
  onPick,
}: {
  label: string;
  state: AnswerState;
  locked: boolean;
  onPick: () => void;
}) {
  const interactive = state === "idle" && !locked;
  return (
    <motion.button
      whileHover={interactive ? { scale: 1.03 } : undefined}
      whileTap={interactive ? { scale: 0.94 } : undefined}
      animate={
        state === "wrong"
          ? { x: [0, -7, 7, -4, 0] }
          : { scale: state === "correct" ? 1.03 : 1, x: 0 }
      }
      transition={{
        scale: { type: "spring", stiffness: 480, damping: 22 },
        x: { duration: 0.35 },
      }}
      onClick={onPick}
      disabled={locked}
      aria-label={`Answer: ${label}`}
      className={cn(
        "min-h-12 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
        state === "idle" && "glass text-ink hover:bg-white/10",
        state === "idle" && locked && "opacity-50",
        state === "correct" && "bg-success/15 text-success ring-2 ring-success/60",
        state === "wrong" && "bg-danger/15 text-danger ring-2 ring-danger/60",
        state === "dimmed" && "glass text-ink-faint opacity-40"
      )}
    >
      {label}
    </motion.button>
  );
}

function StreakFire({ streak }: { streak: number }) {
  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
      className="flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 ring-1 ring-accent/30"
      aria-label={`${streak} correct in a row`}
    >
      <Flame className="animate-pulse-glow h-3.5 w-3.5 text-accent" />
      <span className="text-xs font-bold text-accent">{streak}</span>
    </motion.div>
  );
}

function ResultsSummary({
  mode,
  correctCount,
  bestStreak,
  onPlayAgain,
  onChangeMode,
}: {
  mode: GameMode;
  correctCount: number;
  bestStreak: number;
  onPlayAgain: () => void;
  onChangeMode: () => void;
}) {
  const pct = Math.round((correctCount / ROUND_LENGTH) * 100);
  const verdict =
    pct >= 90
      ? "Golden ears!"
      : pct >= 70
        ? "Great ear — keep it up!"
        : pct >= 50
          ? "Solid — the subtleties are coming."
          : "Keep listening — every round trains your ear.";
  return (
    <Card className="flex flex-col items-center p-8 text-center">
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
        className="grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 ring-1 ring-accent/30"
      >
        <Trophy className="h-7 w-7 text-accent" />
      </motion.span>
      <div className="text-gradient mt-4 font-display text-6xl font-bold">{pct}%</div>
      <p className="mt-2 text-sm text-ink-soft">{verdict}</p>
      <p className="mt-1 text-xs text-ink-faint">
        {MODE_META[mode].name} · {correctCount} of {ROUND_LENGTH} correct
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Badge color="success">
          <Check className="h-3 w-3" /> {correctCount} correct
        </Badge>
        <Badge color="accent">
          <Flame className="h-3 w-3" /> Best streak: {bestStreak}
        </Badge>
      </div>

      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button onClick={onPlayAgain} aria-label="Play another round">
          <RotateCcw className="h-4 w-4" />
          Play again
        </Button>
        <Button variant="secondary" onClick={onChangeMode} aria-label="Back to mode selection">
          <ArrowLeft className="h-4 w-4" />
          Change mode
        </Button>
      </div>
    </Card>
  );
}

function ReviewList({ questions, results }: { questions: EarQuestion[]; results: RoundResult[] }) {
  return (
    <Card>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-faint">
        Round review
      </h3>
      <ol className="space-y-1.5">
        {questions.map((q, i) => {
          const r = results[i];
          if (!r) return null;
          const pickedLabel = q.options.find((o) => o.id === r.pickedId)?.label ?? r.pickedId;
          return (
            <motion.li
              key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: 0.04 * i, ease: "easeOut" }}
              className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2"
            >
              <span className="w-5 shrink-0 text-right text-xs font-semibold text-ink-faint">
                {i + 1}
              </span>
              {r.correct ? (
                <Check className="h-4 w-4 shrink-0 text-success" aria-label="Correct" />
              ) : (
                <X className="h-4 w-4 shrink-0 text-danger" aria-label="Incorrect" />
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{q.answerLabel}</span>
              {!r.correct && (
                <span className="truncate text-xs text-ink-faint">you picked {pickedLabel}</span>
              )}
            </motion.li>
          );
        })}
      </ol>
    </Card>
  );
}
