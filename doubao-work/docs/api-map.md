# API 使用清单（Doubao 前端 ↔ Muse 后端 v0.1）

> 依据：`muse-work/docs/API.md`（后端临时契约 v0.1，待 GPT 冻结后对齐）。
> 前端所有业务数据经 `app/api.js` 统一适配：mock（前端演示数据）/ live（Muse 后端）双数据源，
> 页面不直接 fetch、不伪造后端状态。

## 1. 后端基地址与认证

| 项 | 约定 |
| --- | --- |
| Base URL | 可配置，默认 `http://localhost:8787`（页面「统计与联调」卡可改） |
| 认证 | 写接口带 `Authorization: Bearer <AGENT_HQ_ADMIN_TOKEN>`；开发环境无令牌放行 |
| CORS | 开发环境反射任意 origin（Muse 已在 `http.mjs` 处理）；生产用 `AGENT_HQ_CORS_ORIGIN` |
| 统一信封 | `{ success, data, error: {code,message} | null, request_id }` |

## 2. 接口 ↔ 前端调用对照

| # | 后端接口 | 方法 | 前端调用 | 使用页面 |
| --- | --- | --- | --- | --- |
| 1 | `/health` | GET | `API.backend.test({baseUrl})` | 统计（联调设置卡） |
| 2 | `/api/v1/organization` | GET | `API.organization.get()` | shell 底栏（部门/成员数） |
| 3 | `/api/v1/agents` | GET | `API.agents.list()` | 成员列表 / 成员详情 / 工作台 / 派发（选择器） |
| 4 | `/api/v1/tasks` | GET | `API.tasks.list(filter)` | 任务中心 / 工作台最近任务 / 成员详情 |
| 5 | `/api/v1/tasks` | POST | `API.tasks.create(payload)` | 派发页（直派 / 总监派发） |
| 6 | `/api/v1/tasks/batch` | POST | `API.tasks.batchCreate({items})` | 派发页（批量派发） |
| 7 | `/api/v1/tasks/{id}` | GET | `API.tasks.get(id)` | 任务详情 |
| 8 | `/api/v1/tasks/{id}/execute` | POST | `API.tasks.execute(id)` | 派发后自动触发 / 详情页重试后触发 |
| 9 | `/api/v1/tasks/{id}/review` | POST | `API.tasks.review(id,{decision,comment,reviewer})` | 任务详情（审核通过/退回） |
| 10 | `/api/v1/tasks/{id}/cancel` | POST | `API.tasks.cancel(id,{reason})` | 任务详情（取消） |
| 11 | `/api/v1/tasks/{id}/retry` | POST | `API.tasks.retry(id)` | 任务详情（失败重试） |
| 12 | `/api/v1/metrics/overview?mode=` | GET | `API.metrics.overview()` | 工作台 / 统计 |
| 13 | `/api/v1/metrics/agents/ranking?mode=` | GET | `API.metrics.ranking(sortBy)` | 工作台排行 / 统计排行 |
| 14 | `/api/v1/settings` | GET/PATCH | `API.settings.get()/patch()` | 模式切换（live） |
| 15 | `/api/v1/agents/{id}` | GET | `API.agents.list()` 后本地取 | 成员详情（live 无单查接口，列表内定位） |
| 16 | `/api/v1/agents/{id}/provider/test` | POST | `API.agents.providerTest(id,{baseUrl,apiKey})` | 模型配置页（测试连接，不保存） |
| 17 | `/api/v1/agents/{id}/provider` | PUT/DELETE | `API.agents.providerSave/Clear(id)` | 模型配置页（保存/清空，Key 加密落库） |
| 18 | `/api/v1/agents/{id}/models` | GET | `API.agents.models(id)` | 模型配置页（已存模型列表） |

## 3. 字段规范化（snake_case → 前端驼峰）

`api.js` 内 `normAgent / normTask / normEvent / normSubmission / normReview / normInvocation / normDetail` 统一转换：

- Agent：`display_name→displayName`、`role_title→roleTitle`、`agent_type→agentType`、
  `department_id→departmentId`、`parent_agent_id→parentAgentId`、`skill_tags→skillTags`、
  `max_active_tasks→maxActiveTasks`、`active_count→activeCount`、`queued_count→queuedCount`、
  `model:{model_id→modelId, provider_name→providerName, key_tail→keyTail}`；绩效字段后端未提供时为 `null`。
- Task：`acceptance_criteria→acceptanceCriteria`、`execution_mode→executionMode`、
  `dispatch_mode→dispatchMode`、`target_agent_id→assignedAgentId`、
  `submitted_to_agent_id→submittedToAgentId`、`parent_task_id→parentTaskId`、`batch_id→batchId`、
  `created_at→createdAt`、`events[]` 规范化为 `{action,fromStatus,toStatus,actorId,note,createdAt}`。
- 负载口径：`accepted + running + revision_requested`（与后端一致）；live 优先用后端 `active_count`。

## 4. 状态机（前端只读，校验以后端为准）

```
queued → accepted → running → submitted → approved → completed
                running → failed → queued（重试）
        submitted → revision_requested → running
        非终态可 → cancelled
```

- 前端按状态渲染操作：`submitted` 显示审核（live 下审核人 = 任务的提交对象）；
  `failed` 显示重试；非终态显示取消。
- 前端**不本地推进状态**：live 模式下所有流转由后端返回驱动；mock 模式由前端模拟执行器演示。

## 5. 错误码 → 中文提示（部分）

`AGENT_NOT_FOUND` 成员不存在 · `TASK_NOT_FOUND` 任务不存在 · `ILLEGAL_TRANSITION` 非法状态流转 ·
`AGENT_AT_CAPACITY` 成员负载已满 · `MODEL_NOT_CONFIGURED` 未配置模型 ·
`PRODUCTION_EXECUTION_DISABLED` 实战执行未开启 · `UNAUTHORIZED` 令牌无效 ·
`TASK_FIELDS_REQUIRED` 必填缺失 · `INVALID_MODE / INVALID_DISPATCH / INVALID_BATCH` 参数非法。
前端将 `error.message` 直接展示为中文提示，不把原始英文错误抛给用户（联调指南要求）。

## 6. 联调问题清单（格式约定）

| # | 接口路径 | 请求体 | 后端返回 | 期望结果 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 示例 | POST /api/v1/tasks | … | … | … | 已解决/待后端/待前端 |
