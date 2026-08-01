/**
 * GuitarFlow practice coach engine.
 *
 * Deliberately rule-based over real local practice data: it works offline,
 * instantly, and never hallucinates about your playing.
 *
 * NOTE: This is honest groundwork for an "AI coach". An LLM call could enrich
 * it right here — serialize the CoachReport to JSON and ask a model to rewrite
 * the `headline` and suggestion `detail` strings in the user's tone, or to
 * draft a bespoke narrative plan. The deterministic numbers computed below
 * would remain the source of truth either way.
 */

import type { ChordMastery, PracticeActivity, PracticeSession } from "@/types";
import {
  currentStreak,
  secondsByActivity,
  secondsByDay,
  totalPracticeSeconds,
} from "@/store/practice";
import { dateKey } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CoachSuggestion {
  id: string;
  title: string;
  detail: string;
  href: string;
  /** Lucide icon name as a string — resolved to a component in the UI. */
  icon: string;
  /** 1 = do first ... 4 = nice to have. */
  priority: number;
}

export interface WeakChord {
  symbol: string;
  reps: number;
  daysSince: number;
}

export interface StrongChord {
  symbol: string;
  reps: number;
  minutes: number;
}

export interface CoachReport {
  generatedAt: number;
  dailyGoalMin: number;
  totalSessions: number;
  minutesLast7: number;
  headline: string;
  consistency: {
    streak: number;
    activeDaysLast14: number;
    /** Fraction of considered days where the daily goal was hit. */
    goalHitRate: number;
    goalHitDays: number;
    /** Days actually considered for the goal rate (since first session, max 14). */
    daysConsidered: number;
  };
  balance: {
    seconds: Partial<Record<PracticeActivity, number>>;
    /** Core activities with under two lifetime minutes. */
    neglected: PracticeActivity[];
  };
  weakChords: WeakChord[];
  strongChords: StrongChord[];
  suggestions: CoachSuggestion[];
}

export interface PlanItem {
  label: string;
  href: string;
}

export interface PlanDay {
  /** Local date key "YYYY-MM-DD". */
  date: string;
  weekday: string;
  focus: string;
  minutes: number;
  items: PlanItem[];
}

// ---------------------------------------------------------------------------
// Constants + small helpers
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The six core practice activities the balance analysis watches. */
export const CORE_ACTIVITIES: PracticeActivity[] = [
  "progression",
  "chord-library",
  "tuner",
  "metronome",
  "ear-training",
  "scale",
];

export const ACTIVITY_LABELS: Record<PracticeActivity, string> = {
  progression: "Progressions",
  "chord-library": "Chord library",
  tuner: "Tuner",
  metronome: "Metronome",
  song: "Songs",
  scale: "Scales",
  "ear-training": "Ear training",
  "youtube-sync": "YouTube sync",
  recording: "Recording",
};

/** Deep link into the progression trainer with a chord list (max 8). */
export function practiceChordsHref(symbols: string[]): string {
  return `/practice?chords=${encodeURIComponent(symbols.slice(0, 8).join(","))}`;
}

function daysSinceDateKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const then = new Date(y, m - 1, d).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - then) / DAY_MS));
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

export function analyzePractice(
  sessions: PracticeSession[],
  chordMastery: Record<string, ChordMastery>,
  dailyGoalMin: number
): CoachReport {
  const seconds = secondsByActivity(sessions);
  const counts: Partial<Record<PracticeActivity, number>> = {};
  for (const s of sessions) counts[s.activity] = (counts[s.activity] ?? 0) + 1;

  // Consistency ------------------------------------------------------------
  const streak = currentStreak(sessions);
  const last14 = secondsByDay(sessions, 14);
  const activeDaysLast14 = last14.filter((d) => d.seconds > 0).length;

  const firstStart = sessions.length
    ? sessions.reduce((min, s) => Math.min(min, s.startedAt), Infinity)
    : Date.now();
  const daysConsidered = Math.max(
    1,
    Math.min(14, Math.floor((Date.now() - firstStart) / DAY_MS) + 1)
  );
  const goalSec = Math.max(1, dailyGoalMin) * 60;
  const goalHitDays = last14.slice(14 - daysConsidered).filter((d) => d.seconds >= goalSec).length;
  const goalHitRate = goalHitDays / daysConsidered;

  // Balance ------------------------------------------------------------------
  const neglected = CORE_ACTIVITIES.filter((a) => (seconds[a] ?? 0) < 120);

  // Chords ---------------------------------------------------------------
  const mastery = Object.entries(chordMastery).map(([symbol, m]) => ({
    symbol,
    reps: m.reps,
    seconds: m.seconds,
    daysSince: daysSinceDateKey(m.lastPracticed),
  }));
  const weakChords: WeakChord[] = mastery
    .filter((m) => m.reps <= 2 || m.daysSince > 14)
    .sort((a, b) => a.reps - b.reps || b.daysSince - a.daysSince)
    .slice(0, 6)
    .map(({ symbol, reps, daysSince }) => ({ symbol, reps, daysSince }));
  const strongChords: StrongChord[] = [...mastery]
    .sort((a, b) => b.reps - a.reps || b.seconds - a.seconds)
    .slice(0, 5)
    .filter((m) => m.reps >= 2)
    .map((m) => ({ symbol: m.symbol, reps: m.reps, minutes: Math.round(m.seconds / 60) }));

  // Scores + shape of practice ------------------------------------------------
  const earSessions = sessions.filter(
    (s) => s.activity === "ear-training" && typeof s.score === "number"
  );
  const earAvg = earSessions.length
    ? earSessions.reduce((sum, s) => sum + (s.score ?? 0), 0) / earSessions.length
    : null;
  const totalSec = totalPracticeSeconds(sessions);
  const minutesLast7 = Math.round(totalPracticeSeconds(sessions, 7) / 60);
  const avgSessionMin = sessions.length ? totalSec / sessions.length / 60 : 0;
  const libSec = seconds["chord-library"] ?? 0;
  const progSec = seconds["progression"] ?? 0;

  // Suggestion rules -----------------------------------------------------------
  const sug: CoachSuggestion[] = [];

  // Rule 1 — tuning is step zero.
  if (!counts["tuner"]) {
    sug.push({
      id: "tune-first",
      priority: 1,
      icon: "Mic2",
      href: "/tuner",
      title: "Tune before anything else",
      detail:
        "You haven't used the tuner yet. Thirty seconds of tuning makes every practice minute sound better — and quietly trains your ear.",
    });
  }

  // Rule 2 — streak broken: shrink the ask.
  if (streak === 0) {
    sug.push({
      id: "tiny-restart",
      priority: 1,
      icon: "Flame",
      href: "/practice",
      title: "Restart with just 5 minutes",
      detail:
        "No streak right now — that's fine. One tiny chord-change drill today rebuilds the habit faster than a guilt marathon tomorrow.",
    });
  }

  // Rule 3 — fading chords.
  if (weakChords.length > 0) {
    const names = weakChords.slice(0, 3).map((w) => w.symbol).join(", ");
    sug.push({
      id: "weak-chords",
      priority: 2,
      icon: "RefreshCw",
      href: practiceChordsHref(weakChords.map((w) => w.symbol)),
      title: `Revive ${weakChords.length} fading chord${weakChords.length === 1 ? "" : "s"}`,
      detail: `${names}${weakChords.length > 3 ? " and friends" : ""} have low reps or haven't been touched in a while. A short switching drill brings them back fast.`,
    });
  }

  // Rule 4 — lots of chord browsing, little transition work.
  if (libSec > 600 && progSec < libSec * 0.25) {
    sug.push({
      id: "shapes-to-changes",
      priority: 2,
      icon: "Repeat",
      href: "/practice",
      title: "Turn shapes into changes",
      detail:
        "You've spent real time in the chord library but barely any drilling transitions. Songs live in the switches — run a progression session.",
    });
  }

  // Rule 5 — ear training scores say it's too hard.
  if (earAvg !== null && earSessions.length >= 3 && earAvg < 60) {
    sug.push({
      id: "ear-easier",
      priority: 2,
      icon: "Ear",
      href: "/ear-training",
      title: "Dial ear training down a notch",
      detail: `Your average score is ${Math.round(earAvg)}%. Drop to an easier mode for a while — stacked small wins train ears faster than repeated misses.`,
    });
  }

  // Rule 6 — goal is set too high to ever hit.
  if (daysConsidered >= 7 && goalHitRate < 0.3 && dailyGoalMin > 10) {
    sug.push({
      id: "right-size-goal",
      priority: 2,
      icon: "Target",
      href: "/settings",
      title: "Right-size your daily goal",
      detail: `You hit ${dailyGoalMin} minutes on ${goalHitDays} of the last ${daysConsidered} days. A goal you actually reach beats one you dodge — try 10 minutes.`,
    });
  }

  // Rule 7 — never touched the metronome.
  if (!counts["metronome"] && sessions.length >= 2) {
    sug.push({
      id: "meet-metronome",
      priority: 3,
      icon: "Timer",
      href: "/metronome",
      title: "Make friends with the metronome",
      detail:
        "Timing is the difference between playing chords and playing music. Even five clicks-per-minute sessions build an internal clock.",
    });
  }

  // Rule 8 — decent practice volume, zero scale work.
  if ((seconds["scale"] ?? 0) < 60 && totalSec > 1800) {
    sug.push({
      id: "add-scales",
      priority: 3,
      icon: "Waves",
      href: "/scales",
      title: "Sprinkle in some scales",
      detail:
        "You've logged solid chord time but no scales yet. Five minutes of minor pentatonic warms up your fingers and unlocks melodies.",
    });
  }

  // Rule 9 — never tried ear training.
  if (!counts["ear-training"] && sessions.length >= 3) {
    sug.push({
      id: "ear-start",
      priority: 3,
      icon: "Ear",
      href: "/ear-training",
      title: "Give your ears a workout",
      detail:
        "You haven't tried ear training yet. Recognizing intervals by sound is the superpower behind playing anything you hear.",
    });
  }

  // Rule 10 — all drills, no music.
  if (!counts["song"] && sessions.length >= 5) {
    sug.push({
      id: "play-songs",
      priority: 3,
      icon: "Music",
      href: "/songs",
      title: "Play actual music",
      detail:
        "Drills build skill, songs build love. Pick one beginner song and stumble through it — that's where practice starts paying off.",
    });
  }

  // Rule 11 — rare but very long sessions.
  if (sessions.length >= 3 && activeDaysLast14 <= 4 && avgSessionMin >= 25) {
    sug.push({
      id: "shorter-more-often",
      priority: 3,
      icon: "CalendarClock",
      href: "/analytics",
      title: "Shorter sessions, more days",
      detail: `You average ${Math.round(avgSessionMin)}-minute sessions but only played ${activeDaysLast14} of the last 14 days. Daily 10-minute reps beat weekly marathons for muscle memory.`,
    });
  }

  // Rule 12 — many chords touched, few actually learned.
  const shallow = mastery.filter((m) => m.reps <= 2).length;
  if (mastery.length >= 12 && shallow / mastery.length > 0.6) {
    sug.push({
      id: "depth-over-breadth",
      priority: 3,
      icon: "Layers",
      href: practiceChordsHref(weakChords.slice(0, 4).map((w) => w.symbol)),
      title: "Depth over breadth",
      detail: `You've touched ${mastery.length} chords but most have under 3 reps. Pick four and drill them until the switches feel boring.`,
    });
  }

  // Rule 13 — crushing the goal: raise the bar.
  if (daysConsidered >= 7 && goalHitRate >= 0.85) {
    sug.push({
      id: "raise-goal",
      priority: 4,
      icon: "TrendingUp",
      href: "/settings",
      title: "Raise the bar",
      detail: `You hit your ${dailyGoalMin}-minute goal ${goalHitDays} of the last ${daysConsidered} days. You're ready for a slightly bigger daily target.`,
    });
  }

  // Rule 14 — celebrate and protect a long streak.
  if (streak >= 7) {
    sug.push({
      id: "protect-streak",
      priority: 4,
      icon: "Flame",
      href: "/achievements",
      title: `Protect that ${streak}-day streak`,
      detail:
        "Long streaks are fragile on busy days. Keep an emergency 5-minute drill in your pocket so a hectic day never breaks the chain.",
    });
  }

  // Rule 15 — ears are strong: level up.
  if (earAvg !== null && earSessions.length >= 5 && earAvg >= 85) {
    sug.push({
      id: "ear-level-up",
      priority: 4,
      icon: "Ear",
      href: "/ear-training",
      title: "Your ears are ready for harder rounds",
      detail: `Averaging ${Math.round(earAvg)}% on ear training — impressive. Bump the difficulty before it stops being a challenge.`,
    });
  }

  // Fallback so the coach never shrugs.
  if (sug.length === 0) {
    sug.push({
      id: "keep-going",
      priority: 3,
      icon: "Sparkles",
      href: "/practice",
      title: "Keep doing what you're doing",
      detail:
        "Balanced activities, steady consistency, nothing fading. Today, just play for the joy of it — you've earned a free-play day.",
    });
  }

  sug.sort((a, b) => a.priority - b.priority);

  return {
    generatedAt: Date.now(),
    dailyGoalMin,
    totalSessions: sessions.length,
    minutesLast7,
    headline: buildHeadline(streak, activeDaysLast14, minutesLast7, sessions.length),
    consistency: { streak, activeDaysLast14, goalHitRate, goalHitDays, daysConsidered },
    balance: { seconds, neglected },
    weakChords,
    strongChords,
    suggestions: sug,
  };
}

function buildHeadline(
  streak: number,
  activeDaysLast14: number,
  minutesLast7: number,
  totalSessions: number
): string {
  if (streak >= 7)
    return `${streak} days in a row — this is how players get made. Today's only job: don't break the chain.`;
  if (streak >= 3)
    return `A ${streak}-day streak is real momentum. One more focused session keeps it rolling.`;
  if (activeDaysLast14 >= 8)
    return `You've practiced ${activeDaysLast14} of the last 14 days — consistency is quietly doing its work.`;
  if (minutesLast7 >= 60)
    return "Over an hour on the strings this week. Let's aim that energy at your weak spots.";
  if (streak === 0 && totalSessions > 0)
    return "Every guitarist drops a streak. What matters is the next five minutes — grab your guitar.";
  return "You've made a start — now let's make it a habit. Small daily sessions beat weekend marathons.";
}

// ---------------------------------------------------------------------------
// Weekly plan
// ---------------------------------------------------------------------------

type FocusKey = "changes" | "rhythm" | "ear" | "songs" | "scales" | "review" | "explore";

const FOCUS_LABELS: Record<FocusKey, string> = {
  changes: "Chord changes",
  rhythm: "Rhythm & timing",
  ear: "Ear training",
  songs: "Songs & repertoire",
  scales: "Scales & technique",
  review: "Review & reflect",
  explore: "Explore something new",
};

/**
 * Build a 7-day plan from a report. Focus areas rotate with the seed (so
 * "Regenerate" produces a genuinely different week), the daily goal sets the
 * minutes, and weak chords are woven into every chord-change day.
 */
export function buildWeeklyPlan(report: CoachReport, seed = 0): PlanDay[] {
  const minutes = Math.min(90, Math.max(5, Math.round(report.dailyGoalMin)));
  const weak = report.weakChords.map((w) => w.symbol);
  const strong = report.strongChords.map((c) => c.symbol);
  const changeChords = Array.from(
    new Set(weak.length >= 2 ? weak : [...weak, ...strong, "G", "D", "Em", "C"])
  ).slice(0, 4);
  const drillHref = practiceChordsHref(changeChords);

  const base: FocusKey[] = ["changes", "rhythm", "ear", "songs", "scales", "changes", "review"];
  if (seed % 2 === 1) base[5] = "explore";
  const rot = ((seed % 7) + 7) % 7;
  const sequence = base.map((_, i) => base[(i + rot) % base.length]);

  const itemsFor = (focus: FocusKey): PlanItem[] => {
    switch (focus) {
      case "changes":
        return [
          { label: `Switch drill: ${changeChords.join(" → ")}`, href: drillHref },
          { label: "One minute per pair, slow and clean", href: "/metronome" },
        ];
      case "rhythm":
        return [
          { label: "Metronome: down-strums right on the click", href: "/metronome" },
          { label: "Run your progression against the beat", href: drillHref },
        ];
      case "ear":
        return [
          { label: "A round of interval training", href: "/ear-training" },
          { label: "Hum a note, then find it on the fretboard", href: "/fretboard" },
        ];
      case "songs":
        return [
          { label: "Play a song you love, start to finish", href: "/songs" },
          { label: "Loop the section that trips you up", href: "/practice" },
        ];
      case "scales":
        return [
          { label: "Minor pentatonic — slow and even", href: "/scales" },
          { label: "Say each note name as you play it", href: "/fretboard" },
        ];
      case "review":
        return [
          { label: "Revisit this week's chords", href: drillHref },
          { label: "Check your analytics — celebrate the wins", href: "/analytics" },
        ];
      case "explore":
        return [
          { label: "Learn one brand-new chord shape", href: "/chords" },
          { label: "Free play — no goals, just sound", href: "/songs" },
        ];
    }
  };

  return sequence.map((focus, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return {
      date: dateKey(d),
      weekday: WEEKDAY_NAMES[d.getDay()],
      focus: FOCUS_LABELS[focus],
      minutes,
      items: itemsFor(focus),
    };
  });
}

/** Hardcoded, sensible first week for absolute beginners with no practice data. */
export function buildStarterPlan(): PlanDay[] {
  const days: Omit<PlanDay, "date" | "weekday">[] = [
    {
      focus: "First sounds",
      minutes: 10,
      items: [
        { label: "Tune every string", href: "/tuner" },
        { label: "Learn Em — two fingers, all six strings", href: "/chords" },
        { label: "Strum Em slowly, count 1-2-3-4", href: "/metronome" },
      ],
    },
    {
      focus: "Two chords",
      minutes: 10,
      items: [
        { label: "Tune up, then learn Am", href: "/chords" },
        { label: "Switch Em → Am, ten slow reps", href: practiceChordsHref(["Em", "Am"]) },
      ],
    },
    {
      focus: "Keep it steady",
      minutes: 12,
      items: [
        { label: "Metronome at 60 BPM — strum on the click", href: "/metronome" },
        { label: "Em → Am changes in time", href: practiceChordsHref(["Em", "Am"]) },
      ],
    },
    {
      focus: "New shape: D",
      minutes: 12,
      items: [
        { label: "Learn D — only the top four strings", href: "/chords" },
        { label: "Rotate Em → Am → D", href: practiceChordsHref(["Em", "Am", "D"]) },
      ],
    },
    {
      focus: "Ears on",
      minutes: 10,
      items: [
        { label: "Your first ear training round", href: "/ear-training" },
        { label: "Review all three chords", href: practiceChordsHref(["Em", "Am", "D"]) },
      ],
    },
    {
      focus: "Add G",
      minutes: 15,
      items: [
        { label: "Learn G — stretch those fingers", href: "/chords" },
        { label: "Run G → D → Em → Am", href: practiceChordsHref(["G", "D", "Em", "Am"]) },
      ],
    },
    {
      focus: "First song feel",
      minutes: 15,
      items: [
        { label: "Browse beginner songs using your four chords", href: "/songs" },
        { label: "Play the progression like it's music", href: practiceChordsHref(["G", "D", "Em", "Am"]) },
      ],
    },
  ];
  return days.map((d, i) => {
    const date = new Date();
    date.setDate(date.getDate() + i);
    return { ...d, date: dateKey(date), weekday: WEEKDAY_NAMES[date.getDay()] };
  });
}
