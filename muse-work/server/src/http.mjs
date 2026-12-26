// HTTP API (Node built-in http). Uniform envelope: {success,data,error,request_id}
import { createServer } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError, testConnection } from './providers.mjs';

function corsHeaders(req, env) {
  const origin = req.headers.origin;
  if (!origin) return {};
  const allowed = env.AGENT_HQ_CORS_ORIGIN;
  // Dev default: reflect any origin so the frontend dev server can integrate.
  // Production: only the explicitly configured origin.
  const okOrigin = allowed ? (origin === allowed ? origin : null)
    : (env.NODE_ENV === 'production' ? null : origin);
  if (!okOrigin) return {};
  return {
    'Access-Control-Allow-Origin': okOrigin,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}
function send(req, res, env, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(req, env) });
  res.end(text);
}
const okBody = (data) => ({ success: true, data, error: null, request_id: randomUUID() });
const failBody = (e) => ({
  success: false, data: null,
  error: { code: e.code || 'INTERNAL_ERROR', message: e.status ? e.message : '服务器内部错误' },
  request_id: randomUUID(),
});

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1_000_000) throw new ApiError(413, 'BODY_TOO_LARGE', '请求体过大'); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ApiError(400, 'INVALID_JSON', '请求体不是合法 JSON'); }
}

function authorized(req, env) {
  const token = env.AGENT_HQ_ADMIN_TOKEN;
  if (!token) return env.NODE_ENV !== 'production'; // dev only; production refuses to start without it
  const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createApp(service, env = process.env) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname.replace(/\/$/, '') || '/';
      const method = req.method;
      const seg = path.split('/').filter(Boolean); // ['api','v1',...]
      const ok = (r, data, status = 200) => send(req, r, env, status, okBody(data));
      if (method === 'OPTIONS') { res.writeHead(204, corsHeaders(req, env)); return res.end(); }

      if (path === '/health' && method === 'GET') {
        return ok(res, {
          status: 'ok', service: 'muse-agent-hq-server', version: '0.1.0',
          global_mode: service.getSettings().global_mode,
          production_execution: env.AGENT_HQ_PRODUCTION_EXECUTION === 'enabled' ? 'enabled' : 'disabled',
          auth: env.AGENT_HQ_ADMIN_TOKEN ? 'token' : 'dev-open',
        });
      }
      if (seg[0] !== 'api' || seg[1] !== 'v1') throw new ApiError(404, 'NOT_FOUND', '接口不存在');
      if (method !== 'GET' && !authorized(req, env)) throw new ApiError(401, 'UNAUTHORIZED', '写操作需要管理员令牌');

      const body = method === 'GET' ? {} : await readJson(req);
      const q = Object.fromEntries(url.searchParams);

      if (path === '/api/v1/organization' && method === 'GET') return ok(res, service.organization());
      if (path === '/api/v1/agents' && method === 'GET') return ok(res, service.listAgents());
      if (path === '/api/v1/settings' && method === 'GET') return ok(res, service.getSettings());
      if (path === '/api/v1/settings' && method === 'PATCH') return ok(res, service.patchSettings(body));
      if (path === '/api/v1/metrics/overview' && method === 'GET') return ok(res, service.metrics(q.mode || 'simulation'));
      if (path === '/api/v1/metrics/agents/ranking' && method === 'GET') return ok(res, service.metrics(q.mode || 'simulation').ranking);
      if (path === '/api/v1/tasks' && method === 'GET') return ok(res, service.listTasks(q));
      if (path === '/api/v1/tasks' && method === 'POST') return ok(res, service.createTask(body), 201);
      if (path === '/api/v1/tasks/batch' && method === 'POST') return ok(res, service.createBatch(body.items), 201);

      // /api/v1/agents/{id}[/provider[/test]|/models]
      if (seg[2] === 'agents' && seg[3]) {
        const id = decodeURIComponent(seg[3]);
        if (seg.length === 4 && method === 'GET') {
          const a = service.listAgents().find(x => x.id === id);
          if (!a) throw new ApiError(404, 'AGENT_NOT_FOUND', `成员不存在：${id}`);
          return ok(res, a);
        }
        if (seg.length === 4 && method === 'PATCH') return ok(res, service.patchAgent(id, body));
        if (seg[4] === 'provider' && seg[5] === 'test' && method === 'POST') {
          service.agent(id);
          return ok(res, await testConnection({ baseUrl: body.base_url, apiKey: body.api_key }));
        }
        if (seg[4] === 'provider' && method === 'PUT') return ok(res, await service.saveProvider(id, body));
        if (seg[4] === 'provider' && method === 'DELETE') return ok(res, service.clearProvider(id));
        if (seg[4] === 'models' && method === 'GET') return ok(res, service.savedModels(id));
      }

      // /api/v1/tasks/{id}[/action]
      if (seg[2] === 'tasks' && seg[3]) {
        const id = decodeURIComponent(seg[3]);
        const action = seg[4];
        if (!action && method === 'GET') return ok(res, service.taskDetail(id));
        if (action === 'events' && method === 'GET') return ok(res, service.taskDetail(id).events);
        if (method === 'POST') {
          switch (action) {
            case 'accept': return ok(res, service.accept(id, body.actor_id));
            case 'start': return ok(res, service.start(id, body.actor_id));
            case 'submit': return ok(res, service.submit(id, body, body.actor_id));
            case 'review': return ok(res, service.review(id, body));
            case 'cancel': return ok(res, service.cancel(id));
            case 'retry': return ok(res, service.retry(id));
            case 'execute': {
              const t = service.task(id);
              return ok(res, t.execution_mode === 'simulation'
                ? service.executeSimulation(id)
                : await service.executeProduction(id));
            }
          }
        }
      }
      throw new ApiError(404, 'NOT_FOUND', '接口不存在');
    } catch (e) {
      if (!e.status) console.error(e);
      send(req, res, env, e.status || 500, failBody(e));
    }
  });
}
