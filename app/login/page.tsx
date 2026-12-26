import React from "react";
import { isGoogleOAuthConfigured } from "@/lib/auth";
import { getAppName, getAppSubtitle } from "@/lib/config";
import LoginClient from "./LoginClient";

export const dynamic = "force-dynamic";

const ALLOWED_ERROR_KEYS = new Set([
  "unauthorized_email",
  "invalid_state",
  "oauth_not_configured",
  "token_exchange_failed",
  "access_denied",
  "oauth_error",
]);

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  // Pass only a whitelisted error key into the client component (prevents spoofing / reflection)
  const rawError = params.error || null;
  const errorKey = rawError
    ? ALLOWED_ERROR_KEYS.has(rawError)
      ? rawError
      : "unknown_error"
    : null;

  return (
    <LoginClient
      errorKey={errorKey}
      oauthReady={isGoogleOAuthConfigured()}
      appName={getAppName()}
      appSubtitle={getAppSubtitle()}
    />
  );
}
