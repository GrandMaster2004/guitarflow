"use client";

import { useEffect, useState } from "react";

/**
 * True once the component has mounted on the client.
 * Persisted zustand stores hydrate from localStorage after the first render,
 * so anything derived from them must render behind this guard to avoid
 * server/client hydration mismatches.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
