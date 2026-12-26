#!/usr/bin/env bash
# 环境变量 / 配置检查（本地或 CI 前自检）
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
ENV_FILE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env}"

ok=0
warn() { printf '⚠  %s\n' "$*"; }
bad()  { printf '✗  %s\n' "$*"; ok=1; }
good() { printf '✓  %s\n' "$*"; }

# 1. .env
if [[ ! -f "$ENV_FILE" ]]; then
  warn "未找到 $ENV_FILE（开发可缺省，生产必填）"
else
  set -a; source "$ENV_FILE"; set +a
  good ".env 已加载"
fi

# 2. 模式与鉴权
MODE="${NODE_ENV:-development}"
echo "NODE_ENV=$MODE"
if [[ "$MODE" == "production" ]]; then
  [[ -n "${AGENT_HQ_ADMIN_TOKEN:-}" ]] || bad "生产环境缺少 AGENT_HQ_ADMIN_TOKEN（将拒绝启动）"
else
  echo "  开发环境：不强制 ADMIN_TOKEN"
fi

# 3. SECRET_KEY
if [[ -z "${AGENT_HQ_SECRET_KEY:-}" ]]; then
  warn "未设置 AGENT_HQ_SECRET_KEY（保存 API Key 前必须）"
else
  len="${#AGENT_HQ_SECRET_KEY}"
  if (( len >= 32 )); then good "SECRET_KEY 长度 $len（>=32）"; else bad "SECRET_KEY 过短（$len），建议 32 字节 hex/base64"; fi
fi

# 4. 实战执行开关
echo "AGENT_HQ_PRODUCTION_EXECUTION=${AGENT_HQ_PRODUCTION_EXECUTION:-disabled}"

# 5. Node / node:sqlite
if node -e "require('node:sqlite')" >/dev/null 2>&1; then
  good "node:sqlite 可用（Node $(node -p 'process.versions.node')）"
else
  bad "node:sqlite 不可用（Node 需 >=22.5）"
fi

# 6. 服务运行状态
PORT="${PORT:-8787}"
if curl -fsS --max-time 2 "http://localhost:$PORT/health" >/dev/null 2>&1; then
  good "服务已在 :$PORT 运行"
else
  echo "  服务未在 :$PORT 运行（未启动属正常）"
fi

echo
if [[ "$ok" -eq 0 ]]; then echo "检查通过"; else echo "存在需处理的问题（见上）"; fi
exit $ok
