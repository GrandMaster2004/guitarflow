import type { ChordMastery, PracticeSession } from "@/types";
import { currentStreak, totalPracticeSeconds } from "@/store/practice";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  emoji: string;
  tier: "bronze" | "silver" | "gold";
  target: number;
  /** Current progress toward target. */
  progress: (ctx: AchievementContext) => number;
}

export interface AchievementContext {
  sessions: PracticeSession[];
  chordMastery: Record<string, ChordMastery>;
}

const countActivity = (sessions: PracticeSession[], activity: PracticeSession["activity"]) =>
  sessions.filter((s) => s.activity === activity).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-session", title: "First Strum", description: "Complete your first practice session.", emoji: "🎸", tier: "bronze", target: 1, progress: ({ sessions }) => sessions.length },
  { id: "ten-sessions", title: "Warming Up", description: "Complete 10 practice sessions.", emoji: "🔥", tier: "bronze", target: 10, progress: ({ sessions }) => sessions.length },
  { id: "fifty-sessions", title: "Dedicated", description: "Complete 50 practice sessions.", emoji: "💪", tier: "silver", target: 50, progress: ({ sessions }) => sessions.length },
  { id: "streak-3", title: "Habit Forming", description: "Practice 3 days in a row.", emoji: "📅", tier: "bronze", target: 3, progress: ({ sessions }) => currentStreak(sessions) },
  { id: "streak-7", title: "One Week Wonder", description: "Practice 7 days in a row.", emoji: "⚡", tier: "silver", target: 7, progress: ({ sessions }) => currentStreak(sessions) },
  { id: "streak-30", title: "Unstoppable", description: "Practice 30 days in a row.", emoji: "🏆", tier: "gold", target: 30, progress: ({ sessions }) => currentStreak(sessions) },
  { id: "chords-10", title: "Chord Explorer", description: "Practice 10 different chords.", emoji: "🗺️", tier: "bronze", target: 10, progress: ({ chordMastery }) => Object.keys(chordMastery).length },
  { id: "chords-25", title: "Chord Collector", description: "Practice 25 different chords.", emoji: "💎", tier: "silver", target: 25, progress: ({ chordMastery }) => Object.keys(chordMastery).length },
  { id: "chords-100", title: "Chord Master", description: "Practice 100 different chords.", emoji: "👑", tier: "gold", target: 100, progress: ({ chordMastery }) => Object.keys(chordMastery).length },
  { id: "hour-1", title: "First Hour", description: "Accumulate 1 hour of practice.", emoji: "⏱️", tier: "bronze", target: 3600, progress: ({ sessions }) => totalPracticeSeconds(sessions) },
  { id: "hour-10", title: "Ten Hours In", description: "Accumulate 10 hours of practice.", emoji: "🕙", tier: "silver", target: 36000, progress: ({ sessions }) => totalPracticeSeconds(sessions) },
  { id: "hour-100", title: "Woodshedder", description: "Accumulate 100 hours of practice.", emoji: "🌟", tier: "gold", target: 360000, progress: ({ sessions }) => totalPracticeSeconds(sessions) },
  { id: "songs-3", title: "Songbird", description: "Practice 3 different songs.", emoji: "🎵", tier: "bronze", target: 3, progress: ({ sessions }) => new Set(sessions.filter((s) => s.activity === "song").map((s) => s.detail)).size },
  { id: "songs-10", title: "Setlist Ready", description: "Practice 10 different songs.", emoji: "🎤", tier: "silver", target: 10, progress: ({ sessions }) => new Set(sessions.filter((s) => s.activity === "song").map((s) => s.detail)).size },
  { id: "tuner-first", title: "In Tune", description: "Tune your guitar with the tuner.", emoji: "🎯", tier: "bronze", target: 1, progress: ({ sessions }) => countActivity(sessions, "tuner") },
  { id: "ear-90", title: "Golden Ears", description: "Score 90%+ in an ear training round.", emoji: "👂", tier: "gold", target: 1, progress: ({ sessions }) => sessions.filter((s) => s.activity === "ear-training" && (s.score ?? 0) >= 90).length },
  { id: "ear-10", title: "Listener", description: "Complete 10 ear training rounds.", emoji: "🎧", tier: "silver", target: 10, progress: ({ sessions }) => countActivity(sessions, "ear-training") },
  { id: "metronome-5", title: "Rock Steady", description: "Practice with the metronome 5 times.", emoji: "🥁", tier: "bronze", target: 5, progress: ({ sessions }) => countActivity(sessions, "metronome") },
  { id: "progressions-20", title: "Transition Pro", description: "Run 20 progression training sessions.", emoji: "🔄", tier: "silver", target: 20, progress: ({ sessions }) => countActivity(sessions, "progression") },
  { id: "ai-sync", title: "Play Along", description: "Sync a YouTube song with AI.", emoji: "🤖", tier: "bronze", target: 1, progress: ({ sessions }) => countActivity(sessions, "youtube-sync") },
];

export interface AchievementStatus extends Achievement {
  current: number;
  unlocked: boolean;
  pct: number;
}

export function achievementStatuses(ctx: AchievementContext): AchievementStatus[] {
  return ACHIEVEMENTS.map((a) => {
    const current = a.progress(ctx);
    return {
      ...a,
      current,
      unlocked: current >= a.target,
      pct: Math.min(1, current / a.target),
    };
  });
}
