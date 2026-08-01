"use client";

import { useEffect, useState } from "react";

/**
 * True only after the component has mounted on the client. Use to guard UI
 * derived from localStorage-persisted zustand stores against hydration
 * mismatches — render placeholders until this flips.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
