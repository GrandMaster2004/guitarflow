import type { Song } from "@/types";
import { FOLK_SONGS } from "./songs-folk";
import { GOSPEL_SONGS } from "./songs-gospel";
import { BALLAD_SONGS } from "./songs-ballads";

/** The full song library, all traditional / public-domain material. */
export const SONGS: Song[] = [...FOLK_SONGS, ...GOSPEL_SONGS, ...BALLAD_SONGS];

export function getSong(slug: string): Song | undefined {
  return SONGS.find((s) => s.slug === slug);
}

/** Distinct genres present in the library, alphabetical. */
export function allGenres(): string[] {
  return [...new Set(SONGS.map((s) => s.genre))].sort();
}
