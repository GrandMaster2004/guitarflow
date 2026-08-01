"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { ProgressionTrainer, TrainerSkeleton } from "@/components/practice/ProgressionTrainer";

export default function PracticePage() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={
          <>
            Progression <span className="text-gradient">Trainer</span>
          </>
        }
        subtitle="Build a chord progression, set your pace, and drill smooth changes until they're automatic."
      />
      <Suspense fallback={<TrainerSkeleton />}>
        <ProgressionTrainer />
      </Suspense>
    </div>
  );
}
