import { NextResponse } from "next/server";
import { generateDemoAnalysis } from "@/lib/ai/demo-analysis";

/**
 * POST /api/analyze — chord-sync analysis endpoint.
 *
 * Body:    { videoId: string, title?: string, durationSec?: number }
 * Returns: SyncedSongAnalysis & { demo: true }
 *
 * ─────────────────────────────────────────────────────────────────────────
 * PRODUCTION PIPELINE PLUGS IN HERE
 * ─────────────────────────────────────────────────────────────────────────
 * This route currently returns a deterministic demo analysis so the whole
 * player experience works offline. A real analyzer replaces the single
 * `generateDemoAnalysis` call below and nothing else changes — the client
 * only depends on the SyncedSongAnalysis contract. A production version
 * would:
 *
 *   1. Extract audio for the video id (e.g. yt-dlp -x --audio-format wav),
 *      respecting YouTube ToS / licensing for your deployment.
 *   2. Run beat tracking (madmom / librosa onset+tempo) to get the BPM grid.
 *   3. Run chord recognition — either a classic chromagram + HMM/CRF decoder
 *      (e.g. madmom's CNNChordFeatureProcessor) or a hosted multimodal
 *      audio model (OpenAI / Gemini audio-in) prompted to emit
 *      {timeSec, symbol, durationSec} events snapped to the beat grid.
 *   4. Post-process: snap chord boundaries to bars, merge repeats, map
 *      exotic qualities down to the app's supported chord vocabulary
 *      (parseChordSymbol / getChordBySymbol from @/lib/music), and estimate
 *      the key with guessKey().
 *   5. Cache by videoId and return the same JSON shape — with demo: false.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const { videoId, title, durationSec } = (body ?? {}) as {
    videoId?: unknown;
    title?: unknown;
    durationSec?: unknown;
  };

  if (typeof videoId !== "string" || !/^[A-Za-z0-9_-]{5,24}$/.test(videoId.trim())) {
    return NextResponse.json(
      { error: "A valid YouTube video id is required (5-24 url-safe characters)." },
      { status: 400 }
    );
  }

  const duration =
    typeof durationSec === "number" && Number.isFinite(durationSec)
      ? Math.min(900, Math.max(30, durationSec))
      : undefined;

  const analysis = generateDemoAnalysis(videoId.trim(), duration);
  const finalTitle =
    typeof title === "string" && title.trim().length > 0 ? title.trim().slice(0, 120) : analysis.title;

  return NextResponse.json({ ...analysis, title: finalTitle, demo: true });
}
