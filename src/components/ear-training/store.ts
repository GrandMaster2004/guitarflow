"use client";

/**
 * Lifetime ear-training stats, persisted to localStorage.
 * Local to the ear-training feature — do not move into shared stores.
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { userScopedStorage } from "@/lib/user-storage";
import type { GameMode } from "./logic";

export interface ModeStats {
  /** Completed rounds. */
  plays: number;
  /** Best round score 0-100. */
  best: number;
  /** Sum of all round scores (for averaging). */
  totalScore: number;
}

interface EarStatsState {
  stats: Record<GameMode, ModeStats>;
  record: (mode: GameMode, score: number) => void;
}

const EMPTY: ModeStats = { plays: 0, best: 0, totalScore: 0 };

export const useEarStatsStore = create<EarStatsState>()(
  persist(
    (set) => ({
      stats: {
        intervals: { ...EMPTY },
        "chord-quality": { ...EMPTY },
        progressions: { ...EMPTY },
      },
      record: (mode, score) =>
        set((state) => {
          const prev = state.stats[mode] ?? EMPTY;
          return {
            stats: {
              ...state.stats,
              [mode]: {
                plays: prev.plays + 1,
                best: Math.max(prev.best, score),
                totalScore: prev.totalScore + score,
              },
            },
          };
        }),
    }),
    { name: "guitarflow-ear-training", storage: createJSONStorage(() => userScopedStorage) }
  )
);

export function avgScore(s: ModeStats): number {
  return s.plays === 0 ? 0 : Math.round(s.totalScore / s.plays);
}
