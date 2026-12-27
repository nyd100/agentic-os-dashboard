import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const envPath = path.join(projectRoot, ".env.local");

let envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";

function getExisting(key) {
  for (const l of envText.split(/\r?\n/)) {
    if (l.startsWith(key + "=")) {
      return l.slice(key.length + 1).trim().replace(/^["']|["']$/g, "");
    }
  }
  return null;
}

function upsertLocal(key, val) {
  const line = `${key}="${val}"`;
  const lines = envText.split(/\r?\n/);
  let replaced = false;
  const updated = lines.map((l) => {
    if (l.startsWith(key + "=")) {
      replaced = true;
      return line;
    }
    return l;
  });
  if (!replaced) updated.push(line);
  envText = updated.filter((l, i, arr) => i < arr.length - 1 || l !== "").join("\n") + "\n";
}

const allowedEmail = (process.env.ALLOWED_EMAIL || getExisting("ALLOWED_EMAIL") || "").trim().toLowerCase();
if (!allowedEmail) {
  console.error(
    "[configure-env] Missing ALLOWED_EMAIL. Run `npm run setup` first or set ALLOWED_EMAIL in .env.local."
  );
  process.exit(1);
}

const appName = (process.env.NEXT_PUBLIC_APP_NAME || getExisting("NEXT_PUBLIC_APP_NAME") || "Agentic OS").trim();
const defaultLocale = (
  process.env.NEXT_PUBLIC_DEFAULT_LOCALE ||
  getExisting("NEXT_PUBLIC_DEFAULT_LOCALE") ||
  "en"
).trim().toLowerCase() === "he" ? "he" : "en";
const enabledProviders = (
  process.env.ENABLED_PROVIDERS ||
  getExisting("ENABLED_PROVIDERS") ||
  "claude,codex,antigravity,cursor"
).trim();

const syncSecret = getExisting("SYNC_SECRET") || crypto.randomBytes(32).toString("hex");
const authSecret = getExisting("AUTH_SECRET") || crypto.randomBytes(32).toString("hex");
const widgetToken = getExisting("WIDGET_TOKEN") || crypto.randomBytes(24).toString("hex");

upsertLocal("SYNC_SECRET", syncSecret);
upsertLocal("AUTH_SECRET", authSecret);
upsertLocal("WIDGET_TOKEN", widgetToken);
upsertLocal("ALLOWED_EMAIL", allowedEmail);
upsertLocal("NEXT_PUBLIC_APP_NAME", appName);
upsertLocal("NEXT_PUBLIC_DEFAULT_LOCALE", defaultLocale);
upsertLocal("ENABLED_PROVIDERS", enabledProviders);
upsertLocal("NEXT_PUBLIC_ENABLED_PROVIDERS", enabledProviders);
upsertLocal("LOCAL_DEV_BYPASS_AUTH", "true");
fs.writeFileSync(envPath, envText, { encoding: "utf8", mode: 0o600 });

function hasGlobalVercel() {
  try {
    const tool = process.platform === "win32" ? "where.exe" : "which";
    return spawnSync(tool, ["vercel"], { stdio: "ignore", windowsHide: true, timeout: 3000 }).status === 0;
  } catch {
    return false;
  }
}

const useGlobalVercel = hasGlobalVercel();

function pushVercelEnv(key, val, sensitive = true) {
  const prefix = useGlobalVercel ? [] : ["--yes", "vercel"];
  const bin = useGlobalVercel ? "vercel" : "npx";
  const args = [
    ...prefix,
    "env",
    "add",
    key,
    "production,preview",
    "--force",
    "--yes",
    sensitive ? "--sensitive" : "--no-sensitive",
  ];
  const cmd = process.platform === "win32" ? "cmd.exe" : bin;
  const finalArgs = process.platform === "win32" ? ["/d", "/c", bin, ...args] : args;
  execFileSync(cmd, finalArgs, {
    cwd: projectRoot,
    input: `${val}\n`,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

const appUrl = (process.env.NEXT_PUBLIC_APP_URL || getExisting("NEXT_PUBLIC_APP_URL") || "").trim();

pushVercelEnv("SYNC_SECRET", syncSecret, true);
pushVercelEnv("AUTH_SECRET", authSecret, true);
pushVercelEnv("WIDGET_TOKEN", widgetToken, true);
pushVercelEnv("ALLOWED_EMAIL", allowedEmail, false);
pushVercelEnv("NEXT_PUBLIC_APP_NAME", appName, false);
pushVercelEnv("NEXT_PUBLIC_DEFAULT_LOCALE", defaultLocale, false);
pushVercelEnv("ENABLED_PROVIDERS", enabledProviders, false);
pushVercelEnv("NEXT_PUBLIC_ENABLED_PROVIDERS", enabledProviders, false);
if (appUrl) pushVercelEnv("NEXT_PUBLIC_APP_URL", appUrl, false);

console.log(
  `Configured secrets, ALLOWED_EMAIL, NEXT_PUBLIC_APP_NAME (${appName}), NEXT_PUBLIC_DEFAULT_LOCALE (${defaultLocale}), and ENABLED_PROVIDERS (${enabledProviders}) in .env.local and Vercel (production + preview).`
);
