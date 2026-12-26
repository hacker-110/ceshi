# 部署脚本说明（deploy/）

> 所有脚本以仓库根为基准，通过 `AGENT_HQ_SERVER_DIR` 或默认 `../muse-work/server`
> 定位后端；均从仓库根目录调用，例如 `bash workbuddy-work/deploy/start.sh`。

| 脚本 | 用途 | 说明 |
|---|---|---|
| `install.sh` | 环境检查 + 初始化 | 校验 Node >= 22.5、node:sqlite，生成 `.env`、建数据目录 |
| `start.sh` | 启动 | 后台运行，写 PID 与日志；生产缺令牌拒绝启动 |
| `stop.sh` | 停止 | 优雅停止，超时强杀，清理 PID |
| `restart.sh` | 重启 | stop + start |
| `backup.sh` | 备份 | 在线备份 SQLite，校验有效性，保留最近 7 份 |
| `backup-db.mjs` | 备份辅助 | node:sqlite 在线 backup（被 backup.sh/restore.sh 调用） |
| `restore.sh` | 恢复 | 需 `AGENT_HQ_RESTORE_CONFIRM=yes` 二次确认，恢复前自动备份当前库 |
| `healthcheck.sh` | 健康检查 | 探测 `GET /health` |

## 反向代理与 HTTPS 建议

后端默认监听 `8787`，建议由 Nginx/Caddy 在边缘终止 TLS：

```nginx
server {
  listen 443 ssl;
  server_name <your-domain>;
  ssl_certificate     /path/to/fullchain.pem;
  ssl_certificate_key /path/to/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

生产环境同时设置后端环境变量 `AGENT_HQ_CORS_ORIGIN=https://<前端域名>`。

## 容器部署（可选）

```bash
# 在仓库根目录执行
docker compose -f workbuddy-work/deploy/docker-compose.yml up -d --build
docker compose -f workbuddy-work/deploy/docker-compose.yml ps
```

容器以非 root 用户运行，SQLite 持久化到 `agent-hq-data` 卷；
密钥通过 `muse-work/.env` 注入（该文件不入库）。

## 环境变量覆盖

| 变量 | 默认 | 用途 |
|---|---|---|
| `AGENT_HQ_SERVER_DIR` | `<repo>/muse-work/server` | 服务目录 |
| `AGENT_HQ_LOG` | `<server>/agent-hq.log` | 启动日志路径 |
| `AGENT_HQ_BACKUP_DIR` | `<server>/backups` | 备份目录 |
| `AGENT_HQ_BACKUP_KEEP` | 7 | 保留备份份数 |
| `AGENT_HQ_HEALTH_URL` | `http://localhost:8787/health` | 健康检查地址 |
| `AGENT_HQ_RESTORE_CONFIRM` | 无 | 恢复需设为 `yes` |
