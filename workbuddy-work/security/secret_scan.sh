#!/usr/bin/env bash
# 仓库密钥 / 令牌 / 私钥扫描（模式匹配，供 CI 与本地使用）
# 分两类：高置信模式（全量扫描，命中即失败）；通用凭据赋值（排除测试目录与已知假值）
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

EXCLUDE_DIRS=('.git' 'node_modules' 'data' 'backups' 'dist' 'build')
GREP_EXCLUDES=()
for d in "${EXCLUDE_DIRS[@]}"; do
  GREP_EXCLUDES+=(--exclude-dir="$d")
done

FOUND=0
report() { echo "命中：$1"; shift; printf '%s\n' "$@"; echo "---"; FOUND=1; }

# ---- 第一类：高置信度模式，扫描全部文件（含测试）----
HIGH_PATTERNS=(
  'AKIA[0-9A-Z]{16}'                       # AWS Access Key ID
  'ghp_[A-Za-z0-9]{36}'                    # GitHub PAT (classic)
  'github_pat_[A-Za-z0-9_]{22,}'           # GitHub PAT (fine-grained)
  'xox[baprs]-[A-Za-z0-9-]{10,}'           # Slack token
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'     # 私钥（PEM）
)
for pat in "${HIGH_PATTERNS[@]}"; do
  matches="$(grep -rInE --binary-files=without-match "${GREP_EXCLUDES[@]}" -e "$pat" "$REPO_ROOT" 2>/dev/null || true)"
  [[ -n "$matches" ]] && report "$pat" "$matches"
done

# ---- 第二类：通用凭据赋值，排除测试目录 + 已知假值标记 ----
GEN_PATTERNS=(
  'sk-[A-Za-z0-9]{20,}'                          # 常见 sk 令牌
  'api[_-]?key[[:space:]]*[:=][[:space:]]*["'"'"']?[A-Za-z0-9+/=_-]{16,}'
  'secret[[:space:]]*[:=][[:space:]]*["'"'"']?[A-Za-z0-9+/=_-]{16,}'
  'passw(or)?d[[:space:]]*[:=][[:space:]]*["'"'"']?[A-Za-z0-9+/=_-]{8,}'
)
GEN_EXCLUDES=("${GREP_EXCLUDES[@]}" --exclude-dir=tests --exclude-dir=test --exclude-dir=__tests__ --exclude-dir=test-data)
FAKE_MARKERS='(test|example|placeholder|fake|dummy|xxxx|12345|process\.env|your[_-]|example\.com)'
for pat in "${GEN_PATTERNS[@]}"; do
  raw="$(grep -rInE --binary-files=without-match "${GEN_EXCLUDES[@]}" -e "$pat" "$REPO_ROOT" 2>/dev/null || true)"
  matches="$(printf '%s\n' "$raw" | grep -viE "$FAKE_MARKERS" || true)"
  [[ -n "$matches" ]] && report "$pat" "$matches"
done

# ---- .env 文件检查（只允许 .env.example 存在）----
env_files="$(find "$REPO_ROOT" -name '.env' -not -path '*/.git/*' -not -path '*/node_modules/*' 2>/dev/null || true)"
if [[ -n "$env_files" ]]; then
  report "已提交的 .env 文件" "$env_files"
fi

if [[ "$FOUND" -eq 1 ]]; then
  echo "扫描结果：存在疑似密钥或敏感文件，请处理后再提交"
  exit 1
fi

echo "扫描通过：未发现真实密钥/令牌/私钥/.env"
exit 0
