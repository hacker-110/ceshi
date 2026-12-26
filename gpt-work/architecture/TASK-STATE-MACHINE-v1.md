# 任务状态机 v1（基于当前实现的规范提案）

- 状态：待 Muse 评审；本文描述后端应维护的状态，不授权前端直接改状态。
- 当前源码：`muse-work/server/src/service.mjs`。
- 审核基线：`main@a342c25a2f22b32aa14bd4ae5269cb9b6cbcbf70`。

## 1. 状态定义

| 状态 | 含义 | 是否终态 | 活动负载计数 |
|---|---|---:|---:|
| draft | 草稿/尚未派发 | 否 | 否 |
| queued | 已创建并等待接单 | 否 | 否 |
| accepted | 已接单 | 否 | 是 |
| running | 执行中 | 否 | 是 |
| blocked | 等待依赖/输入 | 否 | 否（当前口径需产品确认） |
| submitted | 已提交，等待审核 | 否 | 否 |
| revision_requested | 已退回，等待修改 | 否 | 是 |
| approved | 审核已通过、待完成收口 | 否 | 否 |
| failed | 执行失败，可重试 | 否 | 否 |
| completed | 已完成 | 是 | 否 |
| cancelled | 已取消 | 是 | 否 |

注意：当前代码的活动负载集合为 accepted、running、revision_requested；blocked 不计入负载。该口径与 PRD 的建议口径仍需产品负责人确认。

## 2. 允许的状态转换（Service.TRANSITIONS）

| 当前状态 | 允许目标状态 | 触发语义 |
|---|---|---|
| draft | queued, cancelled | 发布草稿或取消 |
| queued | accepted, cancelled | 接单或取消 |
| accepted | running, cancelled | 开始执行或取消 |
| running | submitted, failed, cancelled, blocked | 提交、失败、取消或阻塞 |
| blocked | running, cancelled | 解除阻塞或取消 |
| submitted | approved, revision_requested, completed | 审核通过、退回或受控完成 |
| revision_requested | running, cancelled | 按意见返工或取消 |
| approved | completed | 完成收口 |
| failed | queued, cancelled | 重试或取消 |
| completed | 无 | 终态 |
| cancelled | 无 | 终态 |

后端必须通过统一 transition 校验转换；客户端只能调用业务动作 API，不能传入任意 status 覆盖任务状态。

## 3. 业务不变量

1. **演习隔离：** simulation 只能走模拟执行器，不发起供应商网络调用，不读取真实 API Key，不计真实费用。
2. **实战守卫：** production 必须由服务端显式启用，并且目标 Agent 有有效 Provider/Model；未满足时拒绝执行。
3. **模式快照：** 创建任务时固化 execution_mode；全局模式切换只影响新任务。
4. **审核人：** 仅 submitted_to_agent_id 对应主体可审核；错误审核人返回 NOT_REVIEWER。
5. **退回意见：** revision_requested 必须提供非空 comment。
6. **提交版本：** 每次提交生成新 submission_version；历史版本不可覆盖。
7. **容量限制：** 接单时检查活动负载不得超过 max_active_tasks；并发接单必须原子化防超卖。
8. **父子任务：** 子任务需按所属总监审核；总监汇总后提交父任务；父任务再由 Muse 终审。不得因单个子任务结束而提前关闭父任务。
9. **幂等：** 创建任务的相同 idempotency_key 只产生一个任务；批量创建失败不得留下部分批次。
10. **审计：** 状态变更、Provider 配置变更、审核与取消均需写入 task_events 或 audit_logs；敏感值不得进入 payload。

## 4. 业务流程

### 直派

`queued → accepted → running → submitted → approved → completed`

执行失败时 `running → failed → queued`（retry），用户取消可从允许取消的非终态进入 cancelled。

### 总监派发

1. Muse 创建父任务，选择总监。
2. 后端为总监创建/分派子任务，子任务提交对象为该总监。
3. 子任务经总监审核；需要修改则退回子任务，不影响其他子任务。
4. 所有必需子任务完成后，总监整理汇总并提交父任务。
5. Muse 对父任务终审，通过后完成。

如总监没有可用下属，后端可按既定规则由总监亲自执行；该分支需保留独立测试。

## 5. 状态事件与可追溯性

每次转换至少记录 task_id、event_type、from_status、to_status、actor_id、created_at、request_id（若可用）及脱敏 payload。事件按 created_at 排序；同一时间戳需有稳定次序字段或事件 ID 作为次级排序键。

## 6. 需进一步确认/加固

- blocked 是否应计入活动负载，以及阻塞任务是否占用 Agent 容量。
- submitted → completed 的直接转换是否只允许受控系统场景；一般用户审核应走 approved → completed。
- 重试是否保留 attempt、错误摘要和供应商调用关联。
- 并发容量检查与任务状态更新是否在同一事务/原子操作内。
- 父任务汇总是否要求全部子任务完成、是否允许部分失败与人工豁免。
- 任务状态、事件和 API 响应是否完全一致；对外是否暴露 approved 中间状态。
