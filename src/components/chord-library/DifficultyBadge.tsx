"use client";

import { Badge } from "@/components/ui";
import type { Difficulty } from "@/lib/music/chords";
import { cn } from "@/lib/utils";

const DIFFICULTY_COLOR: Record<Difficulty, "success" | "accent" | "danger"> = {
  beginner: "success",
  intermediate: "accent",
  advanced: "danger",
};

export function DifficultyBadge({
  difficulty,
  className,
}: {
  difficulty: Difficulty;
  className?: string;
}) {
  return (
    <Badge color={DIFFICULTY_COLOR[difficulty]} className={cn("capitalize", className)}>
      {difficulty}
    </Badge>
  );
}
