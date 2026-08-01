"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Clock3, Guitar, KeyRound, Music, Search, SearchX, Sparkles } from "lucide-react";
import { PageHeader, Card, Badge, Segmented, EmptyState, Button } from "@/components/ui";
import { SONGS, allGenres } from "@/lib/data/songs";
import { usePracticeStore } from "@/store/practice";
import type { Song } from "@/types";

type DifficultyFilter = "all" | Song["difficulty"];
type SortKey = "popularity" | "title" | "difficulty";

const DIFF_ORDER: Record<Song["difficulty"], number> = { beginner: 0, intermediate: 1, advanced: 2 };
const DIFF_COLOR: Record<Song["difficulty"], "success" | "accent" | "danger"> = {
  beginner: "success",
  intermediate: "accent",
  advanced: "danger",
};

function SongCard({ song, index }: { song: Song; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.4), duration: 0.35, ease: "easeOut" }}
    >
      <Link href={`/songs/${song.slug}`} className="block h-full">
        <Card className="group h-full transition-colors hover:bg-white/[0.07]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-display text-lg font-bold group-hover:text-primary-soft">
                {song.title}
              </h3>
              <p className="mt-0.5 text-sm text-ink-faint">{song.artist}</p>
            </div>
            <Badge color={DIFF_COLOR[song.difficulty]}>{song.difficulty}</Badge>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-soft">
            <span className="inline-flex items-center gap-1">
              <Music className="h-3.5 w-3.5 text-ink-faint" /> {song.genre}
            </span>
            <span className="inline-flex items-center gap-1">
              <KeyRound className="h-3.5 w-3.5 text-ink-faint" /> {song.key}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3.5 w-3.5 text-ink-faint" /> {song.tempo} BPM · {song.timeSignature}
            </span>
            <span className="inline-flex items-center gap-1">
              <Guitar className="h-3.5 w-3.5 text-ink-faint" />
              {song.capo > 0 ? `Capo ${song.capo}` : "No capo"}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {song.chords.slice(0, 5).map((c) => (
              <span
                key={c}
                className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary-soft ring-1 ring-primary/20"
              >
                {c}
              </span>
            ))}
            {song.chords.length > 5 && (
              <span className="px-1 py-0.5 text-xs text-ink-faint">+{song.chords.length - 5}</span>
            )}
          </div>

          <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/5" aria-hidden>
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary/70 to-secondary/70"
              style={{ width: `${song.popularity}%` }}
              title={`Popularity ${song.popularity}/100`}
            />
          </div>
        </Card>
      </Link>
    </motion.div>
  );
}

export default function SongsPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("all");
  const [genre, setGenre] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("popularity");

  const chordMastery = usePracticeStore((s) => s.chordMastery);
  const genres = useMemo(allGenres, []);

  const readyForYou = useMemo(() => {
    if (!mounted) return [];
    const known = new Set(Object.keys(chordMastery));
    if (known.size === 0) return [];
    return SONGS.filter((s) => s.chords.every((c) => known.has(c))).slice(0, 4);
  }, [mounted, chordMastery]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = SONGS.filter((s) => {
      if (q && !`${s.title} ${s.artist}`.toLowerCase().includes(q)) return false;
      if (difficulty !== "all" && s.difficulty !== difficulty) return false;
      if (genre !== "all" && s.genre !== genre) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (sort === "popularity") return b.popularity - a.popularity;
      if (sort === "title") return a.title.localeCompare(b.title);
      return DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty];
    });
  }, [query, difficulty, genre, sort]);

  return (
    <div>
      <PageHeader
        title="Song Library"
        subtitle="Classic songs with chords over lyrics — transpose, find capo positions, and play along."
      />

      {readyForYou.length > 0 && (
        <Card className="mb-6 border-success/20 bg-success/[0.06]">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-success">
            <Sparkles className="h-4 w-4" /> Ready for you — you already know every chord in these
          </div>
          <div className="flex flex-wrap gap-2">
            {readyForYou.map((s) => (
              <Link
                key={s.slug}
                href={`/songs/${s.slug}`}
                className="rounded-xl bg-white/5 px-3 py-1.5 text-sm font-semibold text-ink hover:bg-white/10"
              >
                {s.title}
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs or artists…"
            aria-label="Search songs"
            className="glass h-10 w-full rounded-xl pl-9 pr-3 text-sm text-ink placeholder:text-ink-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <Segmented
          options={[
            { value: "all" as const, label: "All levels" },
            { value: "beginner" as const, label: "Beginner" },
            { value: "intermediate" as const, label: "Intermediate" },
            { value: "advanced" as const, label: "Advanced" },
          ]}
          value={difficulty}
          onChange={setDifficulty}
        />
        <Segmented
          options={[{ value: "all", label: "All genres" }, ...genres.map((g) => ({ value: g, label: g }))]}
          value={genre}
          onChange={setGenre}
        />
        <Segmented
          options={[
            { value: "popularity" as const, label: "Popular" },
            { value: "title" as const, label: "A–Z" },
            { value: "difficulty" as const, label: "Easiest" },
          ]}
          value={sort}
          onChange={setSort}
        />
      </div>

      <p className="mb-4 text-sm text-ink-faint" aria-live="polite">
        {results.length} {results.length === 1 ? "song" : "songs"}
      </p>

      {results.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-10 w-10" />}
          title="No songs match"
          description="Try a different search or clear the filters."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setDifficulty("all");
                setGenre("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((s, i) => (
            <SongCard key={s.slug} song={s} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
