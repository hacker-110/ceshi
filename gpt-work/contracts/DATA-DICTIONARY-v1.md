# Muse Agent HQ 数据字典 v1（提案）

- 状态：提案，待 Muse / Doubao / WorkBuddy 评审；不代表后端已经实现全部字段。
- 依据：main 当前代码与 `muse-work/docs/API.md` 临时契约 v0.1。
- 维护人：GPT。
- 原则：snake_case 为 HTTP/持久化字段基准；前端驼峰字段只存在于 Doubao 适配层。时间使用 ISO 8601 UTC 字符串；ID 作为不透明字符串处理。

## 1. 通用信封

| 字段 | 类型 | 语义 | 当前实现 |
|---|---|---|---|
| success | boolean | 请求是否成功 | 已实现 |
| data | object/array/null | 成功业务载荷；失败为 null | 已实现 |
| error | object/null | 失败错误信息；成功为 null | 已实现 |
| error.code | string | 稳定机器可读错误码 | 已实现，枚举需继续补齐 |
| error.message | string | 可向调用方展示的脱敏信息 | 已实现 |
| request_id | string | 本次请求追踪 ID | 已实现，UUID |

缺失字段、显式 null、空数组是不同语义。客户端不得用空值猜测“未加载”“无数据”或“未配置”。

## 2. 组织与成员

### Agent

| 字段 | 类型 | 说明 | 当前来源 |
|---|---|---|---|
| id | string | Agent 唯一标识 | agents.id |
| display_name | string | 显示名称 | agents.display_name |
| role_title | string | 角色名称 | agents.role_title |
| agent_type | enum(manager,director,employee) | 组织角色 | agents.agent_type |
| department_id | string/null | 所属部门 | agents.department_id |
| parent_agent_id | string/null | 上级 Agent | agents.parent_agent_id |
| status | enum(active,paused,disabled) | 可派单状态 | agents.status |
| skill_tags | string[] | 能力标签 | skill_tags_json |
| max_active_tasks | integer | 最大活动任务数 | agents.max_active_tasks |
| active_count | integer | 活动任务数 | 后端按 accepted/running/revision_requested 统计 |
| queued_count | integer | 排队任务数 | 后端统计 |
| model | object/null | 默认模型摘要，不含密钥 | model binding + provider |

当前 model 摘要只允许包含 model_id、provider_name、key_tail 等非秘密字段；严禁返回 API Key 原文、密文、IV 或认证令牌。

### Department

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | 部门 ID |
| name | string | 部门名称 |
| sort_order | integer | 展示顺序 |
| status | string | 当前部门状态字段 |

## 3. 任务

### Task 核心字段

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | 服务端生成的任务 ID |
| batch_id | string/null | 批次 ID |
| parent_task_id | string/null | 父任务 ID |
| title | string | 标题，非空 |
| description | string | 任务说明，非空 |
| acceptance_criteria | string[] | 验收标准 |
| priority | string | 优先级；枚举需由 Muse 与产品确认 |
| execution_mode | enum(simulation,production) | 创建时固化的执行模式 |
| dispatch_mode | enum(direct,director) | 直派或总监派发 |
| dispatch_reason | string | 服务端记录的派发原因 |
| created_by | string | 创建者标识 |
| assigned_agent_id | string/null | 实际执行 Agent |
| submitted_to_agent_id | string/null | 当前提交对象/审核对象 |
| status | TaskStatus | 后端状态机当前状态 |
| created_at / updated_at | ISO 8601 string | 创建/更新时间 |
| started_at / completed_at | ISO 8601 string/null | 开始/结束时间 |
| idempotency_key | string/null | 客户端幂等键；不得复用到不同请求 |

**请求字段的重要区别：** 创建任务的当前 HTTP 输入字段是 `target_agent_id`，后端据派发策略计算并持久化 `assigned_agent_id` / `submitted_to_agent_id`。后两者是任务资源字段，不应被客户端当作可自由指定的执行目标。见 API 契约 v1 §3.1。

### TaskEvent

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | 事件 ID |
| task_id | string | 关联任务 |
| event_type | string | 事件类型 |
| from_status / to_status | string/null | 状态变更前后值 |
| actor_id | string | 操作主体 |
| payload | object | 扩展事件数据；必须脱敏 |
| created_at | ISO 8601 string | 事件时间 |

### Submission / Review

- Submission：`id`、`task_id`、`agent_id`、`submission_version`、`content`、`summary`、`self_check`、`created_at`。
- Review：`id`、`task_id`、`submission_id`、`reviewer_agent_id`、`decision`（approved / revision_requested）、`comment`、`created_at`。
- 同一任务的 submission_version 从 1 递增；历史版本不可覆盖。

## 4. Provider 与模型调用

### Provider 配置（仅服务端持久化）

| 字段 | 类型 | 说明 |
|---|---|---|
| agent_id | string | 所属 Agent |
| provider_name | string | 供应商名称 |
| base_url | https URL | 经过 SSRF 校验的供应商地址 |
| secret_ciphertext / secret_iv / secret_tag | secret | AES-256-GCM 密文材料，仅服务端内部 |
| secret_tail | string | Key 尾号，可用于脱敏展示 |
| models | string[] | 供应商模型列表 |
| config_version | integer | 配置版本 |

任何 HTTP 响应、前端状态、日志、审计 metadata 均不得包含明文 Key 或可重建密钥的材料。

### ModelInvocation

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | 调用记录 ID |
| task_id / agent_id | string | 任务与 Agent |
| provider_id / model_id | string/null | 实际供应商与模型 |
| provider_request_id | string/null | 供应商请求标识 |
| idempotency_key | string/null | 调用幂等键 |
| execution_mode | enum | simulation / production |
| status | string | queued/running/succeeded/failed 等，枚举待统一 |
| input_tokens / output_tokens / total_tokens | integer/null | Token 用量；演习应为零或不产生真实调用记录 |
| latency_ms | integer/null | 延迟 |
| error_code / error_message_redacted | string/null | 脱敏错误 |
| started_at / finished_at | ISO 8601 | 调用时间 |

当前数据库已有调用 Token 字段，但未见完整费用字段。费用不得从 Token 数量直接伪造；需结合供应商、模型、计价版本和币种形成可追溯估算。

## 5. 指标数据

| 指标 | 定义建议 | 当前实现 |
|---|---|---|
| today_dispatched | 按指定 execution_mode 与 UTC 日界统计创建任务数 | 已有基础字段，时区口径需确认 |
| total_completed | 指定模式下 completed 任务累计数 | 已实现 |
| pending_review | 当前等待指定审核人的 submitted 任务数 | 已实现 |
| ranking.completed | Agent 在指定模式下完成任务数 | 已实现 |
| success_rate | 完成任务中成功数 / 已终结任务数，需定义取消/失败口径 | 未实现 |
| avg_latency_ms | 成功调用或任务全周期平均耗时，必须明确口径 | 未实现 |
| input_tokens / output_tokens / total_tokens | 按 Agent、任务、模式聚合 | 底层调用表有字段，聚合 API 未完整提供 |
| estimated_cost | 按供应商计价版本计算的估算成本 | 未实现 |
| currency | ISO 4217 币种代码 | 未实现 |

所有指标必须明确时间窗口、执行模式、时区、过滤条件和空样本返回规则。无数据时返回 null/空数组并在 UI 显示“暂无数据”，不得伪造 0 或占位统计为真实值。

## 6. 统一枚举建议

- execution_mode：simulation、production。
- dispatch_mode：direct、director。
- agent_type：manager、director、employee。
- agent_status：active、paused、disabled。
- review_decision：approved、revision_requested。
- task_status：以 `TASK-STATE-MACHINE-v1.md` 为准。
- priority：当前实现接受字符串；建议冻结 low、normal、high、urgent 前先与 PRD 逐项核对。

## 7. 冻结前确认项

1. Muse 确认任务/事件/提交/审核/调用响应的完整 JSON 示例与字段可空性。
2. Doubao 确认前端适配层字段映射与空值处理。
3. WorkBuddy 确认日志、审计、备份中敏感字段脱敏。
4. Muse + GPT 确认统计时间窗口、UTC 日界、费用计价和成功率口径。
5. 完成确认后由 GPT 发布冻结版本；在此之前本文件是提案，不得视为已上线契约。
