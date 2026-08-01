/** Shared types for the Chord Progression Trainer. */

import type { ChordDefinition } from "@/lib/music/chords";

export type TrainerMode = "auto" | "manual" | "random" | "reverse" | "shuffle";

export const MODE_LABELS: Record<TrainerMode, string> = {
  auto: "Auto",
  manual: "Manual",
  random: "Random",
  reverse: "Reverse",
  shuffle: "Shuffle",
};

export const MIN_CHORDS = 2;
export const MAX_CHORDS = 8;

/** A selected chord in the setup view. The id keeps duplicate symbols reorderable. */
export interface Chip {
  id: string;
  symbol: string;
}

export function makeChip(symbol: string): Chip {
  return { id: `${symbol}-${Math.random().toString(36).slice(2, 8)}`, symbol };
}

/** Frozen configuration handed to a practice run. */
export interface TrainerConfig {
  chords: ChordDefinition[];
  secondsPerChord: number;
  mode: TrainerMode;
}

/** What a finished (stopped) run reports back. */
export interface RunResult {
  durationSec: number;
  switches: number;
  startedAt: number; // epoch ms
}

export interface SessionSummary {
  durationSec: number;
  switches: number;
  symbols: string[];
  logged: boolean;
}
