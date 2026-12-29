#!/usr/bin/env node
/**
 * Agentic OS Dashboard — Health & Setup Doctor
 * Checks local prerequisites, providers, env keys (never prints secret values!),
 * caches, Vercel link status, and background sync scheduler.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const envPath = path.join(projectRoot, ".env.local");

function readEnvKeys() {
  const keys = new Set();
  const vals = new Map();
  if (!fs.existsSync(envPath)) return { exists: false, keys, vals };
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (v) {
      keys.add(k);
      // Only expose non-secret metadata flags
      if (k === "DASHBOARD_SYNC_URL" || k === "ENABLED_PROVIDERS" || k === "NEXT_PUBLIC_DEFAULT_LOCALE") {
        vals.set(k, v);
      }
    }
  }
  return { exists: true, keys, vals };
}

function cmdExists(cmd) {
  try {
    const r = spawnSync(process.platform === "win32" ? "where.exe" : "which", [cmd], {
      stdio: "ignore",
      windowsHide: true,
      timeout: 3000,
    });
    return r.status === 0;
  } catch {
    return false;
  }
}

function getCursorDbPath() {
  const home = os.homedir();
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), "Cursor", "User", "globalStorage", "state.vscdb");
  }
  if (process.platform === "darwin") {
    return path.join(home, "Library", "Application Support", "Cursor", "User", "globalStorage", "state.vscdb");
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "Cursor", "User", "globalStorage", "state.vscdb");
}

function checkBackgroundSync() {
  if (process.platform === "win32") {
    for (const tn of ["Agentic-OS-Sync", "AI-Usage-Dashboard-Sync"]) {
      const r = spawnSync("schtasks", ["/Query", "/TN", tn], {
        stdio: "ignore",
        windowsHide: true,
        timeout: 4000,
      });
      if (r.status === 0) return { ok: true, detail: `Windows Task Scheduler (${tn})` };
    }
    return { ok: false, detail: "No scheduled task found (run `npm run setup` or `scripts/setup-task.ps1`)" };
  }
  if (process.platform === "darwin") {
    const p = path.join(os.homedir(), "Library", "LaunchAgents", "com.agentic-os.sync.plist");
    return fs.existsSync(p)
      ? { ok: true, detail: `macOS LaunchAgent (${p})` }
      : { ok: false, detail: "No LaunchAgent found (run `npm run setup`)" };
  }
  const r = spawnSync("crontab", ["-l"], { encoding: "utf8", timeout: 4000 });
  if (r.status === 0 && (r.stdout || "").includes("sync.mjs")) {
    return { ok: true, detail: "Linux crontab entry found" };
  }
  return { ok: false, detail: "No cron entry found (run `npm run setup`)" };
}

function ok(msg) { console.log(`  [✓] ${msg}`); }
function warn(msg) { console.log(`  [!] ${msg}`); }
function fail(msg) { console.log(`  [✗] ${msg}`); }

console.log("\n==============================================================");
console.log("   Agentic OS Dashboard — Setup & Health Doctor");
console.log("==============================================================\n");

const major = Number(process.versions.node.split(".")[0]);
console.log("Runtime:");
if (major >= 22) ok(`Node.js v${process.versions.node} (node:sqlite supported)`);
else if (major >= 20) warn(`Node.js v${process.versions.node} (upgrade to 22+ for SQLite History Lake & Cursor auto-read)`);
else fail(`Node.js v${process.versions.node} is too old — install Node.js 22+`);

console.log("\nDetected AI Tools:");
const home = os.homedir();
const checks = [
  { name: "Claude Code", found: fs.existsSync(path.join(home, ".claude", ".credentials.json")) || cmdExists("claude") },
  { name: "OpenAI Codex", found: fs.existsSync(path.join(home, ".codex")) || cmdExists("codex") },
  { name: "Google Antigravity", found: fs.existsSync(path.join(home, ".gemini", "antigravity")) || cmdExists("agy") },
  { name: "Cursor IDE", found: fs.existsSync(getCursorDbPath()) || cmdExists("cursor") },
  { name: "Gemini CLI", found: cmdExists("gemini") || fs.existsSync(path.join(home, ".gemini", "tmp")) },
  { name: "OpenCode", found: cmdExists("opencode") },
];
let foundAny = 0;
for (const c of checks) {
  if (c.found) { foundAny++; ok(`${c.name} detected`); }
  else console.log(`  [ ] ${c.name} (not detected)`);
}
if (foundAny === 0) warn("No local AI tools detected — sign into at least one provider CLI.");

console.log("\nConfiguration (.env.local):");
const env = readEnvKeys();
if (!env.exists) {
  fail(".env.local missing — run `npm run setup -- --express` (30s local) or `npm run setup`");
} else {
  for (const k of ["SYNC_SECRET", "AUTH_SECRET", "WIDGET_TOKEN"]) {
    if (env.keys.has(k)) ok(`${k} is set`);
    else fail(`${k} missing (run \`npm run setup\`)`);
  }
  if (env.keys.has("ALLOWED_EMAIL")) ok("ALLOWED_EMAIL is set (fail-closed OAuth allowlist ready)");
  else warn("ALLOWED_EMAIL not set (required only for Vercel deployment)");
  if (env.vals.has("DASHBOARD_SYNC_URL")) ok(`DASHBOARD_SYNC_URL = ${env.vals.get("DASHBOARD_SYNC_URL")}`);
  else warn("DASHBOARD_SYNC_URL not set (local-only mode)");
  if (env.vals.has("ENABLED_PROVIDERS")) ok(`ENABLED_PROVIDERS = ${env.vals.get("ENABLED_PROVIDERS")}`);
  const hasRedis =
    (env.keys.has("KV_REST_API_URL") && env.keys.has("KV_REST_API_TOKEN")) ||
    (env.keys.has("UPSTASH_REDIS_REST_URL") && env.keys.has("UPSTASH_REDIS_REST_TOKEN"));
  if (hasRedis) ok("Upstash Redis REST env vars present locally");
  else console.log("  [ ] Upstash Redis REST vars not in .env.local (optional locally; required on Vercel)");
}

console.log("\nCloud & Sync:");
const vercelLinked = fs.existsSync(path.join(projectRoot, ".vercel", "project.json"));
const hasVercel = cmdExists("vercel");
if (vercelLinked) ok("Vercel project linked (.vercel/project.json found)");
else warn("Not linked to Vercel yet (optional: run `npx vercel link`)");
if (hasVercel) ok("Vercel CLI installed globally");
else warn("Vercel CLI not global (setup uses `npx vercel` automatically)");

const syncInfo = checkBackgroundSync();
if (syncInfo.ok) ok(`Background sync: ${syncInfo.detail}`);
else warn(`Background sync: ${syncInfo.detail}`);

console.log("\nLocal Data Caches:");
const usageCache = path.join(projectRoot, ".usage-cache.json");
const histCache = path.join(projectRoot, ".history-cache.json");
const histDb = path.join(process.env.AGENTIC_OS_DATA_DIR || path.join(home, ".agentic-os"), "history.sqlite");
if (fs.existsSync(usageCache)) {
  const ageMin = Math.round((Date.now() - fs.statSync(usageCache).mtimeMs) / 60000);
  ok(`.usage-cache.json exists (updated ${ageMin}m ago)`);
} else {
  warn(".usage-cache.json missing — run `npm run collect`");
}
if (fs.existsSync(histCache) || fs.existsSync(histDb)) {
  ok(`History Lake initialized (${fs.existsSync(histDb) ? "history.sqlite" : ".history-cache.json"})`);
} else {
  warn("History Lake not indexed yet — run `npm run index-history`");
}

console.log("\nDone.\n");
