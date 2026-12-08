#!/bin/bash
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

PROJECT_DIR="/Users/roshansahni/.gemini/antigravity/scratch/smartattend"
GIST_ID="436f9921a92a8925e6432d97c4b8eb5a"
GIST_JSON="/tmp/smartattend-backend.json"
BACKEND_LOG="/tmp/smartattend_backend.log"
FRONTEND_LOG="/tmp/smartattend_frontend.log"
TUNNEL_LOG="/tmp/smartattend_tunnel.log"

cleanup_ports() {
  lsof -ti:8000 | xargs kill -9 2>/dev/null || true
  lsof -ti:5173 | xargs kill -9 2>/dev/null || true
  pkill -f "cloudflared tunnel --url http://localhost:5173" 2>/dev/null || true
}

start_backend() {
  cd "$PROJECT_DIR/backend" || exit 1
  "$PROJECT_DIR/backend/.venv/bin/uvicorn" main:app --host 0.0.0.0 --port 8000 > "$BACKEND_LOG" 2>&1 &
  BACKEND_PID=$!
}

start_frontend() {
  cd "$PROJECT_DIR/frontend" || exit 1
  /opt/homebrew/bin/npm run dev > "$FRONTEND_LOG" 2>&1 &
  FRONTEND_PID=$!
}

publish_tunnel_url() {
  local url="$1"
  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  printf '{"api_url":"%s/api/v1","updated_at":"%s"}\n' "$url" "$ts" > "$GIST_JSON"
  /opt/homebrew/bin/gh gist edit "$GIST_ID" "$GIST_JSON" >/dev/null 2>&1 || true
}

start_tunnel() {
  rm -f "$TUNNEL_LOG"
  /opt/homebrew/bin/cloudflared tunnel --url http://localhost:5173 > "$TUNNEL_LOG" 2>&1 &
  TUNNEL_PID=$!

  local retries=0
  local tunnel_url=""
  while [ $retries -lt 30 ]; do
    tunnel_url=$(grep -o 'https://[-a-zA-Z0-9.]*\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | tail -n 1)
    if [ -n "$tunnel_url" ]; then
      CURRENT_TUNNEL_URL="$tunnel_url"
      publish_tunnel_url "$tunnel_url"
      break
    fi
    sleep 1
    retries=$((retries + 1))
  done
}

cleanup_ports
sleep 1
start_backend
start_frontend
sleep 2
start_tunnel

while true; do
  sleep 10
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    lsof -ti:8000 | xargs kill -9 2>/dev/null || true
    start_backend
  fi
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    lsof -ti:5173 | xargs kill -9 2>/dev/null || true
    start_frontend
  fi
  if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
    start_tunnel
  else
    latest_url=$(grep -o 'https://[-a-zA-Z0-9.]*\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | tail -n 1)
    if [ -n "$latest_url" ] && [ "$latest_url" != "$CURRENT_TUNNEL_URL" ]; then
      CURRENT_TUNNEL_URL="$latest_url"
      publish_tunnel_url "$latest_url"
    fi
  fi
done
