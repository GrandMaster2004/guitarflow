"use client";

/**
 * usePlayerTime — one source of truth for playback time.
 *
 * The karaoke sync is driven by a local clock (anchor time + wall clock *
 * rate). When a YouTube iframe is attached, the hook:
 *   - sends postMessage commands (playVideo / pauseVideo / seekTo /
 *     setPlaybackRate) so the video follows the transport, and
 *   - polls the widget every 250ms with the 'listening' handshake; the
 *     resulting 'infoDelivery' messages re-anchor the local clock to the
 *     video's real currentTime and mirror play/pause done via YouTube's own
 *     controls.
 * If the widget API never responds (blocked, offline), the local clock keeps
 * everything working as a graceful fallback.
 */

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

const TICK_MS = 100; // UI clock resolution
const POLL_MS = 250; // widget 'listening' poll

interface YtInfoMessage {
  event?: string;
  info?: {
    currentTime?: number;
    playerState?: number; // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering
    duration?: number;
  };
}

export interface PlayerTransport {
  /** Current playback time in seconds (clamped to [0, durationSec]). */
  time: number;
  playing: boolean;
  rate: number;
  play: () => void;
  pause: () => void;
  seek: (t: number) => void;
  setRate: (r: number) => void;
}

export function usePlayerTime(options: {
  /** YouTube iframe to control; omit for pure local-clock (demo) mode. */
  iframeRef?: RefObject<HTMLIFrameElement | null>;
  /** Length of the synced timeline; transport stops at this point. */
  durationSec: number;
  onEnded?: () => void;
}): PlayerTransport {
  const { iframeRef, durationSec, onEnded } = options;

  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRateState] = useState(1);

  // Clock anchor: at wall-clock `wall` (performance.now), playback was at `t`.
  const anchorRef = useRef({ t: 0, wall: 0 });
  const playingRef = useRef(false);
  const rateRef = useRef(1);
  const endedRef = useRef(false);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const post = useCallback(
    (func: string, args: (number | boolean)[] = []) => {
      const win = iframeRef?.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(JSON.stringify({ event: "command", func, args }), "*");
      } catch {
        /* iframe not ready — local clock still runs */
      }
    },
    [iframeRef]
  );

  const readTime = useCallback((): number => {
    const a = anchorRef.current;
    let t = a.t;
    if (playingRef.current) t += ((performance.now() - a.wall) / 1000) * rateRef.current;
    return Math.min(Math.max(0, t), durationSec);
  }, [durationSec]);

  const anchor = useCallback((t: number) => {
    anchorRef.current = { t, wall: performance.now() };
  }, []);

  // -- UI clock tick ---------------------------------------------------------
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = readTime();
      setTime(t);
      if (t >= durationSec && playingRef.current && !endedRef.current) {
        endedRef.current = true;
        playingRef.current = false;
        anchorRef.current = { t: durationSec, wall: performance.now() };
        setPlaying(false);
        post("pauseVideo");
        onEndedRef.current?.();
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [durationSec, post, readTime]);

  // -- Widget 'listening' poll (YouTube mode only) -----------------------------
  useEffect(() => {
    if (!iframeRef) return;
    const id = window.setInterval(() => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(JSON.stringify({ event: "listening", id: "guitarflow", channel: "widget" }), "*");
      } catch {
        /* ignore */
      }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [iframeRef]);

  // -- infoDelivery messages re-anchor the clock -------------------------------
  useEffect(() => {
    if (!iframeRef) return;
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      if (!/^https:\/\/([a-z0-9-]+\.)*youtube(-nocookie)?\.com$/.test(e.origin)) return;
      let data: YtInfoMessage;
      try {
        data = JSON.parse(e.data) as YtInfoMessage;
      } catch {
        return;
      }
      if (data.event !== "infoDelivery" || !data.info) return;

      if (typeof data.info.currentTime === "number" && Number.isFinite(data.info.currentTime)) {
        // Snap the local clock to the video's real position.
        anchorRef.current = { t: data.info.currentTime, wall: performance.now() };
        if (data.info.currentTime < durationSec - 0.5) endedRef.current = false;
      }
      if (typeof data.info.playerState === "number") {
        const ps = data.info.playerState;
        if (ps === 1 && !playingRef.current && !endedRef.current) {
          // User pressed play inside the YouTube UI.
          playingRef.current = true;
          setPlaying(true);
        } else if ((ps === 2 || ps === 0) && playingRef.current) {
          anchorRef.current = { t: readTime(), wall: performance.now() };
          playingRef.current = false;
          setPlaying(false);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [iframeRef, durationSec, readTime]);

  // -- Transport controls ------------------------------------------------------
  const play = useCallback(() => {
    let t = readTime();
    if (t >= durationSec) {
      t = 0; // replay from the top after the timeline ends
      post("seekTo", [0, true]);
    }
    endedRef.current = false;
    anchor(t);
    playingRef.current = true;
    setPlaying(true);
    setTime(t);
    post("playVideo");
  }, [anchor, durationSec, post, readTime]);

  const pause = useCallback(() => {
    anchor(readTime());
    playingRef.current = false;
    setPlaying(false);
    post("pauseVideo");
  }, [anchor, post, readTime]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.min(Math.max(0, t), durationSec);
      if (clamped < durationSec) endedRef.current = false;
      anchor(clamped);
      setTime(clamped);
      post("seekTo", [clamped, true]);
    },
    [anchor, durationSec, post]
  );

  const setRate = useCallback(
    (r: number) => {
      anchor(readTime()); // re-anchor so the clock scales from "now"
      rateRef.current = r;
      setRateState(r);
      post("setPlaybackRate", [r]);
    },
    [anchor, post, readTime]
  );

  return { time, playing, rate, play, pause, seek, setRate };
}
