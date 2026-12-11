#!/bin/bash
export HOME="/Users/roshansahni"
export USER="roshansahni"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

PROJECT_DIR="/Users/roshansahni/.gemini/antigravity/scratch/smartattend"
GIST_ID="436f9921a92a8925e6432d97c4b8eb5a"
REPO="Roshansahni/smartattend"
GIST_JSON="/tmp/smartattend-backend.json"
BACKEND_LOG="/tmp/smartattend_backend.log"
FRONTEND_LOG="/tmp/smartattend_frontend.log"
CF_LOG="/tmp/smartattend_cf.log"
LHR_LOG="/tmp/smartattend_lhr.log"
PINGGY_LOG="/tmp/smartattend_pinggy.log"
PUBLISH_LOG="/tmp/smartattend_publish.log"

BACKEND_PID=""
FRONTEND_PID=""
CF_PID=""
LHR_PID=""
PINGGY_PID=""

LAST_PUBLISHED_SIG=""
CF_FAILS=0
LHR_FAILS=0
PINGGY_FAILS=0
CHECK_TICK=0

cleanup_ports() {
  lsof -ti:8000 | xargs kill -9 2>/dev/null || true
  lsof -ti:5173 | xargs kill -9 2>/dev/null || true
  pkill -f "cloudflared tunnel" 2>/dev/null || true
  pkill -f "nokey@localhost.run" 2>/dev/null || true
  pkill -f "a.pinggy.io" 2>/dev/null || true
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

kill_pid_safe() {
  local pid="$1"
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    sleep 1
    kill -9 "$pid" 2>/dev/null || true
  fi
}

start_cf() {
  kill_pid_safe "$CF_PID"
  pkill -f "cloudflared tunnel --protocol http2 --url http://127.0.0.1:8000" 2>/dev/null || true
  rm -f "$CF_LOG"
  CF_FAILS=0
  /opt/homebrew/bin/cloudflared tunnel --protocol http2 --url http://127.0.0.1:8000 > "$CF_LOG" 2>&1 &
  CF_PID=$!
}

start_lhr() {
  kill_pid_safe "$LHR_PID"
  pkill -f "nokey@localhost.run" 2>/dev/null || true
  rm -f "$LHR_LOG"
  LHR_FAILS=0
  ssh -n -T \
    -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null \
    -o ExitOnForwardFailure=yes \
    -o ServerAliveInterval=15 \
    -o ServerAliveCountMax=3 \
    -R 80:127.0.0.1:8000 nokey@localhost.run > "$LHR_LOG" 2>&1 &
  LHR_PID=$!
}

start_pinggy() {
  kill_pid_safe "$PINGGY_PID"
  pkill -f "a.pinggy.io" 2>/dev/null || true
  rm -f "$PINGGY_LOG"
  PINGGY_FAILS=0
  ssh -n -T \
    -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null \
    -o ExitOnForwardFailure=yes \
    -o ServerAliveInterval=15 \
    -o ServerAliveCountMax=3 \
    -p 443 -R0:127.0.0.1:8000 a.pinggy.io > "$PINGGY_LOG" 2>&1 &
  PINGGY_PID=$!
}

extract_cf_url() {
  if grep -q 'Registered tunnel connection' "$CF_LOG" 2>/dev/null; then
    grep -o 'https://[-a-zA-Z0-9.]*\.trycloudflare\.com' "$CF_LOG" 2>/dev/null | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1
  fi
}

extract_lhr_url() {
  grep -oE 'https://[a-zA-Z0-9.-]*\.lhr\.life' "$LHR_LOG" 2>/dev/null | tail -n 1
}

extract_pinggy_url() {
  grep -oE 'https://[a-zA-Z0-9.-]*\.pinggy-free\.link' "$PINGGY_LOG" 2>/dev/null | tail -n 1
}

wait_for_dns() {
  local url="$1"
  [ -z "$url" ] && return 0
  local host="${url#https://}"
  local dns_wait=0
  while [ $dns_wait -lt 15 ]; do
    if [ -n "$(dig +short @1.1.1.1 "$host" 2>/dev/null)" ]; then
      break
    fi
    sleep 1
    dns_wait=$((dns_wait + 1))
  done
  sleep 3
  dscacheutil -flushcache 2>/dev/null || true
}

publish_endpoints() {
  local lhr_url="$1"
  local pinggy_url="$2"
  local cf_url="$3"
  local sig="${lhr_url}|${pinggy_url}|${cf_url}"
  if [ -z "${lhr_url}${pinggy_url}${cf_url}" ]; then
    return 1
  fi

  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  /opt/homebrew/bin/python3 - "$lhr_url" "$pinggy_url" "$cf_url" "$ts" "$GIST_JSON" <<'PYEOF'
import json, sys

raw_urls = [u.strip().rstrip("/") for u in sys.argv[1:4] if u.strip()]
ts, out_path = sys.argv[4], sys.argv[5]
api_urls = [f"{u}/api/v1" for u in raw_urls]
payload = {
    "api_url": api_urls[0] if api_urls else "",
    "api_urls": api_urls,
    "updated_at": ts,
}
with open(out_path, "w") as f:
    json.dump(payload, f)
PYEOF

  local gist_ok=0
  local pages_ok=0

  local attempt=0
  while [ $attempt -lt 3 ]; do
    if /opt/homebrew/bin/gh gist edit "$GIST_ID" "$GIST_JSON" >> "$PUBLISH_LOG" 2>&1; then
      gist_ok=1
      break
    fi
    attempt=$((attempt + 1))
    sleep 2
  done

  local b64
  b64=$(base64 < "$GIST_JSON" | tr -d '\n')
  attempt=0
  while [ $attempt -lt 3 ]; do
    local sha
    sha=$(/opt/homebrew/bin/gh api "repos/${REPO}/contents/backend.json?ref=gh-pages" --jq '.sha // empty' 2>/dev/null || true)
    if [ -n "$sha" ] && [ "$sha" != "null" ]; then
      if /opt/homebrew/bin/gh api -X PUT "repos/${REPO}/contents/backend.json" \
        -f message="chore: update live backend endpoints (${ts})" \
        -f branch="gh-pages" \
        -f content="$b64" \
        -f sha="$sha" >/dev/null 2>> "$PUBLISH_LOG"; then
        pages_ok=1
        break
      fi
    else
      if /opt/homebrew/bin/gh api -X PUT "repos/${REPO}/contents/backend.json" \
        -f message="chore: publish live backend endpoints (${ts})" \
        -f branch="gh-pages" \
        -f content="$b64" >/dev/null 2>> "$PUBLISH_LOG"; then
        pages_ok=1
        break
      fi
    fi
    attempt=$((attempt + 1))
    sleep 2
  done

  echo "[$ts] Published (gist=$gist_ok pages=$pages_ok) lhr=${lhr_url:-none} pinggy=${pinggy_url:-none} cf=${cf_url:-none}" >> "$PUBLISH_LOG"
  if [ "$gist_ok" -eq 1 ] || [ "$pages_ok" -eq 1 ]; then
    LAST_PUBLISHED_SIG="$sig"
    return 0
  fi
  return 1
}

cleanup_ports
sleep 1
start_backend
start_frontend
sleep 2
start_lhr
start_pinggy
start_cf

# Wait up to 25s for initial tunnel URLs to come up
boot_wait=0
LAST_CF_FOR_DNS=""
while [ $boot_wait -lt 25 ]; do
  cur_lhr=$(extract_lhr_url)
  cur_pinggy=$(extract_pinggy_url)
  cur_cf=$(extract_cf_url)
  if [ -n "$cur_lhr" ] && [ -n "$cur_pinggy" ] && [ -n "$cur_cf" ]; then
    break
  fi
  sleep 1
  boot_wait=$((boot_wait + 1))
done

cur_cf=$(extract_cf_url)
if [ -n "$cur_cf" ]; then
  wait_for_dns "$cur_cf"
  LAST_CF_FOR_DNS="$cur_cf"
fi
publish_endpoints "$(extract_lhr_url)" "$(extract_pinggy_url)" "$cur_cf"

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

  if ! kill -0 "$CF_PID" 2>/dev/null || grep -qE "Unauthorized: Tunnel not found|no more connections active and exiting" "$CF_LOG" 2>/dev/null; then
    start_cf
  fi

  if ! kill -0 "$LHR_PID" 2>/dev/null || grep -qE "Permission denied|closed by remote host|Connect failed" "$LHR_LOG" 2>/dev/null; then
    start_lhr
  fi

  if ! kill -0 "$PINGGY_PID" 2>/dev/null || grep -qE "Permission denied|closed by remote host|Connect failed" "$PINGGY_LOG" 2>/dev/null; then
    start_pinggy
  fi

  # Active end-to-end probe every 60s
  if [ $CHECK_TICK -ge 4 ] && [ $((CHECK_TICK % 6)) -eq 0 ]; then
    if curl -sf --max-time 5 "http://127.0.0.1:8000/api/v1/health" >/dev/null 2>&1; then
      if curl -sf --max-time 5 "https://api.github.com" >/dev/null 2>&1; then
        cur_cf=$(extract_cf_url)
        if [ -n "$cur_cf" ]; then
          if curl -sf --max-time 8 "${cur_cf}/api/v1/health" >/dev/null 2>&1; then
            CF_FAILS=0
          else
            CF_FAILS=$((CF_FAILS + 1))
            if [ $CF_FAILS -ge 3 ]; then start_cf; fi
          fi
        fi

        cur_lhr=$(extract_lhr_url)
        if [ -n "$cur_lhr" ]; then
          if curl -sf --max-time 8 "${cur_lhr}/api/v1/health" >/dev/null 2>&1; then
            LHR_FAILS=0
          else
            LHR_FAILS=$((LHR_FAILS + 1))
            if [ $LHR_FAILS -ge 3 ]; then start_lhr; fi
          fi
        fi

        cur_pinggy=$(extract_pinggy_url)
        if [ -n "$cur_pinggy" ]; then
          if curl -sf --max-time 8 "${cur_pinggy}/api/v1/health" >/dev/null 2>&1; then
            PINGGY_FAILS=0
          else
            PINGGY_FAILS=$((PINGGY_FAILS + 1))
            if [ $PINGGY_FAILS -ge 3 ]; then start_pinggy; fi
          fi
        fi
      fi
    fi
  fi

  cur_lhr=$(extract_lhr_url)
  cur_pinggy=$(extract_pinggy_url)
  cur_cf=$(extract_cf_url)
  cur_sig="${cur_lhr}|${cur_pinggy}|${cur_cf}"

  if [ -n "${cur_lhr}${cur_pinggy}${cur_cf}" ] && [ "$cur_sig" != "$LAST_PUBLISHED_SIG" ]; then
    if [ -n "$cur_cf" ] && [ "$cur_cf" != "$LAST_CF_FOR_DNS" ]; then
      wait_for_dns "$cur_cf"
      LAST_CF_FOR_DNS="$cur_cf"
    fi
    publish_endpoints "$cur_lhr" "$cur_pinggy" "$cur_cf"
  fi
done
