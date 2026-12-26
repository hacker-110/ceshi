# 页面路由图（docs/routes.md）

> 负责人：Doubao。单页应用 hash 路由，无服务端渲染。路由定义见 `app/main.js`。

## 路由总览

```
                        #/workbench 总部工作台（默认首页）
                        （2D 团队工位 / 摘要 / 排行）
              ┌──────────────────┼──────────────────────────┐
              ▼                  ▼                          ▼
      #/dispatch 派个活   #/tasks 任务中心          #/members 成员列表
      直派/总监/批量      筛选 / 批次分组           按部门分组
              │                  │                          │
              ▼                  ▼                          ▼
   #/task-detail/:id  ◀── #/task-detail/:id       #/member-detail/:id
   （派发结果跳转）         任务详情                 成员详情：换模型 / 暂停启用
                                  │                          │
                                  ▼                          ▼
                           子任务/父任务互跳         #/model-config/:id
                                                    测试连接 / 保存 / 清空

   #/stats 统计与排行（工作台「完成次数排行」与底部导航进入）
```

> 路由名以 `app/main.js` 的 ROUTES 键为准：详情页是 `task-detail` / `member-detail`
> （不是 REST 风格的 `tasks/:id` / `members/:id`）；应用内统一由
> `data-nav="task-detail:<id>"` 生成 `#/task-detail/<id>`。

## 路由表

| 路由 | 页面文件 | 顶栏 | 底部导航高亮 | 参数 | 来源入口 |
|---|---|---|---|---|---|
| `#/workbench` | `pages/workbench.js` | 标题无返回 | 总部 | — | 默认首页 |
| `#/dispatch` | `pages/dispatch.js` | 返回 | 派个活 | — | 工作台底部按钮 / 总经理席 / 成员详情「给 TA 派个活」 |
| `#/tasks` | `pages/tasks.js` | 返回 | 任务 | — | 底部导航 / 工作台摘要卡 |
| `#/task-detail/:id` | `pages/task-detail.js` | 返回 | 任务 | `id` 任务 ID | 任务列表 / 派发结果 / 子任务与父任务互跳 |
| `#/members` | `pages/members.js` | 返回 | 成员 | — | 底部导航 |
| `#/member-detail/:id` | `pages/member-detail.js` | 返回 | 成员 | `id` 成员 ID | 成员列表 / 工位卡 / 排行 |
| `#/model-config/:id` | `pages/model-config.js` | 返回 | 成员 | `id` 成员 ID | 成员详情「API 配置」 |
| `#/stats` | `pages/stats.js` | 返回 | 统计 | — | 底部导航 / 工作台排行 |

## 导航与状态说明

- 未知路由回退 `#/workbench`。
- 页面状态（筛选、选项卡、表单）保存在内存 `Store`，刷新后重置（原型阶段约定）。
- 顶部返回：优先 `history.back()`，无历史时回工作台。
- 模式横幅在任意页面常驻：演习（琥珀）/ 实战（紫）醒目标识（PRD §4.1）。
- 工作台底部操作区仅在该页渲染（模式切换 / 全员加速 / 派个活），避免遮挡其他页面。
