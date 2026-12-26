import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import {
  detectInstalledClis,
  discoverAvailableModels,
  formatModelsTable,
  pickBestAutoModel,
} from "./discover-models.mjs";
import { addLedgerEntry, formatLedgerContext } from "./ledger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = path.resolve(__dirname, "..");

function getMissionsDir() {
  const dir = path.join(
    process.env.AGENTIC_OS_DATA_DIR || path.join(os.homedir(), ".agentic-os"),
    "missions"
  );
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveMission(mission) {
  mission.updatedAt = new Date().toISOString();
  const safeId = String(mission.id).replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = path.join(getMissionsDir(), `${safeId}.json`);
  fs.writeFileSync(filePath, JSON.stringify(mission, null, 2), "utf8");
  return mission;
}

export function loadMission(missionId) {
  const safeId = String(missionId).replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = path.join(getMissionsDir(), `${safeId}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function listRecentMissions(limit = 15) {
  const dir = getMissionsDir();
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const full = path.join(dir, f);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);

  const out = [];
  for (const f of files) {
    try {
      out.push(JSON.parse(fs.readFileSync(f.full, "utf8")));
    } catch {
      // skip corrupt file
    }
  }
  return out;
}

function getArg(args, name, fallback = "") {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

function parseModelSpec(spec, models, role, excludeProvider = null) {
  const clean = String(spec || "auto").trim();
  if (!clean || clean.toLowerCase() === "none") return null;
  if (clean.toLowerCase() === "auto") {
    return pickBestAutoModel(models, role, excludeProvider);
  }
  const idxNum = Number(clean);
  if (Number.isInteger(idxNum) && idxNum >= 1 && idxNum <= models.length) {
    return models[idxNum - 1];
  }
  const colonIdx = clean.indexOf(":");
  if (colonIdx > 0) {
    const prov = clean.slice(0, colonIdx).toLowerCase();
    const modelId = clean.slice(colonIdx + 1);
    const exact = models.find(
      (m) => m.provider.toLowerCase() === prov && m.id.toLowerCase() === modelId.toLowerCase()
    );
    if (exact) return exact;
    const provMatch = models.find((m) => m.provider.toLowerCase() === prov);
    if (provMatch) {
      return { ...provMatch, id: modelId, label: modelId };
    }
  }
  const byId = models.find((m) => m.id.toLowerCase() === clean.toLowerCase());
  return byId || null;
}

function isGitRepo(dir) {
  try {
    const out = execFileSync("git", ["-C", dir, "rev-parse", "--is-inside-work-tree"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out === "true";
  } catch {
    return false;
  }
}

function createGitWorktree(repoDir, missionId, nodeId) {
  const safeMission = missionId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeNode = nodeId.replace(/[^a-zA-Z0-9_-]/g, "");
  const branch = `agent/${safeMission}/${safeNode}`;
  const wtRoot = path.join(repoDir, ".agentic-worktrees");
  fs.mkdirSync(wtRoot, { recursive: true });
  const wtDir = path.join(wtRoot, `${safeMission}-${safeNode}`);
  execFileSync("git", ["-C", repoDir, "worktree", "add", "-b", branch, wtDir, "HEAD"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  return { wtDir, branch };
}

function getWorktreeDiffStat(wtDir) {
  try {
    const stat = execFileSync("git", ["-C", wtDir, "diff", "--stat"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const status = execFileSync("git", ["-C", wtDir, "status", "--short"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return [stat, status].filter(Boolean).join("\n").slice(0, 1200) || "No file changes";
  } catch {
    return "Diff unavailable";
  }
}

function buildCliInvocation(provider, modelId, prompt, policy, clis) {
  const bin = clis[provider];
  if (!bin) throw new Error(`CLI not installed for provider: ${provider}`);

  const safePrompt = String(prompt).slice(0, 24_000);
  const args = [];
  if (provider === "claude") {
    args.push("-p", safePrompt, "--output-format", "text");
    if (modelId) args.push("--model", modelId);
    if (policy === "plan-only") args.push("--permission-mode", "plan");
  } else if (provider === "codex") {
    args.push("exec");
    if (modelId && !modelId.includes(" ")) args.push("--model", modelId);
    if (policy === "plan-only") args.push("--sandbox", "read-only");
    else args.push("--sandbox", "workspace-write");
    args.push(safePrompt);
  } else if (provider === "gemini-cli") {
    args.push("-p", safePrompt);
    if (modelId) args.push("-m", modelId);
  } else if (provider === "antigravity") {
    args.push("--prompt", safePrompt);
  } else {
    throw new Error(`Provider ${provider} does not have a headless CLI adapter yet.`);
  }

  // Safely invoke .ps1 / .cmd shims on Windows without string-concatenated shell injection
  if (process.platform === "win32" && bin.toLowerCase().endsWith(".ps1")) {
    return { cmd: "pwsh", args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", bin, ...args] };
  }
  if (process.platform === "win32" && bin.toLowerCase().endsWith(".cmd")) {
    return { cmd: "cmd.exe", args: ["/c", bin, ...args] };
  }
  return { cmd: bin, args };
}

export async function runWorkerProcess({ provider, modelId, prompt, cwd, policy, timeoutMin = 20, onChild }) {
  const clis = detectInstalledClis();
  const { cmd, args } = buildCliInvocation(provider, modelId, prompt, policy, clis);

  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = "";
    let stderr = "";
    let settled = false;

    const child = spawn(cmd, args, {
      cwd,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    if (typeof onChild === "function") onChild(child);

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      resolve({
        ok: false,
        durationSec: Math.round((Date.now() - start) / 1000),
        stdout: stdout.slice(-2000),
        stderr: `Timed out after ${timeoutMin} min`,
        exitCode: -1,
      });
    }, Math.max(1, timeoutMin) * 60_000);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      if (stdout.length > 100_000) stdout = stdout.slice(-60_000);
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 40_000) stderr = stderr.slice(-20_000);
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        durationSec: Math.round((Date.now() - start) / 1000),
        stdout,
        stderr: err.message,
        exitCode: -1,
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: code === 0,
        durationSec: Math.round((Date.now() - start) / 1000),
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        exitCode: code ?? -1,
      });
    });
  });
}

function buildMissionDag({
  projectName,
  goal,
  policy,
  orchestrator,
  coder,
  frontend,
  reviewer,
  guardrails,
}) {
  const missionId = `msn_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const nodes = [
    {
      id: "orchestrator",
      role: "orchestrator",
      label: `Plan & Coordinate (${orchestrator.provider})`,
      provider: orchestrator.provider,
      model: orchestrator.id,
      status: "queued",
      dependsOn: [],
    },
    {
      id: "coder",
      role: "coder",
      label: `Implement Core (${coder.provider})`,
      provider: coder.provider,
      model: coder.id,
      status: "queued",
      dependsOn: ["orchestrator"],
      worktreeBranch: policy === "worktree-pr" ? `agent/${missionId}/coder` : null,
    },
  ];
  const edges = [{ from: "orchestrator", to: "coder", kind: "delegates" }];
  const reviewDeps = ["coder"];

  if (frontend) {
    nodes.push({
      id: "frontend",
      role: "frontend",
      label: `UI / Frontend (${frontend.provider})`,
      provider: frontend.provider,
      model: frontend.id,
      status: "queued",
      dependsOn: ["orchestrator"],
      worktreeBranch: policy === "worktree-pr" ? `agent/${missionId}/frontend` : null,
    });
    edges.push({ from: "orchestrator", to: "frontend", kind: "delegates" });
    reviewDeps.push("frontend");
  }

  if (guardrails.oracleEnabled && reviewer) {
    nodes.push({
      id: "oracle",
      role: "reviewer",
      label: `Oracle Review (${reviewer.provider})`,
      provider: reviewer.provider,
      model: reviewer.id,
      status: "queued",
      dependsOn: reviewDeps,
    });
    for (const dep of reviewDeps) {
      edges.push({ from: dep, to: "oracle", kind: "reviews" });
    }
  }

  const now = new Date().toISOString();
  return {
    id: missionId,
    project: projectName,
    goal: goal.slice(0, 500),
    policy,
    status: "planned",
    startedAt: now,
    updatedAt: now,
    orchestratorModel: `${orchestrator.provider}:${orchestrator.id}`,
    guardrails,
    budgetUsedUsd: 0,
    nodes,
    edges,
    oracleVerdict: null,
  };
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

async function promptInteractiveConfig(models) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("\n=== Available Local Models & Quotas ===");
    console.log(formatModelsTable(models));
    console.log("\nTip: Enter a model number (e.g. 1), 'provider:model', or 'auto' for highest remaining quota.\n");

    const projectInput = (await rl.question(`Project path [${process.cwd()}]: `)).trim();
    const projectDir = path.resolve(projectInput || process.cwd());
    const goal = (await rl.question("Mission goal: ")).trim();
    if (!goal) throw new Error("Mission goal cannot be empty.");

    const orchAns = (await rl.question("Orchestrator model [auto]: ")).trim() || "auto";
    const coderAns = (await rl.question("Coder worker model [auto]: ")).trim() || "auto";
    const frontendAns = (await rl.question("Frontend/UI worker model [none]: ")).trim() || "none";
    const reviewerAns = (await rl.question("Oracle/Reviewer model [auto - diff provider]: ")).trim() || "auto";
    const policyAns = (await rl.question("Policy (worktree-pr / plan-only) [worktree-pr]: ")).trim() || "worktree-pr";
    const budgetAns = (await rl.question("Max budget USD [5]: ")).trim() || "5";
    const oracleAns = (await rl.question("Enable Cross-Model Oracle Gate? (Y/n): ")).trim().toLowerCase();

    return {
      projectDir,
      goal,
      orchSpec: orchAns,
      coderSpec: coderAns,
      frontendSpec: frontendAns,
      reviewerSpec: reviewerAns,
      policy: policyAns === "plan-only" ? "plan-only" : "worktree-pr",
      maxCostUsd: Math.max(0.5, Number(budgetAns) || 5),
      maxTurns: 25,
      timeoutMin: 20,
      oracleEnabled: oracleAns !== "n" && oracleAns !== "no",
      confirmNeeded: true,
      rl,
    };
  } catch (err) {
    rl.close();
    throw err;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const models = discoverAvailableModels({ snapshotProviders: loadCachedProviders() });

  let cfg;
  if (!args.includes("--goal") && process.stdin.isTTY && !dryRun) {
    cfg = await promptInteractiveConfig(models);
  } else {
    cfg = {
      projectDir: path.resolve(getArg(args, "--project", process.cwd())),
      goal: getArg(args, "--goal", ""),
      orchSpec: getArg(args, "--orchestrator", "auto"),
      coderSpec: getArg(args, "--coder", "auto"),
      frontendSpec: getArg(args, "--frontend", "none"),
      reviewerSpec: getArg(args, "--reviewer", "auto"),
      policy: getArg(args, "--policy", "worktree-pr") === "plan-only" ? "plan-only" : "worktree-pr",
      maxCostUsd: Math.max(0.5, Number(getArg(args, "--max-cost", "5")) || 5),
      maxTurns: Math.max(5, Number(getArg(args, "--max-turns", "25")) || 25),
      timeoutMin: Math.max(2, Number(getArg(args, "--timeout", "20")) || 20),
      oracleEnabled: !args.includes("--no-oracle"),
      confirmNeeded: false,
      rl: null,
    };
  }

  try {
    if (!cfg.goal) {
      console.error('Usage: npm run orchestrate -- --project <dir> --goal "<text>" [--orchestrator auto|provider:model] [--coder auto|provider:model] [--frontend none|provider:model] [--reviewer auto|none|provider:model] [--policy worktree-pr|plan-only] [--max-cost 5] [--max-turns 25] [--oracle|--no-oracle] [--dry-run]');
      process.exit(1);
    }

    const orchestrator = parseModelSpec(cfg.orchSpec, models, "orchestrator");
    const coder = parseModelSpec(cfg.coderSpec, models, "coder");
    const frontend =
      cfg.frontendSpec && cfg.frontendSpec.toLowerCase() !== "none"
        ? parseModelSpec(cfg.frontendSpec, models, "coder")
        : null;
    const reviewer =
      cfg.oracleEnabled && cfg.reviewerSpec && cfg.reviewerSpec.toLowerCase() !== "none"
        ? parseModelSpec(cfg.reviewerSpec, models, "reviewer", coder?.provider || null)
        : null;

    if (!orchestrator || !coder) {
      throw new Error("Could not resolve installed models for orchestrator or coder. Run `npm run models`.");
    }

    const projectName = path.basename(cfg.projectDir);
    const mission = buildMissionDag({
      projectName,
      goal: cfg.goal,
      policy: cfg.policy,
      orchestrator,
      coder,
      frontend,
      reviewer,
      guardrails: {
        maxCostUsd: cfg.maxCostUsd,
        maxTurns: cfg.maxTurns,
        timeoutMin: cfg.timeoutMin,
        oracleEnabled: Boolean(cfg.oracleEnabled && reviewer),
      },
    });

    console.log("\n=== Mission DAG Blueprint ===");
    console.log(`Mission: ${mission.id} | Project: ${mission.project} | Policy: ${mission.policy}`);
    console.log(`Goal: ${mission.goal}`);
    for (const n of mission.nodes) {
      const deps = n.dependsOn.length ? ` (after: ${n.dependsOn.join(", ")})` : "";
      const wt = n.worktreeBranch ? ` [worktree: ${n.worktreeBranch}]` : "";
      console.log(`  - [${n.role}] ${n.provider}:${n.model}${deps}${wt}`);
    }

    if (dryRun) {
      if (args.includes("--save-preview")) saveMission(mission);
      console.log("\n[dry-run] Blueprint validated. No agent CLIs were invoked.");
      return;
    }

    if (cfg.confirmNeeded && cfg.rl) {
      const ok = (await cfg.rl.question("\nStart local mission? (y/N): ")).trim().toLowerCase();
      if (ok !== "y" && ok !== "yes") {
        console.log("Cancelled.");
        return;
      }
      cfg.rl.close();
      cfg.rl = null;
    }

    const useWorktrees = mission.policy === "worktree-pr" && isGitRepo(cfg.projectDir);
    if (mission.policy === "worktree-pr" && !useWorktrees) {
      console.log("[orchestrator] Project is not a git repo — falling back safely to plan-only.");
      mission.policy = "plan-only";
    }

    const activeChildren = new Set();
    const abortHandler = () => {
      console.log("\n[orchestrator] Abort signal received — stopping active workers...");
      for (const child of activeChildren) {
        try {
          child.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
      mission.status = "aborted";
      for (const n of mission.nodes) {
        if (n.status === "running" || n.status === "queued") n.status = "aborted";
      }
      saveMission(mission);
      process.exit(130);
    };
    process.on("SIGINT", abortHandler);
    process.on("SIGTERM", abortHandler);

    mission.status = "running";
    saveMission(mission);

    const ledgerContext = await formatLedgerContext(projectName, 12);

    // 1. Orchestrator planning step
    const orchNode = mission.nodes.find((n) => n.id === "orchestrator");
    orchNode.status = "running";
    orchNode.startedAt = new Date().toISOString();
    saveMission(mission);

    const planPrompt = [
      `You are the Orchestrator for project "${projectName}".`,
      `Goal: ${mission.goal}`,
      ledgerContext,
      `Produce a concise, actionable implementation plan broken into concrete tasks for the worker agents (${frontend ? "Core Coder + Frontend/UI" : "Core Coder"}). Do not edit files yourself.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const planRes = await runWorkerProcess({
      provider: orchNode.provider,
      modelId: orchNode.model,
      prompt: planPrompt,
      cwd: cfg.projectDir,
      policy: "plan-only",
      timeoutMin: Math.min(10, mission.guardrails.timeoutMin),
      onChild: (c) => activeChildren.add(c),
    });
    orchNode.finishedAt = new Date().toISOString();
    orchNode.durationSec = planRes.durationSec;
    orchNode.status = planRes.ok ? "done" : "failed";
    orchNode.outputSummary = (planRes.stdout || planRes.stderr).slice(0, 1200);
    if (!planRes.ok) {
      orchNode.error = planRes.stderr.slice(0, 500);
      mission.status = "failed";
      saveMission(mission);
      console.error("[orchestrator] Planning node failed:", orchNode.error);
      process.exit(1);
    }
    saveMission(mission);

    // 2. Worker nodes (run sequentially if plan-only; parallel-isolated if git worktrees!)
    const workerNodes = mission.nodes.filter((n) => n.role === "coder" || n.role === "frontend");
    const runSingleWorker = async (wNode) => {
      wNode.status = "running";
      wNode.startedAt = new Date().toISOString();
      saveMission(mission);

      let workDir = cfg.projectDir;
      if (useWorktrees) {
        try {
          const wt = createGitWorktree(cfg.projectDir, mission.id, wNode.id);
          workDir = wt.wtDir;
          wNode.worktreeBranch = wt.branch;
        } catch (err) {
          wNode.status = "failed";
          wNode.error = `Worktree setup failed: ${err.message}`;
          saveMission(mission);
          return;
        }
      }

      const wPrompt = [
        `You are the ${wNode.role.toUpperCase()} worker for project "${projectName}".`,
        `Mission Goal: ${mission.goal}`,
        `Orchestrator Plan:\n${planRes.stdout.slice(0, 4000)}`,
        ledgerContext,
        mission.policy === "worktree-pr"
          ? `Work strictly inside your isolated git worktree (${wNode.worktreeBranch}). Make minimal clean changes and run relevant verification checks. Do not push or merge to main.`
          : `Analyze and propose exact edits without modifying files.`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const res = await runWorkerProcess({
        provider: wNode.provider,
        modelId: wNode.model,
        prompt: wPrompt,
        cwd: workDir,
        policy: mission.policy,
        timeoutMin: mission.guardrails.timeoutMin,
        onChild: (c) => activeChildren.add(c),
      });

      wNode.finishedAt = new Date().toISOString();
      wNode.durationSec = res.durationSec;
      wNode.status = res.ok ? "done" : "failed";
      wNode.outputSummary = (res.stdout || res.stderr).slice(0, 1200);
      if (useWorktrees) wNode.diffSummary = getWorktreeDiffStat(workDir);
      if (!res.ok) wNode.error = res.stderr.slice(0, 500);
      saveMission(mission);
    };

    if (useWorktrees && workerNodes.length > 1) {
      await Promise.all(workerNodes.map(runSingleWorker));
    } else {
      for (const wn of workerNodes) await runSingleWorker(wn);
    }

    // 3. Cross-Model Oracle Gate
    const oracleNode = mission.nodes.find((n) => n.id === "oracle");
    if (oracleNode && workerNodes.every((w) => w.status === "done")) {
      oracleNode.status = "running";
      oracleNode.startedAt = new Date().toISOString();
      saveMission(mission);

      const workerSummaries = workerNodes
        .map(
          (w) =>
            `### Worker ${w.id} (${w.provider}:${w.model})\nDiff: ${w.diffSummary || "N/A"}\nSummary: ${(w.outputSummary || "").slice(0, 1500)}`
        )
        .join("\n\n");

      const oraclePrompt = [
        `You are the independent Cross-Model Oracle Reviewer for project "${projectName}".`,
        `Goal: ${mission.goal}`,
        workerSummaries,
        `Review for bugs, security risks, missing edge cases, and goal alignment. Start your first line with VERDICT: PASS or VERDICT: FAIL, followed by concise bullet findings.`,
      ].join("\n\n");

      const oRes = await runWorkerProcess({
        provider: oracleNode.provider,
        modelId: oracleNode.model,
        prompt: oraclePrompt,
        cwd: cfg.projectDir,
        policy: "plan-only",
        timeoutMin: Math.min(10, mission.guardrails.timeoutMin),
        onChild: (c) => activeChildren.add(c),
      });

      oracleNode.finishedAt = new Date().toISOString();
      oracleNode.durationSec = oRes.durationSec;
      oracleNode.status = oRes.ok ? "done" : "failed";
      oracleNode.outputSummary = (oRes.stdout || oRes.stderr).slice(0, 1200);
      const passed = /VERDICT:\s*PASS/i.test(oRes.stdout);
      mission.oracleVerdict = {
        status: oRes.ok ? (passed ? "pass" : "fail") : "skipped",
        model: `${oracleNode.provider}:${oracleNode.model}`,
        summary: (oRes.stdout || oRes.stderr).slice(0, 400),
      };
    }

    const anyFailed = mission.nodes.some((n) => n.status === "failed");
    mission.status = anyFailed
      ? "failed"
      : useWorktrees
        ? "awaiting_review"
        : "completed";
    saveMission(mission);

    await addLedgerEntry({
      project: projectName,
      kind: "handoff",
      title: `Mission ${mission.id}: ${mission.goal.slice(0, 80)}`,
      content: `Status=${mission.status} | Policy=${mission.policy} | Oracle=${mission.oracleVerdict?.status || "skipped"}`,
      authorProvider: orchNode.provider,
      authorModel: orchNode.model,
    }).catch(() => {});

    console.log(`\n[orchestrator] Mission ${mission.id} finished with status: ${mission.status}`);
    if (useWorktrees) {
      console.log("Review isolated worktree branches before merging into main:");
      for (const w of workerNodes) {
        if (w.worktreeBranch) console.log(`  git diff main...${w.worktreeBranch}`);
      }
    }
  } finally {
    if (cfg.rl) cfg.rl.close();
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).toLowerCase()
) {
  main().catch((err) => {
    console.error("[orchestrator] Error:", err.message);
    process.exit(1);
  });
}
