import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = path.resolve(__dirname, "..");

const ROLE_ORDER = ["orchestrator", "coder", "reviewer", "fast"];

function parseExtraCodexDirs(extraDirs) {
  if (Array.isArray(extraDirs) && extraDirs.length > 0) return extraDirs;
  const envRaw = process.env.CODEX_EXTRA_DIRS || "";
  if (!envRaw.trim()) return [];
  return envRaw
    .split(path.delimiter)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveCliBinary(names, extraDirs = []) {
  const isWin = process.platform === "win32";
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const dirs = [...extraDirs, ...pathDirs];

  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }

  try {
    const cmd = isWin ? "where.exe" : "which";
    for (const name of names) {
      const out = execFileSync(cmd, [name], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2000,
      }).trim();
      const first = out.split(/\r?\n/)[0]?.trim();
      if (first && fs.existsSync(first)) return first;
    }
  } catch {
    // not found on PATH
  }
  return null;
}

export function detectInstalledClis() {
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");
  const npmGlobal = path.join(appData, "npm");
  const localBin = path.join(home, ".local", "bin");

  return {
    claude: resolveCliBinary(
      process.platform === "win32" ? ["claude.exe", "claude.cmd", "claude.ps1"] : ["claude"],
      [localBin, npmGlobal]
    ),
    codex: resolveCliBinary(
      process.platform === "win32" ? ["codex.exe", "codex.cmd", "codex.ps1"] : ["codex"],
      [npmGlobal, localBin]
    ),
    antigravity: resolveCliBinary(
      process.platform === "win32" ? ["agy.exe", "agy.cmd"] : ["agy"],
      [path.join(localAppData, "agy", "bin"), localBin]
    ),
    "gemini-cli": resolveCliBinary(
      process.platform === "win32" ? ["gemini.exe", "gemini.cmd", "gemini.ps1"] : ["gemini"],
      [npmGlobal, localBin]
    ),
    cursor: resolveCliBinary(
      process.platform === "win32" ? ["cursor.cmd", "cursor.exe"] : ["cursor"],
      [path.join(localAppData, "Programs", "cursor", "resources", "app", "bin"), localBin]
    ),
    opencode: resolveCliBinary(
      process.platform === "win32" ? ["opencode.exe", "opencode.cmd"] : ["opencode"],
      [npmGlobal, localBin]
    ),
  };
}

function getProviderQuotaSummary(providerSnap) {
  if (!providerSnap) {
    return { status: "not_installed", fiveHourRemainingPct: null, weeklyRemainingPct: null };
  }
  const agyGemini = providerSnap.groups?.find((g) => /gemini/i.test(g.name || g.id));
  const fiveHour = agyGemini?.fiveHour ?? providerSnap.fiveHour ?? null;
  const weekly = agyGemini?.weekly ?? providerSnap.weekly ?? null;
  return {
    status: providerSnap.status || "error",
    fiveHourRemainingPct:
      typeof fiveHour?.remainingPercent === "number" ? Math.round(fiveHour.remainingPercent) : null,
    weeklyRemainingPct:
      typeof weekly?.remainingPercent === "number" ? Math.round(weekly.remainingPercent) : null,
  };
}

function inferRoles(provider, modelId) {
  const m = String(modelId || "").toLowerCase();
  if (/auto-review/.test(m)) return ["reviewer"];
  if (/opus|o3|6\.1|6-astra|6-sol|pro/.test(m)) {
    return ["orchestrator", "coder", "reviewer"];
  }
  if (/haiku|mini|flash|luna/.test(m)) {
    return ["fast", "coder"];
  }
  if (provider === "antigravity" && /3p|claude/.test(m)) {
    return ["orchestrator", "coder", "reviewer"];
  }
  return ["orchestrator", "coder", "reviewer"];
}

function prettifyModelLabel(provider, modelId) {
  if (provider === "antigravity") {
    if (modelId === "gemini-pro") return "Gemini Pro (Antigravity)";
    if (modelId === "gemini-flash") return "Gemini Flash (Antigravity)";
    if (modelId === "3p-models") return "Claude / 3P Pool (Antigravity)";
  }
  return modelId;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

export function discoverAvailableModels({
  snapshotProviders = {},
  extraCodexDirs = [],
  enabledProviders = null,
  projectRoot = defaultProjectRoot,
} = {}) {
  const home = os.homedir();
  const clis = detectInstalledClis();
  const codexDirs = [path.join(home, ".codex"), ...parseExtraCodexDirs(extraCodexDirs)];
  const seen = new Set();
  const models = [];

  const addModel = (entry) => {
    const key = `${entry.provider}:${entry.id}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    models.push(entry);
  };

  const allowProvider = (pid) =>
    !Array.isArray(enabledProviders) || enabledProviders.length === 0 || enabledProviders.includes(pid);

  const resolveStatus = (installed, rawStatus) => {
    if (!installed) return "not_installed";
    if (!rawStatus || rawStatus === "not_installed") return "ok";
    return rawStatus;
  };

  // 1. Claude Code
  if (allowProvider("claude") || clis.claude) {
    const installed = Boolean(clis.claude);
    const quota = getProviderQuotaSummary(snapshotProviders?.claude);
    const available = installed && quota.status !== "signed_out";
    const claudeSettings = readJsonSafe(path.join(home, ".claude", "settings.json"));
    const configuredDefault =
      typeof claudeSettings?.model === "string" ? claudeSettings.model.trim() : "";

    const claudeCandidates = [];
    if (configuredDefault) claudeCandidates.push({ id: configuredDefault, source: "config", isDefault: true });
    claudeCandidates.push(
      { id: "claude-opus-4-6", source: "cli", isDefault: configuredDefault === "" },
      { id: "claude-sonnet-4-6", source: "cli", isDefault: false },
      { id: "claude-haiku-4-5", source: "cli", isDefault: false }
    );

    for (const c of claudeCandidates) {
      addModel({
        id: c.id,
        label: prettifyModelLabel("claude", c.id),
        provider: "claude",
        installed,
        available,
        isDefault: c.isDefault,
        source: c.source,
        fiveHourRemainingPct: quota.fiveHourRemainingPct,
        weeklyRemainingPct: quota.weeklyRemainingPct,
        status: resolveStatus(installed, quota.status),
        recommendedRoles: inferRoles("claude", c.id),
      });
    }
  }

  // 2. Codex (GPT) — read real models_cache.json from ~/.codex & extra dirs
  if (allowProvider("codex") || clis.codex) {
    const installed = Boolean(clis.codex);
    const quota = getProviderQuotaSummary(snapshotProviders?.codex);
    const available = installed && quota.status !== "signed_out";
    let foundFromCache = 0;

    for (const dir of codexDirs) {
      const cachePath = path.join(dir, "models_cache.json");
      const json = readJsonSafe(cachePath);
      const list = Array.isArray(json?.models) ? json.models : [];
      for (const m of list) {
        const slug = String(m?.slug || m?.id || m?.name || "").trim();
        if (!slug) continue;
        // Skip internal-only auto-review helper unless explicitly needed
        if (slug === "codex-auto-review") continue;
        foundFromCache++;
        addModel({
          id: slug,
          label: prettifyModelLabel("codex", slug),
          provider: "codex",
          installed,
          available,
          isDefault: foundFromCache === 1,
          source: "cache",
          fiveHourRemainingPct: quota.fiveHourRemainingPct,
          weeklyRemainingPct: quota.weeklyRemainingPct,
          status: resolveStatus(installed, quota.status),
          recommendedRoles: inferRoles("codex", slug),
        });
      }
    }

    if (foundFromCache === 0) {
      for (const fallback of ["gpt-5.4", "gpt-5.4-mini"]) {
        addModel({
          id: fallback,
          label: fallback,
          provider: "codex",
          installed,
          available,
          isDefault: fallback === "gpt-5.4",
          source: "cli",
          fiveHourRemainingPct: quota.fiveHourRemainingPct,
          weeklyRemainingPct: quota.weeklyRemainingPct,
          status: resolveStatus(installed, quota.status),
          recommendedRoles: inferRoles("codex", fallback),
        });
      }
    }
  }

  // 3. Antigravity
  if (allowProvider("antigravity") || clis.antigravity) {
    const installed = Boolean(clis.antigravity);
    const agySnap = snapshotProviders?.antigravity;
    const groups = Array.isArray(agySnap?.groups) ? agySnap.groups : [];
    const baseQuota = getProviderQuotaSummary(agySnap);
    const available = installed && baseQuota.status !== "signed_out";

    if (groups.length > 0) {
      groups.forEach((g, idx) => {
        const gName = String(g.name || g.id || `pool-${idx}`);
        const is3p = /claude|gpt|3p/i.test(gName);
        const slug = is3p ? "3p-models" : "gemini-pro";
        const fiveH =
          typeof g.fiveHour?.remainingPercent === "number"
            ? Math.round(g.fiveHour.remainingPercent)
            : baseQuota.fiveHourRemainingPct;
        const wk =
          typeof g.weekly?.remainingPercent === "number"
            ? Math.round(g.weekly.remainingPercent)
            : baseQuota.weeklyRemainingPct;
        addModel({
          id: slug,
          label: gName,
          provider: "antigravity",
          installed,
          available,
          isDefault: idx === 0,
          source: "quota",
          fiveHourRemainingPct: fiveH,
          weeklyRemainingPct: wk,
          status: resolveStatus(installed, baseQuota.status),
          recommendedRoles: inferRoles("antigravity", slug),
        });
      });
    } else {
      for (const fallback of ["gemini-pro", "gemini-flash"]) {
        addModel({
          id: fallback,
          label: prettifyModelLabel("antigravity", fallback),
          provider: "antigravity",
          installed,
          available,
          isDefault: fallback === "gemini-pro",
          source: "cli",
          fiveHourRemainingPct: baseQuota.fiveHourRemainingPct,
          weeklyRemainingPct: baseQuota.weeklyRemainingPct,
          status: resolveStatus(installed, baseQuota.status),
          recommendedRoles: inferRoles("antigravity", fallback),
        });
      }
    }
  }

  // 4. Gemini CLI
  if (allowProvider("gemini-cli") || clis["gemini-cli"]) {
    const installed = Boolean(clis["gemini-cli"]);
    const quota = getProviderQuotaSummary(snapshotProviders?.["gemini-cli"]);
    const geminiSettings = readJsonSafe(path.join(home, ".gemini", "settings.json"));
    const defaultModel =
      typeof geminiSettings?.model?.name === "string"
        ? geminiSettings.model.name.trim()
        : typeof geminiSettings?.model === "string"
          ? geminiSettings.model.trim()
          : "";
    const candidates = [
      ...(defaultModel ? [{ id: defaultModel, source: "config", isDefault: true }] : []),
      { id: "gemini-2.5-pro", source: "cli", isDefault: !defaultModel },
      { id: "gemini-2.5-flash", source: "cli", isDefault: false },
    ];
    for (const c of candidates) {
      addModel({
        id: c.id,
        label: prettifyModelLabel("gemini-cli", c.id),
        provider: "gemini-cli",
        installed,
        available: installed,
        isDefault: c.isDefault,
        source: c.source,
        fiveHourRemainingPct: quota.fiveHourRemainingPct,
        weeklyRemainingPct: quota.weeklyRemainingPct,
        status: installed ? (quota.status === "not_installed" ? "ok" : quota.status) : "not_installed",
        recommendedRoles: inferRoles("gemini-cli", c.id),
      });
    }
  }

  // 5. Cursor / OpenCode (only if enabled or installed)
  for (const extraPid of ["cursor", "opencode"]) {
    if (!allowProvider(extraPid) && !clis[extraPid]) continue;
    const installed = Boolean(clis[extraPid]);
    const quota = getProviderQuotaSummary(snapshotProviders?.[extraPid]);
    addModel({
      id: extraPid === "cursor" ? "auto" : "default",
      label: extraPid === "cursor" ? "Cursor Auto" : "OpenCode Default",
      provider: extraPid,
      installed,
      available: installed && quota.status !== "signed_out",
      isDefault: true,
      source: "cli",
      fiveHourRemainingPct: quota.fiveHourRemainingPct,
      weeklyRemainingPct: quota.weeklyRemainingPct,
      status: installed ? quota.status : "not_installed",
      recommendedRoles: ["coder", "fast"],
    });
  }

  // Sort: installed & available first, then highest 5h remaining %, then role richness
  models.sort((a, b) => {
    if (a.available !== b.available) return a.available ? -1 : 1;
    if (a.installed !== b.installed) return a.installed ? -1 : 1;
    const aPct = a.fiveHourRemainingPct ?? 50;
    const bPct = b.fiveHourRemainingPct ?? 50;
    if (bPct !== aPct) return bPct - aPct;
    return (b.recommendedRoles.length || 0) - (a.recommendedRoles.length || 0);
  });

  return models.slice(0, 80);
}

export function pickBestAutoModel(models, role = "coder", excludeProvider = null) {
  const pool = Array.isArray(models) ? models : [];
  const filterPool = (requireRole, requireDifferentProvider) =>
    pool.filter((m) => {
      if (!m.installed || !m.available) return false;
      if (requireDifferentProvider && excludeProvider && m.provider === excludeProvider) return false;
      if (requireRole && !m.recommendedRoles.includes(role)) return false;
      return true;
    });

  const candidates =
    filterPool(true, true).length > 0
      ? filterPool(true, true)
      : filterPool(false, true).length > 0
        ? filterPool(false, true)
        : filterPool(true, false).length > 0
          ? filterPool(true, false)
          : pool.filter((m) => m.installed);

  if (candidates.length === 0) return pool[0] || null;

  const score = (m) => {
    const h5 = m.fiveHourRemainingPct ?? 55;
    const wk = m.weeklyRemainingPct ?? 55;
    const roleBonus = m.recommendedRoles.includes(role) ? 15 : 0;
    const okBonus = m.status === "ok" ? 20 : 0;
    const defaultBonus = m.isDefault ? 5 : 0;
    return h5 * 0.6 + wk * 0.3 + roleBonus + okBonus + defaultBonus;
  };

  return [...candidates].sort((a, b) => score(b) - score(a))[0];
}

export function formatModelsTable(models) {
  const lines = [
    "IDX | PROVIDER     | MODEL                        | 5H REM | WK REM | STATUS       | ROLES",
    "----+--------------+------------------------------+--------+--------+--------------+--------------------------",
  ];
  models.forEach((m, i) => {
    const idx = String(i + 1).padStart(3);
    const prov = m.provider.padEnd(12).slice(0, 12);
    const id = m.id.padEnd(28).slice(0, 28);
    const h5 = m.fiveHourRemainingPct !== null ? `${m.fiveHourRemainingPct}%`.padStart(6) : "   n/a";
    const wk = m.weeklyRemainingPct !== null ? `${m.weeklyRemainingPct}%`.padStart(6) : "   n/a";
    const status = String(m.status).padEnd(12).slice(0, 12);
    const roles = m.recommendedRoles
      .slice()
      .sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b))
      .join(",");
    lines.push(`${idx} | ${prov} | ${id} | ${h5} | ${wk} | ${status} | ${roles}`);
  });
  return lines.join("\n");
}

// CLI entrypoint
if (
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).toLowerCase()
) {
  let cachedProviders = {};
  const cachePath = path.join(defaultProjectRoot, ".usage-cache.json");
  if (fs.existsSync(cachePath)) {
    try {
      const snap = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      cachedProviders = snap?.providers || {};
    } catch {
      // ignore
    }
  }
  const models = discoverAvailableModels({ snapshotProviders: cachedProviders });
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ updatedAt: new Date().toISOString(), count: models.length, models }, null, 2));
  } else {
    console.log(formatModelsTable(models));
    console.log(`\nDiscovered ${models.length} models (${models.filter((m) => m.installed).length} installed locally).`);
  }
}
