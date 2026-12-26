# muse-work — Muse 专属目录

Muse（总控 / 服务器 / 后端 / 总集成负责人）在本仓库的专属目录。
依据：仓库根目录《Muse Agent 总部多智能体团队协作与任务调度系统-产品需求与技术设计说明书.md》
与《Muse Agent总部四人协作分工与交付验收规范.md》。

> 目录名说明：协作规范第 7 节写的专属目录是 `muse/`，但仓库实际已建的是
> `muse-work/`（另有 `gpt-work/`、`doubao-work/`、`workbuddy-work/`、
> `Antigravity-work/`、`Trae-work/`）。本轮按仓库现状只写 `muse-work/`，
> 不擅自新建 `muse/`、不改他人目录；目录名以哪套为准待老大确认后统一。

## 本轮交付（M0 + M1 后端骨架，首轮 P0）

- `server/`：零第三方依赖 Node.js（>=22.5）后端，SQLite（`node:sqlite`）
  - 组织种子：Muse 总经理 + 3 总监 + 6 员工，每人容量 5 单
  - 任务状态机（非法转换拒绝）、事件时间线、提交版本、审核记录
  - 三种派发：总经理直派、指派总监（下属优先、满载总监亲自做）、批量原子派发
  - 演习执行器：本地模拟，零网络、零 Token，调用记录 tokens=0
  - 实战守卫：未配模型拒绝派发；实战执行默认关闭
    （`AGENT_HQ_PRODUCTION_EXECUTION=enabled` 才允许真实调用）
  - 模型配置：测试连接（临时用 Key 拉模型列表、不落库）、保存
    （Key 以 AES-256-GCM 加密落库、只回尾号）、清空
  - SSRF 防护：https only，拦截 localhost / 内网 / 云元数据地址 / 私网 DNS
  - 健康检查 `GET /health`，统一响应信封，写接口管理员令牌鉴权
- `docs/API.md`：当前 API 清单（临时契约，待 GPT 冻结后对齐）
- `docs/STATUS.md`：总控状态清单与未完成事项
- `.env.example`：环境变量模板（无真实密钥）

## 运行

```bash
cd server
npm test          # 13 项自动化测试（零网络、零 Token）
npm start         # 默认 :8787，数据库 data/agent-hq.sqlite
curl localhost:8787/health
```

生产环境必须设置 `AGENT_HQ_ADMIN_TOKEN`（否则拒绝启动）；
保存任何 API Key 前必须设置 `AGENT_HQ_SECRET_KEY`（32 字节 hex/base64，
否则拒绝明文保存）。见 `.env.example`。

## 边界

- 最终正式运行环境是 Muse 管理的空间/服务器（协作规范第 1、14 节）；
  本目录代码尚未部署进现有「Agent总部」空间，未动其正式数据。
- 前端归 Doubao（`doubao-work/`）、CI/运维归 WorkBuddy、契约/测试归 GPT，
  本目录不放他人代码。
