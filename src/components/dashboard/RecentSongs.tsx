"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight, Music, Music2 } from "lucide-react";
import { Card } from "@/components/ui";
import { usePracticeStore } from "@/store/practice";
import { getSong } from "@/lib/data/songs";

/** Real title from the library, falling back to a humanized slug. */
function titleFromSlug(slug: string): string {
  const song = getSong(slug);
  if (song) return song.title;
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function artistFromSlug(slug: string): string | null {
  return getSong(slug)?.artist ?? null;
}

/** Recently practiced songs from the store, linking into the song library. */
export function RecentSongs() {
  const recentSongs = usePracticeStore((s) => s.recentSongs);
  const recent = recentSongs.slice(0, 5);

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">Recently practiced</h2>
        <Link
          href="/songs"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-soft transition-colors hover:text-primary"
          aria-label="Browse all songs"
        >
          All songs
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
          <Music className="mb-3 h-8 w-8 text-ink-faint" />
          <p className="text-sm font-semibold text-ink">No songs yet</p>
          <p className="mt-1 max-w-[220px] text-xs text-ink-faint">
            Songs you practice will show up here for quick access.
          </p>
          <Link
            href="/songs"
            className="glass mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-ink transition-colors hover:bg-white/10"
          >
            Browse songs
          </Link>
        </div>
      ) : (
        <ul className="space-y-1">
          {recent.map((slug) => (
            <li key={slug}>
              <Link
                href={`/songs/${slug}`}
                className="group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-white/5"
                aria-label={`Open song ${titleFromSlug(slug)}`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary/10 text-secondary">
                  <Music2 className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                  {titleFromSlug(slug)}
                  {artistFromSlug(slug) && (
                    <span className="ml-2 text-xs text-ink-faint">{artistFromSlug(slug)}</span>
                  )}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink-soft" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
