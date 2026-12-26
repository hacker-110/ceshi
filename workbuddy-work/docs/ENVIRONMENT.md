# 环境搭建说明（ENVIRONMENT）

> 适用对象：本地开发机、测试服务器、生产服务器。
> 后端技术栈由 Muse 冻结：**零第三方依赖 Node.js >= 22.5 + node:sqlite（SQLite）**，
> 无 `npm install` 步骤。

## 1. 前置依赖

| 依赖 | 版本要求 | 说明 |
|---|---|---|
| Node.js | >= 22.5（建议 22.20+ / 24 LTS） | 后端使用内置 `node:sqlite`（22.5 引入，22.x 有 ExperimentalWarning，24 起稳定） |
| npm | 随 Node 附带 | 仅用于 `npm start` / `npm test` 脚本入口，无第三方包 |
| curl | 任意 | 用于健康检查 |
| git | 任意 | 拉取仓库 |
| 端口 | 8787（默认，可用 `PORT` 覆盖） | 需在防火墙/安全组放行 |

> `node:sqlite` 在 Node 22.x 为实验特性，启动时会打印
> `ExperimentalWarning: SQLite is an experimental feature`，属预期现象，不影响运行。

## 2. 环境变量清单

完整清单见 `muse-work/.env.example`。关键项如下：

| 变量 | 必填 | 说明 |
|---|---|---|
| `PORT` | 否 | 监听端口，默认 8787 |
| `NODE_ENV` | 是（生产） | `development` / `production` |
| `AGENT_HQ_DB` | 否 | SQLite 文件路径，默认 `data/agent-hq.sqlite`（相对 server 目录） |
| `AGENT_HQ_ADMIN_TOKEN` | 是（生产） | 所有写接口的 Bearer 令牌；生产缺失则拒绝启动 |
| `AGENT_HQ_SECRET_KEY` | 保存 Key 前必填 | 32 字节密钥，hex（64 字符）或 base64；缺失则拒绝明文保存 API Key |
| `AGENT_HQ_PRODUCTION_EXECUTION` | 否 | `disabled`（默认）/ `enabled`，控制真实模型调用总开关 |
| `AGENT_HQ_CORS_ORIGIN` | 生产建议 | 生产环境前端域名；开发环境默认放行跨域 |

生成密钥：

```bash
bash workbuddy-work/scripts/gen_secret.sh
# 输出：
#   AGENT_HQ_SECRET_KEY=<64 位 hex>
#   AGENT_HQ_ADMIN_TOKEN=<随机令牌>
```

## 3. 初始化步骤（新机器）

```bash
# 1. 克隆仓库
git clone <repo-url> && cd <repo>

# 2. 检查环境并初始化（自动校验 Node 版本与 node:sqlite）
bash workbuddy-work/deploy/install.sh

# 3. 配置环境变量
cp muse-work/.env.example muse-work/.env
# 编辑 muse-work/.env，生产环境至少填 AGENT_HQ_ADMIN_TOKEN 与 AGENT_HQ_SECRET_KEY

# 4. 校验配置
bash workbuddy-work/scripts/check_env.sh

# 5. 启动 + 健康检查
bash workbuddy-work/deploy/start.sh
bash workbuddy-work/deploy/healthcheck.sh
```

## 4. 验证清单

```bash
# 后端测试（零网络、零 Token）
cd muse-work/server && npm test          # 期望 14/14 通过

# 健康检查
curl -fsS http://localhost:8787/health   # 返回 {success:true,...}
```

## 5. 各环境差异

| 项 | 开发 | 生产 |
|---|---|---|
| `NODE_ENV` | `development` | `production` |
| `AGENT_HQ_ADMIN_TOKEN` | 可不设（写接口放行） | 必须设置，否则拒绝启动 |
| `AGENT_HQ_PRODUCTION_EXECUTION` | `disabled` | 默认 `disabled`，仅授权后 `enabled` |
| CORS | 默认放行任意 dev server | 用 `AGENT_HQ_CORS_ORIGIN` 指定前端域名 |
| HTTPS | 本地 http | 建议经反向代理终止 TLS（见 `deploy/README.md`） |

## 6. 已知环境约束

1. `node:sqlite` 依赖 Node >= 22.5；目标环境 Node 版本不足时，需升级 Node 或与 Muse
   协商换 better-sqlite3 / PostgreSQL（会引入第三方依赖，需重新确认部署方式）。
2. 数据库为单文件 SQLite，多实例同时写需注意；MVP 单组织单实例部署不受影响。
3. SQLite 备份使用 `node:sqlite` 的在线 backup（见 `deploy/backup.sh`），无需停服。
