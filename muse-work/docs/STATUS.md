# 总控状态清单（Muse 维护）

更新：2026-12-26（首轮开工）

- [x] 读完根目录两份 md（PRD 1362 行 + 协作规范 631 行）
- [x] M0/M1 后端骨架：数据库、状态机、三种派发、演习执行、健康检查、核心 API
- [x] 自动化测试 14/14 通过（零网络、零 Token，含 CORS 预检）
- [x] 联调准备：CORS + docs/INTEGRATION.md（给豆包前端）
- [x] 推送到 GitHub `muse-work/` 并合并 PR #1 到 main
- [ ] GPT 冻结 API 契约后对齐字段（当前为临时契约 v0.1，见 docs/API.md）
- [ ] Doubao 前端接入、WorkBuddy CI/部署脚本（各在自己目录）
- [ ] 集成进 Muse 空间正式运行（未动现有「Agent总部」正式数据）
- [ ] 实战真实模型调用端到端验证（默认关闭，需老大授权+配置后测）

## 已知冲突 / 待确认

1. **目录名**：规范第 7 节写 `muse/`、`workbuddy/`、`doubao/`、`gpt/`，
   仓库实际是 `muse-work/` 等六个 `-work` 目录（含 Antigravity、Trae，
   规范四人名单外）。本轮按现状用 `muse-work/`，待老大定一套后统一改名。
2. **PRD 与现行版差异**：PRD 含 3D 工位等「产品建议/待确认」项；
   现有空间已按老大定版为 CSS 静态立绘、无 Canvas/Three.js。
   集成时以老大定版为准，PRD 建议项不自动覆盖。
3. **容量口径**：负载按 accepted+running+revision_requested 计（PRD 2.4 建议），待确认。
4. **SSRF**：已做 DNS 解析检查，但解析与请求之间仍有 rebinding 竞态，
   IP pinning 列为后续加固。
5. `node:sqlite` 为 Node 内置实验模块（>=22.5），零依赖换取部署简单；
   若目标环境 Node 版本不足，需换 better-sqlite3/PostgreSQL。

## 缺陷清单

- P0/P1：无（本轮自测范围）
- 未验证：真实供应商调用、前端联调、空间内集成运行、iPhone 真机
