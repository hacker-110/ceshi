#!/usr/bin/env bash
# 生成密钥：AGENT_HQ_SECRET_KEY（32 字节 hex）+ AGENT_HQ_ADMIN_TOKEN（随机）
set -euo pipefail

SECRET_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
ADMIN_TOKEN="$(node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))")"

cat <<EOF
AGENT_HQ_SECRET_KEY=$SECRET_KEY
AGENT_HQ_ADMIN_TOKEN=$ADMIN_TOKEN

# 将上面两行写入 muse-work/.env（不要提交 .env）
EOF
