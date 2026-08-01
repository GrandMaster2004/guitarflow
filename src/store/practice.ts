"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ChordMastery, PracticeActivity, PracticeSession } from "@/types";
import { dateKey } from "@/lib/utils";
import { userScopedStorage } from "@/lib/user-storage";

interface PracticeState {
  sessions: PracticeSession[];
  chordMastery: Record<string, ChordMastery>;
  /** Song slugs recently practiced, most recent first. */
  recentSongs: string[];
  /** Daily practice goal in minutes. */
  dailyGoalMin: number;
  bookmarks: string[]; // chord ids or song slugs
  notes: Record<string, string>; // keyed by chord id / song slug / "general"

  logSession: (s: Omit<PracticeSession, "id" | "date" | "startedAt"> & { startedAt?: number }) => void;
  touchSong: (slug: string) => void;
  setDailyGoal: (min: number) => void;
  toggleBookmark: (key: string) => void;
  setNote: (key: string, text: string) => void;
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const usePracticeStore = create<PracticeState>()(
  persist(
    (set) => ({
      sessions: [],
      chordMastery: {},
      recentSongs: [],
      dailyGoalMin: 15,
      bookmarks: [],
      notes: {},

      logSession: (s) =>
        set((state) => {
          const startedAt = s.startedAt ?? Date.now();
          const session: PracticeSession = {
            ...s,
            id: makeId(),
            date: dateKey(new Date(startedAt)),
            startedAt,
          };
          const chordMastery = { ...state.chordMastery };
          if (s.chords && s.durationSec > 0) {
            const perChord = s.durationSec / s.chords.length;
            for (const c of s.chords) {
              const prev = chordMastery[c] ?? { reps: 0, seconds: 0, lastPracticed: session.date };
              chordMastery[c] = {
                reps: prev.reps + 1,
                seconds: prev.seconds + perChord,
                lastPracticed: session.date,
              };
            }
          }
          // Cap history so localStorage stays lean.
          const sessions = [...state.sessions, session].slice(-2000);
          return { sessions, chordMastery };
        }),

      touchSong: (slug) =>
        set((state) => ({
          recentSongs: [slug, ...state.recentSongs.filter((s) => s !== slug)].slice(0, 12),
        })),

      setDailyGoal: (dailyGoalMin) => set({ dailyGoalMin }),

      toggleBookmark: (key) =>
        set((state) => ({
          bookmarks: state.bookmarks.includes(key)
            ? state.bookmarks.filter((b) => b !== key)
            : [...state.bookmarks, key],
        })),

      setNote: (key, text) =>
        set((state) => ({ notes: { ...state.notes, [key]: text } })),
    }),
    { name: "guitarflow-practice", storage: createJSONStorage(() => userScopedStorage) }
  )
);

// ---------------------------------------------------------------------------
// Derived selectors (pure functions over the store snapshot)
// ---------------------------------------------------------------------------

export function totalPracticeSeconds(sessions: PracticeSession[], sinceDays?: number): number {
  const cutoff = sinceDays ? Date.now() - sinceDays * 86400_000 : 0;
  return sessions.filter((s) => s.startedAt >= cutoff).reduce((sum, s) => sum + s.durationSec, 0);
}

export function practicedDates(sessions: PracticeSession[]): Set<string> {
  return new Set(sessions.map((s) => s.date));
}

/** Consecutive days practiced ending today (or yesterday if today not yet practiced). */
export function currentStreak(sessions: PracticeSession[]): number {
  const dates = practicedDates(sessions);
  if (dates.size === 0) return 0;
  let streak = 0;
  const d = new Date();
  // Allow the streak to survive if today hasn't been practiced yet.
  if (!dates.has(dateKey(d))) d.setDate(d.getDate() - 1);
  while (dates.has(dateKey(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function secondsByDay(sessions: PracticeSession[], days: number): { date: string; seconds: number }[] {
  const out: { date: string; seconds: number }[] = [];
  const byDate = new Map<string, number>();
  for (const s of sessions) byDate.set(s.date, (byDate.get(s.date) ?? 0) + s.durationSec);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = dateKey(d);
    out.push({ date: k, seconds: byDate.get(k) ?? 0 });
  }
  return out;
}

export function secondsByActivity(sessions: PracticeSession[]): Record<PracticeActivity, number> {
  const out = {} as Record<PracticeActivity, number>;
  for (const s of sessions) out[s.activity] = (out[s.activity] ?? 0) + s.durationSec;
  return out;
}
