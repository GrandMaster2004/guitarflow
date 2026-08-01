"use client";

/**
 * Interactive horizontal fretboard.
 * String index convention matches the theory engine: 0 = low E (6th string).
 * Rendered with the 1st string (high e) at the top, tab-style.
 */

import { motion } from "framer-motion";
import { STRING_NAMES } from "@/lib/music/theory";
import { cn } from "@/lib/utils";

export interface FretboardMarker {
  /** 0 = low E ... 5 = high e. */
  string: number;
  /** 0 = open. */
  fret: number;
  label?: string;
  variant?: "root" | "primary" | "secondary" | "faint";
}

export interface FretboardProps {
  numFrets?: number;
  markers: FretboardMarker[];
  onFretClick?: (string: number, fret: number) => void;
  showStringNames?: boolean;
  showFretNumbers?: boolean;
  className?: string;
}

const VARIANT_FILL: Record<NonNullable<FretboardMarker["variant"]>, string> = {
  root: "var(--color-accent)",
  primary: "var(--color-primary)",
  secondary: "var(--color-secondary)",
  faint: "rgba(255,255,255,0.22)",
};

const INLAY_FRETS = [3, 5, 7, 9, 15, 17, 19, 21];

export function Fretboard({
  numFrets = 12,
  markers,
  onFretClick,
  showStringNames = true,
  showFretNumbers = true,
  className,
}: FretboardProps) {
  const W = 60 + numFrets * 64;
  const H = 190;
  const left = 46; // room for open-string column + string names
  const top = 18;
  const bottom = 26;
  const boardH = H - top - bottom;
  const stringGap = boardH / 5;
  const fretW = (W - left - 16) / numFrets;

  /** y for a string index (0 = low E at bottom, 5 = high e at top). */
  const stringY = (s: number) => top + (5 - s) * stringGap;
  /** x of a fret wire (fret f is between wires f-1 and f). */
  const fretX = (f: number) => left + f * fretW;
  /** x where a marker for fret f sits (open notes sit left of the nut). */
  const noteX = (f: number) => (f === 0 ? left - 20 : left + (f - 0.5) * fretW);

  return (
    <div className={cn("overflow-x-auto", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: Math.min(W, 900) }} className="w-full select-none">
        {/* Board background */}
        <rect
          x={left}
          y={top - 6}
          width={numFrets * fretW}
          height={boardH + 12}
          rx={6}
          fill="rgba(255,255,255,0.03)"
          stroke="rgba(255,255,255,0.06)"
        />

        {/* Inlays */}
        {INLAY_FRETS.filter((f) => f <= numFrets).map((f) => (
          <circle key={f} cx={fretX(f) - fretW / 2} cy={top + boardH / 2} r={5} fill="rgba(255,255,255,0.07)" />
        ))}
        {numFrets >= 12 && (
          <>
            <circle cx={fretX(12) - fretW / 2} cy={top + boardH / 2 - stringGap} r={5} fill="rgba(255,255,255,0.07)" />
            <circle cx={fretX(12) - fretW / 2} cy={top + boardH / 2 + stringGap} r={5} fill="rgba(255,255,255,0.07)" />
          </>
        )}

        {/* Nut */}
        <rect x={left - 3} y={top - 6} width={4} height={boardH + 12} rx={2} fill="var(--color-ink-soft)" />

        {/* Fret wires */}
        {Array.from({ length: numFrets }, (_, i) => (
          <line
            key={i}
            x1={fretX(i + 1)}
            y1={top - 6}
            x2={fretX(i + 1)}
            y2={top + boardH + 6}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={1.5}
          />
        ))}

        {/* Strings (thicker = lower) */}
        {Array.from({ length: 6 }, (_, s) => (
          <line
            key={s}
            x1={left - 3}
            y1={stringY(s)}
            x2={left + numFrets * fretW}
            y2={stringY(s)}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth={0.7 + (5 - s) * 0.35}
          />
        ))}

        {/* String names */}
        {showStringNames &&
          Array.from({ length: 6 }, (_, s) => (
            <text
              key={s}
              x={12}
              y={stringY(s) + 3.5}
              fontSize="11"
              fontWeight="600"
              fill="var(--color-ink-faint)"
              textAnchor="middle"
            >
              {STRING_NAMES[s]}
            </text>
          ))}

        {/* Fret numbers */}
        {showFretNumbers &&
          Array.from({ length: numFrets }, (_, i) => (
            <text
              key={i}
              x={fretX(i + 1) - fretW / 2}
              y={H - 8}
              fontSize="10"
              fill="var(--color-ink-faint)"
              textAnchor="middle"
            >
              {i + 1}
            </text>
          ))}

        {/* Click targets */}
        {onFretClick &&
          Array.from({ length: 6 }, (_, s) =>
            Array.from({ length: numFrets + 1 }, (_, f) => (
              <rect
                key={`${s}-${f}`}
                x={f === 0 ? left - 34 : fretX(f - 1) + 1}
                y={stringY(s) - stringGap / 2}
                width={f === 0 ? 30 : fretW - 2}
                height={stringGap}
                fill="transparent"
                className="cursor-pointer hover:fill-white/5"
                onClick={() => onFretClick(s, f)}
              />
            ))
          )}

        {/* Markers */}
        {markers.map((m, i) => {
          if (m.fret > numFrets || m.string < 0 || m.string > 5) return null;
          const fill = VARIANT_FILL[m.variant ?? "primary"];
          const x = noteX(m.fret);
          const y = stringY(m.string);
          const isFaint = m.variant === "faint";
          return (
            <motion.g
              key={`${m.string}-${m.fret}-${i}`}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: Math.min(i * 0.015, 0.4), type: "spring", stiffness: 420, damping: 24 }}
              style={{ pointerEvents: "none" }}
            >
              <circle cx={x} cy={y} r={isFaint ? 8 : 11} fill={fill} />
              {m.label && !isFaint && (
                <text
                  x={x}
                  y={y + 3.5}
                  fontSize="9.5"
                  fontWeight="700"
                  fill={m.variant === "root" ? "#1c1305" : "white"}
                  textAnchor="middle"
                >
                  {m.label}
                </text>
              )}
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
