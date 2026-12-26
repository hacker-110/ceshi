# 组件清单（docs/components.md）

> 负责人：Doubao。组件为原生 JS 渲染函数（无框架、零依赖），通过全局命名空间引用；加载顺序见 `app/index.html`。

## 通用组件

| 组件 | 文件 | 职责 | 关键交互 / 状态 |
|---|---|---|---|
| Toast | `components/toast.js` | 轻提示 | info / ok / warn / err；自动消失 |
| Modal | `components/modal.js` | 底部弹窗 | confirm / 自定义 actions；遮罩点击可关（可配）；滚动锁定 |
| StatusTag | `components/status-tag.js` | 任务状态标签 | 11 种状态映射颜色与文案（queued…cancelled） |
| EmptyState | `components/empty-state.js` | 空状态 / 加载占位 | 空数据、错误、加载中三种反馈 |
| Timeline | `components/timeline.js` | 事件时间线 | 倒序展示；事件只追加（PRD §8.2） |
| AgentCard | `components/agent-card.js` | 成员卡片 | 列表项 / 工位迷你卡两种形态；显示负载 x/5 与模型 |
| TaskItem | `components/task-item.js` | 任务列表项 | 标题 + 状态 + 演习/实战 + 批次 + 负责人 + 派发路径类型 |
| Shell | `components/shell.js` | 应用外壳 | 顶栏（标题/返回/主题）、模式横幅、底部导航（含派个活 FAB）、昼夜自动切换、音效 beep |

## 数据层

| 模块 | 文件 | 职责 |
|---|---|---|
| MockData | `app/mock-data.js` | 演习种子数据（部门 3 / 成员 10 / 模板 5 / 任务 14），全部标注演示 |
| Store | `app/store.js` | 内存状态 + 订阅发布 + 查询辅助（负载口径：已接单+执行中） |
| API | `app/api.js` | 接口契约（PRD §9 草案）+ 模拟执行器（直派/总监闭环、批量、重试、取消、审核）+ 生产适配器骨架 |
| Main | `app/main.js` | hash 路由、页面渲染、`data-nav` 委托导航、错误兜底 |

## 页面视图

| 页面 | 文件 | 核心区块 |
|---|---|---|
| 总部工作台 | `pages/workbench.js` | 总经理席（进入全局调度）、数据摘要卡×3、完成次数排行、部门工位横滑、最近任务、底部操作区（模式切换/全员加速/派个活） |
| 派个活 | `pages/dispatch.js` | 模板 chips、标题/说明/交付要求/验收标准/优先级、策略分段（直派/总监/批量）、目标选择器（员工/总监/部门+单数）、预检查提示、派发摘要确认、逐项结果 |
| 任务中心 | `pages/tasks.js` | 状态/模式/部门/优先级筛选、关键词搜索、批次分组、列表 |
| 任务详情 | `pages/task-detail.js` | 元信息、派发路径链、验收清单、子任务、提交版本（含审核回执）、调用与费用、事件时间线、状态操作（审核/退回/取消/重试） |
| 成员列表 | `pages/members.js` | 部门选项卡、成员列表 |
| 成员详情 | `pages/member-detail.js` | 岗位职责/技能、当前模型+换模型、负载与绩效、任务记录、API 配置入口、暂停/启用 |
| 模型配置 | `pages/model-config.js` | 成员切换、Base URL/Key/协议、测试连接、模型选择、保存/清空、规则说明；live 接 Muse provider 真接口 |
| 统计排行 | `pages/stats.js` | 演习/实战分区、指标卡、多维度排行（完成数/成功率/平均耗时） |

## 组件复用约定

- 组件只产出 HTML 字符串，页面负责绑定事件（作用域内查询，避免全局污染）。
- 跨页导航统一走 `data-nav="name:id"`，由 `main.js` 委托处理。
- 所有用户输入与展示文案经 `Store.U.esc()` 转义，防注入。
- 组件不直接改状态，一律经 `Store.set()` / `API.*` 触发，保证单一数据流向。
