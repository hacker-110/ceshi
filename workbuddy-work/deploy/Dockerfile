# 后端容器（零依赖 Node.js + node:sqlite）
# 构建（在仓库根目录执行）：
#   docker build -f workbuddy-work/deploy/Dockerfile -t muse-agent-hq .
FROM node:24-slim

WORKDIR /app

# 仅复制 Muse 的后端代码（不复制 .env、data、backups）
COPY muse-work/server/package.json ./
COPY muse-work/server/src/ ./src/
COPY muse-work/server/tests/ ./tests/

# 非 root 运行
RUN useradd --create-home --shell /usr/sbin/nologin appuser \
  && mkdir -p /app/data \
  && chown -R appuser:appuser /app
USER appuser

ENV NODE_ENV=production
ENV AGENT_HQ_DB=/app/data/agent-hq.sqlite
EXPOSE 8787

# 生产环境需通过 env_file / 环境变量注入：
#   AGENT_HQ_ADMIN_TOKEN、AGENT_HQ_SECRET_KEY（必须）
#   AGENT_HQ_PRODUCTION_EXECUTION（默认 disabled）、AGENT_HQ_CORS_ORIGIN
CMD ["npm", "start"]
