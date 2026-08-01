"use client";

/**
 * Audio input for chord detection: drag-drop / browse an audio file, or record
 * up to 30 seconds from the microphone with a live level visualization.
 * Emits a Blob — decoding happens in the page so analysis progress is unified.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, TriangleAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui";
import { cn, formatClock } from "@/lib/utils";
import { createAudioContext } from "./audio-utils";

const MAX_RECORD_SEC = 30;
const BAR_COUNT = 48;
const AUDIO_EXT = /\.(mp3|wav|ogg|oga|m4a|aac|flac|webm)$/i;

export interface AudioInputMeta {
  name: string;
  source: "file" | "mic";
}

export function AudioInput({
  onAudio,
  disabled = false,
}: {
  onAudio: (blob: Blob, meta: AudioInputMeta) => void;
  disabled?: boolean;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [bars, setBars] = useState<number[]>(() => new Array<number>(BAR_COUNT).fill(0));
  const [inputError, setInputError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const startingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startRef = useRef(0);

  const cleanup = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => undefined);
      ctxRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop(); // onstop handles cleanup + emit
    } else {
      cleanup();
      setRecording(false);
    }
  }, [cleanup]);

  // Abort any in-flight recording on unmount.
  useEffect(
    () => () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      cleanup();
    },
    [cleanup]
  );

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!(file.type.startsWith("audio/") || AUDIO_EXT.test(file.name))) {
      setInputError("That doesn't look like an audio file — try an MP3, WAV or OGG.");
      return;
    }
    setInputError(null);
    onAudio(file, { name: file.name, source: "file" });
  };

  const startRecording = async () => {
    // Guard the whole permission-prompt window against double-clicks.
    if (startingRef.current || recorderRef.current) return;
    startingRef.current = true;
    setInputError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      startingRef.current = false;
      setInputError("Microphone recording isn't supported in this browser.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      startingRef.current = false;
      setInputError(
        "Microphone access was denied. Allow mic access for this site in your browser settings, then try again."
      );
      return;
    } finally {
      startingRef.current = false;
    }
    if (typeof MediaRecorder === "undefined") {
      stream.getTracks().forEach((t) => t.stop());
      setInputError("Recording isn't supported in this browser.");
      return;
    }
    streamRef.current = stream;

    // Live level meter (analysis only — playback goes through the audio engine).
    const ctx = createAudioContext();
    let analyser: AnalyserNode | null = null;
    if (ctx) {
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
    }

    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;
    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const elapsed = (Date.now() - startRef.current) / 1000;
      cleanup();
      setRecording(false);
      setRecordSec(0);
      setBars(new Array<number>(BAR_COUNT).fill(0));
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      if (blob.size === 0) {
        setInputError("Nothing was recorded — check your microphone and try again.");
        return;
      }
      onAudio(blob, { name: `Mic recording (${formatClock(elapsed)})`, source: "mic" });
    };

    startRef.current = Date.now();
    recorder.start();
    setRecording(true);
    setRecordSec(0);

    if (analyser) {
      const data = new Uint8Array(analyser.fftSize);
      const meter = analyser;
      const tick = () => {
        meter.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setBars((prev) => [...prev.slice(1), Math.min(1, rms * 3)]);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    }

    timerRef.current = window.setInterval(() => {
      const elapsed = (Date.now() - startRef.current) / 1000;
      setRecordSec(elapsed);
      if (elapsed >= MAX_RECORD_SEC) stopRecording();
    }, 150);
  };

  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr] lg:items-stretch">
        {/* File dropzone */}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!disabled) handleFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "glass flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed p-6 text-center transition-colors focus-within:border-primary/60",
            dragOver
              ? "border-primary/60 bg-primary/10"
              : "border-border-strong hover:border-primary/40 hover:bg-white/5",
            disabled && "pointer-events-none opacity-50"
          )}
        >
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.ogg"
            className="sr-only"
            aria-label="Upload an audio file for chord detection"
            disabled={disabled}
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
            <Upload className="h-6 w-6" />
          </span>
          <div>
            <div className="font-semibold">Drop an audio file, or click to browse</div>
            <div className="mt-1 text-xs text-ink-faint">MP3, WAV or OGG · first 6 minutes analyzed</div>
          </div>
        </label>

        <div className="flex items-center justify-center text-xs font-semibold uppercase tracking-widest text-ink-faint">
          or
        </div>

        {/* Microphone */}
        <div className="glass flex min-h-44 flex-col items-center justify-center gap-3 rounded-card p-6 text-center">
          {recording ? (
            <>
              <div className="flex h-12 w-full max-w-xs items-end justify-center gap-[3px]" aria-hidden>
                {bars.map((b, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-gradient-to-t from-primary to-secondary"
                    style={{ height: `${Math.max(8, b * 100)}%`, opacity: 0.45 + b * 0.55 }}
                  />
                ))}
              </div>
              <div className="font-mono text-sm text-ink-soft" aria-live="polite">
                {formatClock(recordSec)} <span className="text-ink-faint">/ {formatClock(MAX_RECORD_SEC)}</span>
              </div>
              <Button variant="danger" size="sm" onClick={stopRecording} aria-label="Stop recording and analyze">
                <Square className="h-3.5 w-3.5" /> Stop &amp; analyze
              </Button>
            </>
          ) : (
            <>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary/10 text-secondary">
                <Mic className="h-6 w-6" />
              </span>
              <div>
                <div className="font-semibold">Record your guitar</div>
                <div className="mt-1 text-xs text-ink-faint">Up to 30 seconds from your microphone</div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void startRecording()}
                disabled={disabled}
                aria-label="Start microphone recording"
              >
                <Mic className="h-4 w-4" /> Start recording
              </Button>
            </>
          )}
        </div>
      </div>

      {inputError && (
        <p className="mt-3 flex items-start gap-2 text-sm text-danger" role="alert">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {inputError}
        </p>
      )}
    </div>
  );
}
