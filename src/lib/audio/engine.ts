"use client";

/**
 * Shared audio engine built on Tone.js.
 * All playback goes through this module so volume/reference-pitch settings
 * apply everywhere. Import only from client components.
 */

import * as Tone from "tone";
import { useSettingsStore } from "@/store/settings";

let started = false;
let guitar: Tone.PolySynth | null = null;
let clickHi: Tone.Synth | null = null;
let clickLo: Tone.Synth | null = null;
let wood: Tone.MembraneSynth | null = null;
let master: Tone.Gain | null = null;

/** Detune (cents) so playback matches the user's A4 reference (440/442). */
function a4ToCents(a4: number): number {
  return 1200 * Math.log2(a4 / 440);
}

function applySettings(a4: number, volume: number): void {
  if (guitar) guitar.set({ detune: a4ToCents(a4) });
  if (master) master.gain.rampTo(Math.max(0, Math.min(1, volume)), 0.05);
}

/** Must be called from a user gesture before any playback. Safe to call repeatedly. */
export async function ensureAudio(): Promise<void> {
  if (!started) {
    await Tone.start();
    started = true;
  }
  if (!master) {
    const { a4, volume } = useSettingsStore.getState();
    master = new Tone.Gain(Math.max(0, Math.min(1, volume))).toDestination();
    // Keep reference pitch and volume in sync with settings from here on.
    useSettingsStore.subscribe((s) => applySettings(s.a4, s.volume));
    // a4 applies to the guitar synth created just below.
    queueMicrotask(() => applySettings(a4, volume));
  }
  if (!guitar) {
    const filter = new Tone.Filter(2400, "lowpass").connect(master);
    guitar = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "fatsawtooth", count: 2, spread: 12 },
      envelope: { attack: 0.002, decay: 1.4, sustain: 0.08, release: 0.6 },
      volume: -10,
    }).connect(filter);
    guitar.maxPolyphony = 12;
  }
  if (!clickHi) {
    clickHi = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.02 },
      volume: -4,
    }).connect(master!);
  }
  if (!clickLo) {
    clickLo = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.02 },
      volume: -8,
    }).connect(master!);
  }
  if (!wood) {
    wood = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0 },
      volume: -6,
    }).connect(master!);
  }
}

export function setMasterVolume(v: number): void {
  if (master) master.gain.rampTo(Math.max(0, Math.min(1, v)), 0.05);
}

function midiToNote(midi: number): string {
  return Tone.Frequency(midi, "midi").toNote();
}

/** Strum a chord given MIDI notes (low to high). */
export async function playChordMidi(
  midiNotes: number[],
  opts: { strumMs?: number; durationSec?: number; velocity?: number } = {}
): Promise<void> {
  await ensureAudio();
  const { strumMs = 28, durationSec = 1.8, velocity = 0.8 } = opts;
  const now = Tone.now();
  midiNotes.forEach((m, i) => {
    guitar!.triggerAttackRelease(midiToNote(m), durationSec, now + (i * strumMs) / 1000, velocity);
  });
}

/** Play a single note. */
export async function playNoteMidi(midi: number, durationSec = 0.8, velocity = 0.85): Promise<void> {
  await ensureAudio();
  guitar!.triggerAttackRelease(midiToNote(midi), durationSec, Tone.now(), velocity);
}

/** Play a sequence of MIDI notes (for scales / ear training), returns total duration in seconds. */
export async function playSequenceMidi(
  midiNotes: number[],
  noteDurSec = 0.35,
  gapSec = 0.08
): Promise<number> {
  await ensureAudio();
  const now = Tone.now();
  midiNotes.forEach((m, i) => {
    guitar!.triggerAttackRelease(midiToNote(m), noteDurSec, now + i * (noteDurSec + gapSec), 0.85);
  });
  return midiNotes.length * (noteDurSec + gapSec);
}

export type ClickTheme = "classic" | "wood" | "digital";

/**
 * Play a metronome click immediately.
 * kind: "accent" (beat 1), "beat", or "sub" (subdivision).
 */
export async function playClick(theme: ClickTheme, kind: "accent" | "beat" | "sub"): Promise<void> {
  await ensureAudio();
  const t = Tone.now();
  if (theme === "wood") {
    const pitch = kind === "accent" ? "A4" : kind === "beat" ? "E4" : "B3";
    wood!.triggerAttackRelease(pitch, 0.05, t, kind === "sub" ? 0.4 : 1);
    return;
  }
  if (theme === "digital") {
    const synth = kind === "accent" ? clickHi! : clickLo!;
    const freq = kind === "accent" ? 2200 : kind === "beat" ? 1650 : 1200;
    synth.triggerAttackRelease(freq, 0.03, t, kind === "sub" ? 0.35 : 0.9);
    return;
  }
  // classic
  const synth = kind === "accent" ? clickHi! : clickLo!;
  const freq = kind === "accent" ? 1568 : kind === "beat" ? 1046 : 784;
  synth.triggerAttackRelease(freq, 0.05, t, kind === "sub" ? 0.4 : 1);
}

/**
 * Speak a short phrase using the Web Speech API (voice countdown).
 * interrupt=true cancels anything currently speaking; false queues after it,
 * so a chord-name announcement doesn't clobber the trailing count.
 * No-op if unsupported.
 */
export function speak(text: string, opts: { rate?: number; interrupt?: boolean } = {}): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const { rate = 1.1, interrupt = true } = opts;
  if (interrupt) window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  u.volume = 0.9;
  window.speechSynthesis.speak(u);
}
