# Muse Agent HQ 测试计划 v1

- 状态：测试计划提案；本文件不是测试已通过的证明。
- 审核基线：`main@a342c25a2f22b32aa14bd4ae5269cb9b6cbcbf70`。
- 负责：GPT 制定策略/独立复核；Muse 后端测试；Doubao 前端测试；WorkBuddy CI/运维测试。

## 1. 测试层级与责任

| 层级 | 覆盖内容 | 主责 | 证据 |
|---|---|---|---|
| 单元 | 状态转换、输入校验、容量、幂等、加密、SSRF | Muse | Node test 输出 |
| API 集成 | 信封、HTTP 状态、鉴权、CRUD、任务动作、错误码 | Muse | 请求/响应脱敏记录 |
| 前端 | 路由、mock/live、派发策略、表单、异常/空态 | Doubao | 浏览器自动化报告 |
| 契约 | 路径、字段、枚举、空值、错误码、分页 | GPT + Muse + Doubao | 契约差异表 |
| 安全 | SSRF、密钥、CORS、鉴权、日志、依赖 | Muse + WorkBuddy | 自动扫描与安全复核 |
| 运维 | CI、启动/停止、健康检查、备份恢复、回滚 | WorkBuddy | Actions 运行与演练记录 |
| 正式集成 | Muse 空间部署、隔离、演习闭环 | Muse | 部署 SHA、健康和 E2E 证据 |

## 2. 核心验收矩阵

| ID | 场景 | 预期 | 级别 |
|---|---|---|---|
| T-001 | 无效 JSON / 超大请求体 | 400 INVALID_JSON / 413 BODY_TOO_LARGE，统一错误信封 | P1 |
| T-002 | 未授权写请求 | 401 UNAUTHORIZED；GET 健康检查不泄露密钥 | P0 |
| T-003 | 演习直派全流程 | queued→accepted→running→submitted→审核→completed；供应商调用为零 | P0 |
| T-004 | 总监派发 | 子任务经总监审核，汇总父任务经 Muse 终审 | P1 |
| T-005 | 退回返工 | 无 comment 拒绝；有 comment 新建提交版本，历史版本保留 | P1 |
| T-006 | 非法状态转换 | 返回 ILLEGAL_TRANSITION，不修改任务或事件 | P1 |
| T-007 | 容量边界与并发接单 | 达到 max 时拒绝；并发不能超过上限 | P1 |
| T-008 | 幂等创建 | 相同 idempotency_key 返回同一任务，不重复创建 | P1 |
| T-009 | 批量创建原子性 | 任一项校验失败时整批不落库 | P1 |
| T-010 | simulation 网络隔离 | 不调用 DNS/fetch Provider、不读取密钥、不产生费用 | P0 |
| T-011 | production 守卫 | 开关关闭或未配置模型时拒绝；不产生供应商请求 | P0 |
| T-012 | Provider Key 加密 | 数据库仅密文；API/日志/审计不出现明文 | P0 |
| T-013 | SSRF | 拒绝 localhost、私网、link-local、metadata、IPv6 私有/保留地址、DNS rebinding | P0 |
| T-014 | Provider 重定向/超时 | 3xx 不跟随；超时返回稳定错误；不泄漏上游响应敏感内容 | P1 |
| T-015 | 指标口径 | simulation/production 分开；时间窗口、时区、空样本一致 | P2 |
| T-016 | 前端批量派发 | 三种策略切换、部门计数、提交结果正确；零 pageerror | P1 |
| T-017 | 时间线文案 | direct/director reason 不重复策略前缀 | P3 |
| T-018 | 快速切页 | 延迟响应返回后不污染新路由，不产生 pageerror | P2 |
| T-019 | 模型配置页 | Key 不进入 localStorage、URL、DOM 日志或错误文本；仅显示尾号 | P0 |
| T-020 | CI 门禁 | 后端测试、密钥扫描、Shell 语法全部绿；失败日志可追踪 | P1 |
| T-021 | 备份恢复 | 备份可校验、恢复前自动备份、恢复后健康检查通过 | P1 |
| T-022 | Muse 空间部署 | 固定 SHA、密钥注入、数据隔离、监控、备份和回滚齐全 | P1 |
| T-023 | iPhone 真机 | 关键页面布局、触摸、键盘、弹窗与横向滚动可用 | P2 |

## 3. 每次发布必跑的最小回归

1. `cd muse-work/server && npm test`（在获准的 CI/运行环境执行；本 GPT 本轮未在本地运行）。
2. `node --check` 检查 `doubao-work/` 所有 JavaScript 文件。
3. 对 simulation 直派和 director 派发各执行一条完整 E2E。
4. 对 API 写接口执行无 Token/错误 Token/正确 Token 三组鉴权测试。
5. 对批量派发验证 0、1、多部门与异常回滚。
6. 运行 secret scan、Shell 语法检查、ShellCheck。
7. 验证 start/stop/health、备份恢复与回滚。
8. 在 Muse 空间按目标 SHA 完成部署后验收。

## 4. 测试数据与安全约束

- 默认使用内存数据库或一次性隔离数据库。
- 所有测试 Provider 使用 stub/mock fetch；禁止使用真实 API Key。
- 演习测试必须断言 Provider fetch 调用次数为 0。
- 不将真实密钥、用户数据、完整请求头或敏感供应商响应写入日志。
- 浏览器测试只用合成账号与合成任务。
- 真实模型测试必须有项目负责人明确授权、专用测试 Key、预算上限和停止条件。

## 5. 缺陷等级与发布门禁

- P0：立即阻断发布，修复后完整回归。
- P1：发布阻断，修复并复测后方可放行。
- P2：由项目负责人评估是否带风险发布，必须有规避方案。
- P3：排期修复，不阻断核心流程。
- 测试未运行、日志不可读或证据不完整时标记“未验证”，不得标记通过。
