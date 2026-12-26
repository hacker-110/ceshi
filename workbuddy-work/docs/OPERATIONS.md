# 运维手册（OPERATIONS）

> 覆盖：部署、启动/停止、升级、回滚、备份、恢复、监控、告警、故障排查。
> 所有命令以仓库根目录为工作目录；脚本均位于 `workbuddy-work/deploy/` 与 `scripts/`。

## 1. 日常操作

| 操作 | 命令 |
|---|---|
| 启动 | `bash workbuddy-work/deploy/start.sh` |
| 停止 | `bash workbuddy-work/deploy/stop.sh` |
| 重启 | `bash workbuddy-work/deploy/restart.sh` |
| 健康检查 | `bash workbuddy-work/deploy/healthcheck.sh` |
| 查看日志 | `tail -f muse-work/server/agent-hq.log` |
| 备份 | `bash workbuddy-work/deploy/backup.sh` |

脚本会按 `AGENT_HQ_SERVER_DIR` 或默认 `muse-work/server` 定位服务目录；可用环境变量覆盖。

## 2. 部署（首次上线）

1. 按 `docs/ENVIRONMENT.md` 完成环境初始化与 `.env` 配置。
2. `bash workbuddy-work/deploy/start.sh` 启动。
3. `bash workbuddy-work/deploy/healthcheck.sh` 确认 `/health` 正常。
4. 反向代理（Nginx/Caddy）把 443 指向本机 8787，HTTPS 终止在代理层；生产用
   `AGENT_HQ_CORS_ORIGIN` 指定前端域名。

## 3. 升级（滚动发布）

```bash
cd <repo>
git pull                       # 拉取最新 main（由 Muse 统一合并）
bash workbuddy-work/scripts/check_env.sh     # 升级前先校验环境/配置
bash workbuddy-work/deploy/backup.sh         # 升级前强制备份数据库
bash workbuddy-work/deploy/restart.sh        # 重启加载新代码
bash workbuddy-work/deploy/healthcheck.sh    # 升级后健康检查
```

> 数据库结构由后端启动时 `CREATE TABLE IF NOT EXISTS` 自动初始化/增量迁移；
> 若某次升级包含破坏性迁移，Muse 会在 `muse-work/docs/STATUS.md` 注明并给出迁移步骤，
> 升级前务必阅读。

## 4. 回滚

```bash
cd <repo>
git checkout <上一个稳定 Commit SHA>        # 由 Muse 提供
bash workbuddy-work/deploy/restart.sh
bash workbuddy-work/deploy/healthcheck.sh
```

如回滚涉及数据库结构不兼容，先恢复数据库备份：

```bash
bash workbuddy-work/deploy/stop.sh
bash workbuddy-work/deploy/restore.sh muse-work/server/backups/agent-hq-<时间戳>.sqlite
bash workbuddy-work/deploy/start.sh
```

## 5. 备份与恢复

- 备份：`deploy/backup.sh` 用 `node:sqlite` 在线 backup，无需停服；默认保留最近 7 份
  （`AGENT_HQ_BACKUP_KEEP` 可调），备份文件在 `muse-work/server/backups/agent-hq-<时间戳>.sqlite`。
- 恢复：`deploy/restore.sh <备份文件>`，会做安全确认（需 `AGENT_HQ_RESTORE_CONFIRM=yes`），
  恢复前建议先停服。
- 建议把备份目录接入对象存储/异地复制；至少每日一次全量备份（SQLite 单文件，成本低）。

## 6. 日志与监控

- 应用日志：`start.sh` 默认输出到 `muse-work/server/agent-hq.log`，含启动与请求日志。
- 日志归档：`monitoring/logrotate.conf` 为样例，按实际路径调整后放入系统 logrotate。
- 健康检查：`/health` 返回模式、实战执行开关、鉴权状态；可接外部探活。
- 关键指标：进程存活、`/health` 状态、磁盘空间、SQLite 文件大小、队列/待审核数量
  （`GET /api/v1/metrics/overview`）。

## 7. 告警建议

见 `monitoring/alerts.md`：服务不可用、数据库不可用、磁盘不足、备份失败、日志出现密钥等。

## 8. 故障排查

| 现象 | 排查 |
|---|---|
| 启动失败 `生产环境必须设置 AGENT_HQ_ADMIN_TOKEN` | `.env` 缺 `AGENT_HQ_ADMIN_TOKEN`，或 `NODE_ENV=production` 但未配置 |
| 启动报 `node:sqlite` 不存在 | Node 版本 < 22.5，升级 Node |
| 端口被占用 | `PORT` 冲突，换端口或停旧进程（`deploy/stop.sh`） |
| 保存 API Key 报 `SECRET_KEY_NOT_CONFIGURED` | 未设置 `AGENT_HQ_SECRET_KEY`，用 `scripts/gen_secret.sh` 生成 |
| 实战派发被拒 | 未配置模型（`MODEL_NOT_CONFIGURED`）或 `AGENT_HQ_PRODUCTION_EXECUTION` 未 `enabled` |
| `/health` 不通 | 检查进程、端口、防火墙、日志尾部 |
| 数据库损坏 | 用最近备份 `restore.sh` 恢复，并检查磁盘是否写满 |

## 9. 命令与脚本一致性承诺

本手册中的脚本路径、环境变量与当前仓库实际目录（`muse-work/server`、`workbuddy-work/`）一致；
如目录名统一改名（规范 §7 的 `muse/` vs 现状 `muse-work/`），需同步更新脚本中的
`AGENT_HQ_SERVER_DIR` 默认值与本手册。
