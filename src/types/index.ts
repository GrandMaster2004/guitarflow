/** Shared app-level types. Music types live in src/lib/music. */

export type PracticeActivity =
  | "progression"
  | "chord-library"
  | "tuner"
  | "metronome"
  | "song"
  | "scale"
  | "ear-training"
  | "youtube-sync"
  | "recording";

export interface PracticeSession {
  id: string;
  activity: PracticeActivity;
  /** Local date key "YYYY-MM-DD". */
  date: string;
  startedAt: number; // epoch ms
  durationSec: number;
  /** Chord symbols practiced, if applicable. */
  chords?: string[];
  /** Song slug, scale id, etc. */
  detail?: string;
  /** 0-100 for scored activities (ear training, rhythm). */
  score?: number;
}

export interface ChordMastery {
  /** Times practiced. */
  reps: number;
  /** Cumulative seconds spent on this chord. */
  seconds: number;
  lastPracticed: string; // date key
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string; // lucide icon name or emoji
  /** Returns progress 0-1 given store snapshot. */
  tier: "bronze" | "silver" | "gold";
}

export interface SongSection {
  name: string; // "Verse 1", "Chorus"
  /** Lines of the section; each line pairs lyric text with chord placements. */
  lines: SongLine[];
}

export interface SongLine {
  /** Lyric text; chords anchor by character index. */
  lyric: string;
  chords: { symbol: string; at: number }[];
}

export interface Song {
  slug: string;
  title: string;
  artist: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  genre: string;
  language: string;
  capo: number;
  tuning: string;
  tempo: number;
  timeSignature: string;
  key: string;
  /** Distinct chords used, in order of appearance. */
  chords: string[];
  strummingPattern?: string;
  sections: SongSection[];
  popularity: number; // 0-100
  year?: string;
}

export interface ChordTimelineEvent {
  timeSec: number;
  symbol: string;
  durationSec: number;
}

export interface SyncedSongAnalysis {
  videoId: string;
  title: string;
  key: string;
  tempo: number;
  timeline: ChordTimelineEvent[];
}
