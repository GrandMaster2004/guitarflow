import { NextRequest, NextResponse } from "next/server";
import { GUEST_COOKIE, SESSION_COOKIE, verifySession } from "@/lib/server/session";
import { findUserById, toPublicUser } from "@/lib/server/users";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    const session = await verifySession(token);
    if (session) {
      // Confirm the account still exists (sessions are stateless JWTs).
      const user = findUserById(session.sub);
      if (user) return NextResponse.json({ user: toPublicUser(user) });
    }
  }
  if (req.cookies.get(GUEST_COOKIE)?.value === "1") {
    return NextResponse.json({ guest: true });
  }
  // 200 with an empty user: this endpoint is a session probe, and signed-out
  // is a normal answer — a 401 would log console noise on the auth pages.
  return NextResponse.json({ user: null, guest: false });
}
