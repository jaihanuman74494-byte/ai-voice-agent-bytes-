#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

BYTE_PORT="${PORT:-3000}"
BYTE_URL="http://localhost:${BYTE_PORT}"
SERVER_PID=""
STARTED_SERVER=0

echo ""
echo "  =========================================="
echo "    BYTE  //  STANDALONE DESKTOP LAUNCHER"
echo "  =========================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js was not found on your PATH."
  echo "        Please install Node.js 18+ from https://nodejs.org and try again."
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] npm was not found on your PATH."
  exit 1
fi

if [[ ! -d "node_modules" ]]; then
  echo "[INFO] First-time setup: installing dependencies..."
  npm install
fi

is_server_ready() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS --max-time 2 "$BYTE_URL" >/dev/null 2>&1
  else
    node -e "fetch('${BYTE_URL}').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" >/dev/null 2>&1
  fi
}

find_app_browser() {
  # macOS application bundles
  local mac_apps=(
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    "/Applications/Chromium.app/Contents/MacOS/Chromium"
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
  )
  for app in "${mac_apps[@]}"; do
    if [[ -x "$app" ]]; then
      echo "$app"
      return 0
    fi
  done

  # Linux binaries on PATH
  local linux_bins=(
    "google-chrome"
    "google-chrome-stable"
    "microsoft-edge"
    "microsoft-edge-stable"
    "chromium"
    "chromium-browser"
    "brave-browser"
  )
  for bin in "${linux_bins[@]}"; do
    if command -v "$bin" >/dev/null 2>&1; then
      command -v "$bin"
      return 0
    fi
  done

  return 1
}

cleanup() {
  if [[ "$STARTED_SERVER" -eq 1 && -n "$SERVER_PID" ]]; then
    if kill -0 "$SERVER_PID" >/dev/null 2>&1; then
      echo ""
      echo "[INFO] Stopping Byte server (PID ${SERVER_PID})..."
      kill "$SERVER_PID" >/dev/null 2>&1 || true
      wait "$SERVER_PID" >/dev/null 2>&1 || true
    fi
  fi
}

trap cleanup INT TERM EXIT

if is_server_ready; then
  echo "[INFO] Byte server is already running at ${BYTE_URL}."
else
  echo "[INFO] Starting local Byte server (server.ts)..."
  PORT="$BYTE_PORT" npm run dev &
  SERVER_PID=$!
  STARTED_SERVER=1

  echo "[INFO] Waiting for ${BYTE_URL} to come online..."
  for _ in $(seq 1 70); do
    if is_server_ready; then
      break
    fi
    if ! kill -0 "$SERVER_PID" >/dev/null 2>&1; then
      echo "[ERROR] Byte server exited unexpectedly. Check the output above."
      exit 1
    fi
    sleep 0.5
  done

  if ! is_server_ready; then
    echo "[WARN] Server took longer than expected to respond. Opening window anyway..."
  fi
fi

if BROWSER_BIN="$(find_app_browser)"; then
  echo "[INFO] Opening Byte in standalone app window..."
  nohup "$BROWSER_BIN" --app="$BYTE_URL" --window-size=1280,820 --new-window >/dev/null 2>&1 &
else
  echo "[INFO] Chrome/Edge not found. Opening Byte in your default browser..."
  if command -v open >/dev/null 2>&1; then
    open "$BYTE_URL" >/dev/null 2>&1 &
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$BYTE_URL" >/dev/null 2>&1 &
  else
    echo "[INFO] Please open ${BYTE_URL} in your browser."
  fi
fi

if [[ "$STARTED_SERVER" -eq 1 && -n "$SERVER_PID" ]]; then
  echo "[DONE] Byte is live at ${BYTE_URL}. Press Ctrl+C in this window to stop the server."
  wait "$SERVER_PID"
else
  echo "[DONE] Byte window opened at ${BYTE_URL}."
fi
