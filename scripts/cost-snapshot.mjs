#!/usr/bin/env node
/**
 * Read-only Cost & Usage Snapshot Safeguard (inspired by CCAM).
 * Usage:
 *   node scripts/cost-snapshot.mjs snapshot --out before.tsv
 *   node scripts/cost-snapshot.mjs compare before.tsv after.tsv [--fail-on-local-change]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

function getArg(args, flag, fallback = "") {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : fallback;
}

async function readAllRows() {
  const dbPath = path.join(
    process.env.AGENTIC_OS_DATA_DIR || path.join(os.homedir(), ".agentic-os"),
    "history.sqlite"
  );
  if (fs.existsSync(dbPath)) {
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(dbPath, { readOnly: true });
      try {
        return db
          .prepare(
            `SELECT id, provider, tokens_total AS tokens, ROUND(estimated_cost_usd, 4) AS cost, substr(last_activity_at, 1, 10) AS date
             FROM sessions_index ORDER BY id ASC`
          )
          .all();
      } finally {
        db.close();
      }
    } catch {
      // fall through to cache
    }
  }
  const cachePath = path.join(projectRoot, ".history-cache.json");
  if (fs.existsSync(cachePath)) {
    const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    return (parsed.recentArchive || []).map((r) => ({
      id: r.id,
      provider: r.provider,
      tokens: r.tokensTotal || 0,
      cost: Math.round((r.estimatedCostUsd || 0) * 10000) / 10000,
      date: String(r.lastActivityAt || "").slice(0, 10),
    }));
  }
  throw new Error("No history.sqlite or .history-cache.json found. Run `npm run index-history` first.");
}

function parseTsv(filePath) {
  const map = new Map();
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean);
  for (let i = 1; i < lines.length; i++) {
    const [id, provider, tokens, cost, date] = lines[i].split("\t");
    if (!id) continue;
    map.set(id, { id, provider, tokens: Number(tokens || 0), cost: Number(cost || 0), date: date || "" });
  }
  return map;
}

const args = process.argv.slice(2);
const cmd = args[0];

if (cmd === "snapshot") {
  const outPath = path.resolve(getArg(args, "--out", "cost-snapshot.tsv"));
  const rows = await readAllRows();
  const lines = ["id\tprovider\ttokens\tcost\tdate"];
  let totalCost = 0;
  let totalTok = 0;
  for (const r of rows) {
    lines.push(`${r.id}\t${r.provider}\t${r.tokens}\t${r.cost}\t${r.date}`);
    totalCost += Number(r.cost || 0);
    totalTok += Number(r.tokens || 0);
  }
  fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
  console.log(`[cost-snapshot] Wrote ${rows.length} rows (tokens=${totalTok}, cost=$${totalCost.toFixed(2)}) -> ${outPath}`);
} else if (cmd === "compare") {
  const beforeFile = args[1];
  const afterFile = args[2];
  const failOnChange = args.includes("--fail-on-local-change");
  if (!beforeFile || !afterFile) {
    console.error("Usage: node scripts/cost-snapshot.mjs compare <before.tsv> <after.tsv> [--fail-on-local-change]");
    process.exit(1);
  }
  const before = parseTsv(path.resolve(beforeFile));
  const after = parseTsv(path.resolve(afterFile));
  let missing = 0;
  let added = 0;
  let drifted = 0;
  for (const [id, b] of before.entries()) {
    const a = after.get(id);
    if (!a) {
      missing++;
      console.log(`  MISSING: ${id} (${b.provider}, $${b.cost})`);
    } else if (a.tokens !== b.tokens || Math.abs(a.cost - b.cost) > 0.005) {
      drifted++;
      console.log(`  DRIFT:   ${id} tokens ${b.tokens}->${a.tokens} cost $${b.cost}->$${a.cost}`);
    }
  }
  for (const id of after.keys()) {
    if (!before.has(id)) added++;
  }
  console.log(`[cost-snapshot] Compare: before=${before.size} after=${after.size} | added=${added} missing=${missing} drifted=${drifted}`);
  if (failOnChange && (missing > 0 || drifted > 0)) {
    process.exit(1);
  }
} else {
  console.log("Usage:\n  node scripts/cost-snapshot.mjs snapshot --out before.tsv\n  node scripts/cost-snapshot.mjs compare before.tsv after.tsv [--fail-on-local-change]");
  process.exit(1);
}
