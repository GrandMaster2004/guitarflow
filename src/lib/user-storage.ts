"use client";

/**
 * localStorage adapter that scopes persisted stores to the signed-in user.
 *
 * The server sets a non-sensitive `gf_uid` cookie alongside the httpOnly
 * session cookie. Signed-in users read/write `<key>:<uid>`; guests and
 * signed-out visitors use the bare key, which also preserves any data
 * created before accounts existed. Login/logout perform full navigations,
 * so stores always rehydrate with the right scope.
 */

import type { StateStorage } from "zustand/middleware";

function currentUid(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)gf_uid=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function scopedKey(name: string): string {
  const uid = currentUid();
  return uid ? `${name}:${uid}` : name;
}

export const userScopedStorage: StateStorage = {
  getItem: (name) => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(scopedKey(name));
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(scopedKey(name), value);
  },
  removeItem: (name) => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(scopedKey(name));
  },
};
