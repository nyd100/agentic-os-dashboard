import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const VALID_KINDS = new Set(["decision", "convention", "pitfall", "handoff"]);

function getDataDir() {
  const dir = process.env.AGENTIC_OS_DATA_DIR || path.join(os.homedir(), ".agentic-os");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getDbPath() {
  return path.join(getDataDir(), "ledger.sqlite");
}

function getJsonFallbackPath() {
  return path.join(getDataDir(), "ledger.json");
}

function sanitizeText(val, maxLen = 400) {
  if (!val || typeof val !== "string") return "";
  return val
    .replace(/[A-Za-z]:\\[^\s"']+/g, "[path]")
    .replace(/\/(?:Users|home|root)\/[^\s"']+/g, "[path]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

async function openLedgerDb() {
  try {
    const sqlite = await import("node:sqlite");
    const DatabaseSync = sqlite.DatabaseSync;
    if (!DatabaseSync) return null;
    const db = new DatabaseSync(getDbPath());
    db.exec(`
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS ledger_entries (
        id TEXT PRIMARY KEY,
        project TEXT NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        author_provider TEXT,
        author_model TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ledger_project ON ledger_entries(project, created_at DESC);
    `);
    return db;
  } catch {
    return null;
  }
}

function readJsonFallback() {
  try {
    const p = getJsonFallbackPath();
    if (!fs.existsSync(p)) return [];
    const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonFallback(entries) {
  try {
    fs.writeFileSync(getJsonFallbackPath(), JSON.stringify(entries.slice(0, 500), null, 2), "utf8");
  } catch {
    // non-fatal
  }
}

export async function addLedgerEntry({
  project,
  kind = "decision",
  title,
  content = "",
  authorProvider = null,
  authorModel = null,
}) {
  const cleanProject = String(project || "general").trim().slice(0, 80) || "general";
  const cleanKind = VALID_KINDS.has(kind) ? kind : "decision";
  const cleanTitle = sanitizeText(title, 160);
  const cleanContent = sanitizeText(content, 1800);
  if (!cleanTitle) {
    throw new Error("Ledger entry requires a non-empty title.");
  }

  const entry = {
    id: `ldg_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    project: cleanProject,
    kind: cleanKind,
    title: cleanTitle,
    content: cleanContent,
    authorProvider: authorProvider ? String(authorProvider).slice(0, 32) : undefined,
    authorModel: authorModel ? String(authorModel).slice(0, 80) : null,
    createdAt: new Date().toISOString(),
  };

  const db = await openLedgerDb();
  if (db) {
    try {
      db.prepare(
        `INSERT INTO ledger_entries (id, project, kind, title, content, author_provider, author_model, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        entry.id,
        entry.project,
        entry.kind,
        entry.title,
        entry.content,
        entry.authorProvider ?? null,
        entry.authorModel ?? null,
        entry.createdAt
      );
      return entry;
    } finally {
      db.close();
    }
  }

  const existing = readJsonFallback();
  existing.unshift(entry);
  writeJsonFallback(existing);
  return entry;
}

export async function listLedgerEntries(project = null, limit = 25) {
  const cap = Math.max(1, Math.min(200, Number(limit) || 25));
  const db = await openLedgerDb();
  if (db) {
    try {
      const rows = project
        ? db
            .prepare(
              `SELECT id, project, kind, title, content, author_provider AS authorProvider, author_model AS authorModel, created_at AS createdAt
               FROM ledger_entries WHERE project = ? ORDER BY created_at DESC LIMIT ?`
            )
            .all(String(project), cap)
        : db
            .prepare(
              `SELECT id, project, kind, title, content, author_provider AS authorProvider, author_model AS authorModel, created_at AS createdAt
               FROM ledger_entries ORDER BY created_at DESC LIMIT ?`
            )
            .all(cap);
      return rows.map((r) => ({
        id: r.id,
        project: r.project,
        kind: r.kind,
        title: r.title,
        content: r.content,
        ...(r.authorProvider ? { authorProvider: r.authorProvider } : {}),
        authorModel: r.authorModel ?? null,
        createdAt: r.createdAt,
      }));
    } finally {
      db.close();
    }
  }

  const all = readJsonFallback();
  const filtered = project ? all.filter((e) => e.project === project) : all;
  return filtered.slice(0, cap);
}

export async function getLedgerSummary(limit = 25) {
  const rows = await listLedgerEntries(null, limit);
  return rows.map(({ content: _content, ...rest }) => rest);
}

export async function formatLedgerContext(project, limit = 12) {
  const rows = await listLedgerEntries(project, limit);
  if (rows.length === 0) return "";
  const lines = rows.map(
    (r) => `- [${r.kind.toUpperCase()}] ${r.title}${r.content ? `: ${r.content}` : ""}`
  );
  return `Shared Project Ledger (${project}):\n${lines.join("\n")}`;
}

function getArg(args, name, fallback = "") {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

// CLI entrypoint
if (
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).toLowerCase()
) {
  const args = process.argv.slice(2);
  const cmd = args[0] || "list";
  if (cmd === "add") {
    const project = getArg(args, "--project", path.basename(process.cwd()));
    const kind = getArg(args, "--kind", "decision");
    const title = getArg(args, "--title", args[1] && !args[1].startsWith("--") ? args[1] : "");
    const content = getArg(args, "--content", "");
    const authorProvider = getArg(args, "--provider", "") || null;
    const authorModel = getArg(args, "--model", "") || null;
    if (!title) {
      console.error('Usage: npm run ledger -- add --project <name> --kind decision|convention|pitfall|handoff --title "<title>" [--content "<details>"]');
      process.exit(1);
    }
    const created = await addLedgerEntry({ project, kind, title, content, authorProvider, authorModel });
    console.log(JSON.stringify(created, null, 2));
  } else if (cmd === "context") {
    const project = getArg(args, "--project", args[1] || path.basename(process.cwd()));
    console.log(await formatLedgerContext(project));
  } else {
    const project = getArg(args, "--project", args[1] && !args[1].startsWith("--") ? args[1] : "") || null;
    const entries = await listLedgerEntries(project, 30);
    if (args.includes("--json")) {
      console.log(JSON.stringify(entries, null, 2));
    } else if (entries.length === 0) {
      console.log("No ledger entries yet.");
    } else {
      for (const e of entries) {
        console.log(`[${e.kind}] (${e.project}) ${e.title} — ${e.createdAt.slice(0, 16)}`);
        if (e.content) console.log(`  ${e.content}`);
      }
    }
  }
}
