#!/bin/bash
export HOME="/Users/roshansahni"
export USER="roshansahni"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

PROJECT_DIR="/Users/roshansahni/.gemini/antigravity/scratch/smartattend"
GIST_ID="436f9921a92a8925e6432d97c4b8eb5a"
GIST_JSON="/tmp/smartattend-backend.json"
BACKEND_LOG="/tmp/smartattend_backend.log"
FRONTEND_LOG="/tmp/smartattend_frontend.log"
TUNNEL_LOG="/tmp/smartattend_tunnel.log"
PUBLISH_LOG="/tmp/smartattend_publish.log"

CURRENT_TUNNEL_URL=""
LAST_PUBLISHED_URL=""
FAIL_COUNT=0
CHECK_TICK=0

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

  local attempt=0
  while [ $attempt -lt 5 ]; do
    if /opt/homebrew/bin/gh gist edit "$GIST_ID" "$GIST_JSON" >> "$PUBLISH_LOG" 2>&1; then
      echo "[$ts] Published $url" >> "$PUBLISH_LOG"
      LAST_PUBLISHED_URL="$url"
      return 0
    fi
    echo "[$ts] gh gist edit failed (attempt $attempt)" >> "$PUBLISH_LOG"
    attempt=$((attempt + 1))
    sleep 3
  done
  return 1
}

stop_tunnel() {
  if [ -n "$TUNNEL_PID" ] && kill -0 "$TUNNEL_PID" 2>/dev/null; then
    kill "$TUNNEL_PID" 2>/dev/null || true
    sleep 1
    kill -9 "$TUNNEL_PID" 2>/dev/null || true
  fi
  pkill -f "cloudflared tunnel --url http://localhost:5173" 2>/dev/null || true
}

start_tunnel() {
  stop_tunnel
  rm -f "$TUNNEL_LOG"
  CURRENT_TUNNEL_URL=""
  LAST_PUBLISHED_URL=""
  FAIL_COUNT=0
  CHECK_TICK=0

  /opt/homebrew/bin/cloudflared tunnel --url http://localhost:5173 > "$TUNNEL_LOG" 2>&1 &
  TUNNEL_PID=$!

  local retries=0
  local tunnel_url=""
  while [ $retries -lt 30 ]; do
    tunnel_url=$(grep -o 'https://[-a-zA-Z0-9.]*\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1)
    if [ -n "$tunnel_url" ] && grep -q 'Registered tunnel connection' "$TUNNEL_LOG" 2>/dev/null; then
      CURRENT_TUNNEL_URL="$tunnel_url"
      local host="${tunnel_url#https://}"
      # Poll Cloudflare 1.1.1.1 until DNS record exists, then wait 10s so ISP resolvers don't cache NXDOMAIN
      local dns_wait=0
      while [ $dns_wait -lt 20 ]; do
        if [ -n "$(dig +short @1.1.1.1 "$host" 2>/dev/null)" ]; then
          break
        fi
        sleep 1
        dns_wait=$((dns_wait + 1))
      done
      sleep 10
      dscacheutil -flushcache 2>/dev/null || true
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
  CHECK_TICK=$((CHECK_TICK + 1))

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
    continue
  fi

  if grep -qE "Unauthorized: Tunnel not found|no more connections active and exiting" "$TUNNEL_LOG" 2>/dev/null; then
    start_tunnel
    continue
  fi

  latest_url=$(grep -o 'https://[-a-zA-Z0-9.]*\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1)
  if [ -n "$latest_url" ] && [ "$latest_url" != "$LAST_PUBLISHED_URL" ]; then
    CURRENT_TUNNEL_URL="$latest_url"
    publish_tunnel_url "$latest_url"
  fi

  # Active end-to-end probe every 60s (skip first 40s after tunnel creation for DNS warmup)
  if [ $CHECK_TICK -ge 4 ] && [ $((CHECK_TICK % 6)) -eq 0 ] && [ -n "$CURRENT_TUNNEL_URL" ]; then
    if curl -sf --max-time 5 "http://127.0.0.1:8000/api/v1/health" >/dev/null 2>&1; then
      if curl -sf --max-time 8 "${CURRENT_TUNNEL_URL}/api/v1/health" >/dev/null 2>&1; then
        FAIL_COUNT=0
      else
        # Confirm internet is reachable before restarting tunnel
        if curl -sf --max-time 5 "https://api.github.com" >/dev/null 2>&1; then
          FAIL_COUNT=$((FAIL_COUNT + 1))
          if [ $FAIL_COUNT -ge 3 ]; then
            start_tunnel
          fi
        fi
      fi
    fi
  fi
done
