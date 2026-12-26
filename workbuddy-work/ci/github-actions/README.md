# CI 工作流模板说明

## 路径映射（规范 §7.3 第 7 条）

GitHub Actions 属于平台强制的根路径文件（`.github/workflows/`）。按协作规范：

1. WorkBuddy 先在本目录提交源文件/模板 `ci.yml`；
2. 由 **Muse 审批**后执行受控集成到仓库根 `.github/workflows/ci.yml`；
3. 集成时在交付记录中注明平台路径映射（`workbuddy-work/ci/github-actions/ci.yml`
   → `.github/workflows/ci.yml`）。

WorkBuddy 本轮**不越界**直接创建 `.github/workflows/`。

## 三个 Job

| Job | 作用 | 关键点 |
|---|---|---|
| `backend-test` | 跑 Muse 后端测试 | `working-directory: muse-work/server`，`node-version: 24`，零网络零 Token |
| `secret-scan` | 密钥/令牌/私钥扫描 | 调用 `workbuddy-work/security/secret_scan.sh` |
| `shellcheck` | 脚本静态检查 | 扫描 `workbuddy-work/` |

## 集成后的触发建议

- `push` 到 `main` 与所有 `pull_request` 默认触发即可；
- 若后端引入第三方依赖，`backend-test` 需在 `setup-node` 后增加 `npm ci`
  （并设置 `cache-dependency-path`），当前零依赖无需。
- 是否接入仓库级自托管 runner、是否对 `main` 设置必需检查，由 Muse 决定。
