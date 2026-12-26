import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  isGoogleOAuthConfigured,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySessionToken(token);

  return NextResponse.json({
    authenticated: Boolean(user),
    authRequired: isAuthRequired(),
    oauthConfigured: isGoogleOAuthConfigured(),
    user,
  });
}
