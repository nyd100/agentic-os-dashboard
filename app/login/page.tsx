import React from "react";
import { Lock, AlertTriangle, Terminal, Sparkles } from "lucide-react";
import { isGoogleOAuthConfigured } from "@/lib/auth";
import { getAppName, getAppSubtitle } from "@/lib/config";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, string> = {
  unauthorized_email:
    "הגישה חסומה. הדשבורד הזה מוגן ומורשה אך ורק עבור החשבון המוגדר.",
  invalid_state: "פג תוקף בקשת ההתחברות (State mismatch). נסה להתחבר שוב.",
  oauth_not_configured:
    "מפתחות Google OAuth או ALLOWED_EMAIL עדיין לא הוגדרו ב-Vercel (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / AUTH_SECRET / ALLOWED_EMAIL).",
  token_exchange_failed: "שגיאה באימות הקוד מול שרתי Google. בדוק את ה-Redirect URI.",
  access_denied: "ההתחברות בוטלה על ידי המשתמש.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  // Only render whitelisted messages; never reflect attacker-controlled text (content spoofing)
  const errorKey = params.error || null;
  const errorText = errorKey
    ? ERROR_MESSAGES[errorKey] || "שגיאת התחברות. נסה שוב."
    : null;
  const oauthReady = isGoogleOAuthConfigured();
  const appName = getAppName();
  const appSubtitle = getAppSubtitle();

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-10 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(56,189,248,0.14),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(16,185,129,0.1),transparent_40%)]" />

      <div className="relative w-full max-w-md rounded-3xl border border-white/[0.09] bg-[#0c0e15]/90 p-8 shadow-2xl shadow-black/70 backdrop-blur-2xl">
        {/* Brand */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/20 via-indigo-500/15 to-emerald-500/20 shadow-lg shadow-sky-500/10">
            <Sparkles className="h-7 w-7 text-sky-300" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-medium text-emerald-300 mb-3">
            <Lock className="h-3 w-3" />
            גישה פרטית מוגנת
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {appName}
          </h1>
          <p className="mt-1 text-sm font-medium text-blue-300">
            {appSubtitle}
          </p>
          <p className="mt-2 text-xs text-slate-400 leading-relaxed">
            ניטור מכסות, תהליכים, תת-סוכנים ואנליטיקס עבור Claude Code, OpenAI Codex, Google Antigravity ו-Cursor IDE.
          </p>
        </div>

        {/* Error notice */}
        {errorText && (
          <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200 leading-relaxed">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorText}</span>
          </div>
        )}

        {/* Google Sign-In Button */}
        <div className="mt-7">
          <a
            href="/api/auth/login"
            className={`flex w-full items-center justify-center gap-3 rounded-2xl px-5 py-3.5 text-sm font-semibold transition-all ${
              oauthReady
                ? "bg-white text-zinc-950 shadow-lg shadow-white/10 hover:bg-zinc-100 active:scale-[0.99]"
                : "border border-white/15 bg-white/5 text-zinc-400 hover:bg-white/10"
            }`}
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>התחבר עם Google ID</span>
          </a>
        </div>

        {!oauthReady && (
          <div className="mt-5 rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4 text-xs text-amber-100/90 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <Terminal className="h-3.5 w-3.5" />
              נדרשת הגדרת Google OAuth ב-Vercel
            </div>
            <p className="text-zinc-300 leading-relaxed">
              הוסף את <code className="font-mono text-amber-200">GOOGLE_CLIENT_ID</code> ו-
              <code className="font-mono text-amber-200">GOOGLE_CLIENT_SECRET</code> ב-Vercel
              והגדר Redirect URI ב-Google Cloud Console לכתובת{" "}
              <code className="font-mono text-sky-300" dir="ltr">
                /api/auth/callback/google
              </code>
              .
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
