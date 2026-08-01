"use client";

import { PageHeader } from "@/components/ui";
import { Metronome } from "@/components/metronome/Metronome";

export default function MetronomePage() {
  return (
    <div>
      <PageHeader
        title="Metronome"
        subtitle="Rock-solid timing with accents, subdivisions and tap tempo. Press Space to start and stop."
      />
      <Metronome />
    </div>
  );
}
