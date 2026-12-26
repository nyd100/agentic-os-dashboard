import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { discoverAvailableModels } from "./discover-models.mjs";
import { addLedgerEntry, listLedgerEntries } from "./ledger.mjs";
import { loadMission, runWorkerProcess, saveMission } from "./orchestrator.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = path.resolve(__dirname, "..");

const ALLOWED_WORKSPACES = (process.env.AGENTIC_ALLOWED_WORKSPACES || "")
  .split(path.delimiter)
  .map((s) => s.trim())
  .filter(Boolean)
  .map((p) => path.resolve(p).toLowerCase());

function isWorkspaceAllowed(targetDir) {
  const resolved = path.resolve(targetDir).toLowerCase();
  if (ALLOWED_WORKSPACES.length === 0) {
    // Default safely to current working directory tree
    const cwd = path.resolve(process.cwd()).toLowerCase();
    return resolved === cwd || resolved.startsWith(cwd + path.sep);
  }
  return ALLOWED_WORKSPACES.some((w) => resolved === w || resolved.startsWith(w + path.sep));
}

function loadCachedProviders() {
  const cachePath = path.join(defaultProjectRoot, ".usage-cache.json");
  if (!fs.existsSync(cachePath)) return {};
  try {
    return JSON.parse(fs.readFileSync(cachePath, "utf8"))?.providers || {};
  } catch {
    return {};
  }
}

const TOOLS = [
  {
    name: "list_available_models",
    description:
      "Discover all locally installed AI CLI models (Claude Code, Codex, Antigravity, Gemini CLI, Cursor, OpenCode) along with live 5h/weekly remaining quotas.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_plan_dag",
    description: "Register a structured multi-agent mission DAG so it appears live in the Agentic OS dashboard.",
    inputSchema: {
      type: "object",
      required: ["id", "project", "goal", "nodes", "edges"],
      properties: {
        id: { type: "string" },
        project: { type: "string" },
        goal: { type: "string" },
        policy: { type: "string", enum: ["worktree-pr", "plan-only"] },
        orchestratorModel: { type: "string" },
        nodes: { type: "array" },
        edges: { type: "array" },
      },
    },
  },
  {
    name: "spawn_worker",
    description:
      "Delegate a sub-task to an allowlisted local CLI agent provider (claude, codex, gemini-cli, antigravity) inside an allowed workspace directory.",
    inputSchema: {
      type: "object",
      required: ["provider", "prompt"],
      properties: {
        provider: { type: "string", enum: ["claude", "codex", "gemini-cli", "antigravity"] },
        model: { type: "string" },
        prompt: { type: "string" },
        cwd: { type: "string" },
        policy: { type: "string", enum: ["plan-only", "worktree-pr"] },
        timeoutMin: { type: "number" },
      },
    },
  },
  {
    name: "get_mission_status",
    description: "Read the current status and node outputs of a local mission DAG by missionId.",
    inputSchema: {
      type: "object",
      required: ["missionId"],
      properties: { missionId: { type: "string" } },
    },
  },
  {
    name: "read_project_ledger",
    description: "Read shared project decisions, conventions, pitfalls, and handoffs from the local SQLite ledger.",
    inputSchema: {
      type: "object",
      properties: {
        project: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "write_project_ledger",
    description: "Record a shared decision, convention, pitfall, or handoff into the local SQLite ledger.",
    inputSchema: {
      type: "object",
      required: ["project", "kind", "title"],
      properties: {
        project: { type: "string" },
        kind: { type: "string", enum: ["decision", "convention", "pitfall", "handoff"] },
        title: { type: "string" },
        content: { type: "string" },
        authorProvider: { type: "string" },
        authorModel: { type: "string" },
      },
    },
  },
];

async function handleToolCall(name, args = {}) {
  switch (name) {
    case "list_available_models": {
      const models = discoverAvailableModels({ snapshotProviders: loadCachedProviders() });
      return { content: [{ type: "text", text: JSON.stringify({ models }, null, 2) }] };
    }
    case "create_plan_dag": {
      const now = new Date().toISOString();
      const mission = saveMission({
        id: String(args.id || `msn_${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, ""),
        project: String(args.project || "general").slice(0, 80),
        goal: String(args.goal || "").slice(0, 500),
        policy: args.policy === "plan-only" ? "plan-only" : "worktree-pr",
        status: "planned",
        startedAt: now,
        updatedAt: now,
        orchestratorModel: String(args.orchestratorModel || "auto").slice(0, 80),
        guardrails: { maxCostUsd: 5, maxTurns: 25, timeoutMin: 20, oracleEnabled: true },
        budgetUsedUsd: 0,
        nodes: Array.isArray(args.nodes) ? args.nodes.slice(0, 20) : [],
        edges: Array.isArray(args.edges) ? args.edges.slice(0, 40) : [],
        oracleVerdict: null,
      });
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, missionId: mission.id }) }] };
    }
    case "spawn_worker": {
      const provider = String(args.provider || "");
      if (!["claude", "codex", "gemini-cli", "antigravity"].includes(provider)) {
        return { isError: true, content: [{ type: "text", text: `Disallowed provider: ${provider}` }] };
      }
      const cwd = path.resolve(args.cwd || process.cwd());
      if (!isWorkspaceAllowed(cwd)) {
        return { isError: true, content: [{ type: "text", text: "Workspace path is outside allowed workspaces." }] };
      }
      const res = await runWorkerProcess({
        provider,
        modelId: args.model ? String(args.model) : undefined,
        prompt: String(args.prompt || ""),
        cwd,
        policy: args.policy === "worktree-pr" ? "worktree-pr" : "plan-only",
        timeoutMin: Math.min(30, Math.max(1, Number(args.timeoutMin) || 10)),
      });
      return {
        isError: !res.ok,
        content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
      };
    }
    case "get_mission_status": {
      const mission = loadMission(String(args.missionId || ""));
      if (!mission) {
        return { isError: true, content: [{ type: "text", text: "Mission not found." }] };
      }
      return { content: [{ type: "text", text: JSON.stringify(mission, null, 2) }] };
    }
    case "read_project_ledger": {
      const entries = await listLedgerEntries(args.project || null, args.limit || 20);
      return { content: [{ type: "text", text: JSON.stringify({ entries }, null, 2) }] };
    }
    case "write_project_ledger": {
      const entry = await addLedgerEntry({
        project: args.project,
        kind: args.kind,
        title: args.title,
        content: args.content || "",
        authorProvider: args.authorProvider || null,
        authorModel: args.authorModel || null,
      });
      return { content: [{ type: "text", text: JSON.stringify(entry, null, 2) }] };
    }
    default:
      return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
  }
}

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    sendError(null, -32700, "Parse error");
    return;
  }

  const { id, method, params } = req;
  try {
    if (method === "initialize") {
      sendResponse(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "agentic-os-bridge", version: "2.0.0" },
      });
    } else if (method === "notifications/initialized") {
      // no response required for notifications
    } else if (method === "ping") {
      sendResponse(id, {});
    } else if (method === "tools/list") {
      sendResponse(id, { tools: TOOLS });
    } else if (method === "tools/call") {
      const out = await handleToolCall(params?.name, params?.arguments || {});
      sendResponse(id, out);
    } else if (id !== undefined) {
      sendError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (id !== undefined) sendError(id, -32603, err.message || "Internal error");
  }
});
