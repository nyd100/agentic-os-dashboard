# Agentic OS Dashboard

A self-hosted, **zero-RCE** control plane for monitoring usage quotas, active agent sessions, Kanban workflows, subagent architectures, MCP servers, and ROI analytics across **Claude Code**, **OpenAI Codex**, **Google Antigravity**, and **Cursor IDE** — accessible from any desktop or mobile device via **Vercel** and protected by **fail-closed Google OAuth 2.0**, plus an optional **Android companion app** with dual home-screen widgets.

> **Read-only & Push-Only by design.** Your local machine collects telemetry and *pushes* sanitized snapshots outbound to Upstash Redis on Vercel. The web dashboard and Android widgets have **zero ability** to execute commands, access your filesystem, or send prompts to your local agents.
>
> **🚀 Ready to set up your own instance?** Run `npm run setup` or follow the complete step-by-step **[INSTALL.md](INSTALL.md)** guide.

---

## Screenshots

### English (LTR — Default)

| Overview (Dark Mode) | Overview (Light Mode) |
| :---: | :---: |
| ![Agentic OS English Dark Mode](docs/screenshots/dashboard-en-dark.png) | ![Agentic OS English Light Mode](docs/screenshots/dashboard-en-light.png) |

### Hebrew (RTL — One-Click Toggle)

| Overview (Dark Mode) | Overview (Light Mode) |
| :---: | :---: |
| ![Agentic OS Hebrew Dark Mode](docs/screenshots/dashboard-dark.png) | ![Agentic OS Hebrew Light Mode](docs/screenshots/dashboard-light.png) |

| Analytics, ROI & Activity Heatmap | Mobile Responsive View (PWA / TWA) |
| :---: | :---: |
| ![Agentic OS Analytics and ROI](docs/screenshots/analytics-view.png) | ![Agentic OS Mobile View](docs/screenshots/mobile-view.png) |

*(All screenshots were captured using synthetic zero-PII demo data.)*

---

## Features

| Capability | Description |
| --- | --- |
| **Multi-Provider Quota Monitoring** | Real-time 5-hour & weekly (or monthly request) usage gauges, countdown reset timers, burn-rate ETA projections, and 5-hour sparklines for any combination of **Claude Code**, **OpenAI Codex**, **Google Antigravity**, and **Cursor IDE**. |
| **Interactive Provider Selection** | Run `npm run setup` to pick exactly which AI tools (`claude`, `codex`, `antigravity`, `cursor`) you want to monitor. UI grids, charts, health scores, and sync collectors adapt dynamically. |
| **Kanban Workflow Board** | Automatically classifies agent sessions into `Active`, `Waiting`, `Needs Attention`, and `Completed` lanes with drill-down timelines, tool call stats, and error hotspots. |
| **Project & Subagent Architecture** | Visualizes configured project agents, runtime subagents, skills, instruction files (`CLAUDE.md`, `AGENTS.md`), and top tools per workspace. |
| **ROI & Cache Efficiency Analytics** | Estimated API value vs. flat subscription costs, cache hit ratio, 7-day stacked provider usage chart, model breakdown, and 7×24 hourly activity heatmap. |
| **System & MCP Monitor** | Live agent processes, OS memory/uptime stats, scheduled sync tasks, configured MCP servers, and enabled plugins. |
| **Smart Capacity Advisor & Fleet Health** | Recommends the connected provider with the highest remaining 5-hour capacity and computes a live Fleet Health Score (0–100). |
| **Bilingual EN / HE + Dark & Light Themes** | Instant header switcher between **English (LTR)** and **Hebrew (RTL)** with full directional layout mirroring (sidebar, progress bars, topology graph, drawers, date formatting), persisted in `localStorage` and configurable via `NEXT_PUBLIC_DEFAULT_LOCALE`. Includes Dark/Light mode toggle, mobile bottom navigation bar, and installable PWA / Android TWA support. |
| **Android Companion App & Dual Widgets** | Standalone Android APK featuring two resizable home-screen widget styles — **Circular Gauges** and **Progress Bars** — each in Dark and Light variants, with **ETag/304** caching, battery-saver backoff, bilingual **EN/HE** strings, and optional 4th **Cursor** card. |
| **Performance, Pacing & Waste Checkup** | Incremental `.session-parse-cache.json` (`mtime+size`), `ETag`/`304 Not Modified` + 15s server hot cache, lazy-loaded tabs (`next/dynamic`), **Sustainable Pacing** ratios, **Token Waste Checkup**, and **Cost by Git Branch**. |
| **Alerts, Statusline & Windows Tray** | Optional transition-only push alerts (**Telegram / Discord / ntfy**), zero-network terminal statusline (`npm run statusline`), pure .NET Windows tray widget (`scripts/tray-monitor.ps1`), and optional **Gemini CLI** / **OpenCode** tracking. |

---

## Architecture (Push-Only, Zero-RCE)

```mermaid
flowchart LR
  subgraph Local["Your Machine (Windows / macOS / Linux)"]
    A1["Claude Code\n(~/.claude)"]
    A2["OpenAI Codex\n(~/.codex / RPC)"]
    A3["Google Antigravity\n(agy CLI)"]
    A4["Cursor IDE\n(state.vscdb / token)"]
    C["scripts/collect.mjs\n(Secret Redaction)"]
    S["scripts/sync.mjs\n(Every 15 min, HTTPS POST)"]
    A1 & A2 & A3 & A4 --> C --> S
  end

  subgraph Cloud["Vercel (Private & Read-Only)"]
    API["POST /api/usage\n(Bearer SYNC_SECRET)"]
    REDIS[("Upstash Redis\nagentic-os:*")]
    WEB["Next.js Dashboard\n(Google OAuth Allowlist)"]
    WAPI["GET /api/widget\n(Bearer WIDGET_TOKEN)"]
    API --> REDIS
    REDIS --> WEB
    REDIS --> WAPI
  end

  subgraph Clients["Your Devices"]
    BROWSER["Desktop / Mobile Browser\n(PWA / TWA)"]
    ANDROID["Android Home-Screen Widgets\n(Circular & Bars, Dark/Light)"]
  end

  S -- "Outbound HTTPS Only" --> API
  WEB <--> BROWSER
  WAPI --> ANDROID
```

---

## Accounts & Prerequisites

| Requirement | Purpose | Cost / Notes |
| --- | --- | --- |
| **Node.js 20+** (22+ recommended for built-in `node:sqlite`) | Runs the Next.js app, setup wizard, and local telemetry collector. | Free |
| **Vercel Account + Upstash Redis** | Hosts the cloud dashboard and stores snapshots, history, alert acks, and preferences under `agentic-os:*` keys. | Free tier (500K cmds / 10 GB/mo) |
| **Google Cloud Console Account** | Creates an OAuth 2.0 Web Application client to protect the dashboard with Google Sign-In. | Free (no billing required) |
| **1–4 Supported AI Tools** (pick any subset): | | |
| — **Claude Code** | Reads 5h & weekly OAuth usage + local JSONL sessions (`claude auth login`). Automatically refreshes expired 8-hour tokens via `claude doctor` (zero inference quota consumed). | Existing subscription |
| — **OpenAI Codex** | Queries local `codex app-server` RPC + session logs (`CODEX_HOME` or `~/.codex`). | Existing subscription |
| — **Google Antigravity** | Queries local `agy` CLI usage, AI credits, brain sessions, and subagents. | Existing subscription |
| — **Cursor IDE** | Queries `cursor.com/api/usage` using local `state.vscdb` (`node:sqlite` read-only) or optional `CURSOR_SESSION_TOKEN` cookie (`WorkosCursorSessionToken`). | Existing subscription |
| **Android SDK + JDK 17/21** *(Optional)* | Only needed if you want to build the native Android companion APK and home-screen widgets. | Free |

---

## Quick Start (30 Seconds)

> For the complete step-by-step walkthrough (Vercel + Upstash Redis, Google OAuth 2.0, background sync, Android APK + TWA, and troubleshooting), see **[INSTALL.md](INSTALL.md)**.

### Option A — One-Line Auto-Installer (Easiest)

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/nyd100/agentic-os-dashboard/main/install.ps1 | iex
```

**macOS / Linux (Bash):**
```bash
curl -fsSL https://raw.githubusercontent.com/nyd100/agentic-os-dashboard/main/install.sh | bash
```

Both scripts verify Git & Node.js 20+, clone the repo, run `npm install`, and launch the interactive setup menu.

### Option B — Express Local Mode (Zero Questions)

```bash
git clone https://github.com/nyd100/agentic-os-dashboard.git
cd agentic-os-dashboard
npm install
npm run setup -- --express
npm run dev
```

Auto-detects installed AI tools, generates secrets, runs your initial quota + History Lake scan, executes `npm run doctor`, and serves locally on `http://127.0.0.1:3737`.

### Option C — 2-Path Interactive Setup (`npm run setup`)

- **`[1] Quick Local (30 sec)`** — auto-detects installed providers, scans locally, runs `npm run doctor`, and automatically opens `http://127.0.0.1:3737` in your browser.
- **`[2] Full Cloud Setup`** — automatically uses `npx vercel` if Vercel CLI isn't installed globally, auto-detects your deployed `.vercel.app` URL, **copies your Google OAuth Redirect URI straight to clipboard**, opens Vercel & Google Cloud pages in your browser, registers background sync automatically, and verifies with `npm run doctor`.

### Option D — Non-Interactive / Automation Flags

```bash
node scripts/setup.mjs --non-interactive \
  --name "My Agentic OS" \
  --locale en \
  --providers detected \
  --email you@example.com \
  --url https://your-app.vercel.app \
  --interval 15
```

### Health & Setup Doctor (Anytime)

```bash
npm run doctor
```

Checks Node.js, detected AI tools, `.env.local` keys (never prints secret values), Vercel link, background sync schedule, and local caches.

This writes two **gitignored** local files:
- `.env.local` (mode `0600`) — provider selection, allowlist email(s), generated secrets, and deployment URL.
- `agentic-os.config.json` — dashboard title, enabled providers, and sync interval.

> **Never commit `.env.local`, `agentic-os.config.json`, `.usage-cache.json`, `.history-cache.json`, or `.attention-ack.json`.** All are excluded in `.gitignore` and `.vercelignore`.

---

## Deploying to Vercel + Upstash Redis

1. **Install Vercel CLI & link your project:**
   ```bash
   npm i -g vercel
   vercel login
   vercel link
   ```
2. **Connect Upstash Redis:**
   - In the Vercel Dashboard, open your project → **Storage** → **Browse Marketplace** → **Upstash → Upstash Redis**.
   - Vercel automatically attaches `KV_REST_API_URL` and `KV_REST_API_TOKEN` (server-side only; `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are also supported).
3. **Push your environment variables from `.env.local` to Vercel:**
   ```bash
   node scripts/configure-env.mjs
   ```
   This uploads `SYNC_SECRET`, `AUTH_SECRET`, `WIDGET_TOKEN`, `ALLOWED_EMAIL`, `NEXT_PUBLIC_APP_NAME`, `ENABLED_PROVIDERS`, and `NEXT_PUBLIC_ENABLED_PROVIDERS` securely (never printed in logs).
4. **Deploy to production:**
   ```bash
   vercel --prod
   ```
5. **Update your deployment URL** in `.env.local` (`NEXT_PUBLIC_APP_URL` and `DASHBOARD_SYNC_URL`) or re-run `npm run setup` to update it.

---

## Securing with Google OAuth 2.0

The dashboard **fails closed**: if `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, or `ALLOWED_EMAIL` is missing, **all sign-in attempts are denied**.

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Open **APIs & Services → OAuth consent screen**:
   - Choose **External**, enter an app name (e.g. `Agentic OS`), your support email, and developer contact email.
   - Add the scopes `openid`, `email`, and `profile`.
   - Under **Test users**, add your own Google email address (keep the app in *Testing* mode for personal use).
3. Open **APIs & Services → Credentials → + Create credentials → OAuth client ID**:
   - **Application type:** `Web application`
   - **Name:** `Agentic OS Dashboard`
   - **Authorized redirect URIs:**
     ```text
     https://<your-app>.vercel.app/api/auth/callback/google
     ```
   - Leave **"Use this client for an AI-powered agent"** **unchecked** — this is a standard browser login flow.
   - Click **Create** and copy the **Client ID** and **Client Secret**.
4. **Save the OAuth credentials in Vercel & redeploy:**
   - **Windows (PowerShell):**
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/configure-google-oauth.ps1 -AppUrl "https://<your-app>.vercel.app"
     ```
   - **macOS / Linux / Manual:**
     ```bash
     vercel env add GOOGLE_CLIENT_ID production
     vercel env add GOOGLE_CLIENT_SECRET production
     vercel env add NEXT_PUBLIC_APP_URL production
     vercel --prod
     ```
5. **Restrict access to your account(s) only:**
   - `ALLOWED_EMAIL` supports a single email (`you@example.com`) or a comma-separated allowlist (`you@example.com,teammate@example.com`).
   - Only Google-verified emails (`email_verified === true`) matching the allowlist can receive a session cookie.
   - The `/login` page never leaks which email address(es) are permitted.
6. **Verify:**
   - Visit your production URL in an incognito window → redirects to `/login`.
   - Try signing in with a different Google account → blocked with a generic denial message.
   - Sign in with your allowlisted account → redirected to the dashboard.

---

## Automated Background Sync

Sync every **15 minutes** (recommended to avoid provider API rate limits such as Anthropic HTTP 429; `collect.mjs` also maintains a 14-minute local cache and exponential backoff for Claude).

### Windows (Task Scheduler)

Registers a hidden background task (`Agentic-OS-Sync`) that runs on logon, repeats every 15 minutes, runs on battery, and catches up after sleep/reboot:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-task.ps1 -IntervalMinutes 15
```

Test immediately:

```bash
npm run sync
```

### macOS (`launchd`)

Create `~/Library/LaunchAgents/com.agentic-os.sync.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.agentic-os.sync</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/node</string>
    <string>/ABSOLUTE/PATH/TO/agentic-os-dashboard/scripts/sync.mjs</string>
  </array>
  <key>StartInterval</key><integer>900</integer>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
```

Load it with `launchctl load ~/Library/LaunchAgents/com.agentic-os.sync.plist`.

### Linux (`cron`)

```bash
crontab -e
# Run every 15 minutes
*/15 * * * * cd /absolute/path/to/agentic-os-dashboard && /usr/bin/node scripts/sync.mjs >> sync.log 2>&1
```

---

## Android Companion App & Universal Multi-Resolution Widgets (Optional)

The `android-widget/` project builds a standalone, ad-free Android APK (**Android 8.0–17 / `minSdk 26`**) supporting **all screen sizes and resolutions** — not just large flagships:
- **Compact phones (`< 360dp`)** — 720p screens and narrow 3-column launcher grids
- **Standard phones (`360–399dp`)** — Pixel, Galaxy S/A, OnePlus, Xiaomi
- **Large flagships (`400dp+`)** — Galaxy S26 Ultra, Pixel Pro XL
- **Foldables & tablets (`600dp+`)** — Galaxy Z Fold, Pixel Tablet, Tab S (split-screen & resizable enabled)

Includes **two resizable home-screen widget styles** (each in **Dark** and **Light** themes) with locale-aware LTR/RTL layout, dynamic dial rendering on resize (`onAppWidgetOptionsChanged`), broad Custom Tabs/TWA browser support (Chrome, Samsung Internet, Brave, Edge, Firefox), and **server-synced Attention badge auto-clear** (`⚠ N` clears automatically once read on the web dashboard):
- **Circular Gauges Widget** — compact 5h & weekly rings with reset countdowns.
- **Progress Bars Widget** — clean horizontal bars with percentages and reset timers.

### Build the APK

Requires JDK 17/21 and the Android SDK (`ANDROID_HOME` / `ANDROID_SDK_ROOT`):

```powershell
powershell -ExecutionPolicy Bypass -File android-widget/build-apk.ps1
```

The script automatically reads `DASHBOARD_SYNC_URL` and `WIDGET_TOKEN` from `.env.local` and outputs `AgenticOS-Android.apk`.

### Fullscreen TWA Verification (`assetlinks.json`)

To hide the browser address bar when opening the dashboard inside the Android app, obtain the SHA-256 fingerprint of your signing keystore:

```bash
keytool -list -v -keystore path/to/your.keystore -alias your-alias
```

Replace `"REPLACE_WITH_YOUR_APK_SHA256_FINGERPRINT"` in `public/.well-known/assetlinks.json` with your SHA-256 fingerprint and redeploy to Vercel.

---

## Security Architecture & Threat Model

| Defense Layer | Implementation |
| --- | --- |
| **Zero Remote Code Execution (Zero-RCE)** | Strictly read-only cloud app. No `/api/exec`, no shell routes, no remote prompt forwarding, no command execution endpoints. Local collector only pushes outbound. |
| **Fail-Closed Authentication** | `ALLOWED_EMAIL` is required; an empty/invalid allowlist denies all logins and disables OAuth. Sessions use HMAC-SHA256 (`AUTH_SECRET`) with `HttpOnly`, `Secure` (on HTTPS/Vercel), `SameSite=Lax` cookies and 7-day expiry. |
| **OAuth CSRF & Spoofing Protection** | Cryptographic random `state` cookie verified via `crypto.timingSafeEqual`. `/login?error=...` strictly renders whitelisted error messages — no reflected XSS or phishing text spoofing. |
| **Timing-Safe Service Tokens** | `POST /api/usage` requires `Authorization: Bearer <SYNC_SECRET>` and `GET /api/widget` requires `WIDGET_TOKEN` (header or query param), both checked with `crypto.timingSafeEqual`. No wildcard CORS headers. |
| **Input Validation & Pollution Guard** | 4 MB hard cap on `POST /api/usage`, strict JSON object checks, whitelisted provider keys only (rejects `__proto__`, `constructor`, and unknown keys), and `redirect: "error"` on outbound credentialed fetches. |
| **Strict Security Headers** | Enforced via `next.config.ts`: `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-Robots-Tag: noindex, nofollow`, `poweredByHeader: false`, and `Cache-Control: no-store` on all `/api/*` routes. |
| **Outbound Secret Redaction** | `scripts/collect.mjs` redacts bearer tokens, JWTs, API keys (`sk-`, `sk-ant-`, `AIza`, `ya29.`, `GOCSPX-`, `ghp_`/`gho_`, `vercel_blob_rw_`), and PEM private keys before any snapshot is uploaded to the cloud. |
| **HTTPS-Only Sync** | `scripts/sync.mjs` refuses to send `SYNC_SECRET` over plain HTTP to any non-localhost destination. |

---

## What's New in v2.5.0

- **Upstash Redis Cloud Storage (`agentic-os:*` keys)** — replaced `@vercel/blob` completely with `@upstash/redis` (`KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`), keeping local JSON fallback for dev. Returns explicit `503 Storage unavailable` on failure without overwriting saved data or retrying in a loop.
- **ETag Metadata Fast-Path** — separate tiny `:updatedAt` keys let `GET /api/usage`, `GET /api/history`, and `GET /api/widget` return `304` after checking only the timestamp key (single `MGET` for widgets), slashing Redis bandwidth drastically.
- **Reduced Polling & History Sync Throttling** — dashboard polls every **5 minutes** only while the tab is visible (plus instant refresh on focus), and `scripts/sync.mjs` pushes History Lake at most once every **6 hours** and only when its content hash (excluding `updatedAt`) changed.

## What's New in v2.4.0

- **Settings Screen (`System → Settings` & header gear button)** — toggle which AI tools (`Claude Code`, `OpenAI Codex`, `Google Antigravity`, `Cursor IDE`, `Gemini CLI`, `OpenCode`) appear across Overview, Kanban, Activity Feed, Analytics, Config Explorer, Attention Inbox, and Android home-screen widgets. Preferences sync securely across devices via `/api/preferences` (OAuth-protected, Upstash Redis, composite widget `ETag`).
- **Opt-In Cursor Defaults** — `claude`, `codex`, and `antigravity` are now the clean default set; Cursor (along with Gemini CLI and OpenCode) is only collected and displayed when explicitly selected during `npm run setup`, configured in `ENABLED_PROVIDERS`, or enabled in Settings.
- **Zero-RCE Preserved** — includes a copy-ready `ENABLED_PROVIDERS=...` helper snippet for updating local collection safely without exposing remote command execution.

## What's New in v2.3.0

- **Deeper Multi-Year Local History Lake** — expanded `scripts/index-history.mjs` to scan Claude subagent trees up to `depth 6`, link `subagents/*.jsonl` spawn edges, supplement missing/0-token Codex threads from `sessions/` & `archived_sessions/`, parse Antigravity `brain/*/transcript*.jsonl` with real dates (fixing bogus `2001-01-01` timestamps), and aggregate up to **730 daily rollups + 1,000 searchable archived sessions + `allTimeSummary`**. Analytics now offers **`24h | 7d | 30d | 90d | 365d | All-Time`** backed by a single shared `/api/history` ETag fetch, weekly-grouped trend bars for long ranges, and paginated archive search.
- **Global Activity Feed (`Workflows → Activity Feed`)** — unified cross-provider chronological event stream (`user`, `assistant`, `tool`, `subagent`, `error`) with provider/kind/project filters, search, inline detail expand, and direct jump to Session Inspector or Flow & Trace DAG.
- **Workflow Intelligence (`Workflows → Intelligence`)** — 48-hour parallel concurrency Gantt, `Tool → Tool` execution transition flow, error propagation map, and clickable Session Complexity Scatter (`turns vs. cost`).
- **Provider-Aware Config Explorer (`System → Config Explorer`)** — read-only, secret-redacted inventory of hooks, skills, agents, commands, rules, MCP servers, plugins, sandbox policy, and memory file sizes across Claude, Codex, Antigravity, and Cursor. Env vars, API keys, and tokens are **never** read or uploaded.
- **Live Task / Todo Progress** — extracts `TodoWrite`/`TaskCreate`/`TaskUpdate` (Claude) and `update_plan` (Codex) into compact Kanban card pills and a segmented checklist panel inside the Session Inspector.
- **Cost Coverage Safeguard & Alerts** — API-equivalent cost info badge, `npm run cost-snapshot` (`snapshot` / `compare`) upgrade safeguard, dynamic browser tab title (`(N) ● M · AppName`), and opt-in Web Audio chime + Desktop Notification toggle (muted by default).

## What's New in v2.1.0

- **Cross-Device Alert Ack Sync (`/api/attention-ack`)** — reading or marking alerts handled on the web dashboard syncs securely to Upstash Redis and updates `/api/widget`'s `attentionCount` (with composite `ETag`), clearing the Android widget badge automatically **without rebuilding the APK**.
- **One-Line Auto-Installer & Express Mode** — `install.ps1` (Windows) and `install.sh` (macOS/Linux), 2-path setup menu (30s Quick Local vs. Full Cloud with `npx vercel` fallback, auto URL detection, auto-copy OAuth Redirect URI, browser auto-open), plus zero-question `npm run setup -- --express`.
- **Setup & Health Doctor (`npm run doctor`)** — checks Node.js, detected AI tools, `.env.local` keys (zero secrets printed), Vercel link, background sync schedule, and local caches.

## What's New in v2.0.0

- **Custom Tri-Node Orchestration Core Logo** — bespoke geometric brand mark across web UI, login screen, PWA icons (`192`/`512`), and Android launcher vector drawable.
- **Local History Lake (`npm run index-history`)** — incremental SQLite indexer (`~/.agentic-os/history.sqlite`) aggregating up to **365 days** of Claude, Codex (`state_5.sqlite`), Antigravity (`conversation_summaries.db`), Gemini CLI, Cursor, and OpenCode history with **zero raw conversation text uploaded**. Served separately via `/api/history` with `ETag`/`304`, powering a 365-day heatmap, 30/90/365d trend chart, sortable **Model Efficiency Scorecard**, sanitized **File Hotspots**, and cross-agent search over the latest 350 historical sessions.
- **Flow & Trace DAG (`Workflows → Flow & Trace`)** — interactive SVG DAG canvas (plus responsive mobile step-tree) and Langfuse-style Trace Waterfall for live sessions, SQLite spawn trees, and local orchestrator missions.
- **Waiting-for-You Attention Inbox + Android Widget Badge** — live header drawer aggregating blocked sessions, error loops, and missions awaiting review, plus a compact `⚠ N` attention badge on both Android home-screen widgets (Dark & Light).
- **Local Cross-Model Orchestrator (`npm run orchestrate`) & Pre-Flight Model Picker** — discovers **actually installed models and live quotas** (`npm run models`), lets you choose Orchestrator, Coder, Frontend, and Cross-Model Oracle reviewer models beforehand (or `auto`), isolates every worker in a Git Worktree (`worktree-pr` default; `plan-only` optional), shares project decisions via SQLite ledger (`npm run ledger`), and exposes a zero-dependency stdio MCP server (`npm run mcp-bridge`).
- **100% Read-Only Cloud Guarantee Preserved** — Vercel exposes zero command execution endpoints. The dashboard's Orchestrator Blueprint Builder generates a copy-ready local CLI command you run on your own machine.

### Quick Local Commands (v2.0.0)

```bash
# Discover locally installed models & live quotas
npm run models

# Incrementally index local agent history into ~/.agentic-os/history.sqlite
npm run index-history

# Launch interactive local cross-model orchestrator (default policy: worktree-pr)
npm run orchestrate

# Validate a mission blueprint without invoking any agent CLIs
npm run orchestrate -- --project . --goal "Add health check" --orchestrator auto --coder auto --reviewer auto --policy worktree-pr --dry-run

# Add a shared project decision to the local SQLite ledger
npm run ledger -- add --project my-app --kind decision --title "Use ETag polling on API routes"
```

---

## License

Released under the [MIT License](LICENSE).
