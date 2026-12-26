#!/usr/bin/env node
/**
 * Zero-network terminal statusline for Agentic OS Dashboard.
 * Reads `.usage-cache.json` directly in <30ms.
 *
 * Usage:
 *   npm run statusline
 *   node scripts/statusline.mjs --plain
 *   node scripts/statusline.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cachePath = path.resolve(__dirname, "..", ".usage-cache.json");
const args = new Set(process.argv.slice(2));
const plain = args.has("--plain") || !process.stdout.isTTY;
const jsonMode = args.has("--json");

const LABELS = {
  claude: "Claude",
  codex: "GPT",
  antigravity: "AGY",
  cursor: "Cursor",
  "gemini-cli": "GeminiCLI",
  opencode: "OpenCode",
};

function shortReset(iso) {
  if (!iso) return "";
  const diffSec = Math.floor((new Date(iso).getTime() - Date.now()) / 1000);
  if (Number.isNaN(diffSec) || diffSec <= 0) return "now";
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (d > 0) return `${d}d${h}h`;
  if (h > 0) return `${h}h${m}m`;
  return `${Math.max(1, m)}m`;
}

function colorize(pct, text) {
  if (plain) return text;
  if (pct === null) return `\x1b[90m${text}\x1b[0m`;
  if (pct >= 85) return `\x1b[31m${text}\x1b[0m`;
  if (pct >= 65) return `\x1b[33m${text}\x1b[0m`;
  return `\x1b[32m${text}\x1b[0m`;
}

if (!fs.existsSync(cachePath)) {
  if (jsonMode) console.log(JSON.stringify({ ok: false, error: "no_cache" }));
  else console.log("Agentic OS: no cache yet (run `npm run collect`)");
  process.exit(0);
}

const snap = JSON.parse(fs.readFileSync(cachePath, "utf8"));
const entries = [];

for (const [id, p] of Object.entries(snap.providers || {})) {
  if (!p) continue;
  let bucket = p.fiveHour;
  if (id === "antigravity" && Array.isArray(p.groups) && p.groups.length > 0) {
    const gem = p.groups.find((g) => /gemini/i.test(g.name || g.id)) || p.groups[0];
    bucket = gem?.fiveHour || p.fiveHour;
  }
  const used = p.status === "ok" && typeof bucket?.usedPercent === "number" ? Math.round(bucket.usedPercent) : null;
  const reset = p.status === "ok" ? shortReset(bucket?.resetsAt) : "";
  entries.push({
    id,
    label: LABELS[id] || id,
    status: p.status,
    used5h: used,
    resetIn: reset || null,
  });
}

if (jsonMode) {
  console.log(JSON.stringify({ updatedAt: snap.updatedAt, providers: entries }, null, 2));
  process.exit(0);
}

const parts = entries.map((e) => {
  if (e.status !== "ok") return colorize(null, `${e.label}: ${e.status}`);
  if (e.used5h === null) return `${e.label}: --`;
  const r = e.resetIn ? ` (${e.resetIn})` : "";
  return colorize(e.used5h, `${e.label} ${e.used5h}%${r}`);
});

const ageMin = Math.max(0, Math.floor((Date.now() - new Date(snap.updatedAt).getTime()) / 60000));
console.log(`${parts.join(" | ")}  [${ageMin}m ago]`);
