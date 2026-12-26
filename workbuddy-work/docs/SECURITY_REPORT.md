# 安全检查报告（首轮基线）

- 检查人：WorkBuddy（DevOps / 工程自动化负责人）
- 检查日期：2026-12-26
- 检查对象：仓库 `hacker-110/ceshi` 当前 `main` 分支，重点 `muse-work/` 与根目录公共文件
- 结论：**无 P0/P1 安全缺陷**；发现若干需改进项（见 §4），其中根 `.gitignore` 覆盖不足为最高优先改进项。

## 1. 检查范围与方法

- 人工审阅后端源码、`.env.example`、根 `.gitignore`、文档。
- 运行 `security/secret_scan.sh`（模式匹配扫描）与 `scripts/check_env.sh`。
- 本地跑通后端测试（14/14 通过，零网络、零 Token），确认无真实调用。

## 2. 已确认的安全设计（良好实践）

| 项 | 实现情况 |
|---|---|
| API Key 落库 | AES-256-GCM 加密，只回显尾号，无明文 |
| 生产鉴权 | 写接口需 `Authorization: Bearer <AGENT_HQ_ADMIN_TOKEN>`；生产缺令牌拒绝启动 |
| 保存 Key 前置 | 未配置 `AGENT_HQ_SECRET_KEY` 拒绝保存明文 Key |
| SSRF 防护 | Base URL 仅 https，拦截 localhost / 内网 / 云元数据地址 / 私网 DNS |
| 演习隔离 | 演习执行器本地模拟，零网络、零 Token，调用记录 tokens=0 |
| 实战默认关 | `AGENT_HQ_PRODUCTION_EXECUTION` 默认 `disabled` |
| 幂等 | 任务创建支持 `idempotency_key`，防重复派发 |

## 3. 密钥扫描结果

对当前 `main` 分支扫描常见密钥/令牌/私钥模式（AKIA、`ghp_`、`github_pat_`、`sk-`、
`xoxb-`、`-----BEGIN ... PRIVATE KEY-----`、`password=`、`api_key=` 等），
**未发现真实密钥泄漏**。仓库中仅存在 `.env.example`（占位符，无真实值）。

## 4. 需改进项（建议项，非阻断）

| 级别 | 问题 | 影响 | 建议 |
|---|---|---|---|
| 高 | 根 `.gitignore` 为通用 Java 模板，**未忽略 `.env`、`*.sqlite`、`data/`、`*.log`、`node_modules/`** | 开发者易误提交 `.env`、SQLite 库文件、日志到 Git | 由 Muse 在根 `.gitignore` 追加环境/数据/日志忽略项（WorkBuddy 已在本目录 `.gitignore` 提供参考，见 `workbuddy-work/.gitignore`，并附变更提案） |
| 中 | `node:sqlite` 为 Node 22.x 实验特性 | 上游 API 可能变动 | 优先部署 Node 24 LTS；锁定 Node 主版本 |
| 中 | SSRF 存在 DNS 解析与请求间 rebinding 竞态（Muse 已自评） | 理论上可绕过内网拦截 | 后续加 IP pinning 加固（列 Phase 后续） |
| 低 | 开发环境写接口在未设令牌时放行 | 本地联调便利，误配到生产有风险 | 生产强制令牌已兜底；建议生产部署脚本强校验 `NODE_ENV=production` |

## 5. 建议后续安全项（规范 §4.2 D）

- 接入依赖安全扫描：当前零第三方依赖，暂无依赖 CVE 面；若后续引入依赖，CI 加
  `npm audit` / OSS 扫描。
- 日志脱敏复查：确认请求日志不回显 `Authorization` 头与 API Key（当前未发现）。
- 备份文件权限：备份目录建议 `chmod 700`，接入异地复制。
- 上传/附件：当前 MVP 无附件上传；若开启，需做类型、大小、病毒扫描与访问控制。

## 6. 结论

当前代码库安全基线良好，可进入后续里程碑。**唯一需 Muse 尽快处理的是根 `.gitignore`
覆盖不足**（见 §4 第一项）；WorkBuddy 已按规范 §7.5 在本目录提交建议版本，待 Muse 审批实施。
