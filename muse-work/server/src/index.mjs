import { openDb } from './db.mjs';
import { Service } from './service.mjs';
import { createApp } from './http.mjs';

const env = process.env;
if (env.NODE_ENV === 'production' && !env.AGENT_HQ_ADMIN_TOKEN) {
  console.error('生产环境必须设置 AGENT_HQ_ADMIN_TOKEN，拒绝以无鉴权方式启动');
  process.exit(1);
}
const port = Number(env.PORT || 8787);
const db = openDb(env.AGENT_HQ_DB || 'data/agent-hq.sqlite');
const server = createApp(new Service(db, env), env);
server.listen(port, () => {
  console.log(`muse-agent-hq-server listening on :${port} (production execution: ${env.AGENT_HQ_PRODUCTION_EXECUTION === 'enabled' ? 'enabled' : 'disabled'})`);
});
