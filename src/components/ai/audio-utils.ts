"use client";

/**
 * Browser audio helpers for the AI pages — decoding and analysis contexts only.
 * All *playback* still goes through src/lib/audio/engine.ts.
 */

export function createAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export interface DecodedAudio {
  /** Mono mixdown of all channels. */
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
  /** True if the source was longer than maxSec and got trimmed. */
  trimmed: boolean;
}

/** Decode an audio Blob/File to a mono Float32Array, capped at maxSec seconds. */
export async function decodeBlobToMono(blob: Blob, maxSec: number): Promise<DecodedAudio> {
  const ctx = createAudioContext();
  if (!ctx) throw new Error("Web Audio is not supported in this browser.");
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audio = await ctx.decodeAudioData(arrayBuffer);
    const maxLen = Math.floor(maxSec * audio.sampleRate);
    const len = Math.min(audio.length, maxLen);
    const mono = new Float32Array(len);
    const channels = Math.max(1, audio.numberOfChannels);
    for (let ch = 0; ch < audio.numberOfChannels; ch++) {
      const data = audio.getChannelData(ch);
      for (let i = 0; i < len; i++) mono[i] += data[i];
    }
    if (channels > 1) {
      for (let i = 0; i < len; i++) mono[i] /= channels;
    }
    return {
      samples: mono,
      sampleRate: audio.sampleRate,
      durationSec: len / audio.sampleRate,
      trimmed: audio.length > maxLen,
    };
  } finally {
    void ctx.close().catch(() => undefined);
  }
}
