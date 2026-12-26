import fs from "node:fs";
import path from "node:path";

const STATE_FILE = ".alert-state.json";

function readState(projectRoot) {
  try {
    const p = path.join(projectRoot, STATE_FILE);
    if (!fs.existsSync(p)) return { providers: {}, alertedErrors: [] };
    const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
    return {
      providers: parsed?.providers && typeof parsed.providers === "object" ? parsed.providers : {},
      alertedErrors: Array.isArray(parsed?.alertedErrors) ? parsed.alertedErrors.slice(-100) : [],
    };
  } catch {
    return { providers: {}, alertedErrors: [] };
  }
}

function writeState(projectRoot, state) {
  try {
    const p = path.join(projectRoot, STATE_FILE);
    fs.writeFileSync(p, JSON.stringify(state, null, 2), "utf8");
  } catch {}
}

function getConfiguredChannels() {
  const tgToken = (process.env.ALERT_TELEGRAM_BOT_TOKEN || "").trim();
  const tgChat = (process.env.ALERT_TELEGRAM_CHAT_ID || "").trim();
  const discordRaw = (process.env.ALERT_DISCORD_WEBHOOK_URL || "").trim();
  const ntfyRaw = (process.env.ALERT_NTFY_TOPIC_URL || "").trim();

  let discordUrl = "";
  if (
    discordRaw &&
    (discordRaw.startsWith("https://discord.com/api/webhooks/") ||
      discordRaw.startsWith("https://discordapp.com/api/webhooks/"))
  ) {
    discordUrl = discordRaw;
  }

  let ntfyUrl = "";
  if (ntfyRaw) {
    try {
      const u = new URL(ntfyRaw);
      if (u.protocol === "https:") ntfyUrl = ntfyRaw;
    } catch {}
  }

  return {
    telegram: tgToken && tgChat ? { token: tgToken, chatId: tgChat } : null,
    discord: discordUrl || null,
    ntfy: ntfyUrl || null,
  };
}

function getPrimaryFiveHourUsed(provider) {
  if (!provider || provider.status !== "ok") return null;
  if (provider.provider === "antigravity" && Array.isArray(provider.groups) && provider.groups.length > 0) {
    const g = provider.groups.find((x) => /gemini/i.test(x.name || x.id)) || provider.groups[0];
    return typeof g?.fiveHour?.usedPercent === "number" ? g.fiveHour.usedPercent : null;
  }
  return typeof provider.fiveHour?.usedPercent === "number" ? provider.fiveHour.usedPercent : null;
}

async function sendMessage(channels, title, lines) {
  const text = `${title}\n${lines.join("\n")}`;
  const tasks = [];

  if (channels.telegram) {
    tasks.push(
      fetch(`https://api.telegram.org/bot${channels.telegram.token}/sendMessage`, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: channels.telegram.chatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => {})
    );
  }

  if (channels.discord) {
    tasks.push(
      fetch(channels.discord, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: `**${title}**\n${lines.join("\n")}` }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => {})
    );
  }

  if (channels.ntfy) {
    tasks.push(
      fetch(channels.ntfy, {
        method: "POST",
        redirect: "error",
        headers: { Title: title, "Content-Type": "text/plain; charset=utf-8" },
        body: lines.join("\n"),
        signal: AbortSignal.timeout(8000),
      }).catch(() => {})
    );
  }

  await Promise.allSettled(tasks);
}

/**
 * Evaluates state transitions on a collected snapshot and sends non-spammy alerts
 * to configured channels (Telegram, Discord, ntfy). No-op if no channel is configured.
 */
export async function evaluateAndSendAlerts(snapshot, projectRoot) {
  const channels = getConfiguredChannels();
  if (!channels.telegram && !channels.discord && !channels.ntfy) {
    return { sent: 0, configured: false };
  }

  const threshold = Math.min(99, Math.max(50, Number(process.env.ALERT_THRESHOLD_PCT || 85)));
  const prev = readState(projectRoot);
  const next = {
    providers: {},
    alertedErrors: [...prev.alertedErrors],
  };
  const events = [];

  for (const [id, p] of Object.entries(snapshot.providers || {})) {
    if (!p) continue;
    const prevP = prev.providers[id] || null;
    const used5h = getPrimaryFiveHourUsed(p);
    const status = p.status || "error";

    // Only alert on transitions when we already have a baseline state
    if (prevP) {
      // 1. Provider went offline / error
      if (prevP.status === "ok" && status !== "ok") {
        events.push(`- ${p.name}: transitioned to ${status.toUpperCase()}`);
      }
      // 2. Provider recovered
      if (prevP.status !== "ok" && status === "ok") {
        events.push(`- ${p.name}: back online`);
      }
      // 3. Quota crossed high threshold
      if (typeof prevP.used5h === "number" && typeof used5h === "number") {
        if (prevP.used5h < threshold && used5h >= threshold) {
          events.push(`- ${p.name}: 5h quota reached ${Math.round(used5h)}% (>= ${threshold}%)`);
        }
        // 4. Quota reset back to fresh window
        if (prevP.used5h >= 40 && used5h <= 5) {
          events.push(`- ${p.name}: quota reset — fresh window ready (${Math.round(used5h)}% used)`);
        }
      }
    }

    next.providers[id] = { status, used5h };
  }

  // 5. New stuck error-loop session (>= 3 errors)
  const sessions = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
  for (const s of sessions) {
    if (s.lane === "needs_attention" && (s.errorCount || 0) >= 3 && !next.alertedErrors.includes(s.id)) {
      events.push(`- Error loop: ${s.project} (${s.provider}) — ${s.errorCount} errors`);
      next.alertedErrors.push(s.id);
    }
  }
  next.alertedErrors = next.alertedErrors.slice(-100);

  writeState(projectRoot, next);

  if (events.length > 0) {
    const appName = (process.env.NEXT_PUBLIC_APP_NAME || "Agentic OS").trim();
    await sendMessage(channels, `${appName} Alert`, events);
  }
  return { sent: events.length, configured: true };
}
