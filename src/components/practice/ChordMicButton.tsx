"use client";

/**
 * Mic button for the Progression Trainer's chord input: one click, one strum,
 * and the recognized chord lands in the input for the user to confirm with
 * Add. Status (listening / heard X / couldn't hear / mic trouble) is surfaced
 * through onStatus so the setup view renders it in its own message area.
 */

import { useCallback, useEffect, useRef } from "react";
import { AudioWaveform, Mic } from "lucide-react";
import { useChordListener } from "@/hooks/useChordListener";
import type { ChordIdentification } from "@/lib/audio/chord-id";
import { getChordBySymbol } from "@/lib/music/chords";
import { cn } from "@/lib/utils";

export interface ChordMicButtonProps {
  /** A confident, playable chord was heard — put it in the input. */
  onDetected: (symbol: string, confidence: number) => void;
  /** Human-readable status updates (null clears). */
  onStatus: (message: string | null) => void;
  disabled?: boolean;
}

export function ChordMicButton({ onDetected, onStatus, disabled }: ChordMicButtonProps) {
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const handleResult = useCallback((result: ChordIdentification | null) => {
    if (!result || !result.confident) {
      onStatusRef.current("Couldn't identify that strum — try again, one firm strum near the mic.");
      return;
    }
    const def = getChordBySymbol(result.best.symbol);
    if (!def) {
      onStatusRef.current(
        `Heard ${result.best.symbol}, but it has no shapes here — type a chord instead.`
      );
      return;
    }
    onDetectedRef.current(def.symbol, result.confidence);
    onStatusRef.current(`Heard ${def.symbol} (${result.confidence}% sure) — press Add to confirm.`);
  }, []);

  const listener = useChordListener(handleResult);
  const { phase } = listener;
  const active = phase === "requesting" || phase === "listening" || phase === "analyzing";

  // Narrate every in-flight and failure phase; results write their own line.
  useEffect(() => {
    switch (phase) {
      case "requesting":
        onStatusRef.current("Waiting for microphone permission…");
        break;
      case "listening":
        onStatusRef.current("Listening — strum the chord you want to add…");
        break;
      case "analyzing":
        onStatusRef.current("Heard it — analyzing…");
        break;
      case "denied":
        onStatusRef.current("Microphone access is blocked — allow it in your browser's site settings.");
        break;
      case "unsupported":
        onStatusRef.current("This browser doesn't support microphone input.");
        break;
      case "error":
        onStatusRef.current("Couldn't access the microphone — check that one is connected.");
        break;
    }
  }, [phase]);

  const toggle = () => {
    if (active) {
      listener.cancel();
      onStatusRef.current(null);
    } else {
      listener.start();
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={active}
      aria-label={active ? "Stop listening for a chord" : "Add a chord by playing it"}
      title={active ? "Stop listening" : "Play a chord to add it"}
      className={cn(
        "relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-all active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        active
          ? "border-primary/50 bg-primary/15 text-primary-soft"
          : "border-border bg-white/5 text-ink-soft hover:border-primary/40 hover:text-primary-soft"
      )}
    >
      {active && (
        <span className="absolute inset-0 animate-pulse-glow rounded-xl bg-primary/10" aria-hidden />
      )}
      {phase === "analyzing" ? (
        <AudioWaveform className="relative h-4 w-4" />
      ) : (
        <Mic className="relative h-4 w-4" />
      )}
    </button>
  );
}
