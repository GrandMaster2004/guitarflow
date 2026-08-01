/**
 * Stateless JWT sessions in an httpOnly cookie.
 * This module is edge-safe (used by middleware) — no Node-only imports.
 */

import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "gf_session";
/** Non-sensitive user-id cookie readable by client JS — scopes localStorage per user. */
export const UID_COOKIE = "gf_uid";
export const GUEST_COOKIE = "gf_guest";

export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
}

function secretKey(): Uint8Array {
  const raw =
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV !== "production"
      ? "guitarflow-dev-secret-change-me-in-production"
      : "");
  if (!raw) {
    throw new Error("AUTH_SECRET must be set in production (see .env.example)");
  }
  return new TextEncoder().encode(raw);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ email: payload.email, name: payload.name })
    .setSubject(payload.sub)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(secretKey());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : "",
      name: typeof payload.name === "string" ? payload.name : "",
    };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE_SEC,
};

/** Same attributes but readable by client JS (no httpOnly). */
export const uidCookieOptions = {
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MAX_AGE_SEC,
};
