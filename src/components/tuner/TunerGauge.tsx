"use client";

/**
 * Semicircular cents gauge with a spring-animated needle.
 * cents: offset from the target note in the range -50..+50, or null while
 * listening (no pitch detected). The ±5¢ center zone glows green when hit.
 */

import { useEffect } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { cn } from "@/lib/utils";

const CX = 120;
const CY = 118;
const R = 94;
/** Needle sweep in degrees at ±50 cents. */
const SWEEP = 75;
const NEEDLE_LEN = R - 18;
const IN_TUNE_CENTS = 5;

function polar(angleDeg: number, radius: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [CX + radius * Math.sin(a), CY - radius * Math.cos(a)];
}

function arcPath(a1: number, a2: number, radius: number): string {
  const [x1, y1] = polar(a1, radius);
  const [x2, y2] = polar(a2, radius);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

const TICKS: number[] = [];
for (let c = -50; c <= 50; c += 5) TICKS.push(c);
const LABELS = [-50, -25, 0, 25, 50];

function centsToAngleRad(cents: number): number {
  return (((cents / 50) * SWEEP) * Math.PI) / 180;
}

export function TunerGauge({ cents }: { cents: number | null }) {
  const clamped = cents === null ? 0 : Math.max(-50, Math.min(50, cents));
  const inTune = cents !== null && Math.abs(cents) <= IN_TUNE_CENTS;
  const flat = cents !== null && clamped < -IN_TUNE_CENTS;
  const sharp = cents !== null && clamped > IN_TUNE_CENTS;

  const target = useMotionValue(0);
  const spring = useSpring(target, { stiffness: 170, damping: 18, mass: 0.6 });
  useEffect(() => {
    target.set(clamped);
  }, [clamped, target]);

  const tipX = useTransform(spring, (c) => CX + NEEDLE_LEN * Math.sin(centsToAngleRad(c)));
  const tipY = useTransform(spring, (c) => CY - NEEDLE_LEN * Math.cos(centsToAngleRad(c)));

  const needleColor =
    cents === null
      ? "var(--color-ink-faint)"
      : inTune
        ? "var(--color-success)"
        : "var(--color-primary-soft)";

  return (
    <div className="mx-auto w-full max-w-md">
      <svg
        viewBox="0 0 240 140"
        className="block w-full"
        role="img"
        aria-label={
          cents === null
            ? "Tuner gauge, listening for a note"
            : inTune
              ? "In tune"
              : `${Math.round(Math.abs(clamped))} cents ${clamped < 0 ? "flat" : "sharp"}`
        }
      >
        {/* Base arc */}
        <path
          d={arcPath(-SWEEP, SWEEP, R)}
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* In-tune zone (±5 cents) */}
        <path
          d={arcPath(-SWEEP / 10, SWEEP / 10, R)}
          fill="none"
          stroke="var(--color-success)"
          strokeWidth="5"
          strokeLinecap="round"
          opacity={inTune ? 1 : 0.3}
          style={inTune ? { filter: "drop-shadow(0 0 6px var(--color-success))" } : undefined}
        />
        {/* Tick marks every 5 cents */}
        {TICKS.map((c) => {
          const a = (c / 50) * SWEEP;
          const major = c % 25 === 0;
          const [x1, y1] = polar(a, R - (major ? 13 : 8));
          const [x2, y2] = polar(a, R - 3);
          return (
            <line
              key={c}
              x1={x1.toFixed(2)}
              y1={y1.toFixed(2)}
              x2={x2.toFixed(2)}
              y2={y2.toFixed(2)}
              stroke={c === 0 ? "var(--color-success)" : "var(--color-ink-faint)"}
              strokeWidth={c === 0 ? 2.5 : major ? 1.8 : 1}
              strokeLinecap="round"
              opacity={c === 0 ? 0.95 : major ? 0.8 : 0.4}
            />
          );
        })}
        {/* Cent labels */}
        {LABELS.map((c) => {
          const [x, y] = polar((c / 50) * SWEEP, R - 24);
          return (
            <text
              key={c}
              x={x.toFixed(2)}
              y={y.toFixed(2)}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="9"
              fill="var(--color-ink-faint)"
            >
              {c > 0 ? `+${c}` : c}
            </text>
          );
        })}
        {/* Needle */}
        <motion.line
          x1={CX}
          y1={CY}
          x2={tipX}
          y2={tipY}
          stroke={needleColor}
          strokeWidth="3"
          strokeLinecap="round"
          opacity={cents === null ? 0.35 : 1}
          style={inTune ? { filter: "drop-shadow(0 0 4px var(--color-success))" } : undefined}
        />
        {/* Pivot */}
        <circle cx={CX} cy={CY} r="6" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
        <circle cx={CX} cy={CY} r="2.2" fill={inTune ? "var(--color-success)" : "var(--color-ink-faint)"} />
      </svg>

      {/* Flat / status / sharp hints */}
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
        <span
          className={cn(
            "flex items-center gap-1 font-semibold transition-opacity",
            flat ? "text-secondary" : "text-ink-faint opacity-50"
          )}
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden />
          Flat · tune up
        </span>

        <span aria-live="polite" className="flex min-h-7 items-center justify-center">
          {cents === null ? (
            <span className="flex items-center gap-1.5 font-medium text-ink-faint">
              <span className="h-1.5 w-1.5 animate-pulse-glow rounded-full bg-secondary" aria-hidden />
              Listening…
            </span>
          ) : inTune ? (
            <motion.span
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 380, damping: 22 }}
              className="flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 font-bold text-success ring-1 ring-success/30"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
              In tune
            </motion.span>
          ) : (
            <span className="font-semibold tabular-nums text-ink-soft">
              {clamped > 0 ? "+" : "−"}
              {Math.abs(Math.round(clamped))}¢
            </span>
          )}
        </span>

        <span
          className={cn(
            "flex items-center gap-1 font-semibold transition-opacity",
            sharp ? "text-accent" : "text-ink-faint opacity-50"
          )}
        >
          Sharp · tune down
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
    </div>
  );
}
