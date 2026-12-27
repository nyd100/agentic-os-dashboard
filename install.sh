#!/usr/bin/env bash
# Agentic OS Dashboard — One-Line macOS / Linux Installer
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/nyd100/agentic-os-dashboard/main/install.sh | bash
set -euo pipefail

echo ""
echo "=== Agentic OS Dashboard — Auto-Installer ==="

if ! command -v git >/dev/null 2>&1; then
  echo "[!] Git is required. Please install git first."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js 22+ is required. Install from https://nodejs.org/"
  exit 1
fi

NODE_MAJOR=$(node -v | sed 's/^v//' | cut -d. -f1)
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "[!] Node.js $NODE_MAJOR is too old. Please install Node.js 22+."
  exit 1
fi

if [ -f "./package.json" ]; then
  TARGET_DIR="$(pwd)"
else
  TARGET_DIR="$(pwd)/agentic-os-dashboard"
  if [ ! -d "$TARGET_DIR" ]; then
    echo "[*] Cloning repository into $TARGET_DIR ..."
    git clone https://github.com/nyd100/agentic-os-dashboard.git "$TARGET_DIR"
  fi
fi

cd "$TARGET_DIR"
echo "[*] Installing dependencies..."
npm install

echo "[*] Launching easy setup wizard..."
npm run setup
