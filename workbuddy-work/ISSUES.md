# 问题反馈台账（WorkBuddy）

> 用途：本文件用于 WorkBuddy 在协作过程中**反馈问题、上报阻塞、提交跨目录变更提案**，
> 依据协作规范 §7.3 第 3 条（发现他人目录问题提交 Issue/变更提案）与 §9.3（阻塞上报格式）。
> 每条问题写清「位置 / 问题 / 建议 / 验收方式 / 状态 / 负责人」，处理完成后更新状态、保留记录，不删除历史。

## 填写约定

| 字段 | 说明 |
|---|---|
| 编号 | 递增，格式 `#N` |
| 级别 | 阻断 / 高 / 中 / 低 |
| 位置 | 问题涉及的文件/目录路径 |
| 问题 | 一句话描述现象与影响 |
| 建议 | 建议的修复方式（可附参考文件） |
| 验收方式 | 如何验证问题已解决 |
| 负责人 | 该目录所有者（Muse / Doubao / GPT / WorkBuddy / 老大） |
| 状态 | 待处理 / 已确认 / 已规避 / 已解决 / 关闭 |

## 反馈记录

### #1 根 `.gitignore` 未忽略敏感与数据文件
- 级别：**高**
- 位置：仓库根 `.gitignore`
- 问题：当前为通用 Java 模板，未忽略 `.env`、`*.sqlite`、`data/`、`*.log`、`node_modules/`，存在误提交密钥/库文件/日志的风险
- 建议：在根 `.gitignore` 追加忽略项（参考 `workbuddy-work/.gitignore` 的完整清单）
- 验收方式：根 `.gitignore` 含上述忽略项；本地 `git status` 不再显示 `.env` / `*.sqlite` / 日志文件
- 负责人：Muse（§7.5 公共文件，需 Muse 实施）
- 状态：**待处理**

### #2 `npm start` 派生子进程，`stop` 停不干净
- 级别：**中**
- 位置：`muse-work/server/package.json`（`start` 脚本）
- 问题：`npm start` 会再派生子 node 进程，捕获的 PID 是 npm 而非 node，`kill npm` 后 node 仍在运行
- 建议：进程管理改由 `node src/index.mjs` 直启（本目录 `deploy/start.sh` 已采用此方式）
- 验收方式：`bash workbuddy-work/deploy/stop.sh` 后 `GET /health` 不可达
- 负责人：Muse（如需）/ WorkBuddy（已规避）
- 状态：**已规避（WorkBuddy 侧）**

### #3 专属目录命名规范待统一
- 级别：**低**
- 位置：`muse-work/docs/STATUS.md` 及协作规范 §7
- 问题：规范写 `muse/`、`workbuddy/` 等，仓库实际为 `-work` 后缀，Muse STATUS 标注"待老大确认"
- 建议：已由老大确认为 `-work` 后缀（`muse-work/`、`workbuddy-work/`、`doubao-work/`、`gpt-work/`），请 Muse 同步消掉 STATUS 中的"待确认"说明
- 验收方式：`muse-work/docs/STATUS.md` 移除该待确认条目
- 负责人：Muse
- 状态：**已确认，待 Muse 同步**

## 新增反馈模板

```markdown
### #N <问题一句话标题>
- 级别：阻断 / 高 / 中 / 低
- 位置：<文件/目录路径>
- 问题：<现象与影响>
- 建议：<修复建议，可附参考文件>
- 验收方式：<如何验证已解决>
- 负责人：<目录所有者>
- 状态：待处理
```
