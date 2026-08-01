import { NextRequest, NextResponse } from "next/server";
import { GUEST_COOKIE, SESSION_COOKIE, verifySession } from "@/lib/server/session";

/** Routes reachable without any session. */
const PUBLIC_PATHS = new Set(["/login", "/register"]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  const isGuest = req.cookies.get(GUEST_COOKIE)?.value === "1";
  const authed = Boolean(session) || isGuest;

  if (PUBLIC_PATHS.has(pathname)) {
    // Already signed in — the auth pages just bounce home.
    if (session) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }

  if (!authed) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    }
    const login = new URL("/login", req.url);
    if (pathname !== "/") login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  // Everything except auth endpoints, Next internals, and static files.
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
