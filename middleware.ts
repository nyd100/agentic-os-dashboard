import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always allow static assets, PWA manifest/icon, login page, auth endpoints, and token-gated widget routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth") ||
    pathname === "/login" ||
    pathname === "/widget" ||
    pathname === "/api/widget" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/icon") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  // POST /api/usage and POST /api/history use Bearer SYNC_SECRET authentication (handled inside route handlers)
  if ((pathname === "/api/usage" || pathname === "/api/history") && req.method === "POST") {
    return NextResponse.next();
  }

  if (!isAuthRequired()) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  if (!user) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/api/usage",
    "/api/history",
    "/api/attention-ack",
    "/api/preferences",
    "/api/widget-config",
    "/login",
  ],
};
