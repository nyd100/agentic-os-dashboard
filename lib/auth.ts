import type { AuthUser } from "./types";

export const SESSION_COOKIE_NAME = "agentic_os_session";
export const OAUTH_STATE_COOKIE_NAME = "agentic_os_oauth_state";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Returns the list of allowed Google account emails configured via ALLOWED_EMAIL or ALLOWED_EMAILS.
 * Fails closed: returns an empty array if unset or invalid, denying all sign-in attempts.
 */
export function getAllowedEmails(): string[] {
  const raw = process.env.ALLOWED_EMAIL || process.env.ALLOWED_EMAILS || "";
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const email = part.trim().toLowerCase();
    if (email && SIMPLE_EMAIL_RE.test(email)) {
      seen.add(email);
    }
  }
  return [...seen];
}

export function getAllowedEmail(): string {
  return getAllowedEmails()[0] || "";
}

export function isEmailAllowed(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowed = getAllowedEmails();
  if (allowed.length === 0) return false; // Fail-closed!
  return allowed.includes(email.trim().toLowerCase());
}

export function isAuthRequired(): boolean {
  // Local bypass is ONLY honoured off-Vercel; the local server is bound to 127.0.0.1
  // (see package.json) so no other machine on the LAN/VPN can reach it.
  if (process.env.LOCAL_DEV_BYPASS_AUTH === "true" && !process.env.VERCEL) {
    return false;
  }
  return (
    process.env.VERCEL === "1" ||
    process.env.AUTH_REQUIRED === "true" ||
    Boolean(process.env.GOOGLE_CLIENT_ID)
  );
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.AUTH_SECRET &&
      getAllowedEmails().length > 0
  );
}

interface SessionPayload {
  email: string;
  name: string;
  picture?: string | null;
  exp: number;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(user: AuthUser): Promise<string> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not configured");

  const payload: SessionPayload = {
    email: user.email.toLowerCase(),
    name: user.name,
    picture: user.picture ?? null,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };

  const enc = new TextEncoder();
  const payloadB64 = base64UrlEncode(enc.encode(JSON.stringify(payload)));
  const key = await getHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  try {
    const enc = new TextEncoder();
    const key = await getHmacKey(secret);
    const sigBytes = base64UrlDecode(sigB64);
    const sigArrayBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigArrayBuffer,
      enc.encode(payloadB64)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(base64UrlDecode(payloadB64));
    const payload = JSON.parse(payloadJson) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!payload.email || !isEmailAllowed(payload.email)) return null;

    return {
      email: payload.email,
      name: payload.name || payload.email,
      picture: payload.picture ?? null,
    };
  } catch {
    return null;
  }
}

export function generateRandomState(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}
