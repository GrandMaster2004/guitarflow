"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { userScopedStorage } from "@/lib/user-storage";

interface SettingsState {
  /** Reference pitch for tuner and audio, usually 440 or 442. */
  a4: number;
  /** Master volume 0-1 for generated audio. */
  volume: number;
  /** Voice countdown in the progression trainer. */
  voiceCount: boolean;
  /** Play chord audio on switch in the progression trainer. */
  autoPlayChords: boolean;
  /** Left-handed chord diagrams. */
  leftHanded: boolean;
  /** Show note names on fretboards by default. */
  showNoteNames: boolean;
  userName: string;
  setA4: (v: number) => void;
  setVolume: (v: number) => void;
  setVoiceCount: (v: boolean) => void;
  setAutoPlayChords: (v: boolean) => void;
  setLeftHanded: (v: boolean) => void;
  setShowNoteNames: (v: boolean) => void;
  setUserName: (v: string) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      a4: 440,
      volume: 0.8,
      voiceCount: true,
      autoPlayChords: true,
      leftHanded: false,
      showNoteNames: true,
      userName: "",
      setA4: (a4) => set({ a4 }),
      setVolume: (volume) => set({ volume }),
      setVoiceCount: (voiceCount) => set({ voiceCount }),
      setAutoPlayChords: (autoPlayChords) => set({ autoPlayChords }),
      setLeftHanded: (leftHanded) => set({ leftHanded }),
      setShowNoteNames: (showNoteNames) => set({ showNoteNames }),
      setUserName: (userName) => set({ userName }),
    }),
    { name: "guitarflow-settings", storage: createJSONStorage(() => userScopedStorage) }
  )
);
