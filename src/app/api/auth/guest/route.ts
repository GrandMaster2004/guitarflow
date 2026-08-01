import { NextResponse } from "next/server";
import { GUEST_COOKIE, SESSION_COOKIE, UID_COOKIE, sessionCookieOptions } from "@/lib/server/session";

/** Start a guest session — full app access, data stays in this browser only. */
export async function POST() {
  const res = NextResponse.json({ guest: true });
  res.cookies.set(GUEST_COOKIE, "1", sessionCookieOptions);
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(UID_COOKIE);
  return res;
}
