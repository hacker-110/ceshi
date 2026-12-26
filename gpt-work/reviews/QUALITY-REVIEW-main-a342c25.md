# GPT 独立质量审核报告

- 仓库：`hacker-110/ceshi`
- 分支：`main`
- 审核基线：`a342c25a2f22b32aa14bd4ae5269cb9b6cbcbf70`
- 日期：2026-12-26
- 审核方式：GitHub 在线只读检查；不下载/克隆项目代码，不保存本地副本。
- 范围：根目录规范、三方反馈 MD、后端 API/服务/数据库/测试、Doubao API 适配与页面、WorkBuddy CI/安全/运维文档、GitHub Actions 运行记录。

## 1. 结论摘要

**结论：未达到最终发布验收。** 当前 main 已包含三方主要交付，但仍有契约待冻结、CI 红灯、SSRF DNS rebinding 加固、指标缺口、批量派发独立复测、正式 Muse 空间部署、真实模型授权验收等未完成项。

本轮仅完成静态审查和 GitHub 证据核对。GitHub Actions 失败日志接口返回 404，无法从现有证据判定具体失败原因；本报告不声称运行时 E2E 或安全渗透已通过。

## 2. 主要发现与责任归属

| 发现 | 证据/影响 | 主责 | 协作 |
|---|---|---|---|
| API 契约请求字段需校正 | 当前 service 使用 `target_agent_id`，现有 GPT 契约 §3.1 曾误写 `assigned_agent_id`、`submitted_to_agent_id` 为客户端输入 | GPT | Muse、Doubao |
| 指标数据缺失 | ranking 当前只有 completed；前端 live 成功率、耗时、费用显示空位 | GPT 定义口径 | Muse 实现、Doubao 展示 |
| SSRF DNS rebinding 窗口 | 校验阶段 lookup 域名，实际 fetch 再解析原域名；源码注释明确承认竞态 | Muse | WorkBuddy 安全复核 |
| CI 运行失败 | main 历史 Actions Run #1 三个 Job 均 failure；Job 日志 API 404，根因未定 | WorkBuddy | Muse 审批根 workflow |
| 批量派发待独立复测 | Doubao DFB-003 已修复且自测，但其反馈说明 Muse FB-009 未覆盖该提交 | Muse 复测 | Doubao |
| 正式 Muse 空间部署未完成 | Muse STATUS 明确未集成到正式空间 | Muse | WorkBuddy |
| 真实供应商链路未验收 | 当前实战默认关闭；未获授权不得使用真实 Key | Muse（授权后） | WorkBuddy |
| 时间线创建文案重复 | Doubao DFB-005 记录前缀和 reason 语义重复 | Doubao | Muse（如需调整 reason） |
| 快速切页竞态 | Doubao DFB-008 仅单次观察，常规速度未复现 | Doubao（观察） | GPT 复测用例 |

## 3. 独立代码审查备注

### 3.1 API 契约输入字段

- 后端任务创建通过 `target_agent_id` 接收目标 Agent，并由服务端依据 dispatch_mode 计算实际 assigned/submitted 对象。
- GPT 原契约草稿把资源字段误列为请求输入。已在本轮修正，并增加数据字典说明。
- 冻结前仍需 Muse 提供完整请求/响应 JSON 样例，Doubao 对照适配层复核。

### 3.2 认证与密钥

- HTTP 层对非 GET 请求要求全局管理员 Token；生产环境缺少 Token 时服务启动保护应继续保留。
- 当前没有细粒度角色授权；在多 Agent 真实用户环境上线前，Muse 需设计 RBAC。
- Provider Key 使用 AES-256-GCM 加密保存；前端 store 当前为内存态，主题偏好以外不写 localStorage。仍需检查浏览器错误日志、审计字段和生产部署的密钥轮换流程。

### 3.3 SSRF

- 当前拒绝 HTTP、localhost、私网/链路本地地址，禁止跟随 Provider 重定向。
- 但域名校验与实际连接分离，DNS 结果未 pin 到 socket 层，仍存在 rebinding 风险。需要由 Muse 实现连接目标固定，并由 WorkBuddy 提供安全回归用例。

### 3.4 前端数据源

- Doubao API 适配层明确区分 mock 与 live；live 指标仅展示后端现有字段，费用和平均耗时显示占位，不伪造数值。
- 联调 Token 当前存在 Store 内存态与密码输入框，不见 localStorage 持久化；正式上线仍应避免把长期管理员 Token 放在面向普通用户的浏览器端，改由服务端会话/代理层承载。

### 3.5 CI

- 根目录 `.github/workflows/ci.yml` 已启用 backend-test、secret-scan、script-syntax。
- 历史 Run #1 的三个 Job 均 failure；日志读取返回 404（BlobNotFound），因此当前无法区分 runner 初始化、脚本执行或配置错误。
- WorkBuddy 应在可读取的后续运行中提供逐 Job 结论和日志；不要只提交“已修复”文字。

## 4. 本轮交付文件

- `gpt-work/contracts/API-CONTRACT-v1.md`：API 契约提案（已校正创建任务输入字段）。
- `gpt-work/contracts/DATA-DICTIONARY-v1.md`：数据字典 v1 提案。
- `gpt-work/architecture/TASK-STATE-MACHINE-v1.md`：任务状态机规范。
- `gpt-work/testing/TEST-PLAN-v1.md`：测试策略与验收矩阵。
- `gpt-work/reviews/QUALITY-REVIEW-main-a342c25.md`：本报告。

## 5. 未执行/未覆盖

- 未在本轮本地或云端执行 Node、浏览器、Shell、Docker 测试；遵守“代码不存本地”规则。
- 未取得 Muse 空间部署访问权限，未验证正式部署。
- 未进行 iPhone 真机交互测试。
- 未调用真实供应商接口；实战仍保持默认关闭。
- 未动态验证 DNS rebinding；只确认源码存在竞态窗口。
- GitHub Actions 历史 Job 日志不可读取，CI 根因待 WorkBuddy 补充。

## 6. 发布建议

P1 正式部署与批量派发复测未完成前不建议发布。CI 红灯、SSRF rebinding 和契约待冻结也必须进入明确修复/复测流程。真实模型测试仅在项目负责人授权后执行。
