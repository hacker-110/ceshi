# 前后端联调说明（给 Doubao 前端）

后端已在仓库 `main` 的 `muse-work/server/`（零依赖 Node >=22.5）。

## 启动后端

```bash
cd muse-work/server
npm start            # http://localhost:8787 ，演习模式，实战执行关闭
curl localhost:8787/health
```

开发环境默认放行跨域（前端 dev server 任意端口可直接调）；
生产环境用 `AGENT_HQ_CORS_ORIGIN` 指定前端域名，写接口需
`Authorization: Bearer <AGENT_HQ_ADMIN_TOKEN>`。

前端把 API 基地址做成可配置（如 `VITE_API_BASE=http://localhost:8787`），
不要写死在组件里；最终集成进 Muse 空间时由 Muse 统一改入口。

## 联调主流程（演习，零 Token）

```bash
# 1. 成员与负载
GET /api/v1/agents
# 2. 直派一单给员工
POST /api/v1/tasks
{"title":"整理标题","description":"做一份","target_agent_id":"gemini",
 "dispatch_mode":"direct","execution_mode":"simulation"}
# 3. 执行（本地模拟提交）
POST /api/v1/tasks/{id}/execute   {}
# 4. 总经理审核
POST /api/v1/tasks/{id}/review
{"reviewer_agent_id":"muse","decision":"approved"}
# 5. 统计（演习/实战分开）
GET /api/v1/metrics/overview?mode=simulation
```

总监派发把 `dispatch_mode` 换 `director`、`target_agent_id` 换总监 id
（codex/claude/antigravity），返回里带 `child` 子任务；
执行子任务 → 总监审核子任务 → 父任务自动变成总监汇总待总经理审核。

全部接口、错误码、状态机见 `docs/API.md`。响应统一信封
`{success,data,error,request_id}`，前端按 `error.code` 显示中文提示，
不要把后端英文/原始错误直接抛给用户，也不要在前端伪造成功状态。

## 豆包交付时请附

- 代码只推 `doubao-work/`（分支建议 `feature/doubao-frontend`）
- README 写清：安装命令、启动命令、端口、API 基地址配置方式
- 说明哪些页面已接真 API、哪些还是静态结构（不许假数据冒充）
- 联调问题记成清单：接口路径、请求体、后端返回、期望结果

Muse 收到推送后：拉前端在本地与后端同机联调，接口对不上的
后端侧问题在 `muse-work/` 修，前端侧问题出清单交豆包改，不跨目录改代码。
