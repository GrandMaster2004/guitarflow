"use client";

/**
 * SVG chord diagram (vertical chord-chart style).
 * Strings run left (6th, low E) to right (1st, high e); mirrored when leftHanded.
 */

import { motion } from "framer-motion";
import type { ChordVoicing } from "@/lib/music/chords";
import { fretToPc, mod12 } from "@/lib/music/theory";
import { cn } from "@/lib/utils";

const NUM_FRET_ROWS = 5;

export interface ChordDiagramProps {
  voicing: ChordVoicing;
  /** Root pitch class — root notes get the accent color. */
  rootPc?: number;
  showFingers?: boolean;
  leftHanded?: boolean;
  className?: string;
  /** Animate dots in (staggered). */
  animate?: boolean;
}

export function ChordDiagram({
  voicing,
  rootPc,
  showFingers = true,
  leftHanded = false,
  className,
  animate = true,
}: ChordDiagramProps) {
  const W = 110;
  const H = 132;
  const left = 20;
  const right = 12;
  const top = 26;
  const bottom = 10;
  const gridW = W - left - right;
  const gridH = H - top - bottom;
  const stringGap = gridW / 5;
  const fretGap = gridH / NUM_FRET_ROWS;

  const stringX = (s: number) => {
    const idx = leftHanded ? 5 - s : s;
    return left + idx * stringGap;
  };
  const fretY = (row: number) => top + row * fretGap; // row 0 = nut line

  const base = voicing.baseFret;
  const showNut = base === 1;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn("select-none", className)}
      role="img"
      aria-label="Chord diagram"
    >
      {/* Base fret label */}
      {!showNut && (
        <text
          x={left - 8}
          y={fretY(0) + fretGap / 2 + 3}
          fontSize="9"
          fill="var(--color-ink-faint)"
          textAnchor="middle"
          fontWeight="600"
        >
          {base}
        </text>
      )}

      {/* Nut or top fret line */}
      <line
        x1={stringX(leftHanded ? 5 : 0)}
        y1={fretY(0)}
        x2={stringX(leftHanded ? 0 : 5)}
        y2={fretY(0)}
        stroke={showNut ? "var(--color-ink)" : "rgba(255,255,255,0.25)"}
        strokeWidth={showNut ? 3.5 : 1}
        strokeLinecap="round"
      />

      {/* Frets */}
      {Array.from({ length: NUM_FRET_ROWS }, (_, i) => (
        <line
          key={i}
          x1={left}
          y1={fretY(i + 1)}
          x2={left + gridW}
          y2={fretY(i + 1)}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={1}
        />
      ))}

      {/* Strings */}
      {Array.from({ length: 6 }, (_, s) => (
        <line
          key={s}
          x1={stringX(s)}
          y1={fretY(0)}
          x2={stringX(s)}
          y2={fretY(NUM_FRET_ROWS)}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth={leftHanded ? 0.8 + (5 - s) * 0.18 : 0.8 + (5 - s) * 0.18}
        />
      ))}

      {/* Barres */}
      {voicing.barres.map((b, i) => {
        const row = b.fret - base + 1;
        if (row < 1 || row > NUM_FRET_ROWS) return null;
        const y = fretY(row) - fretGap / 2;
        const x1 = stringX(leftHanded ? b.toString : b.fromString);
        const x2 = stringX(leftHanded ? b.fromString : b.toString);
        return (
          <motion.rect
            key={`barre-${i}`}
            initial={animate ? { opacity: 0, scaleX: 0.6 } : false}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ delay: 0.05, duration: 0.25 }}
            x={Math.min(x1, x2) - 6.5}
            y={y - 6.5}
            width={Math.abs(x2 - x1) + 13}
            height={13}
            rx={6.5}
            fill="var(--color-primary)"
            opacity={0.92}
          />
        );
      })}

      {/* Markers above nut + finger dots */}
      {voicing.frets.map((fret, s) => {
        const x = stringX(s);
        if (fret === -1) {
          return (
            <text key={s} x={x} y={top - 8} fontSize="10" fill="var(--color-ink-faint)" textAnchor="middle" fontWeight="700">
              ×
            </text>
          );
        }
        if (fret === 0) {
          const isRoot = rootPc !== undefined && fretToPc(s, 0) === mod12(rootPc);
          return (
            <circle
              key={s}
              cx={x}
              cy={top - 11}
              r={4}
              fill="none"
              stroke={isRoot ? "var(--color-accent)" : "var(--color-ink-soft)"}
              strokeWidth={1.5}
            />
          );
        }
        const row = fret - base + 1;
        if (row < 1 || row > NUM_FRET_ROWS) return null;
        const y = fretY(row) - fretGap / 2;
        const isRoot = rootPc !== undefined && fretToPc(s, fret) === mod12(rootPc);
        const inBarre = voicing.barres.some(
          (b) => b.fret === fret && s >= b.fromString && s <= b.toString && voicing.fingers[s] === b.finger
        );
        const finger = voicing.fingers[s];
        return (
          <g key={s}>
            {!inBarre && (
              <motion.circle
                initial={animate ? { scale: 0, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.06 + s * 0.035, type: "spring", stiffness: 400, damping: 22 }}
                cx={x}
                cy={y}
                r={7}
                fill={isRoot ? "var(--color-accent)" : "var(--color-primary)"}
              />
            )}
            {showFingers && finger > 0 && (
              <text
                x={x}
                y={y + 3.2}
                fontSize="8.5"
                fontWeight="700"
                fill={inBarre ? "white" : isRoot ? "#1c1305" : "white"}
                textAnchor="middle"
              >
                {finger}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
