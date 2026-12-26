#!/usr/bin/env bash
# 停止后端服务（按 PID 文件优雅停止，超时则强制终止）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
PID_FILE="$SERVER_DIR/.agent-hq.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "未找到 PID 文件，服务可能未运行"
  exit 0
fi

PID="$(cat "$PID_FILE")"
if ! kill -0 "$PID" 2>/dev/null; then
  echo "进程 $PID 不存在，清理 PID 文件"
  rm -f "$PID_FILE"
  exit 0
fi

echo "停止服务（PID $PID）..."
kill "$PID" 2>/dev/null || true

# 最多等待 10 秒
for _ in $(seq 1 10); do
  kill -0 "$PID" 2>/dev/null || break
  sleep 1
done

if kill -0 "$PID" 2>/dev/null; then
  echo "优雅停止超时，强制终止"
  kill -9 "$PID" 2>/dev/null || true
fi

rm -f "$PID_FILE"
echo "已停止"
