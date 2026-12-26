# workbuddy-work — WorkBuddy 专属目录

WorkBuddy（DevOps / 工程自动化负责人）在本仓库的专属目录。
依据：仓库根目录《Muse Agent 总部多智能体团队协作与任务调度系统-产品需求与技术设计说明书.md》
与《Muse Agent总部四人协作分工与交付验收规范.md》第 4 节。

> 目录名说明：协作规范第 7 节写的专属目录是 `workbuddy/`，仓库实际建的是
> `workbuddy-work/`（另有 `muse-work/`、`doubao-work/`、`gpt-work/` 等）。
> 已由老大确认为 `workbuddy-work/`（`-work` 后缀），本轮只写 `workbuddy-work/`，
> 不擅自新建 `workbuddy/`、不改他人目录。

## 职责边界（规范 §4）

- 只做 DevOps / 工程自动化：开发环境、安装/启动/停止/重启、CI、部署、日志、监控、
  备份、恢复、回滚、安全扫描、运维文档。
- **不**重写 Muse 的后端核心（`muse-work/` 归 Muse）。
- **不**做前端（`doubao-work/` 归 Doubao）。
- **不**提交真实密钥、令牌、证书或生产数据。

## 目录结构

```text
workbuddy-work/
├── README.md                    # 本文件：目录归属与交付清单
├── .gitignore                   # 本目录敏感/临时文件忽略
├── docs/
│   ├── ENVIRONMENT.md           # 环境搭建说明
│   ├── OPERATIONS.md            # 运维手册（部署/升级/回滚/备份/故障排查/监控告警）
│   └── SECURITY_REPORT.md       # 首轮安全检查报告
├── deploy/
│   ├── README.md                # 部署脚本用法
│   ├── install.sh               # 环境检查与初始化
│   ├── start.sh                 # 启动
│   ├── stop.sh                  # 停止
│   ├── restart.sh               # 重启
│   ├── backup.sh                # 备份（安全备份 SQLite）
│   ├── backup-db.mjs            # 备份辅助（node:sqlite 安全备份）
│   ├── restore.sh               # 恢复（需确认）
│   ├── healthcheck.sh           # 健康检查
│   ├── Dockerfile               # 容器化（可选）
│   └── docker-compose.yml       # 容器编排（可选）
├── ci/
│   └── github-actions/
│       ├── ci.yml               # CI 工作流模板（待 Muse 审批后受控集成）
│       └── README.md            # 平台路径映射说明
├── scripts/
│   ├── check_env.sh             # 环境变量 / 配置检查
│   └── gen_secret.sh            # 生成 SECRET_KEY / ADMIN_TOKEN
├── security/
│   ├── secret_scan.sh           # 仓库密钥/令牌扫描
│   └── SECURITY_CHECKLIST.md    # 安全检查清单
└── monitoring/
    ├── logrotate.conf           # 日志归档配置
    └── alerts.md                # 告警建议
```

## 本轮交付（首轮 P0：环境、CI、部署、安全基线）

对应规范 §13 首轮任务「提交开发环境、CI、部署和安全基线方案」，交付：

1. 环境搭建说明（`docs/ENVIRONMENT.md`）
2. 安装 / 启动 / 停止 / 重启 / 备份 / 恢复 / 健康检查脚本（`deploy/`）
3. Docker 配置（`deploy/Dockerfile`、`docker-compose.yml`）
4. CI 工作流配置模板（`ci/github-actions/ci.yml`）
5. 健康检查与日志方案（`deploy/healthcheck.sh`、`monitoring/logrotate.conf`）
6. 备份、恢复和回滚脚本 / 手册（`deploy/backup.sh`、`deploy/restore.sh`、`docs/OPERATIONS.md`）
7. 安全检查报告（`docs/SECURITY_REPORT.md`、`security/`）
8. 运维故障排查文档（`docs/OPERATIONS.md`）

## 快速开始

```bash
# 1. 检查环境并初始化（Node >= 22.5，零第三方依赖，无需 npm install）
bash deploy/install.sh

# 2. 生成密钥（生产环境必做）
bash scripts/gen_secret.sh

# 3. 启动 / 停止 / 重启
bash deploy/start.sh
bash deploy/healthcheck.sh
bash deploy/stop.sh
bash deploy/restart.sh

# 4. 备份 / 恢复
bash deploy/backup.sh
bash deploy/restore.sh <backup-file>

# 5. 安全检查
bash security/secret_scan.sh
bash scripts/check_env.sh
```

## 平台路径映射说明（规范 §7.3 第 7 条）

GitHub Actions 属于平台强制的根路径文件（`.github/workflows/`）。WorkBuddy 按规范先在
本目录 `ci/github-actions/` 提交源文件/模板，由 Muse 审批后执行受控集成到仓库根
`.github/workflows/`，并在交付记录中注明路径映射。本轮 WorkBuddy **不越界**直接创建
`.github/workflows/`。

## 待确认 / 依赖

- 目录名已确认为 `workbuddy-work/`（`-work` 后缀，与 `muse-work/`、`doubao-work/`、`gpt-work/` 一致）。
- 后端技术栈已由 Muse 冻结为「零依赖 Node.js >= 22.5 + node:sqlite」，本目录脚本按此编写；
  若后续换 better-sqlite3 / PostgreSQL，需同步调整 `deploy/` 与 `docs/ENVIRONMENT.md`。
- CI 是否启用、触发分支、是否接入仓库级 runner，待 Muse 确认后由 Muse 受控集成。
