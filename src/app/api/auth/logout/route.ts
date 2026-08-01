import { NextResponse } from "next/server";
import { GUEST_COOKIE, SESSION_COOKIE, UID_COOKIE } from "@/lib/server/session";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(UID_COOKIE);
  res.cookies.delete(GUEST_COOKIE);
  return res;
}
