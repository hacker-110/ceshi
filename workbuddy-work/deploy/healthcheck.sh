#!/usr/bin/env bash
# 健康检查：GET /health
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
ENV_FILE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env}"

if [[ -f "$ENV_FILE" ]]; then
  set -a; source "$ENV_FILE"; set +a
fi

PORT="${PORT:-8787}"
URL="${AGENT_HQ_HEALTH_URL:-http://localhost:$PORT/health}"

if curl -fsS --max-time 5 "$URL" 2>/dev/null; then
  echo
  echo "健康检查通过：$URL"
  exit 0
else
  echo "健康检查失败：$URL（服务未运行或端口不通）" >&2
  exit 1
fi
