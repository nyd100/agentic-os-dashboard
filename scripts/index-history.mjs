import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = path.resolve(__dirname, "..");

const MAX_LINE_BYTES = 512 * 1024;
const MAX_DAYS_ROLLUP = 365;
const MAX_ARCHIVE_ENTRIES = 350;
const MAX_HOTSPOTS = 25;
const MAX_PROJECTS = 40;
const MAX_SPAWN_TREES = 15;
const QUOTA_RETENTION_DAYS = 90;

function getDataDir() {
  const dir = process.env.AGENTIC_OS_DATA_DIR || path.join(os.homedir(), ".agentic-os");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getHistoryDbPath() {
  return path.join(getDataDir(), "history.sqlite");
}

function parseExtraCodexDirs(extraDirs) {
  if (Array.isArray(extraDirs) && extraDirs.length > 0) return extraDirs;
  const envRaw = process.env.CODEX_EXTRA_DIRS || "";
  if (!envRaw.trim()) return [];
  return envRaw
    .split(path.delimiter)
    .map((s) => s.trim())
    .filter(Boolean);
}

function sanitizeText(text, maxLen = 110) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/[A-Za-z]:\\[^\s"']+/g, "[path]")
    .replace(/\/(?:Users|home|root)\/[^\s"']+/g, "[path]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function extractProjectName(rawPathOrFolder) {
  if (!rawPathOrFolder || typeof rawPathOrFolder !== "string") return "general";
  if (/^[A-Za-z]--/.test(rawPathOrFolder)) {
    const parts = rawPathOrFolder.slice(3).split("-").filter(Boolean);
    return parts.slice(-2).join("-") || rawPathOrFolder;
  }
  const normalized = rawPathOrFolder.replace(/\\/g, "/").replace(/\/+$/, "");
  const segments = normalized.split("/").filter(Boolean);
  return (segments[segments.length - 1] || "general").slice(0, 60);
}

function sanitizeFileLabel(rawFilePath, projectName = "general") {
  if (!rawFilePath || typeof rawFilePath !== "string") return "";
  const normalized = rawFilePath.replace(/\\/g, "/");
  // Strip any drive letter or home prefix, keep at most last 2 segments
  const clean = normalized.replace(/^[A-Za-z]:\//, "").replace(/^\/+/, "");
  const parts = clean.split("/").filter((p) => p && p !== "." && p !== "..");
  if (parts.length === 0) return "";
  const tail = parts.slice(-2).join("/");
  // Double-check no usernames remain in path
  if (/^(Users|home|root)\//i.test(tail)) {
    return `${projectName}/${parts[parts.length - 1]}`.slice(0, 90);
  }
  return tail.slice(0, 90);
}

function estimateCostUsd(model, tokens) {
  const m = String(model || "").toLowerCase();
  let inp = 3.0;
  let out = 15.0;
  let cr = 0.3;
  let cw = 3.75;
  if (m.includes("opus")) {
    inp = 15.0;
    out = 75.0;
    cr = 1.5;
    cw = 18.75;
  } else if (m.includes("haiku") || m.includes("mini") || m.includes("flash") || m.includes("luna")) {
    inp = 0.8;
    out = 4.0;
    cr = 0.08;
    cw = 1.0;
  } else if (m.includes("gpt") || m.includes("codex") || m.includes("o3") || m.includes("o4")) {
    inp = 2.5;
    out = 10.0;
    cr = 0.625;
    cw = 0;
  } else if (m.includes("gemini")) {
    inp = 1.25;
    out = 10.0;
    cr = 0.31;
    cw = 0;
  }
  const usd =
    ((tokens.input || 0) * inp +
      (tokens.output || 0) * out +
      (tokens.cacheRead || 0) * cr +
      (tokens.cacheWrite || 0) * cw +
      (tokens.reasoning || 0) * out) /
    1_000_000;
  return Math.round(usd * 10000) / 10000;
}

function collectFilesRecursive(dir, extFilter, out = [], depth = 0, maxDepth = 4) {
  if (depth > maxDepth || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      collectFilesRecursive(full, extFilter, out, depth + 1, maxDepth);
    } else if (ent.name.endsWith(extFilter)) {
      try {
        const st = fs.statSync(full);
        out.push({ path: full, size: st.size, mtimeMs: st.mtimeMs, birthtimeMs: st.birthtimeMs });
      } catch {
        // skip
      }
    }
  }
  return out;
}

async function openHistoryDb() {
  const sqlite = await import("node:sqlite");
  const DatabaseSync = sqlite.DatabaseSync;
  if (!DatabaseSync) throw new Error("node:sqlite DatabaseSync unavailable");
  const db = new DatabaseSync(getHistoryDbPath());
  db.exec(`
    PRAGMA busy_timeout = 2500;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS indexed_files (
      path TEXT PRIMARY KEY,
      mtime_ms REAL NOT NULL,
      size INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions_index (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      title TEXT NOT NULL,
      project TEXT NOT NULL,
      git_branch TEXT,
      model TEXT,
      started_at TEXT,
      last_activity_at TEXT NOT NULL,
      duration_sec INTEGER DEFAULT 0,
      turns_count INTEGER DEFAULT 0,
      tool_calls_count INTEGER DEFAULT 0,
      error_count INTEGER DEFAULT 0,
      tokens_input INTEGER DEFAULT 0,
      tokens_output INTEGER DEFAULT 0,
      tokens_cache_read INTEGER DEFAULT 0,
      tokens_cache_write INTEGER DEFAULT 0,
      tokens_reasoning INTEGER DEFAULT 0,
      tokens_total INTEGER DEFAULT 0,
      estimated_cost_usd REAL DEFAULT 0,
      subagents_count INTEGER DEFAULT 0,
      parent_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_last_activity ON sessions_index(last_activity_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_provider ON sessions_index(provider);
    CREATE TABLE IF NOT EXISTS spawn_edges (
      parent_id TEXT NOT NULL,
      child_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT DEFAULT 'completed',
      PRIMARY KEY(parent_id, child_id)
    );
    CREATE TABLE IF NOT EXISTS file_hotspots (
      file_key TEXT NOT NULL,
      file_label TEXT NOT NULL,
      project TEXT NOT NULL,
      provider TEXT NOT NULL,
      edits_count INTEGER DEFAULT 0,
      errors_count INTEGER DEFAULT 0,
      last_edited_at TEXT NOT NULL,
      PRIMARY KEY(file_key, provider)
    );
    CREATE TABLE IF NOT EXISTS quota_timeseries (
      t TEXT PRIMARY KEY,
      claude5h REAL,
      claude7d REAL,
      codex5h REAL,
      codex7d REAL,
      agy_gemini5h REAL,
      agy_gemini7d REAL,
      agy_3p5h REAL,
      agy_3p7d REAL,
      cursor5h REAL,
      cursor7d REAL,
      active_sessions INTEGER DEFAULT 0
    );
  `);
  return db;
}

async function parseClaudeJsonlFast(fileInfo) {
  let project = extractProjectName(path.basename(path.dirname(fileInfo.path)));
  let gitBranch = null;
  let model = null;
  let title = "";
  let firstTs = null;
  let lastTs = null;
  let turns = 0;
  let toolCalls = 0;
  let errors = 0;
  let subagents = 0;
  let input = 0;
  let output = 0;
  let cacheRead = 0;
  let cacheWrite = 0;
  const fileEdits = new Map();
  const seenMsgIds = new Set();

  const stream = fs.createReadStream(fileInfo.path, { encoding: "utf8" });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (!line || line.length > MAX_LINE_BYTES) continue;
    // Fast pre-filter before expensive JSON.parse
    const hasSignal =
      line.includes('"usage"') ||
      line.includes('"tool_use"') ||
      line.includes('"is_error":true') ||
      line.includes('"gitBranch"') ||
      line.includes('"type":"user"') ||
      line.includes('"type":"summary"') ||
      line.length < 1536;
    if (!hasSignal) continue;

    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (obj.timestamp && typeof obj.timestamp === "string") {
      if (!firstTs || obj.timestamp < firstTs) firstTs = obj.timestamp;
      if (!lastTs || obj.timestamp > lastTs) lastTs = obj.timestamp;
    }
    if (obj.cwd && typeof obj.cwd === "string") {
      project = extractProjectName(obj.cwd);
    }
    if (obj.gitBranch && typeof obj.gitBranch === "string") {
      gitBranch = obj.gitBranch.slice(0, 80);
    }
    if (obj.type === "summary" && typeof obj.summary === "string" && !title) {
      title = sanitizeText(obj.summary, 110);
    }
    if (obj.type === "user") {
      turns++;
      if (!title && obj.message?.content) {
        const content = obj.message.content;
        const txt =
          typeof content === "string"
            ? content
            : Array.isArray(content)
              ? content.find((c) => c?.type === "text")?.text || ""
              : "";
        const cleaned = sanitizeText(txt, 110);
        if (cleaned && cleaned.length > 3) title = cleaned;
      }
      if (Array.isArray(obj.message?.content)) {
        for (const item of obj.message.content) {
          if (item?.type === "tool_result" && item?.is_error) {
            errors++;
          }
        }
      }
    }
    if (obj.type === "assistant" && obj.message) {
      const msg = obj.message;
      if (msg.model && typeof msg.model === "string") model = msg.model.slice(0, 80);
      if (msg.usage && (!msg.id || !seenMsgIds.has(msg.id))) {
        if (msg.id) seenMsgIds.add(msg.id);
        input += Number(msg.usage.input_tokens || 0);
        output += Number(msg.usage.output_tokens || 0);
        cacheRead += Number(msg.usage.cache_read_input_tokens || 0);
        cacheWrite += Number(msg.usage.cache_creation_input_tokens || 0);
      }
      if (Array.isArray(msg.content)) {
        for (const item of msg.content) {
          if (item?.type === "tool_use") {
            toolCalls++;
            const toolName = String(item.name || "");
            if (toolName === "Task" || toolName === "Agent") subagents++;
            if (
              (toolName === "Write" ||
                toolName === "Edit" ||
                toolName === "MultiEdit" ||
                toolName === "NotebookEdit") &&
              item.input
            ) {
              const rawPath = item.input.file_path || item.input.notebook_path || item.input.path;
              if (typeof rawPath === "string") {
                const label = sanitizeFileLabel(rawPath, project);
                if (label) {
                  const key = `${project}:${label}`.toLowerCase();
                  fileEdits.set(key, {
                    fileKey: key,
                    fileLabel: label,
                    project,
                    edits: (fileEdits.get(key)?.edits || 0) + 1,
                  });
                }
              }
            }
          }
        }
      }
    }
  }

  const baseId = path.basename(fileInfo.path, ".jsonl");
  const lastActivityAt = lastTs || new Date(fileInfo.mtimeMs).toISOString();
  const startedAt = firstTs || new Date(fileInfo.birthtimeMs || fileInfo.mtimeMs).toISOString();
  const durationSec = Math.max(
    0,
    Math.min(86400 * 7, Math.floor((new Date(lastActivityAt).getTime() - new Date(startedAt).getTime()) / 1000))
  );
  const tokensTotal = input + output + cacheRead + cacheWrite;
  const cost = estimateCostUsd(model, { input, output, cacheRead, cacheWrite, reasoning: 0 });

  return {
    session: {
      id: `claude:${baseId}`,
      provider: "claude",
      title: title || `Claude Session ${baseId.slice(0, 8)}`,
      project,
      gitBranch,
      model,
      startedAt,
      lastActivityAt,
      durationSec,
      turnsCount: Math.max(1, turns),
      toolCallsCount: toolCalls,
      errorCount: errors,
      tokensInput: input,
      tokensOutput: output,
      tokensCacheRead: cacheRead,
      tokensCacheWrite: cacheWrite,
      tokensReasoning: 0,
      tokensTotal,
      estimatedCostUsd: cost,
      subagentsCount: subagents,
      parentId: null,
    },
    fileEdits: [...fileEdits.values()],
  };
}

async function indexClaudeArchive(db, getFileMeta, upsertFileMeta, upsertSession, upsertHotspot) {
  const claudeProjectsDir = path.join(os.homedir(), ".claude", "projects");
  if (!fs.existsSync(claudeProjectsDir)) return { scanned: 0, skipped: 0 };

  const files = collectFilesRecursive(claudeProjectsDir, ".jsonl", [], 0, 3);
  let scanned = 0;
  let skipped = 0;

  for (const f of files) {
    // Skip tiny subagent scratch files when indexing top-level sessions, count them lazily
    if (f.size < 120) continue;
    const prev = getFileMeta.get(f.path);
    if (prev && Math.abs(prev.mtime_ms - f.mtimeMs) < 1 && prev.size === f.size) {
      skipped++;
      continue;
    }
    try {
      const { session, fileEdits } = await parseClaudeJsonlFast(f);
      upsertSession.run(
        session.id,
        session.provider,
        session.title,
        session.project,
        session.gitBranch,
        session.model,
        session.startedAt,
        session.lastActivityAt,
        session.durationSec,
        session.turnsCount,
        session.toolCallsCount,
        session.errorCount,
        session.tokensInput,
        session.tokensOutput,
        session.tokensCacheRead,
        session.tokensCacheWrite,
        session.tokensReasoning,
        session.tokensTotal,
        session.estimatedCostUsd,
        session.subagentsCount,
        session.parentId
      );
      for (const ed of fileEdits) {
        upsertHotspot.run(
          ed.fileKey,
          ed.fileLabel,
          ed.project,
          "claude",
          ed.edits,
          0,
          session.lastActivityAt
        );
      }
      upsertFileMeta.run(f.path, f.mtimeMs, f.size, new Date().toISOString());
      scanned++;
    } catch {
      // skip corrupt file
    }
  }
  return { scanned, skipped };
}

async function indexCodexSqlite(db, extraCodexDirs, upsertSession, upsertEdge) {
  const { DatabaseSync } = await import("node:sqlite");
  const codexDirs = [path.join(os.homedir(), ".codex"), ...parseExtraCodexDirs(extraCodexDirs)];
  let threadsCount = 0;
  let edgesCount = 0;

  for (const dir of codexDirs) {
    const stateDbPath = path.join(dir, "state_5.sqlite");
    if (!fs.existsSync(stateDbPath)) continue;
    let cdb;
    try {
      cdb = new DatabaseSync(stateDbPath, { readOnly: true });
      cdb.exec("PRAGMA busy_timeout = 1500;");

      const rows = cdb
        .prepare(
          `SELECT id, created_at_ms, updated_at_ms, created_at, updated_at, cwd, title, preview, first_user_message,
                  git_branch, model, tokens_used, attached_thread_parent_id, agent_role, agent_nickname
           FROM threads`
        )
        .all();

      for (const r of rows) {
        const id = String(r.id || "").trim();
        if (!id) continue;
        const startMs =
          typeof r.created_at_ms === "number" && r.created_at_ms > 0
            ? r.created_at_ms
            : typeof r.created_at === "number" && r.created_at > 0
              ? r.created_at * 1000
              : Date.now();
        const endMs =
          typeof r.updated_at_ms === "number" && r.updated_at_ms > 0
            ? r.updated_at_ms
            : typeof r.updated_at === "number" && r.updated_at > 0
              ? r.updated_at * 1000
              : startMs;
        const startedAt = new Date(startMs).toISOString();
        const lastActivityAt = new Date(endMs).toISOString();
        const durationSec = Math.max(0, Math.min(86400 * 7, Math.floor((endMs - startMs) / 1000)));
        const tokensTotal = Math.max(0, Number(r.tokens_used || 0));
        const model = r.model ? String(r.model).slice(0, 80) : null;
        const estCost = estimateCostUsd(model, {
          input: Math.round(tokensTotal * 0.65),
          output: Math.round(tokensTotal * 0.15),
          cacheRead: Math.round(tokensTotal * 0.2),
          cacheWrite: 0,
          reasoning: 0,
        });
        const titleRaw = r.title || r.preview || r.first_user_message || r.agent_nickname || "";
        const title = sanitizeText(String(titleRaw), 110) || `Codex Thread ${id.slice(0, 8)}`;
        const project = extractProjectName(r.cwd || "general");
        const parentId = r.attached_thread_parent_id ? `codex:${r.attached_thread_parent_id}` : null;

        upsertSession.run(
          `codex:${id}`,
          "codex",
          title,
          project,
          r.git_branch ? String(r.git_branch).slice(0, 80) : null,
          model,
          startedAt,
          lastActivityAt,
          durationSec,
          1,
          0,
          0,
          Math.round(tokensTotal * 0.65),
          Math.round(tokensTotal * 0.15),
          Math.round(tokensTotal * 0.2),
          0,
          0,
          tokensTotal,
          estCost,
          0,
          parentId
        );
        threadsCount++;
      }

      try {
        const edges = cdb
          .prepare(`SELECT parent_thread_id, child_thread_id, status FROM thread_spawn_edges`)
          .all();
        for (const e of edges) {
          if (!e.parent_thread_id || !e.child_thread_id) continue;
          upsertEdge.run(
            `codex:${e.parent_thread_id}`,
            `codex:${e.child_thread_id}`,
            "codex",
            String(e.status || "completed").slice(0, 32)
          );
          edgesCount++;
        }
      } catch {
        // table may not exist in older Codex versions
      }
    } catch {
      // non-fatal: locked or schema mismatch
    } finally {
      try {
        cdb?.close();
      } catch {
        // ignore
      }
    }
  }
  return { threadsCount, edgesCount };
}

async function indexAntigravitySqlite(db, upsertSession, upsertEdge) {
  const { DatabaseSync } = await import("node:sqlite");
  const agyDbPath = path.join(os.homedir(), ".gemini", "antigravity", "conversation_summaries.db");
  if (!fs.existsSync(agyDbPath)) return { conversationsCount: 0, edgesCount: 0 };

  let adb;
  let conversationsCount = 0;
  let edgesCount = 0;
  try {
    adb = new DatabaseSync(agyDbPath, { readOnly: true });
    adb.exec("PRAGMA busy_timeout = 1500;");

    const rows = adb
      .prepare(
        `SELECT conversation_id, title, preview, step_count, last_modified_time, workspace_uris,
                status, parent_conversation_id, agent_name
         FROM conversation_summaries`
      )
      .all();

    for (const r of rows) {
      const id = String(r.conversation_id || "").trim();
      if (!id) continue;
      let lastActivityAt = new Date().toISOString();
      if (r.last_modified_time) {
        const d = new Date(r.last_modified_time);
        if (!Number.isNaN(d.getTime())) lastActivityAt = d.toISOString();
      }
      let project = "general";
      if (r.workspace_uris) {
        try {
          const parsed = JSON.parse(r.workspace_uris);
          const first = Array.isArray(parsed) ? parsed[0] : String(r.workspace_uris);
          if (typeof first === "string") project = extractProjectName(decodeURIComponent(first));
        } catch {
          project = extractProjectName(String(r.workspace_uris).split(",")[0]);
        }
      }
      const title =
        sanitizeText(String(r.title || r.preview || r.agent_name || ""), 110) ||
        `Antigravity · ${id.slice(0, 8)}`;
      const parentId = r.parent_conversation_id
        ? `antigravity:${r.parent_conversation_id}`
        : null;
      const turns = Math.max(1, Number(r.step_count || 1));

      upsertSession.run(
        `antigravity:${id}`,
        "antigravity",
        title,
        project,
        null,
        "gemini",
        lastActivityAt,
        lastActivityAt,
        0,
        turns,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        parentId
      );
      if (parentId) {
        upsertEdge.run(parentId, `antigravity:${id}`, "antigravity", String(r.status || "completed"));
        edgesCount++;
      }
      conversationsCount++;
    }

    try {
      const parents = adb.prepare(`SELECT * FROM conversation_parents`).all();
      for (const p of parents) {
        const parentId = p.parent_conversation_id || p.parent_id;
        const childId = p.conversation_id || p.child_id;
        if (parentId && childId) {
          upsertEdge.run(`antigravity:${parentId}`, `antigravity:${childId}`, "antigravity", "completed");
          edgesCount++;
        }
      }
    } catch {
      // ignore if schema differs
    }
  } catch {
    // non-fatal
  } finally {
    try {
      adb?.close();
    } catch {
      // ignore
    }
  }
  return { conversationsCount, edgesCount };
}

function buildSpawnTrees(db, limit = MAX_SPAWN_TREES) {
  const edgeRows = db
    .prepare(`SELECT parent_id, child_id, provider, status FROM spawn_edges LIMIT 4000`)
    .all();
  if (edgeRows.length === 0) return [];

  const childrenByParent = new Map();
  const childSet = new Set();
  for (const e of edgeRows) {
    childSet.add(e.child_id);
    if (!childrenByParent.has(e.parent_id)) childrenByParent.set(e.parent_id, []);
    childrenByParent.get(e.parent_id).push(e);
  }

  const metaRows = db
    .prepare(
      `SELECT id, provider, title, project, model, last_activity_at, tokens_total, tool_calls_count, error_count
       FROM sessions_index`
    )
    .all();
  const metaMap = new Map(metaRows.map((r) => [r.id, r]));

  const roots = [...childrenByParent.keys()]
    .filter((id) => !childSet.has(id) && metaMap.has(id))
    .map((id) => ({ id, meta: metaMap.get(id), childCount: (childrenByParent.get(id) || []).length }))
    .sort((a, b) => {
      const ta = new Date(a.meta.last_activity_at).getTime();
      const tb = new Date(b.meta.last_activity_at).getTime();
      if (tb !== ta) return tb - ta;
      return b.childCount - a.childCount;
    })
    .slice(0, limit);

  const trees = [];
  for (const root of roots) {
    const nodes = [];
    const visited = new Set();
    const walk = (id, parentId, depth) => {
      if (visited.has(id) || depth > 4 || nodes.length >= 28) return;
      visited.add(id);
      const m = metaMap.get(id);
      const shortId = id.includes(":") ? id.split(":")[1].slice(0, 8) : id.slice(0, 8);
      nodes.push({
        id,
        parentId,
        label: m?.title ? sanitizeText(m.title, 64) : `Agent ${shortId}`,
        role: depth === 0 ? "orchestrator" : "worker",
        model: m?.model || null,
        status: m?.error_count > 2 ? "error" : "completed",
        tokens: m?.tokens_total || 0,
        toolCalls: m?.tool_calls_count || 0,
      });
      const kids = childrenByParent.get(id) || [];
      for (const k of kids) {
        walk(k.child_id, id, depth + 1);
      }
    };
    walk(root.id, null, 0);
    if (nodes.length >= 2) {
      trees.push({
        rootId: root.id,
        provider: root.meta.provider,
        title: sanitizeText(root.meta.title, 80),
        project: root.meta.project,
        lastActivityAt: root.meta.last_activity_at,
        nodes,
      });
    }
  }
  return trees;
}

export function upsertQuotaPoint(db, snapshot) {
  if (!snapshot?.updatedAt || !snapshot?.providers) return;
  const agy = snapshot.providers.antigravity;
  const agyGroups = agy?.groups || [];
  const geminiGroup = agyGroups.find((g) => /gemini/i.test(g.name || g.id));
  const thirdPartyGroup = agyGroups.find((g) => /claude|gpt|3p/i.test(g.name || g.id));

  db.prepare(
    `INSERT OR REPLACE INTO quota_timeseries
     (t, claude5h, claude7d, codex5h, codex7d, agy_gemini5h, agy_gemini7d, agy_3p5h, agy_3p7d, cursor5h, cursor7d, active_sessions)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    snapshot.updatedAt,
    snapshot.providers.claude?.fiveHour?.usedPercent ?? null,
    snapshot.providers.claude?.weekly?.usedPercent ?? null,
    snapshot.providers.codex?.fiveHour?.usedPercent ?? null,
    snapshot.providers.codex?.weekly?.usedPercent ?? null,
    geminiGroup?.fiveHour?.usedPercent ?? null,
    geminiGroup?.weekly?.usedPercent ?? null,
    thirdPartyGroup?.fiveHour?.usedPercent ?? null,
    thirdPartyGroup?.weekly?.usedPercent ?? null,
    snapshot.providers.cursor?.fiveHour?.usedPercent ?? null,
    snapshot.providers.cursor?.weekly?.usedPercent ?? null,
    snapshot.analytics?.activeSessions ?? 0
  );

  // Prune entries older than 90 days
  const cutoffIso = new Date(Date.now() - QUOTA_RETENTION_DAYS * 86400_000).toISOString();
  db.prepare(`DELETE FROM quota_timeseries WHERE t < ?`).run(cutoffIso);
}

function buildPayloadFromDb(db) {
  const countRow = db.prepare(`SELECT COUNT(*) AS c, MIN(last_activity_at) AS minT, MAX(last_activity_at) AS maxT FROM sessions_index`).get();
  const totalIndexedSessions = Number(countRow?.c || 0);
  const cutoff365 = new Date(Date.now() - MAX_DAYS_ROLLUP * 86400_000).toISOString().slice(0, 10);

  // Daily rollups (up to 365 days)
  const dayRows = db
    .prepare(
      `SELECT substr(last_activity_at, 1, 10) AS date, provider, COUNT(*) AS sessions,
              SUM(tokens_total) AS tokens, SUM(estimated_cost_usd) AS cost, SUM(error_count) AS errors
       FROM sessions_index
       WHERE substr(last_activity_at, 1, 10) >= ?
       GROUP BY date, provider
       ORDER BY date ASC`
    )
    .all(cutoff365);

  const dayMap = new Map();
  for (const r of dayRows) {
    if (!r.date || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    let d = dayMap.get(r.date);
    if (!d) {
      d = { date: r.date, sessions: 0, tokens: 0, costUsd: 0, errors: 0, byProvider: {} };
      dayMap.set(r.date, d);
    }
    const sessions = Number(r.sessions || 0);
    const tokens = Number(r.tokens || 0);
    const cost = Math.round(Number(r.cost || 0) * 1000) / 1000;
    const errors = Number(r.errors || 0);
    d.sessions += sessions;
    d.tokens += tokens;
    d.costUsd = Math.round((d.costUsd + cost) * 1000) / 1000;
    d.errors += errors;
    d.byProvider[r.provider] = { sessions, tokens, costUsd: cost };
  }

  // Model efficiency scorecard
  const modelRows = db
    .prepare(
      `SELECT COALESCE(NULLIF(model, ''), 'unknown') AS model, provider,
              COUNT(*) AS sessions, AVG(duration_sec) AS avg_dur,
              SUM(tokens_total) AS tokens, SUM(estimated_cost_usd) AS cost,
              SUM(turns_count) AS turns, SUM(tokens_input) AS tin,
              SUM(tokens_cache_read) AS tcr, SUM(error_count) AS errs,
              SUM(tool_calls_count) AS tools
       FROM sessions_index
       WHERE model IS NOT NULL AND model != ''
       GROUP BY model, provider
       ORDER BY tokens DESC
       LIMIT 35`
    )
    .all();

  const modelScorecard = modelRows.map((r) => {
    const tin = Number(r.tin || 0);
    const tcr = Number(r.tcr || 0);
    const turns = Math.max(1, Number(r.turns || 1));
    const tools = Number(r.tools || 0);
    const errs = Number(r.errs || 0);
    const cost = Number(r.cost || 0);
    return {
      model: String(r.model).slice(0, 80),
      provider: r.provider,
      sessions: Number(r.sessions || 0),
      avgDurationSec: Math.round(Number(r.avg_dur || 0)),
      totalTokens: Number(r.tokens || 0),
      totalCostUsd: Math.round(cost * 100) / 100,
      costPerTurn: Math.round((cost / turns) * 10000) / 10000,
      cacheHitPct: tin + tcr > 0 ? Math.round((tcr / (tin + tcr)) * 100) : 0,
      errorRatePct: tools > 0 ? Math.round((errs / tools) * 1000) / 10 : 0,
    };
  });

  // Project rollups (top 40)
  const projRows = db
    .prepare(
      `SELECT project, GROUP_CONCAT(DISTINCT provider) AS provs, COUNT(*) AS sessions,
              SUM(tokens_total) AS tokens, SUM(estimated_cost_usd) AS cost,
              MAX(last_activity_at) AS last_at
       FROM sessions_index
       GROUP BY project
       ORDER BY tokens DESC, last_at DESC
       LIMIT ?`
    )
    .all(MAX_PROJECTS);

  const projectRollups = projRows.map((r) => ({
    project: String(r.project || "general").slice(0, 60),
    providers: String(r.provs || "").split(",").filter(Boolean),
    sessions: Number(r.sessions || 0),
    tokens: Number(r.tokens || 0),
    costUsd: Math.round(Number(r.cost || 0) * 100) / 100,
    lastActivityAt: r.last_at || new Date().toISOString(),
  }));

  // File hotspots (top 25 sanitized)
  const hotspotRows = db
    .prepare(
      `SELECT file_label AS file, project, provider, edits_count AS edits,
              errors_count AS errors, last_edited_at AS lastEditedAt
       FROM file_hotspots
       ORDER BY edits_count DESC
       LIMIT ?`
    )
    .all(MAX_HOTSPOTS);

  // Recent searchable archive (up to 350)
  const archiveRows = db
    .prepare(
      `SELECT id, provider, title, project, git_branch AS gitBranch, model, last_activity_at AS lastActivityAt,
              duration_sec AS durationSec, turns_count AS turnsCount, tool_calls_count AS toolCallsCount,
              error_count AS errorCount, tokens_total AS tokensTotal,
              estimated_cost_usd AS estimatedCostUsd, subagents_count AS subagentsCount
       FROM sessions_index
       ORDER BY last_activity_at DESC
       LIMIT ?`
    )
    .all(MAX_ARCHIVE_ENTRIES);

  // Quota timeseries (downsampled to hourly buckets)
  const qRows = db
    .prepare(
      `SELECT t, claude5h, claude7d, codex5h, codex7d, agy_gemini5h, agy_gemini7d, agy_3p5h, agy_3p7d, cursor5h, cursor7d, active_sessions
       FROM quota_timeseries
       ORDER BY t ASC`
    )
    .all();
  const hourlyQuota = new Map();
  for (const r of qRows) {
    const hourKey = String(r.t).slice(0, 13);
    hourlyQuota.set(hourKey, {
      t: r.t,
      claude5h: r.claude5h,
      claude7d: r.claude7d,
      codex5h: r.codex5h,
      codex7d: r.codex7d,
      agyGemini5h: r.agy_gemini5h,
      agyGemini7d: r.agy_gemini7d,
      agy3p5h: r.agy_3p5h,
      agy3p7d: r.agy_3p7d,
      cursor5h: r.cursor5h,
      cursor7d: r.cursor7d,
      activeSessions: r.active_sessions,
    });
  }

  const spawnTrees = buildSpawnTrees(db, MAX_SPAWN_TREES);

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    totalIndexedSessions,
    dateRange: {
      earliest: countRow?.minT || null,
      latest: countRow?.maxT || null,
    },
    dailyRollups: [...dayMap.values()].slice(-MAX_DAYS_ROLLUP),
    quotaTimeseries: [...hourlyQuota.values()].slice(-2160),
    modelScorecard,
    projectRollups,
    fileHotspots: hotspotRows,
    recentArchive: archiveRows,
    spawnTrees,
  };
}

export async function indexLocalHistory({
  snapshot = null,
  extraCodexDirs = [],
  projectRoot = defaultProjectRoot,
  writeCacheFile = true,
} = {}) {
  const started = Date.now();
  let db;
  try {
    db = await openHistoryDb();
  } catch (err) {
    console.error("[index-history] node:sqlite unavailable:", err.message);
    return null;
  }

  try {
    const getFileMeta = db.prepare(`SELECT mtime_ms, size FROM indexed_files WHERE path = ?`);
    const upsertFileMeta = db.prepare(
      `INSERT OR REPLACE INTO indexed_files (path, mtime_ms, size, updated_at) VALUES (?, ?, ?, ?)`
    );
    const upsertSession = db.prepare(
      `INSERT OR REPLACE INTO sessions_index (
         id, provider, title, project, git_branch, model, started_at, last_activity_at,
         duration_sec, turns_count, tool_calls_count, error_count,
         tokens_input, tokens_output, tokens_cache_read, tokens_cache_write, tokens_reasoning,
         tokens_total, estimated_cost_usd, subagents_count, parent_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const upsertHotspot = db.prepare(
      `INSERT INTO file_hotspots (file_key, file_label, project, provider, edits_count, errors_count, last_edited_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(file_key, provider) DO UPDATE SET
         edits_count = file_hotspots.edits_count + excluded.edits_count,
         last_edited_at = MAX(file_hotspots.last_edited_at, excluded.last_edited_at)`
    );
    const upsertEdge = db.prepare(
      `INSERT OR REPLACE INTO spawn_edges (parent_id, child_id, provider, status) VALUES (?, ?, ?, ?)`
    );

    const claudeStats = await indexClaudeArchive(db, getFileMeta, upsertFileMeta, upsertSession, upsertHotspot);
    const codexStats = await indexCodexSqlite(db, extraCodexDirs, upsertSession, upsertEdge);
    const agyStats = await indexAntigravitySqlite(db, upsertSession, upsertEdge);

    // Seed any live snapshot sessions (e.g. cursor, gemini-cli, opencode) too
    if (Array.isArray(snapshot?.sessions)) {
      for (const s of snapshot.sessions) {
        if (!s?.id || !s?.provider) continue;
        if (s.provider === "claude" || s.provider === "codex" || s.provider === "antigravity") continue;
        upsertSession.run(
          `${s.provider}:${s.id}`,
          s.provider,
          sanitizeText(s.title, 110) || `${s.provider} session`,
          extractProjectName(s.project),
          s.gitBranch || null,
          s.model || null,
          s.startedAt || s.lastActivityAt,
          s.lastActivityAt,
          s.durationSec || 0,
          s.turnsCount || 1,
          s.toolCallsCount || 0,
          s.errorCount || 0,
          s.tokens?.input || 0,
          s.tokens?.output || 0,
          s.tokens?.cacheRead || 0,
          s.tokens?.cacheWrite || 0,
          s.tokens?.reasoning || 0,
          s.tokens?.total || 0,
          s.estimatedCostUsd || 0,
          Array.isArray(s.subagents) ? s.subagents.length : 0,
          null
        );
      }
    }

    if (snapshot) {
      upsertQuotaPoint(db, snapshot);
    }

    const payload = buildPayloadFromDb(db);
    if (writeCacheFile) {
      try {
        fs.writeFileSync(path.join(projectRoot, ".history-cache.json"), JSON.stringify(payload), "utf8");
      } catch {
        // non-fatal
      }
    }

    const elapsedMs = Date.now() - started;
    if (process.env.INDEX_HISTORY_VERBOSE === "1") {
      console.log(
        `[index-history] ${elapsedMs}ms | total=${payload.totalIndexedSessions} | claude(new=${claudeStats.scanned},cached=${claudeStats.skipped}) | codex=${codexStats.threadsCount}/${codexStats.edgesCount}e | agy=${agyStats.conversationsCount}/${agyStats.edgesCount}e`
      );
    }
    return payload;
  } finally {
    db.close();
  }
}

export function readSpawnTreesFromHistoryDb(limit = 12) {
  let db;
  try {
    const dbPath = getHistoryDbPath();
    if (!fs.existsSync(dbPath)) return [];
    // Dynamic import cannot be used synchronously; rely on .history-cache.json if present
    const cachePath = path.join(defaultProjectRoot, ".history-cache.json");
    if (fs.existsSync(cachePath)) {
      const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      return Array.isArray(parsed?.spawnTrees) ? parsed.spawnTrees.slice(0, limit) : [];
    }
    return [];
  } catch {
    return [];
  } finally {
    try {
      db?.close();
    } catch {
      // ignore
    }
  }
}

// CLI entrypoint
if (
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).toLowerCase()
) {
  let snapshot = null;
  const cachePath = path.join(defaultProjectRoot, ".usage-cache.json");
  if (fs.existsSync(cachePath)) {
    try {
      snapshot = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    } catch {
      // ignore
    }
  }
  const t0 = Date.now();
  process.env.INDEX_HISTORY_VERBOSE = "1";
  const payload = await indexLocalHistory({ snapshot });
  if (payload) {
    const kb = Math.round((JSON.stringify(payload).length / 1024) * 10) / 10;
    console.log(
      `[index-history] Done in ${((Date.now() - t0) / 1000).toFixed(2)}s | payload=${kb} KB | days=${payload.dailyRollups.length} | models=${payload.modelScorecard.length} | hotspots=${payload.fileHotspots.length} | archive=${payload.recentArchive.length} | spawnTrees=${payload.spawnTrees?.length || 0}`
    );
  }
}
