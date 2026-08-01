import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, toPublicUser } from "@/lib/server/users";
import { verifyPassword } from "@/lib/server/password";
import {
  GUEST_COOKIE,
  SESSION_COOKIE,
  UID_COOKIE,
  sessionCookieOptions,
  signSession,
  uidCookieOptions,
} from "@/lib/server/session";
import { rateLimit, rateLimitReset } from "@/lib/server/rate-limit";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const { email, password } = (body ?? {}) as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rlKey = `login:${ip}:${email.trim().toLowerCase()}`;
  const limited = rateLimit(rlKey, 10, 10 * 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  const user = findUserByEmail(email);
  // Same error for unknown email and wrong password — don't leak which.
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
  }

  rateLimitReset(rlKey);
  const token = await signSession({ sub: user.id, email: user.email, name: user.name });

  const res = NextResponse.json({ user: toPublicUser(user) });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  res.cookies.set(UID_COOKIE, user.id, uidCookieOptions);
  res.cookies.delete(GUEST_COOKIE);
  return res;
}
