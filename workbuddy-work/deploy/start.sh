#!/usr/bin/env bash
# 启动后端服务（后台运行，写 PID 文件与日志）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
ENV_FILE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env}"   # muse-work/.env
PID_FILE="$SERVER_DIR/.agent-hq.pid"
LOG_FILE="${AGENT_HQ_LOG:-$SERVER_DIR/agent-hq.log}"

[[ -d "$SERVER_DIR" ]] || { echo "服务目录不存在：$SERVER_DIR" >&2; exit 1; }

# 加载 .env（如存在）
if [[ -f "$ENV_FILE" ]]; then
  set -a; source "$ENV_FILE"; set +a
fi

# 生产环境强校验
if [[ "${NODE_ENV:-development}" == "production" && -z "${AGENT_HQ_ADMIN_TOKEN:-}" ]]; then
  echo "错误：生产环境必须设置 AGENT_HQ_ADMIN_TOKEN，拒绝启动" >&2
  exit 1
fi

# 已在运行则跳过
if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "已在运行（PID $(cat "$PID_FILE")）"
  exit 0
fi

# 确保数据目录存在
DB_PATH="${AGENT_HQ_DB:-data/agent-hq.sqlite}"
[[ "$DB_PATH" = /* ]] || DB_PATH="$SERVER_DIR/$DB_PATH"
mkdir -p "$(dirname "$DB_PATH")"

cd "$SERVER_DIR"
# 直接以 node 启动（等价于 package.json 的 `npm start`），确保 PID 即服务进程，
# 便于 stop.sh 精确停止（`npm start` 会派生子进程导致 PID 失真、停不干净）。
nohup node src/index.mjs >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"
echo "已启动（PID $(cat "$PID_FILE")），日志：$LOG_FILE"
echo "端口：${PORT:-8787}；健康检查：bash $SCRIPT_DIR/healthcheck.sh"
