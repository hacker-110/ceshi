# API 清单（临时契约 v0.1，待 GPT 在 gpt-work 冻结后对齐）

统一信封：`{success, data, error:{code,message}|null, request_id}`。
写操作需 `Authorization: Bearer <AGENT_HQ_ADMIN_TOKEN>`（开发环境未设令牌时放行，生产强制）。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 健康检查：模式、实战执行开关、鉴权状态 |
| GET | `/api/v1/organization` | 部门 + 成员（含负载、模型） |
| GET | `/api/v1/agents` / `/api/v1/agents/{id}` | 成员列表 / 详情 |
| PATCH | `/api/v1/agents/{id}` | 改状态（active/paused/disabled）、容量 |
| POST | `/api/v1/agents/{id}/provider/test` | 临时测试连接拉模型列表，不保存 |
| PUT | `/api/v1/agents/{id}/provider` | 保存配置（Key 加密落库，只回尾号） |
| DELETE | `/api/v1/agents/{id}/provider` | 清空配置 |
| GET | `/api/v1/agents/{id}/models` | 已保存模型列表 |
| POST | `/api/v1/tasks` | 创建+派发（direct/director，simulation/production，支持 idempotency_key） |
| POST | `/api/v1/tasks/batch` | 批量派发（原子预检，`{items:[...]}`） |
| GET | `/api/v1/tasks?mode=&status=&agent_id=` | 任务列表 |
| GET | `/api/v1/tasks/{id}` | 详情：子任务、事件、提交、审核、调用记录 |
| GET | `/api/v1/tasks/{id}/events` | 时间线 |
| POST | `/api/v1/tasks/{id}/accept` `/start` `/submit` `/review` `/cancel` `/retry` | 生命周期（状态机校验） |
| POST | `/api/v1/tasks/{id}/execute` | 按任务固化模式执行：演习=本地模拟；实战=默认拒绝（未启用） |
| GET | `/api/v1/metrics/overview?mode=` | 今日派活 / 累计完成 / 待审核 / 排行（演习实战分开） |
| GET | `/api/v1/metrics/agents/ranking?mode=` | 成员排行（overview 的 ranking 部分） |
| GET | `/api/v1/settings` / PATCH | 全局模式（只影响新建任务） |

错误码（稳定）：`AGENT_NOT_FOUND`、`TASK_NOT_FOUND`、`ILLEGAL_TRANSITION`、
`AGENT_AT_CAPACITY`、`MODEL_NOT_CONFIGURED`、`PRODUCTION_EXECUTION_DISABLED`、
`NOT_REVIEWER`、`REVIEW_COMMENT_REQUIRED`、`SSRF_BLOCKED`、`INVALID_BASE_URL`、
`SECRET_KEY_NOT_CONFIGURED`、`UNAUTHORIZED`。

状态机：`queued → accepted → running → submitted → approved → completed`；
`submitted → revision_requested → running`；`running → failed → queued`；
非终态可 `cancelled`。负载 = accepted+running+revision_requested，每人默认上限 5。
