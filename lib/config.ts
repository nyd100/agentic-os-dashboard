import type { ProviderId } from "./types";

export const ALL_PROVIDERS: readonly ProviderId[] = [
  "claude",
  "codex",
  "antigravity",
  "cursor",
  "gemini-cli",
  "opencode",
] as const;

export const DEFAULT_ENABLED_PROVIDERS: readonly ProviderId[] = [
  "claude",
  "codex",
  "antigravity",
  "cursor",
] as const;

export function getAppName(): string {
  return (process.env.NEXT_PUBLIC_APP_NAME || "Agentic OS").trim() || "Agentic OS";
}

export function getAppSubtitle(): string {
  return (process.env.NEXT_PUBLIC_APP_SUBTITLE || "AI Agent Control Plane").trim() || "AI Agent Control Plane";
}

export function isValidProviderId(val: string): val is ProviderId {
  return (ALL_PROVIDERS as readonly string[]).includes(val);
}

export function parseEnabledProviders(raw?: string | null): ProviderId[] {
  if (!raw || typeof raw !== "string") return [...DEFAULT_ENABLED_PROVIDERS];
  const seen = new Set<ProviderId>();
  for (const part of raw.split(",")) {
    const id = part.trim().toLowerCase();
    if (isValidProviderId(id)) {
      seen.add(id);
    }
  }
  return seen.size > 0 ? [...seen] : [...DEFAULT_ENABLED_PROVIDERS];
}

export function getEnabledProviders(): ProviderId[] {
  return parseEnabledProviders(
    process.env.ENABLED_PROVIDERS || process.env.NEXT_PUBLIC_ENABLED_PROVIDERS
  );
}
