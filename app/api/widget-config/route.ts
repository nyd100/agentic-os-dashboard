import { NextRequest, NextResponse } from "next/server";
import {
  isAuthRequired,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (isAuthRequired()) {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const user = await verifySessionToken(token);
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
  }

  const origin = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, "");
  const widgetToken = process.env.WIDGET_TOKEN || "";

  const webWidgetUrl = widgetToken
    ? `${origin}/widget?token=${encodeURIComponent(widgetToken)}`
    : `${origin}/widget`;

  const apiWidgetUrl = widgetToken
    ? `${origin}/api/widget?token=${encodeURIComponent(widgetToken)}`
    : `${origin}/api/widget`;

  return NextResponse.json({
    configured: Boolean(widgetToken),
    origin,
    webWidgetUrl,
    apiWidgetUrl,
    kwgtFormulas: {
      claude5h: `$wg("${apiWidgetUrl}", json, .claude.fiveHourUsed)$%`,
      claude7d: `$wg("${apiWidgetUrl}", json, .claude.weeklyUsed)$%`,
      codex5h: `$wg("${apiWidgetUrl}", json, .codex.fiveHourUsed)$%`,
      codex7d: `$wg("${apiWidgetUrl}", json, .codex.weeklyUsed)$%`,
      google5h: `$wg("${apiWidgetUrl}", json, .antigravity.gemini5hUsed)$%`,
      google7d: `$wg("${apiWidgetUrl}", json, .antigravity.geminiWeeklyUsed)$%`,
      google3p7d: `$wg("${apiWidgetUrl}", json, .antigravity.thirdPartyWeeklyUsed)$%`,
      cursor5h: `$wg("${apiWidgetUrl}", json, .cursor.fiveHourUsed)$%`,
      cursor7d: `$wg("${apiWidgetUrl}", json, .cursor.weeklyUsed)$%`,
    },
  });
}
