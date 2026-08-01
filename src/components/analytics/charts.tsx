"use client";

/**
 * Lightweight SVG chart primitives for the analytics pages.
 * One consistent system: 12px axis labels in ink-faint, faint gridlines,
 * rounded bar tops, series colors from the design tokens only, and
 * framer-motion bar growth (scaleY from the bottom).
 */

import { motion } from "framer-motion";
import { formatDuration } from "@/lib/utils";

export const GRID_STROKE = "rgba(255,255,255,0.06)";
export const AXIS_FILL = "var(--color-ink-faint)";

export const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
export const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Parse a local "YYYY-MM-DD" date key without timezone surprises. */
export function parseDateKey(key: string): Date {
  const parts = key.split("-").map(Number);
  return new Date(parts[0] ?? 1970, (parts[1] ?? 1) - 1, parts[2] ?? 1);
}

/** Round a rough tick step up to a friendly minutes value. */
function niceStep(rough: number): number {
  const steps = [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480];
  for (const s of steps) if (rough <= s) return s;
  return Math.ceil(rough / 120) * 120;
}

/** Bar with rounded top corners only, sitting flat on the baseline. */
function barPath(x: number, yTop: number, w: number, yBottom: number): string {
  const h = yBottom - yTop;
  const r = Math.min(3.5, w / 2, h);
  return [
    `M${x},${yBottom}`,
    `L${x},${yTop + r}`,
    `Q${x},${yTop} ${x + r},${yTop}`,
    `L${x + w - r},${yTop}`,
    `Q${x + w},${yTop} ${x + w},${yTop + r}`,
    `L${x + w},${yBottom}`,
    "Z",
  ].join(" ");
}

// ---------------------------------------------------------------------------

/** "No practice yet" veil over any chart that has nothing to show. */
export function ChartEmptyOverlay({
  show,
  label = "No practice yet",
}: {
  show: boolean;
  label?: string;
}) {
  if (!show) return null;
  return (
    <div className="absolute inset-0 z-10 grid place-items-center rounded-card bg-bg/50 backdrop-blur-[2px]">
      <span className="rounded-full bg-white/5 px-4 py-1.5 text-sm font-medium text-ink-faint ring-1 ring-white/10">
        {label}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------

/**
 * Vertical bar chart of practice minutes per day, with a dashed goal line.
 * Bars animate up from the baseline; each day slot has a hover tooltip.
 */
export function DayBarChart({
  days,
  goalMin,
}: {
  days: { date: string; minutes: number }[];
  goalMin: number;
}) {
  const W = 640;
  const H = 240;
  const M = { top: 22, right: 12, bottom: 26, left: 40 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;

  const n = Math.max(days.length, 1);
  const dataMax = days.reduce((acc, d) => Math.max(acc, d.minutes), 0);
  const step = niceStep(Math.max(dataMax, goalMin, 8) / 4);
  const yMax = step * 4;
  const y = (v: number) => M.top + ih - (Math.min(v, yMax) / yMax) * ih;

  const slot = iw / n;
  const barW = Math.max(2.5, Math.min(26, slot * 0.6));
  const labelEvery = n <= 7 ? 1 : n <= 31 ? 5 : 15;
  const ticks = [step, step * 2, step * 3, step * 4];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Bar chart of practice minutes per day over the last ${days.length} days`}
    >
      {/* Gridlines + y-axis labels */}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} stroke={GRID_STROKE} />
          <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill={AXIS_FILL}>
            {t}m
          </text>
        </g>
      ))}
      {/* Baseline */}
      <line
        x1={M.left}
        x2={M.left + iw}
        y1={M.top + ih}
        y2={M.top + ih}
        stroke="rgba(255,255,255,0.12)"
      />

      {/* Bars */}
      {days.map((d, i) => {
        const dt = parseDateKey(d.date);
        const cx = M.left + slot * i + slot / 2;
        const yTop = y(d.minutes);
        const showLabel = (n - 1 - i) % labelEvery === 0;
        const longLabel = `${WEEKDAYS_SHORT[dt.getDay()]} ${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`;
        return (
          <g key={d.date}>
            {d.minutes > 0 && (
              <motion.path
                d={barPath(cx - barW / 2, yTop, barW, M.top + ih)}
                fill="var(--color-primary)"
                fillOpacity={0.92}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{
                  duration: 0.45,
                  delay: Math.min(i * 0.02, 0.6),
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
              />
            )}
            {showLabel && (
              <text
                x={cx}
                y={M.top + ih + 18}
                textAnchor="middle"
                fontSize={12}
                fill={AXIS_FILL}
              >
                {n <= 7
                  ? WEEKDAYS_SHORT[dt.getDay()]
                  : `${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`}
              </text>
            )}
            {/* Oversized invisible hit target with tooltip */}
            <rect x={M.left + slot * i} y={M.top} width={slot} height={ih} fill="transparent">
              <title>
                {`${longLabel} — ${d.minutes > 0 ? formatDuration(d.minutes * 60) : "No practice"}`}
              </title>
            </rect>
          </g>
        );
      })}

      {/* Daily goal line */}
      {goalMin > 0 && (
        <g>
          <line
            x1={M.left}
            x2={M.left + iw}
            y1={y(goalMin)}
            y2={y(goalMin)}
            stroke="var(--color-accent)"
            strokeOpacity={0.75}
            strokeWidth={1.25}
            strokeDasharray="5 4"
          />
          <text
            x={M.left + iw}
            y={y(goalMin) - 6}
            textAnchor="end"
            fontSize={12}
            fill="var(--color-accent)"
            fillOpacity={0.95}
          >
            Goal {goalMin}m
          </text>
        </g>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------

/** Small line chart of recent ear-training scores (0–100). */
export function ScoreSpark({ scores }: { scores: number[] }) {
  const W = 320;
  const H = 120;
  const M = { top: 12, right: 12, bottom: 10, left: 34 };
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;

  const n = scores.length;
  const x = (i: number) => M.left + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => M.top + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;

  const line = scores
    .map((s, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(s).toFixed(1)}`)
    .join(" ");
  const area =
    n > 1
      ? `${line} L${x(n - 1).toFixed(1)},${M.top + ih} L${x(0).toFixed(1)},${M.top + ih} Z`
      : "";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Line chart of the last ${n} ear training scores`}
    >
      {[0, 50, 100].map((t) => (
        <g key={t}>
          <line x1={M.left} x2={M.left + iw} y1={y(t)} y2={y(t)} stroke={GRID_STROKE} />
          <text x={M.left - 7} y={y(t) + 4} textAnchor="end" fontSize={11} fill={AXIS_FILL}>
            {t}
          </text>
        </g>
      ))}

      {area && (
        <motion.path
          d={area}
          fill="var(--color-secondary)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.08 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
      )}
      {n > 1 && (
        <motion.path
          d={line}
          fill="none"
          stroke="var(--color-secondary)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      )}
      {scores.map((s, i) => (
        <motion.circle
          key={i}
          cx={x(i)}
          cy={y(s)}
          r={3.2}
          fill="var(--color-secondary)"
          stroke="var(--color-bg)"
          strokeWidth={1.5}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 + i * 0.05, type: "spring", stiffness: 400, damping: 24 }}
          style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }}
        >
          <title>{`Round ${i + 1}: ${Math.round(s)}%`}</title>
        </motion.circle>
      ))}
    </svg>
  );
}
