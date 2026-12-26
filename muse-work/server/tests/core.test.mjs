import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.mjs';
import { Service } from '../src/service.mjs';
import { createApp } from '../src/http.mjs';
import { validateBaseUrl, testConnection } from '../src/providers.mjs';

const SECRET = 'a'.repeat(64);
const env = { AGENT_HQ_SECRET_KEY: SECRET, AGENT_HQ_PRODUCTION_EXECUTION: 'disabled' };
const fresh = (e = env) => new Service(openDb(':memory:'), e);
const publicResolver = async () => [{ address: '93.184.216.34' }];

test('seed roster: 1 manager, 3 directors, 6 employees, capacity 5', () => {
  const agents = fresh().listAgents();
  assert.equal(agents.length, 10);
  assert.equal(agents.filter(a => a.agent_type === 'director').length, 3);
  assert.equal(agents.filter(a => a.agent_type === 'employee').length, 6);
  assert.ok(agents.every(a => a.max_active_tasks === 5 && a.active_count === 0));
  assert.equal(agents.find(a => a.id === 'grok').parent_agent_id, 'antigravity');
});

test('direct dispatch simulation: full loop to manager review, zero tokens', () => {
  const s = fresh();
  const { task } = s.createTask({ title: '整理标题', description: '做一份', target_agent_id: 'gemini' });
  assert.equal(task.status, 'queued');
  assert.equal(task.submitted_to_agent_id, 'muse');
  const sub = s.executeSimulation(task.id);
  assert.equal(sub.task.status, 'submitted');
  assert.match(s.taskDetail(task.id).submissions[0].content, /未消耗 Token/);
  assert.equal(s.taskDetail(task.id).invocations[0].total_tokens, 0);
  // wrong reviewer rejected
  assert.throws(() => s.review(task.id, { reviewer_agent_id: 'codex', decision: 'approved' }),
    e => e.code === 'NOT_REVIEWER');
  const done = s.review(task.id, { reviewer_agent_id: 'muse', decision: 'approved' });
  assert.equal(done.task.status, 'completed');
  assert.equal(s.metrics('simulation').total_completed, 1);
  assert.equal(s.metrics('production').total_completed, 0);
});

test('director dispatch: child to subordinate, director review, parent summary to manager', () => {
  const s = fresh();
  const { task: parent, child } = s.createTask({
    title: '调研', description: '查', dispatch_mode: 'director', target_agent_id: 'codex',
  });
  assert.ok(child);
  assert.ok(['gemini', 'deepseek'].includes(child.assigned_agent_id));
  assert.equal(child.submitted_to_agent_id, 'codex');
  assert.throws(() => s.executeSimulation(parent.id), e => e.code === 'EXECUTE_CHILD_FIRST');
  s.executeSimulation(child.id);
  const r = s.review(child.id, { reviewer_agent_id: 'codex', decision: 'approved' });
  assert.equal(r.task.status, 'completed');
  assert.equal(r.parent.status, 'submitted');
  assert.equal(r.parent.submitted_to_agent_id, 'muse');
  const done = s.review(parent.id, { reviewer_agent_id: 'muse', decision: 'approved' });
  assert.equal(done.task.status, 'completed');
});

test('revision requires comment and creates a new submission version', () => {
  const s = fresh();
  const { task } = s.createTask({ title: 't', description: 'd', target_agent_id: 'qwen' });
  s.executeSimulation(task.id);
  assert.throws(() => s.review(task.id, { reviewer_agent_id: 'muse', decision: 'revision_requested' }),
    e => e.code === 'REVIEW_COMMENT_REQUIRED');
  s.review(task.id, { reviewer_agent_id: 'muse', decision: 'revision_requested', comment: '补来源' });
  const again = s.executeSimulation(task.id);
  assert.equal(again.submission_version, 2);
  assert.equal(s.taskDetail(task.id).submissions.length, 2);
});

test('illegal transitions and capacity are enforced by the state machine', () => {
  const s = fresh();
  const { task } = s.createTask({ title: 't', description: 'd', target_agent_id: 'grok' });
  assert.throws(() => s.start(task.id), e => e.code === 'ILLEGAL_TRANSITION');
  assert.throws(() => s.submit(task.id, { content: 'x' }), e => e.code === 'ILLEGAL_TRANSITION');
  // fill grok to 5 active, 6th accept must queue-block
  const ids = [task.id];
  for (let i = 0; i < 5; i++) {
    ids.push(s.createTask({ title: `t${i}`, description: 'd', target_agent_id: 'grok' }).task.id);
  }
  for (let i = 0; i < 5; i++) s.accept(ids[i]);
  assert.equal(s.load('grok'), 5);
  assert.throws(() => s.accept(ids[5]), e => e.code === 'AGENT_AT_CAPACITY');
});

test('director self-executes only when all subordinates are full', () => {
  const s = fresh();
  for (const emp of ['gemini', 'deepseek']) {
    for (let i = 0; i < 5; i++) {
      const { task } = s.createTask({ title: 'x', description: 'd', target_agent_id: emp });
      s.accept(task.id);
    }
  }
  const { task: parent, child } = s.createTask({
    title: 'y', description: 'd', dispatch_mode: 'director', target_agent_id: 'codex',
  });
  assert.equal(child, null);
  assert.match(parent.dispatch_reason, /总监亲自执行/);
  s.executeSimulation(parent.id);
  assert.equal(s.review(parent.id, { reviewer_agent_id: 'muse', decision: 'approved' }).task.status, 'completed');
});

test('production without model config is rejected; execution disabled by default', async () => {
  const s = fresh();
  assert.throws(() => s.createTask({
    title: 't', description: 'd', target_agent_id: 'gemini', execution_mode: 'production',
  }), e => e.code === 'MODEL_NOT_CONFIGURED');
  await s.saveProvider('gemini', {
    base_url: 'https://api.example.com/v1', api_key: 'sk-test-12345678',
    model_id: 'model-a', models: ['model-a'],
  }, { resolver: publicResolver });
  const { task } = s.createTask({
    title: 't', description: 'd', target_agent_id: 'gemini', execution_mode: 'production',
  });
  await assert.rejects(() => s.executeProduction(task.id),
    e => e.code === 'PRODUCTION_EXECUTION_DISABLED');
  assert.equal(s.taskDetail(task.id).invocations.length, 0);
});

test('provider key is encrypted at rest, never returned, clear removes it', async () => {
  const s = fresh();
  const saved = await s.saveProvider('grok', {
    base_url: 'https://api.example.com/v1', api_key: 'sk-secret-abcd',
    model_id: 'm1', models: ['m1', 'm2'],
  }, { resolver: publicResolver });
  assert.equal(saved.key_tail, 'abcd');
  assert.ok(!JSON.stringify(saved).includes('sk-secret'));
  const row = s.db.prepare('SELECT * FROM providers WHERE agent_id=?').get('grok');
  assert.ok(!row.secret_ciphertext.includes('sk-secret'));
  assert.deepEqual(s.savedModels('grok').models, ['m1', 'm2']);
  s.clearProvider('grok');
  assert.equal(s.savedModels('grok').configured, false);
  // no master key -> refuse plaintext storage
  const noKey = fresh({});
  await assert.rejects(() => noKey.saveProvider('grok', {
    base_url: 'https://api.example.com/v1', api_key: 'sk-x', model_id: 'm',
  }, { resolver: publicResolver }), e => e.code === 'SECRET_KEY_NOT_CONFIGURED');
});

test('SSRF guard blocks localhost, metadata IP, private DNS, plain http', async () => {
  await assert.rejects(() => validateBaseUrl('http://api.example.com'), e => e.code === 'INVALID_BASE_URL');
  await assert.rejects(() => validateBaseUrl('https://localhost/v1'), e => e.code === 'SSRF_BLOCKED');
  await assert.rejects(() => validateBaseUrl('https://169.254.169.254/latest'), e => e.code === 'SSRF_BLOCKED');
  await assert.rejects(() => validateBaseUrl('https://10.0.0.5/v1'), e => e.code === 'SSRF_BLOCKED');
  await assert.rejects(
    () => validateBaseUrl('https://evil.example.com/v1', async () => [{ address: '192.168.1.1' }]),
    e => e.code === 'SSRF_BLOCKED');
  assert.equal(await validateBaseUrl('https://api.example.com/v1/', publicResolver), 'https://api.example.com/v1');
});

test('testConnection lists models via injected fetch and saves nothing', async () => {
  const s = fresh();
  const fakeFetch = async () => ({
    ok: true, status: 200,
    json: async () => ({ data: [{ id: 'm1' }, { id: 'm2' }] }),
  });
  const r = await testConnection(
    { baseUrl: 'https://api.example.com/v1', apiKey: 'sk-x' },
    { fetchImpl: fakeFetch, resolver: publicResolver });
  assert.deepEqual(r.models, ['m1', 'm2']);
  assert.equal(s.savedModels('gemini').configured, false);
});

test('idempotency key deduplicates; batch is atomic', () => {
  const s = fresh();
  const a = s.createTask({ title: 't', description: 'd', target_agent_id: 'qwen', idempotency_key: 'k1' });
  const b = s.createTask({ title: 't', description: 'd', target_agent_id: 'qwen', idempotency_key: 'k1' });
  assert.equal(a.task.id, b.task.id);
  assert.equal(b.deduplicated, true);
  assert.throws(() => s.createBatch([
    { title: 'ok', description: 'd', target_agent_id: 'qwen' },
    { title: 'bad', description: 'd', target_agent_id: 'nobody' },
  ]), e => e.code === 'AGENT_NOT_FOUND');
  assert.equal(s.listTasks({}).length, 1); // nothing from the failed batch
  const batch = s.createBatch([
    { title: 'a', description: 'd', target_agent_id: 'qwen' },
    { title: 'b', description: 'd', dispatch_mode: 'director', target_agent_id: 'claude' },
  ]);
  assert.equal(batch.tasks.length, 2);
  assert.ok(batch.tasks.every(t => t.batch_id === batch.batch_id));
});

test('global mode switch does not rewrite existing task mode', () => {
  const s = fresh();
  const { task } = s.createTask({ title: 't', description: 'd', target_agent_id: 'qwen' });
  s.patchSettings({ global_mode: 'production' });
  assert.equal(s.task(task.id).execution_mode, 'simulation');
  assert.equal(s.getSettings().global_mode, 'production');
});

test('HTTP: health, auth on writes, task loop over the wire', async () => {
  const service = fresh();
  const app = createApp(service, { ...env, AGENT_HQ_ADMIN_TOKEN: 'test-token' });
  await new Promise(r => app.listen(0, r));
  const base = `http://127.0.0.1:${app.address().port}`;
  try {
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.data.status, 'ok');
    assert.equal(health.data.production_execution, 'disabled');
    const noAuth = await fetch(`${base}/api/v1/tasks`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 't', description: 'd', target_agent_id: 'qwen' }),
    });
    assert.equal(noAuth.status, 401);
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' };
    const created = await (await fetch(`${base}/api/v1/tasks`, {
      method: 'POST', headers,
      body: JSON.stringify({ title: 't', description: 'd', target_agent_id: 'qwen' }),
    })).json();
    const id = created.data.task.id;
    const exec = await (await fetch(`${base}/api/v1/tasks/${id}/execute`, { method: 'POST', headers, body: '{}' })).json();
    assert.equal(exec.data.task.status, 'submitted');
    const detail = await (await fetch(`${base}/api/v1/tasks/${id}`)).json();
    assert.ok(detail.data.events.length >= 4);
    const metrics = await (await fetch(`${base}/api/v1/metrics/overview?mode=simulation`)).json();
    assert.equal(metrics.data.today_dispatched, 1);
  } finally { app.close(); }
});

test('CORS preflight for frontend dev server', async () => {
  const app = createApp(fresh(), { ...env });
  await new Promise(r => app.listen(0, r));
  const base = `http://127.0.0.1:${app.address().port}`;
  try {
    const pre = await fetch(`${base}/api/v1/tasks`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' },
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const res = await fetch(`${base}/health`, { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  } finally { app.close(); }
});
