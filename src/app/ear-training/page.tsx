"use client";

import { PageHeader } from "@/components/ui";
import { EarTrainingGame } from "@/components/ear-training/EarTrainingGame";

export default function EarTrainingPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={
          <>
            Ear <span className="text-gradient">Training</span>
          </>
        }
        subtitle="Sharpen your musical ear — identify intervals, chord qualities, and progressions by sound alone."
      />
      <EarTrainingGame />
    </div>
  );
}
