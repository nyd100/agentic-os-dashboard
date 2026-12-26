import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  isEmailAllowed,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

function timingSafeStateMatch(a: string | null, b: string | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(req: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/login?error=oauth_not_configured", req.url));
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");
  const expectedState = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (oauthError) {
    const safeError = oauthError === "access_denied" ? "access_denied" : "oauth_error";
    const errRes = NextResponse.redirect(new URL(`/login?error=${safeError}`, req.url));
    errRes.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return errRes;
  }

  if (!code || !timingSafeStateMatch(state, expectedState)) {
    const errRes = NextResponse.redirect(new URL("/login?error=invalid_state", req.url));
    errRes.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return errRes;
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const redirectUri = `${origin.replace(/\/+$/, "")}/api/auth/callback/google`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/login?error=token_exchange_failed", req.url));
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      return NextResponse.redirect(new URL("/login?error=missing_access_token", req.url));
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });

    if (!userRes.ok) {
      return NextResponse.redirect(new URL("/login?error=userinfo_failed", req.url));
    }

    const profile = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    const email = (profile.email || "").trim().toLowerCase();

    if (!profile.email_verified || !isEmailAllowed(email)) {
      const deniedRes = NextResponse.redirect(
        new URL(`/login?error=unauthorized_email`, req.url)
      );
      deniedRes.cookies.delete(OAUTH_STATE_COOKIE_NAME);
      deniedRes.cookies.delete(SESSION_COOKIE_NAME);
      return deniedRes;
    }

    const sessionToken = await signSessionToken({
      email,
      name: profile.name || email,
      picture: profile.picture || null,
    });

    const okRes = NextResponse.redirect(new URL("/", req.url));
    okRes.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    okRes.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: req.nextUrl.protocol === "https:" || process.env.VERCEL === "1",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return okRes;
  } catch {
    return NextResponse.redirect(new URL("/login?error=callback_exception", req.url));
  }
}
