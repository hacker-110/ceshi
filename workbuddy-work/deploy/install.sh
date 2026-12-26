#!/usr/bin/env bash
# 环境检查与初始化（零第三方依赖，无需 npm install）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
ENV_FILE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env}"          # muse-work/.env
ENV_EXAMPLE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env.example}" # muse-work/.env.example

say()  { printf '\033[1;32m[install]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[install]\033[0m %s\n' "$*" >&2; }
fail() { printf '\033[1;31m[install]\033[0m %s\n' "$*" >&2; exit 1; }

# 1. 检查 Node 版本 >= 22.5（node:sqlite 最低要求）
command -v node >/dev/null 2>&1 || fail "未找到 node，请安装 Node.js >= 22.5"
NODE_VER="$(node -p 'process.versions.node')"
MAJOR="$(node -p 'process.versions.node.split(".").map(Number)[0]')"
MINOR="$(node -p 'process.versions.node.split(".").map(Number)[1]')"
if (( MAJOR < 22 || (MAJOR == 22 && MINOR < 5) )); then
  fail "Node 版本 $NODE_VER 过低，需要 >= 22.5（当前后端使用内置 node:sqlite）"
fi
say "Node 版本：$NODE_VER ✓"

# 2. 检查 node:sqlite 可用
node -e "require('node:sqlite')" >/dev/null 2>&1 \
  || fail "node:sqlite 不可用，请升级 Node（22.x 为实验特性，24 LTS 起稳定）"
say "node:sqlite 可用 ✓"

# 3. 检查服务目录
[[ -d "$SERVER_DIR" ]] || fail "服务目录不存在：$SERVER_DIR"
[[ -f "$SERVER_DIR/package.json" ]] || fail "缺少 package.json：$SERVER_DIR"
say "服务目录：$SERVER_DIR ✓"

# 4. 无第三方依赖，无需 npm install
if [[ -f "$SERVER_DIR/package-lock.json" || -d "$SERVER_DIR/node_modules" ]]; then
  warn "检测到 node_modules/package-lock，但后端为零依赖；请确认无多余依赖"
fi

# 5. 初始化 .env（不存在时从模板复制）
if [[ ! -f "$ENV_FILE" ]]; then
  if [[ -f "$ENV_EXAMPLE" ]]; then
    cp "$ENV_EXAMPLE" "$ENV_FILE"
    say "已从 .env.example 生成 .env：$ENV_FILE（请编辑填入生产密钥）"
  else
    warn "无 .env.example，请手动创建 $ENV_FILE"
  fi
else
  say ".env 已存在：$ENV_FILE，跳过"
fi

# 6. 确保数据目录存在
DB_PATH="${AGENT_HQ_DB:-data/agent-hq.sqlite}"
if [[ -f "$ENV_FILE" ]]; then
  set -a; source "$ENV_FILE"; set +a
  DB_PATH="${AGENT_HQ_DB:-data/agent-hq.sqlite}"
fi
[[ "$DB_PATH" = /* ]] || DB_PATH="$SERVER_DIR/$DB_PATH"
mkdir -p "$(dirname "$DB_PATH")"
say "数据目录就绪：$(dirname "$DB_PATH")"

say "环境初始化完成。下一步：bash scripts/gen_secret.sh 生成密钥并写入 $ENV_FILE"
