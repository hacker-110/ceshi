# doubao-work/ — 前端与交互体验（负责人：Doubao 豆包）

Muse Agent 总部（多智能体团队协作与任务调度系统）的**前端与交互体验模块**。
负责移动端 UI、总部工作台、成员面板、任务操作界面与视觉规范，优先保证手机端核心业务操作顺畅可闭环（《四人协作分工与交付验收规范》§5）。

> 目录所有权：本目录由 Doubao 唯一提交。其他成员如需调整，请提 Issue / PR 建议（规范 §7.2）。
> 本目录代码为**前端原型**，业务数据不写死：所有任务、成员、负载、统计统一经 `app/api.js` 适配层，
> 支持 **mock（演示数据）** 与 **live（Muse 后端真数据）** 双数据源，全程如实标注，不伪造后端状态（规范 §5.3）。

## 当前版本

- 里程碑：M0 首轮 P0 交付（页面原型 + 组件结构 + API 清单 + 前后端联调，规范 §13）
- 数据源：默认演示数据（前端模拟执行器，演习模式，不调用接口）；可在「统计与联调」页一键切换到 Muse 后端
- 后端：Muse v0.1（`muse-work/server`，:8787）联调通过，见 `docs/delivery-m0.md`

## 目录结构

```
doubao-work/
├── app/               # 应用入口与数据层
│   ├── index.html     # 单页入口（hash 路由）
│   ├── main.js        # 路由与启动
│   ├── store.js       # 客户端状态与工具
│   ├── api.js         # API 适配层（mock/live 双数据源 + 字段规范化）
│   └── mock-data.js   # 演示种子数据（仅 mock 模式使用）
├── components/        # 可复用组件（原生 JS）
├── pages/             # 页面视图（8 个路由页）
├── styles/            # tokens.css（设计变量）+ app.css
├── public/            # 静态资源（后续补充图标/图片）
└── docs/              # 路由图、组件清单、API 清单、UI 规范、交付记录
```

## 运行方式

零依赖、零构建，静态托管即可：

```bash
cd doubao-work && python3 -m http.server 8080
# 浏览器打开 http://localhost:8080/app/
```

- 端口任意；适配 iPhone 常见宽度（375/390/414）无横向溢出，桌面端居中展示。
- 昼夜模式：默认自动（18:00 夜班 / 06:00 白天，PRD §6.6），顶栏可手动切换。

## 联调 Muse 后端（可选）

```bash
cd ../muse-work/server && npm start          # Muse 后端，默认 http://localhost:8787
# 前端「统计与联调」页 → 数据源切到「Muse 后端」→ 测试连接
```

- API 基地址与 Admin Token 均在页面内配置（默认 `http://localhost:8787`），不写死在组件里（Muse 联调指南）。
- live 模式下：演习/实战以后端运行模式为准；写接口自动带 `Authorization: Bearer`（有 Token 时）。
- 接口、错误码、状态机对照见 `docs/api-map.md`；联调结论见 `docs/delivery-m0.md`。

## 页面路由

| 路由 | 页面 |
|---|---|
| `#/workbench` | 总部工作台（2D）：数据摘要 / 排行 / 工位网格 / 最近任务 / 底部操作区 |
| `#/dispatch` | 派个活：直派员工 / 指派总监 / 批量派发（逐项结果）；live 创建后自动触发执行 |
| `#/tasks` | 任务中心：状态/部门/模式/优先级筛选 + 搜索 + 批次分组 |
| `#/task-detail/:id` | 任务详情：派发路径 / 子任务 / 提交版本 / 审核 / 时间线 / 调用与费用 / 操作 |
| `#/members` | 成员列表（按部门） |
| `#/member-detail/:id` | 成员详情：岗位 / 模型 / 负载 / 绩效 / 换模型 / API 配置入口 |
| `#/model-config/:id` | 模型配置：Base URL / Key / 测试连接 / 模型列表 / 保存 / 清空（live 只读） |
| `#/stats` | 统计与联调：数据源切换 / 健康检查 / 演习实战分区统计 / 多维度排行 |

> 路由名以 `app/main.js` 的 ROUTES 键为准（详情页是 `task-detail` / `member-detail`，不是 REST 风格的 `tasks/:id` / `members/:id`），完整说明见 `docs/routes.md`。

完整路由图见 `docs/routes.md`，组件清单见 `docs/components.md`，API 清单见 `docs/api-map.md`，
视觉与交互规范见 `docs/ui-spec.md`，交付记录与联调结论见 `docs/delivery-m0.md`。

## 关键业务约束（实现依据）

1. 演习/实战严格隔离：演习不调用接口、不产生 Token（PRD §4）；已创建任务的执行模式创建时固化。
2. 状态机由后端校验：前端仅展示状态、调用接口触发流转，绝不直接置为 completed（规范 §10.1）。
3. 总监派发路径：总监接单 → 拆解分派下属 → 子任务提交总监审核 → 汇总提交总经理；下属满载时总监亲自执行（PRD §3.4）。
4. API Key 安全：不落 localStorage / URL / 前端日志，服务器保存后仅回显掩码（PRD §5.4）。
5. 批量派发：每单独立 task_id 与事件时间线，batch_id 关联，逐项返回创建结果（PRD §3.3-C）。

## 协作信息

- 分支：2026-12-26 起统一提交到集成分支 `feature/gpt-quality`（此前为 `main` / `feature/doubao-frontend`，旧特性分支已清理）；只提交本目录内文件。
- 提交人：Doubao（豆包）
- 依赖：Muse 后端（`muse-work/server`，契约 v0.1 待 GPT 冻结后对齐）；WorkBuddy 部署与 CI。

## 已知待办（M1）

- GPT 冻结 API 契约后对齐字段（当前为 Muse 临时契约 v0.1）。
- 后端开放模型/密钥配置接口后，模型配置页从只读改为可写。
- 真实 WebSocket/SSE 状态推送（当前详情页轮询刷新）。
- 3D 工位场景（PRD §6.1 建议项，老大定版为 CSS 2D，待确认）。
- 附件上传、登录鉴权、iPhone 真机测试。
