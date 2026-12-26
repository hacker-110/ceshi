# M0 首轮 P0 交付说明（Doubao · 移动端前端）

## 一、交付范围（对应协作规范 §13 Doubao 首轮 P0）

- [x] 移动端核心页面原型（8 页，hash 路由，零依赖原生 JS）
- [x] 2D 总部工作台（3D 为 PRD 建议项，按老大定版降级为 CSS 2D 横滑视图）
- [x] 路由图（docs/routes.md）
- [x] 组件清单（docs/components.md）
- [x] API 使用清单（docs/api-map.md）
- [x] UI 规范（docs/ui-spec.md）
- [x] 前后端联调：mock/live 双数据源，已与 Muse 后端 v0.1 真机联调通过（见下文）

## 二、启动方式

```bash
# 静态工程，无需构建
cd doubao-work
python3 -m http.server 8080        # 或任意静态服务器
# 打开 http://localhost:8080/app/
```

- 默认数据源：演示数据（前端模拟执行器），可直接体验全部交互。
- 联调后端：页面「统计与联调」→ 数据源切到「Muse 后端」（默认 http://localhost:8787）。
- API 基地址/Token 均可在页面内配置，不写死在组件里（符合 Muse 联调指南）。

## 三、哪些页面已接真 API（live 模式）

| 页面 | live 状态 |
| --- | --- |
| 工作台 | ✅ 成员/任务/统计/排行均来自后端 |
| 任务中心 | ✅ 列表与筛选来自后端 |
| 任务详情 | ✅ 详情/审核/取消/重试/执行触发均走后端；流转中自动刷新 |
| 成员列表/详情 | ✅ 成员与任务来自后端 |
| 派个活 | ✅ 创建走后端，成功后自动触发 execute；总监派发返回 child 子任务 |
| 统计与联调 | ✅ 后端统计/排行/健康检查/数据源切换 |
| 模型配置 | ✅ 接真接口：测试连接（POST provider/test）/ 保存（PUT provider，Key 加密落库只回尾号）/ 清空（DELETE）/ 已存模型（GET models） |
| 模式切换（live） | ✅ PATCH /settings（后端全局模式） |

## 四、联调结论（2026-12-26 晚，main `b67444c` + Muse `09d9d1e3` 运行时复验）

- Muse 后端 `npm test` **14/14 通过**，`npm start` 于 :8787（v0.1.0，演习模式）；
- 接口 E2E 9 项全过：创建（queued）→ execute（自动到 submitted）→ review approved → **completed**（6 个事件）、统一信封四字段、`INVALID_BASE_URL` / `ILLEGAL_TRANSITION` 稳定错误码、`GET models` 未配置态、ranking 路径；
- 浏览器真机级复验（Chromium + 自动化点击，非仅静态审查）：8 个路由 mock/live 均渲染、live 统计与排行来自后端；**UI 点击「审核通过 → 弹窗确认」走到 completed**；任务/成员列表点击进详情、派发路径/提交版本/事件时间线正常；零 `pageerror`、零 ≥400 请求；
- 模型配置页 live 已接 provider 真接口（test/PUT/DELETE/models），Key 加密落库只回尾号（处理 FB-007）；
- 本轮发现并修复 1 个 P1：派个活页状态误嵌套在 `state` 下，切到「批量派发」会因 `batchDepts` 为 undefined 崩溃（详见根目录 [`问题反馈.md`](../问题反馈.md) DFB-003），修复后 mock/live 三种策略与部门计数复测通过；
- 遗留：成员绩效字段待 GPT 契约（DFB-006）、任务创建事件文案轻微重复（DFB-005），均不阻塞主链路。问题统一记录在 `doubao-work/问题反馈.md`，接口对照见 `docs/api-map.md` §6。

## 五、目录与分支约定

- 目录：`doubao-work/`（随仓库现状 `*-work` 风格；规范第 7 节 `doubao/` 待老大统一后改名）。
- 分支：`feature/doubao-frontend` → 已直接推送 `main`（按规矩「所有动作在 GitHub 完成、代码不存本地」）；只改 `doubao-work/`，不动他人目录。
