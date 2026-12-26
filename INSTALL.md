# Installation Guide — Agentic OS Dashboard

This step-by-step guide walks you through **everything** needed to set up your own private, zero-RCE **Agentic OS Dashboard** — from connecting AI providers and deploying to Vercel, to locking it down with Google OAuth 2.0, enabling background sync, and building the Android companion app with home-screen widgets.

> **Fastest path:** Run `npm run setup` after cloning and installing. The 5-phase interactive wizard handles every step below automatically (with hidden input for secrets).

---

## 1. Accounts & Prerequisites Checklist

Before you begin, make sure you have:

- [ ] **Node.js 20+** installed (Node.js **22+** recommended for built-in `node:sqlite` Cursor quota reading)
- [ ] **Git** installed
- [ ] **At least 1 of the 4 supported AI tools** signed in locally:
  - **Claude Code** (`claude auth login`)
  - **OpenAI Codex** (`codex login`)
  - **Google Antigravity** (`agy` CLI signed in)
  - **Cursor IDE** (desktop app signed in, or `WorkosCursorSessionToken` cookie)
- [ ] **Vercel account** (free Hobby tier is sufficient) + Vercel CLI (`npm i -g vercel`)
- [ ] **Google Cloud Console account** (free, no credit card needed) for OAuth 2.0 login protection
- [ ] *(Optional)* **JDK 17/21 + Android SDK** — only if you want to compile the native Android companion APK and home-screen widgets

---

## 2. One-Command Guided Installer (`npm run setup`)

```bash
git clone https://github.com/nyd100/agentic-os-dashboard.git
cd agentic-os-dashboard
npm install
npm run setup
```

### What the 5-Phase Wizard Does

| Phase | Action |
| --- | --- |
| **Phase 1 — Language, Branding & Providers** | Auto-detects installed AI tools (`claude`, `codex`, `antigravity`, `cursor`), Vercel CLI, `keytool`, and Android SDK. Lets you pick default language (**English LTR** or **Hebrew RTL**), dashboard title, providers (`all`, `detected`, or custom list), allowed Google email(s), and sync interval. |
| **Phase 2 — Secrets & Local Config** | Generates cryptographically random `SYNC_SECRET` (64 hex), `AUTH_SECRET` (64 hex), and `WIDGET_TOKEN` (48 hex). Writes gitignored `.env.local` (mode `0600`) and `agentic-os.config.json`. Offers a local collection smoke test (`node scripts/collect.mjs`). |
| **Phase 3 — Vercel & Private Blob** *(optional)* | Guides `vercel login`, `vercel link`, and creating a **Private** Vercel Blob store. Saves your deployment URL and runs `scripts/configure-env.mjs` to push env vars securely via stdin. |
| **Phase 4 — Google OAuth 2.0** *(optional)* | Prints the exact Authorized Redirect URI (`https://<your-app>.vercel.app/api/auth/callback/google`), collects `GOOGLE_CLIENT_ID` and masked `GOOGLE_CLIENT_SECRET`, pushes them to Vercel, and offers `vercel --prod`. |
| **Phase 5 — Sync & Android App** *(optional)* | Registers Windows Task Scheduler (`Agentic-OS-Sync`), creates macOS `launchd` plist, or prints Linux `cron` line. Optionally builds the Android APK and extracts/validates the keystore SHA-256 fingerprint to update `public/.well-known/assetlinks.json`. |

### Non-Interactive / Automation Flags

```bash
node scripts/setup.mjs --non-interactive \
  --name "My Agentic OS" \
  --locale en \
  --providers claude,codex,cursor \
  --email you@example.com \
  --url https://your-app.vercel.app \
  --interval 15
```

Run `node scripts/setup.mjs --help` for all supported flags.

> **Never commit `.env.local`, `agentic-os.config.json`, `.usage-cache.json`, or `*.apk`.** All are gitignored by default.

---

## 3. Connecting Each AI Provider

You can enable any combination of the 4 providers (`claude`, `codex`, `antigravity`, `cursor`).

### Claude Code (`claude`)
```bash
claude auth login
```
The collector reads local OAuth usage and JSONL sessions from `~/.claude` (or `CLAUDE_CONFIG_DIR`). It caches quotas for 14 minutes to avoid rate limits (`HTTP 429`) and automatically refreshes expired 8-hour access tokens via `claude auth status`.

### OpenAI Codex (`codex`)
```bash
codex login
```
The collector queries `codex app-server` RPC locally and scans sessions from `~/.codex` (or `CODEX_HOME`).

### Google Antigravity (`antigravity`)
Sign in via your local Antigravity engine (`agy`). The collector reads Gemini and third-party model quotas, AI credits, brain sessions, and subagents.

### Cursor IDE (`cursor`)
Two supported options:
1. **Automatic (recommended on Node 22+):** Simply stay signed in to the Cursor desktop app. `scripts/collect.mjs` reads `cursorAuth/accessToken` in read-only mode from `state.vscdb`.
2. **Manual override:** Copy your `WorkosCursorSessionToken` browser cookie from `https://www.cursor.com/settings` and provide it during `npm run setup` (stored masked in `.env.local` as `CURSOR_SESSION_TOKEN`).

---

## 4. Deploying to Vercel + Private Blob

If you skipped Phase 3 in `npm run setup`, run these steps manually:

```bash
npm i -g vercel
vercel login
vercel link
```

1. Open your project in the [Vercel Dashboard](https://vercel.com/dashboard).
2. Navigate to **Storage → Create Database → Blob**.
3. **CRITICAL:** Choose **Private** access (never Public). Vercel automatically attaches `BLOB_READ_WRITE_TOKEN` to your project.
4. Push your local environment variables from `.env.local` to Vercel:
   ```bash
   node scripts/configure-env.mjs
   ```
5. Deploy:
   ```bash
   vercel --prod
   ```

---

## 5. Securing with Google OAuth 2.0

The dashboard **fails closed** — if `ALLOWED_EMAIL`, `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, or `GOOGLE_CLIENT_SECRET` is missing, **all logins are rejected**.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** (or Internal if using Google Workspace).
   - Fill in App name (`Agentic OS`), support email, and developer contact email.
   - Add scopes: `openid`, `email`, and `profile`.
   - Under **Test users**, add every email you put in `ALLOWED_EMAIL`.
3. Go to **APIs & Services → Credentials → + Create credentials → OAuth client ID**:
   - **Application type:** `Web application`
   - **Name:** `Agentic OS Dashboard`
   - **Authorized redirect URIs:**
     ```text
     https://<your-app>.vercel.app/api/auth/callback/google
     ```
   - Leave **"Use this client for an AI-powered agent"** **unchecked**.
   - Click **Create** and copy the **Client ID** and **Client Secret**.
4. Save them to Vercel and redeploy:
   - **Windows (PowerShell):**
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/configure-google-oauth.ps1 -AppUrl "https://<your-app>.vercel.app"
     ```
   - **macOS / Linux:**
     ```bash
     vercel env add GOOGLE_CLIENT_ID production,preview --sensitive
     vercel env add GOOGLE_CLIENT_SECRET production,preview --sensitive
     vercel env add NEXT_PUBLIC_APP_URL production,preview --no-sensitive
     vercel --prod
     ```

### Verification Checklist
- [ ] Open your deployed URL in an incognito window → redirects to `/login`.
- [ ] Try signing in with a **non-allowlisted** Google account → blocked with generic denial message.
- [ ] Sign in with your **allowlisted** Google account → dashboard loads cleanly.
- [ ] Confirm `/login` never reveals which email(s) are allowed.

---

## 6. Automated Background Sync

Sync every **15 minutes** (recommended to stay well within provider rate limits).

### Windows (Task Scheduler)
```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-task.ps1 -IntervalMinutes 15
```
Test immediately: `schtasks /Run /TN Agentic-OS-Sync` or `npm run sync`.

### macOS (`launchd`)
Phase 5 of `npm run setup` creates `~/Library/LaunchAgents/com.agentic-os.sync.plist` automatically. Load it with:
```bash
launchctl load ~/Library/LaunchAgents/com.agentic-os.sync.plist
```

### Linux (`cron`)
```bash
crontab -e
# Every 15 minutes
*/15 * * * * cd /absolute/path/to/agentic-os-dashboard && /usr/bin/node scripts/sync.mjs >> sync.log 2>&1
```

---

## 7. Android Companion App, Dual Widgets & Fullscreen TWA

The `android-widget/` project builds an ad-free native APK with two resizable home-screen widgets (**Circular Gauges** and **Progress Bars**, each in Dark & Light themes) plus a fullscreen dashboard launcher.

### Build the APK

**Windows:**
```powershell
powershell -ExecutionPolicy Bypass -File android-widget/build-apk.ps1
```
Reads `DASHBOARD_SYNC_URL` and `WIDGET_TOKEN` automatically from `.env.local` and outputs `android-widget/AgenticOS-Android.apk`.

**macOS / Linux:**
```bash
cd android-widget
./gradlew assembleRelease
```

### Hide the Browser Address Bar (Fullscreen TWA)

1. Print your release keystore's SHA-256 fingerprint:
   ```bash
   keytool -list -v -keystore path/to/your.keystore -alias your-alias
   ```
2. Replace `"REPLACE_WITH_YOUR_APK_SHA256_FINGERPRINT"` in `public/.well-known/assetlinks.json` (or let Phase 5 of `npm run setup` do it automatically).
3. Redeploy to Vercel (`vercel --prod`).

---

## 8. Optional Extras: Alerts, Statusline & Windows Tray

- **Proactive Push Alerts (`scripts/alerts.mjs`):** Set any combination of `ALERT_TELEGRAM_BOT_TOKEN` + `ALERT_TELEGRAM_CHAT_ID`, `ALERT_DISCORD_WEBHOOK_URL`, or `ALERT_NTFY_TOPIC_URL` (plus optional `ALERT_THRESHOLD_PCT=85`) in `.env.local`. Alerts fire **only on state transitions** (quota crosses threshold, quota resets to fresh window, provider goes offline/recovers, or new error loop).
- **Terminal Statusline:** Run `npm run statusline` (or `node scripts/statusline.mjs --plain` / `--json`) for instant zero-network quota output.
- **Windows System Tray Widget:** Run `powershell -WindowStyle Hidden -File scripts/tray-monitor.ps1` for a colored live tray indicator with right-click `Open Dashboard` and `Sync Now`.
- **Optional CLI Providers:** Add `gemini-cli` and/or `opencode` to `ENABLED_PROVIDERS` to monitor local sessions alongside the 4 primary providers.

---

## 9. Troubleshooting FAQ

| Issue | Solution |
| --- | --- |
| `/login` shows `oauth_not_configured` | Ensure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, and `ALLOWED_EMAIL` are all set in Vercel **and** redeploy (`vercel --prod`). |
| `redirect_uri_mismatch` on Google Sign-In | Ensure your Google Cloud Authorized Redirect URI matches `https://<your-app>.vercel.app/api/auth/callback/google` **exactly** (no trailing slash). |
| Claude shows `signed_out` or `HTTP 401` | Run `claude auth login` in your terminal, then run `npm run sync`. |
| Claude shows `HTTP 429` | Keep sync interval at `15` minutes or higher; `collect.mjs` automatically backs off and retains the last valid snapshot. |
| Dashboard stuck on "Waiting for first sync" | Verify `DASHBOARD_SYNC_URL` and `SYNC_SECRET` match between `.env.local` and Vercel, and verify your Blob store is **Private**. Run `npm run sync` to see exact output. |
| Cursor shows `signed_out` | Make sure Node.js 22+ is installed (for `node:sqlite`), or set `CURSOR_SESSION_TOKEN` in `.env.local`. |
| Want to change default language (`EN`/`HE`) | Click the `עב` / `EN` button in the header anytime, or set `NEXT_PUBLIC_DEFAULT_LOCALE=he` (or `en`) in Vercel env vars and redeploy. |
