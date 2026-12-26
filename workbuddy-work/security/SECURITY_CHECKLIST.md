# 安全检查清单（SECURITY_CHECKLIST）

> 用于代码合并前、发布前、以及定期巡检。全部通过后方可发布；不适用项注明 N/A。

## A. 密钥与凭据

- [ ] 仓库中无真实 API Key / 令牌 / 密码 / 证书私钥（运行 `security/secret_scan.sh`）
- [ ] `.env` 未提交；仅存在 `.env.example`（占位符）
- [ ] 日志、错误提示、任务正文、前端响应均不回显完整 Key
- [ ] 生产 `.env` 中 `AGENT_HQ_SECRET_KEY`、`AGENT_HQ_ADMIN_TOKEN` 已设置为强随机值
- [ ] API Key 仅以密文落库（AES-256-GCM），只回显尾号

## B. 配置与默认值

- [ ] 生产 `NODE_ENV=production`
- [ ] 生产写接口强制 Bearer 鉴权（`AGENT_HQ_ADMIN_TOKEN` 已设置）
- [ ] `AGENT_HQ_PRODUCTION_EXECUTION` 保持 `disabled`（除非明确授权）
- [ ] 无调试模式、无默认弱口令、无遗留测试后门
- [ ] CORS 生产用 `AGENT_HQ_CORS_ORIGIN` 收紧，未使用 `*` 通配生产域名

## C. 网络与接口

- [ ] 自定义 API Base URL 有 SSRF 防护（https only + 内网/元数据拦截）
- [ ] 写接口有鉴权与授权；越权返回统一错误、不泄露资源是否存在
- [ ] 幂等键生效，重复派发不重复创建 / 不重复扣费
- [ ] 高风险外部副作用（发送/发布/支付/删除/生产变更）需用户明确确认

## D. 数据与备份

- [ ] 数据库备份可实际恢复验证（`deploy/restore.sh`）
- [ ] 备份文件权限收紧（建议 700），并有异地/副本策略
- [ ] 任务事件、调用记录、审计日志可经 task_id / trace_id 关联

## E. 依赖与供应链

- [ ] 第三方依赖安全扫描通过（当前零依赖；引入依赖后必须跑 `npm audit`/OSS 扫描）
- [ ] 高危依赖已报告并处置，不静默忽略

## F. 容器/主机（如启用）

- [ ] 镜像不含密钥、不含 `.env`、不含数据库文件
- [ ] 以非 root 用户运行（见 `deploy/Dockerfile`）
- [ ] 无多余开放端口；健康检查仅暴露 `/health`
