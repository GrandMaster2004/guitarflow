"use client";

import { Star } from "lucide-react";
import { usePracticeStore } from "@/store/practice";
import { cn } from "@/lib/utils";
import { useMounted } from "./useMounted";

/**
 * Hydration-safe bookmark toggle backed by the practice store.
 * Renders as unbookmarked until mounted so SSR and the first client
 * render agree, then reflects the persisted state.
 */
export function BookmarkStar({
  id,
  name,
  className,
}: {
  /** Bookmark key, e.g. a chord id like "C-major". */
  id: string;
  /** Human-readable name for the aria-label. */
  name?: string;
  className?: string;
}) {
  const mounted = useMounted();
  const bookmarked = usePracticeStore((s) => s.bookmarks.includes(id));
  const toggleBookmark = usePracticeStore((s) => s.toggleBookmark);
  const active = mounted && bookmarked;

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove bookmark for ${name ?? id}` : `Bookmark ${name ?? id}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleBookmark(id);
      }}
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-white/10",
        active ? "text-accent" : "text-ink-faint hover:text-ink-soft",
        className
      )}
    >
      <Star className="h-4 w-4" fill={active ? "currentColor" : "none"} />
    </button>
  );
}
