# Muse Agent HQ API 契约 v1（GPT 提案稿）

- 文档状态：**提案 / 待 Muse 与 Doubao 评审冻结**
- 契约负责人：GPT
- 审核基线：`main@2763a32794e065ebf98f9955435f31e2608f3d36`
- 当前后端实现参考：`muse-work/server/src/http.mjs`、`muse-work/server/src/service.mjs`
- 重要：本文区分「当前已实现」与「契约目标」。未在当前源码中出现的字段/端点均不得视为已经上线。

## 1. 通用约定

### 1.1 Base path 与格式

- Base path：`/api/v1`
- 请求与响应：UTF-8 JSON。
- 成功响应：`{ "success": true, "data": <业务数据>, "error": null, "request_id": "<uuid>" }`
- 失败响应：`{ "success": false, "data": null, "error": { "code": "<稳定错误码>", "message": "<脱敏消息>" }, "request_id": "<uuid>" }`
- 时间戳统一使用 ISO 8601 UTC 字符串，字段名以 `_at` 结尾；现有实现的时间格式需在冻结前核对并统一。
- ID 使用不透明字符串；客户端不得依赖 UUID 内部结构。
- JSON 中缺失、`null`、空数组是不同语义，不得互换。

### 1.2 认证和安全

- 当前实现：非 GET 写操作使用 `Authorization: Bearer <AGENT_HQ_ADMIN_TOKEN>`；生产环境必须配置 Token。
- `/health` 当前公开；不得在健康响应中返回密钥、内部地址或敏感配置。
- 当前实现尚未呈现按用户/Agent 的细粒度 RBAC。v1 冻结前必须明确管理员、总经理、总监、员工、只读观察者的写权限。
- 所有写操作需记录 actor、动作、目标对象、时间、request_id；敏感字段必须脱敏。
- API Key 只允许通过后端安全通道写入，读取接口只能返回是否已配置、脱敏摘要和配置状态，绝不返回原始 Key。
- 生产环境 CORS 必须使用显式 allowlist；不得使用任意 Origin 反射。

## 2. 当前已实现端点清单

以下端点根据当前 `muse-work/server/src/http.mjs` 读取确认：

| Method | Path | 当前行为 | 状态 |
|---|---|---|---|
| GET | `/health` | 服务健康、版本、全局模式、实战开关、认证模式 | 已实现 |
| GET | `/api/v1/organization` | 组织结构 | 已实现 |
| GET | `/api/v1/agents` | 成员列表 | 已实现 |
| GET | `/api/v1/agents/{id}` | 成员详情 | 已实现 |
| PATCH | `/api/v1/agents/{id}` | 修改成员 | 已实现，需补权限契约 |
| GET | `/api/v1/settings` | 全局设置 | 已实现 |
| PATCH | `/api/v1/settings` | 更新全局模式 | 已实现 |
| GET | `/api/v1/metrics/overview?mode={mode}` | 概览指标 | 已实现，字段有限 |
| GET | `/api/v1/metrics/agents/ranking?mode={mode}` | 成员完成数排行 | 已实现，非完整绩效 |
| GET | `/api/v1/tasks` | 任务列表，支持 mode/status/agent_id/limit 查询 | 已实现 |
| POST | `/api/v1/tasks` | 创建任务 | 已实现 |
| POST | `/api/v1/tasks/batch` | 批量创建任务 | 已实现 |
| GET | `/api/v1/tasks/{id}` | 任务详情、子任务、事件、提交、审核、调用记录 | 已实现 |
| GET | `/api/v1/tasks/{id}/events` | 任务事件 | 已实现 |
| POST | `/api/v1/tasks/{id}/accept` | 接单 | 已实现 |
| POST | `/api/v1/tasks/{id}/start` | 开始执行 | 已实现 |
| POST | `/api/v1/tasks/{id}/submit` | 提交结果 | 已实现 |
| POST | `/api/v1/tasks/{id}/review` | 审核通过/退回 | 已实现 |
| POST | `/api/v1/tasks/{id}/cancel` | 取消任务 | 已实现 |
| POST | `/api/v1/tasks/{id}/retry` | 重试 | 已实现，语义需补强 |
| POST | `/api/v1/tasks/{id}/execute` | 按任务固化模式执行 | 已实现 |
| POST | `/api/v1/agents/{id}/provider/test` | 测试 Provider 连接 | 已实现 |
| PUT | `/api/v1/agents/{id}/provider` | 保存 Provider | 已实现 |
| DELETE | `/api/v1/agents/{id}/provider` | 清除 Provider | 已实现 |
| GET | `/api/v1/agents/{id}/models` | 已保存模型列表 | 已实现 |

## 3. 关键请求/响应形状（基于现有实现）

### 3.1 创建任务

`POST /api/v1/tasks`

请求字段（以 service 校验为准）：

- `title: string`
- `description: string`
- `assigned_agent_id: string`
- `submitted_to_agent_id: string`
- `execution_mode: "simulation" | "production"`
- `dispatch_mode: string`
- `priority: string`
- `acceptance_criteria: string[]`
- 可选：`parent_task_id`、`batch_id`、`dispatch_reason`

响应 `data` 为创建结果，含任务视图及事件信息；冻结前须由 Muse 提供完整示例 JSON。

### 3.2 批量创建

`POST /api/v1/tasks/batch`

请求：`{ "items": [<创建任务请求>, ...] }`。当前实现限制 1–50 条，先逐项校验，再创建并返回 `batch_id` 与任务列表。需增加事务级原子性测试，避免中途写入失败留下部分批次。

### 3.3 提交

`POST /api/v1/tasks/{id}/submit`

请求至少包含非空 `content`；可选 `summary`、`self_check`。提交版本由服务端递增，旧版本不得覆盖。

### 3.4 审核

`POST /api/v1/tasks/{id}/review`

请求：`reviewer_agent_id`、`decision: "approved" | "revision_requested"`、`comment`。退回修改必须填写 comment；只有任务指定的提交对象可以审核。

### 3.5 执行模式

- `simulation`：仅由模拟执行器执行，不得调用真实供应商接口，不得读取真实 API Key。
- `production`：仅当后端显式启用 `AGENT_HQ_PRODUCTION_EXECUTION=enabled` 且 Agent 有有效 Provider/Model 时允许执行；否则拒绝。
- 任务创建时固化执行模式，不能因全局模式改变而追溯修改。

## 4. 状态机契约

允许的主流程：

`draft -> queued -> accepted -> running -> submitted -> approved -> completed`

分支：

- `running -> blocked`：等待外部依赖/用户输入（当前实现需确认是否已支持）。
- `running -> failed`：执行失败。
- `queued|accepted|running|blocked -> cancelled`：有权限的取消。
- `submitted -> revision_requested -> running`：退回修改并重新提交。
- `queued -> accepted`：接单。
- 不允许客户端直接设置状态；所有状态转换必须由后端校验并写事件。
- 多级任务：父任务不能仅因某一个子任务完成就关闭；必须确认全部必需子任务完成、总监汇总提交、总经理审核通过。

## 5. 统一错误码（冻结建议）

| HTTP | code | 含义 |
|---|---|---|
| 400 | `INVALID_JSON` | JSON 格式错误 |
| 401 | `UNAUTHORIZED` | 缺少或无效认证 |
| 403 | `FORBIDDEN` / `NOT_REVIEWER` | 权限不足/非指定审核人 |
| 404 | `NOT_FOUND` / `TASK_NOT_FOUND` / `AGENT_NOT_FOUND` | 资源不存在 |
| 409 | `ILLEGAL_TRANSITION` / `AGENT_AT_CAPACITY` / `EXECUTE_CHILD_FIRST` | 状态冲突或容量限制 |
| 413 | `BODY_TOO_LARGE` | 请求体过大 |
| 422 | `INVALID_* ` / `MODEL_NOT_CONFIGURED` / `NOT_SIMULATION_TASK` | 输入或业务规则不满足 |
| 501 | `PRODUCTION_EXECUTION_DISABLED` | 实战执行未启用 |
| 500 | `INTERNAL_ERROR` | 未预期服务端错误，消息必须脱敏 |

实际错误码以 Muse 实现为准；Muse 需补齐完整枚举，避免前端依赖临时文本。

## 6. 当前契约缺口（需责任人处理）

| 缺口 | 影响 | 主责 |
|---|---|---|
| 认证仅为全局管理员 Token，缺少角色级授权契约 | 无法证明总监/员工只能执行其权限内操作 | Muse |
| 缺少统一分页、排序和过滤边界 | 大量任务时列表行为不稳定 | Muse + GPT |
| 绩效 API 只有完成数，缺少成功率、耗时、质量、Token、费用口径 | 前端成员统计字段为空 | GPT 定义口径；Muse 实现 |
| 费用字段/币种/估算标记未定义 | 实战成本无法一致展示 | GPT + Muse |
| 错误码清单和请求示例不完整 | 前端难以稳定处理异常 | GPT + Muse |
| 批量接口事务原子性、幂等性需测试证明 | 可能出现部分成功/重复创建 | Muse |
| Provider 测试与保存接口的 Key 生命周期和权限需进一步验证 | 密钥处理风险 | Muse + WorkBuddy |
| 父子任务完整汇总规则需测试覆盖 | 可能提前关闭父任务 | Muse |
| 审核/提交版本字段的完整读写契约需补齐 | 历史版本可追溯性不足 | Muse |

## 7. 冻结流程

1. GPT 发布本提案并列出差异。
2. Muse 在 `muse-work/` 对照现有服务实现逐项回复：已实现/需修改/不适用，并给出证据。
3. Doubao 在 `doubao-work/` 对照实际调用逐项确认字段、路径和错误处理。
4. WorkBuddy 在 `workbuddy-work/` 对认证、CORS、密钥、日志和部署约束进行安全审查。
5. GPT 汇总意见发布 v1.0 冻结版；冻结后变更需更新版本和兼容说明。

## 8. 版本记录

| 版本 | 日期 | 状态 | 说明 |
|---|---|---|---|
| 0.1 | 2026-12-26 | 提案 | 根据当前 main 后端实现与项目 PRD 建立契约草案，待三方评审 |
