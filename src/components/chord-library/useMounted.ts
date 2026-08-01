"use client";

import { useEffect, useState } from "react";

/**
 * True once the component has mounted on the client.
 * Used to guard values coming from localStorage-persisted stores (bookmarks,
 * left-handed mode) that would otherwise mismatch the server-rendered HTML.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  return mounted;
}
