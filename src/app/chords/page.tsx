"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Search, SearchX } from "lucide-react";
import { getAllChords, type Difficulty } from "@/lib/music/chords";
import { chordSymbol, prefersFlat } from "@/lib/music/theory";
import { Button, Card, EmptyState, PageHeader, Segmented } from "@/components/ui";
import { useSettingsStore } from "@/store/settings";
import { ChordCard } from "@/components/chord-library/ChordCard";
import { KeyChordsHelper } from "@/components/chord-library/KeyChordsHelper";
import { RootPills } from "@/components/chord-library/RootPills";
import { useMounted } from "@/components/chord-library/useMounted";

const PAGE_SIZE = 60;

type CategoryFilter = "all" | "basic" | "seventh" | "suspended" | "extended" | "altered" | "power";
type DifficultyFilter = "all" | Difficulty;

const CATEGORY_OPTIONS: { value: CategoryFilter; label: React.ReactNode }[] = [
  { value: "all", label: "All" },
  { value: "basic", label: "Basic" },
  { value: "seventh", label: "Seventh" },
  { value: "suspended", label: "Suspended" },
  { value: "extended", label: "Extended" },
  { value: "altered", label: "Altered" },
  { value: "power", label: "Power" },
];

const DIFFICULTY_OPTIONS: { value: DifficultyFilter; label: React.ReactNode }[] = [
  { value: "all", label: "All" },
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

export default function ChordLibraryPage() {
  const mounted = useMounted();
  const leftHandedSetting = useSettingsStore((s) => s.leftHanded);
  const leftHanded = mounted && leftHandedSetting;

  const allChords = useMemo(() => getAllChords(), []);

  /** Precomputed lowercase haystack per chord id for the search box. */
  const haystacks = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allChords) {
      const altSymbol = chordSymbol(c.rootPc, c.quality, !prefersFlat(c.rootPc));
      map.set(
        c.id,
        `${c.symbol} ${altSymbol} ${c.qualityName} ${c.quality} ${c.notes.join(" ")}`.toLowerCase()
      );
    }
    return map;
  }, [allChords]);

  const [query, setQuery] = useState("");
  const [root, setRoot] = useState<number | "all">("all");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, root, category, difficulty]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allChords.filter((c) => {
      if (root !== "all" && c.rootPc !== root) return false;
      if (category !== "all" && c.category !== category) return false;
      if (difficulty !== "all" && c.difficulty !== difficulty) return false;
      if (q && !(haystacks.get(c.id) ?? "").includes(q)) return false;
      return true;
    });
  }, [allChords, haystacks, query, root, category, difficulty]);

  const clearFilters = () => {
    setQuery("");
    setRoot("all");
    setCategory("all");
    setDifficulty("all");
  };

  const hasActiveFilters =
    query.trim() !== "" || root !== "all" || category !== "all" || difficulty !== "all";

  return (
    <div>
      <PageHeader
        title="Chord Library"
        subtitle={`${allChords.length} chords across every root and flavor — search, filter, and open any chord for voicings, audio, and hands-on tips.`}
      />

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
      >
        <Card className="space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Search chords — try "Am7", "sus" or "power"'
              aria-label="Search chords"
              className="glass h-11 w-full rounded-xl pl-10 pr-4 text-sm text-ink placeholder:text-ink-faint"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
              Root
            </div>
            <RootPills value={root} onChange={setRoot} includeAll label="Filter by root note" />
          </div>

          <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
            <div className="min-w-0 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                Type
              </div>
              <div className="max-w-full overflow-x-auto pb-0.5">
                <Segmented options={CATEGORY_OPTIONS} value={category} onChange={setCategory} />
              </div>
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                Level
              </div>
              <div className="max-w-full overflow-x-auto pb-0.5">
                <Segmented options={DIFFICULTY_OPTIONS} value={difficulty} onChange={setDifficulty} />
              </div>
            </div>
          </div>
        </Card>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: 0.12 }}
        className="mt-5"
      >
        <KeyChordsHelper />
      </motion.section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">
          {hasActiveFilters ? "Results" : "All chords"}
        </h2>
        <p className="text-sm text-ink-faint" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "chord" : "chords"}
          {filtered.length > visible ? ` · showing first ${visible}` : ""}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<SearchX className="h-10 w-10" />}
            title="No chords match"
            description="Try a different search term or loosen the root, type, or level filters."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear all filters
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5">
            {filtered.slice(0, visible).map((c, i) => (
              <ChordCard key={c.id} chord={c} leftHanded={leftHanded} index={i} />
            ))}
          </div>
          {filtered.length > visible && (
            <div className="mt-6 flex justify-center">
              <Button
                variant="secondary"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                aria-label={`Show ${Math.min(PAGE_SIZE, filtered.length - visible)} more chords`}
              >
                <ChevronDown className="h-4 w-4" />
                Show {Math.min(PAGE_SIZE, filtered.length - visible)} more
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
