#!/usr/bin/env bash
# 备份数据库（在线备份，无需停服），并保留最近 N 份
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SERVER_DIR="${AGENT_HQ_SERVER_DIR:-$REPO_ROOT/muse-work/server}"
ENV_FILE="${AGENT_HQ_ENV_FILE:-$SERVER_DIR/../.env}"

# 加载 .env 以读取 AGENT_HQ_DB
if [[ -f "$ENV_FILE" ]]; then
  set -a; source "$ENV_FILE"; set +a
fi

DB_PATH="${AGENT_HQ_DB:-data/agent-hq.sqlite}"
[[ "$DB_PATH" = /* ]] || DB_PATH="$SERVER_DIR/$DB_PATH"

BACKUP_DIR="${AGENT_HQ_BACKUP_DIR:-$SERVER_DIR/backups}"
KEEP="${AGENT_HQ_BACKUP_KEEP:-7}"

[[ -f "$DB_PATH" ]] || { echo "数据库不存在：$DB_PATH" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
TS="$(date +%Y%m%d-%H%M%S)"
DEST="$BACKUP_DIR/agent-hq-$TS.sqlite"

node "$SCRIPT_DIR/backup-db.mjs" "$DB_PATH" "$DEST"

# 校验目标文件是有效 SQLite（表头 "SQLite format 3"）
head -c 15 "$DEST" | grep -q "SQLite format 3" \
  || { echo "备份校验失败：$DEST 不是有效 SQLite 文件" >&2; exit 1; }
echo "校验通过：$DEST"

# 轮转：仅保留最近 KEEP 份
ls -1 "$BACKUP_DIR"/agent-hq-*.sqlite 2>/dev/null | sort \
  | head -n -"$KEEP" | while read -r f; do rm -f "$f"; echo "已清理旧备份：$f"; done

echo "当前备份目录：$BACKUP_DIR（保留最近 $KEEP 份）"
