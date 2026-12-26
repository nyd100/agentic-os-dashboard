#!/usr/bin/env node
/**
 * Interactive Setup Wizard for Agentic OS Dashboard.
 * Lets users choose which AI providers to monitor (claude, codex, antigravity, cursor),
 * configures allowed Google email(s), generates cryptographically secure secrets,
 * and writes `.env.local` + `agentic-os.config.json`.
 *
 * Interactive:
 *   npm run setup
 *
 * Non-interactive (CI / automation):
 *   node scripts/setup.mjs --non-interactive --name "My AI OS" --providers claude,codex,cursor --email you@example.com --url https://my-app.vercel.app --interval 15
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const envPath = path.join(projectRoot, ".env.local");
const configPath = path.join(projectRoot, "agentic-os.config.json");

const PROVIDER_CATALOG = [
  { id: "claude", label: "Claude Code (Anthropic)", desc: "5h & weekly OAuth usage + JSONL sessions + subagents" },
  { id: "codex", label: "OpenAI Codex (GPT)", desc: "5h & weekly app-server RPC + sessions" },
  { id: "antigravity", label: "Google Antigravity (Gemini)", desc: "agy CLI usage + credits + sessions + subagents" },
  { id: "cursor", label: "Cursor IDE", desc: "Monthly request quota (local state.vscdb or CURSOR_SESSION_TOKEN) + workspaces" },
];
const VALID_IDS = PROVIDER_CATALOG.map((p) => p.id);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--non-interactive") args.nonInteractive = true;
    else if (a.startsWith("--") && i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      args[a.slice(2)] = argv[++i];
    } else if (a.includes("=")) {
      const idx = a.indexOf("=");
      args[a.slice(2, idx)] = a.slice(idx + 1);
    }
  }
  return args;
}

function readExistingEnv() {
  const map = new Map();
  if (!fs.existsSync(envPath)) return map;
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    map.set(k, v);
  }
  return map;
}

function parseProviderSelection(raw) {
  const s = (raw || "").trim().toLowerCase();
  if (!s || s === "all" || s === "*") return [...VALID_IDS];
  const picked = new Set();
  for (const token of s.split(/[,\s]+/)) {
    if (!token) continue;
    const num = Number(token);
    if (Number.isInteger(num) && num >= 1 && num <= PROVIDER_CATALOG.length) {
      picked.add(PROVIDER_CATALOG[num - 1].id);
    } else if (VALID_IDS.includes(token)) {
      picked.add(token);
    }
  }
  return [...picked];
}

function validateEmails(raw) {
  const list = (raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return [];
  const invalid = list.filter((e) => !EMAIL_RE.test(e));
  if (invalid.length > 0) {
    throw new Error(`Invalid email address(es): ${invalid.join(", ")}`);
  }
  return [...new Set(list)];
}

function formatEnvValue(val) {
  return `"${String(val ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const existing = readExistingEnv();

  let appName = args.name || existing.get("NEXT_PUBLIC_APP_NAME") || "Agentic OS";
  let defaultLocale = (args.locale || existing.get("NEXT_PUBLIC_DEFAULT_LOCALE") || "en").toLowerCase() === "he" ? "he" : "en";
  let providersRaw = args.providers || "";
  let emailRaw = args.email || existing.get("ALLOWED_EMAIL") || "";
  let appUrl = args.url || existing.get("DASHBOARD_SYNC_URL") || "";
  let intervalMin = Number(args.interval || 15);
  let cursorToken = args["cursor-token"] || existing.get("CURSOR_SESSION_TOKEN") || "";

  if (!args.nonInteractive) {
    const rl = readline.createInterface({ input, output });
    try {
      console.log("\n=== Agentic OS Dashboard — Setup Wizard ===\n");

      const nameAns = await rl.question(`1) Dashboard title [${appName}]: `);
      if (nameAns.trim()) appName = nameAns.trim();

      console.log("\n2) Choose which AI providers to monitor:");
      PROVIDER_CATALOG.forEach((p, idx) => {
        console.log(`   [${idx + 1}] ${p.id.padEnd(12)} — ${p.label} (${p.desc})`);
      });
      const provAns = await rl.question(
        `   Enter numbers or IDs separated by commas (e.g. 1,2,4 or all) [all]: `
      );
      providersRaw = provAns.trim() || "all";

      const emailAns = await rl.question(
        `\n3) Allowed Google account email(s) for OAuth login${emailRaw ? ` [${emailRaw}]` : " (required for Vercel auth)"}: `
      );
      if (emailAns.trim()) emailRaw = emailAns.trim();

      const urlAns = await rl.question(
        `\n4) Your deployed Vercel URL (optional, leave blank for local-only)${appUrl ? ` [${appUrl}]` : ""}: `
      );
      if (urlAns.trim()) appUrl = urlAns.trim().replace(/\/+$/, "");

      const intAns = await rl.question(`\n5) Background sync interval in minutes [${intervalMin}]: `);
      if (intAns.trim()) intervalMin = Math.max(5, Math.min(120, Number(intAns.trim()) || 15));

      const chosen = parseProviderSelection(providersRaw);
      if (chosen.includes("cursor")) {
        const curAns = await rl.question(
          `\n6) Optional Cursor WorkosCursorSessionToken cookie (press Enter to auto-read local state.vscdb): `
        );
        if (curAns.trim()) cursorToken = curAns.trim();
      }
    } finally {
      rl.close();
    }
  }

  const enabledProviders = parseProviderSelection(providersRaw || "all");
  if (enabledProviders.length === 0) {
    throw new Error(`No valid providers selected. Valid options: ${VALID_IDS.join(", ")}`);
  }

  const emails = emailRaw ? validateEmails(emailRaw) : [];
  if (args.nonInteractive && emails.length === 0) {
    throw new Error("--email is required in --non-interactive mode.");
  }

  if (appUrl && !/^https?:\/\//i.test(appUrl)) {
    throw new Error(`Invalid deployment URL "${appUrl}". Must start with https:// (or http://localhost).`);
  }
  if (!Number.isFinite(intervalMin) || intervalMin < 5) intervalMin = 15;

  const syncSecret = existing.get("SYNC_SECRET") || crypto.randomBytes(32).toString("hex");
  const authSecret = existing.get("AUTH_SECRET") || crypto.randomBytes(32).toString("hex");
  const widgetToken = existing.get("WIDGET_TOKEN") || crypto.randomBytes(24).toString("hex");

  const nextEnv = new Map(existing);
  nextEnv.set("NEXT_PUBLIC_APP_NAME", appName);
  nextEnv.set("NEXT_PUBLIC_APP_SUBTITLE", existing.get("NEXT_PUBLIC_APP_SUBTITLE") || "AI Agent Control Plane");
  nextEnv.set("NEXT_PUBLIC_DEFAULT_LOCALE", defaultLocale);
  nextEnv.set("ENABLED_PROVIDERS", enabledProviders.join(","));
  nextEnv.set("NEXT_PUBLIC_ENABLED_PROVIDERS", enabledProviders.join(","));
  if (emails.length > 0) nextEnv.set("ALLOWED_EMAIL", emails.join(","));
  nextEnv.set("SYNC_SECRET", syncSecret);
  nextEnv.set("AUTH_SECRET", authSecret);
  nextEnv.set("WIDGET_TOKEN", widgetToken);
  if (appUrl) {
    nextEnv.set("NEXT_PUBLIC_APP_URL", appUrl);
    nextEnv.set("DASHBOARD_SYNC_URL", appUrl);
  }
  nextEnv.set("LOCAL_DEV_BYPASS_AUTH", existing.get("LOCAL_DEV_BYPASS_AUTH") || "true");
  if (cursorToken) nextEnv.set("CURSOR_SESSION_TOKEN", cursorToken);

  const envLines = [
    "# Generated by scripts/setup.mjs — NEVER commit this file!",
    ...[...nextEnv.entries()].map(([k, v]) => `${k}=${formatEnvValue(v)}`),
    "",
  ];
  fs.writeFileSync(envPath, envLines.join("\n"), { encoding: "utf8", mode: 0o600 });

  const cfgObj = {
    appName,
    enabledProviders,
    syncIntervalMinutes: intervalMin,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(configPath, JSON.stringify(cfgObj, null, 2) + "\n", "utf8");

  console.log("\nSetup complete!");
  console.log(`  App Name:          ${appName}`);
  console.log(`  Enabled Providers: ${enabledProviders.join(", ")}`);
  console.log(`  Allowed Email(s):  ${emails.length > 0 ? emails.join(", ") : "(unset — fail-closed until configured)"}`);
  console.log(`  Sync Interval:     every ${intervalMin} min`);
  console.log(`  Written files:     .env.local (gitignored, secrets generated) + agentic-os.config.json (gitignored)`);
  console.log("\nNext steps:");
  console.log("  1. Local preview:  npm run collect && npm run dev   (http://127.0.0.1:3737)");
  console.log("  2. Push env vars:  node scripts/configure-env.mjs   (after linking Vercel + Blob store)");
  console.log("  3. Google OAuth:   Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET (see README.md)");
  console.log(`  4. Windows sync:   powershell -ExecutionPolicy Bypass -File scripts/setup-task.ps1 -IntervalMinutes ${intervalMin}`);
  console.log("");
}

main().catch((err) => {
  console.error("[setup] Error:", err.message);
  process.exit(1);
});
