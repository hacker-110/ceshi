#!/usr/bin/env bash
# 恢复数据库（需二次确认；建议先 stop.sh）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
ENV_FILE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env}"

if [[ -f "$ENV_FILE" ]]; then
  set -a; source "$ENV_FILE"; set +a
fi

DB_PATH="${AGENT_HQ_DB:-data/agent-hq.sqlite}"
[[ "$DB_PATH" = /* ]] || DB_PATH="$SERVER_DIR/$DB_PATH"

SRC="${1:-}"
[[ -n "$SRC" ]] || { echo "用法：restore.sh <备份文件路径>" >&2; exit 2; }
[[ -f "$SRC" ]] || { echo "备份文件不存在：$SRC" >&2; exit 1; }

# 校验备份文件为有效 SQLite
head -c 15 "$SRC" | grep -q "SQLite format 3" \
  || { echo "文件不是有效 SQLite 备份：$SRC" >&2; exit 1; }

# 覆盖保护：恢复前自动做一次当前库备份
if [[ -f "$DB_PATH" ]]; then
  PRE="$SERVER_DIR/backups/pre-restore-$(date +%Y%m%d-%H%M%S).sqlite"
  mkdir -p "$(dirname "$PRE")"
  node "$SCRIPT_DIR/backup-db.mjs" "$DB_PATH" "$PRE"
  echo "已把当前库备份到：$PRE"
fi

# 二次确认
if [[ "${AGENT_HQ_RESTORE_CONFIRM:-}" != "yes" ]]; then
  echo "即将用 $SRC 覆盖 $DB_PATH"
  echo "确认请设置环境变量后重跑：AGENT_HQ_RESTORE_CONFIRM=yes bash $0 $SRC"
  exit 1
fi

mkdir -p "$(dirname "$DB_PATH")"
cp "$SRC" "$DB_PATH"
# 清理可能的 WAL/SHM 残留，避免新旧不一致
rm -f "$DB_PATH-wal" "$DB_PATH-shm"

echo "恢复完成：$DB_PATH（来自 $SRC）"
