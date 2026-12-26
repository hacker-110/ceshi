// SQLite storage (Node built-in node:sqlite, zero third-party dependencies).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, department_id TEXT REFERENCES departments(id),
  parent_agent_id TEXT REFERENCES agents(id),
  display_name TEXT NOT NULL, role_title TEXT NOT NULL,
  agent_type TEXT NOT NULL CHECK (agent_type IN ('manager','director','employee')),
  skill_tags_json TEXT NOT NULL DEFAULT '[]', system_prompt TEXT NOT NULL DEFAULT '',
  max_active_tasks INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','disabled')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL UNIQUE REFERENCES agents(id),
  provider_name TEXT NOT NULL DEFAULT '', protocol_type TEXT NOT NULL DEFAULT 'openai-compatible',
  base_url TEXT NOT NULL,
  -- API key is stored only as AES-256-GCM ciphertext; never plaintext.
  secret_ciphertext TEXT NOT NULL, secret_iv TEXT NOT NULL, secret_tag TEXT NOT NULL,
  secret_tail TEXT NOT NULL DEFAULT '',
  models_json TEXT NOT NULL DEFAULT '[]', connection_status TEXT NOT NULL DEFAULT 'unknown',
  config_version INTEGER NOT NULL DEFAULT 1, last_tested_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_model_bindings (
  id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id),
  provider_id TEXT NOT NULL REFERENCES providers(id), model_id TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 1, is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (agent_id, model_id)
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, batch_id TEXT, parent_task_id TEXT REFERENCES tasks(id),
  title TEXT NOT NULL, description TEXT NOT NULL, acceptance_criteria_json TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL DEFAULT 'normal',
  execution_mode TEXT NOT NULL CHECK (execution_mode IN ('simulation','production')),
  dispatch_mode TEXT NOT NULL CHECK (dispatch_mode IN ('direct','director')),
  dispatch_reason TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'user',
  assigned_agent_id TEXT REFERENCES agents(id),
  submitted_to_agent_id TEXT REFERENCES agents(id),
  status TEXT NOT NULL, idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  started_at TEXT, completed_at TEXT
);
CREATE TABLE IF NOT EXISTS task_events (
  id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id),
  event_type TEXT NOT NULL, from_status TEXT, to_status TEXT,
  actor_id TEXT NOT NULL DEFAULT 'system', payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS task_submissions (
  id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id),
  agent_id TEXT NOT NULL, submission_version INTEGER NOT NULL,
  content TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
  self_check_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL,
  UNIQUE (task_id, submission_version)
);
CREATE TABLE IF NOT EXISTS task_reviews (
  id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id),
  submission_id TEXT REFERENCES task_submissions(id),
  reviewer_agent_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved','revision_requested')),
  comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS model_invocations (
  id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id),
  agent_id TEXT NOT NULL, provider_id TEXT, model_id TEXT,
  provider_request_id TEXT, idempotency_key TEXT UNIQUE,
  execution_mode TEXT NOT NULL, status TEXT NOT NULL,
  input_tokens INTEGER, output_tokens INTEGER, total_tokens INTEGER,
  latency_ms INTEGER, error_code TEXT, error_message_redacted TEXT,
  started_at TEXT NOT NULL, finished_at TEXT
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, action TEXT NOT NULL,
  resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(assigned_agent_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_task_id);
CREATE INDEX IF NOT EXISTS idx_events_task ON task_events(task_id, created_at);
`;

const now = () => new Date().toISOString();

// Initial roster from the locked Agent HQ organisation (configurable data, not hard limits).
const DEPARTMENTS = [
  ['tech', '技术部', 1], ['product', '产品部', 2], ['business', '业务部', 3],
];
const AGENTS = [
  // id, dept, parent, name, role, type, skills
  ['muse', null, null, 'Muse', '总经理', 'manager', ['调度', '终审']],
  ['codex', 'tech', 'muse', 'Codex', '技术总监', 'director', ['工程', '代码']],
  ['claude', 'product', 'muse', 'Claude', '产品总监', 'director', ['产品', '文案']],
  ['antigravity', 'business', 'muse', 'Antigravity', '业务总监', 'director', ['业务', '情报']],
  ['gemini', 'tech', 'codex', 'Gemini', '高级多模态工程师', 'employee', ['多模态', '工程']],
  ['deepseek', 'tech', 'codex', 'DeepSeek', '高级分析师', 'employee', ['分析', '推理']],
  ['doubao', 'product', 'claude', '豆包', '运营专员', 'employee', ['运营', '中文']],
  ['qwen', 'product', 'claude', 'Qwen', '中文本地化专员', 'employee', ['中文', '本地化']],
  ['grok', 'business', 'antigravity', 'Grok', '热点情报专员', 'employee', ['热点', '情报']],
  ['workbuddy', 'business', 'antigravity', 'WorkBuddy', '办公效率专员', 'employee', ['办公', '效率']],
];

export function openDb(path = process.env.AGENT_HQ_DB || 'data/agent-hq.sqlite') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  seed(db);
  return db;
}

function seed(db) {
  const ts = now();
  const insDept = db.prepare('INSERT OR IGNORE INTO departments (id,name,sort_order) VALUES (?,?,?)');
  for (const d of DEPARTMENTS) insDept.run(...d);
  const insAgent = db.prepare(`INSERT OR IGNORE INTO agents
    (id,department_id,parent_agent_id,display_name,role_title,agent_type,skill_tags_json,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  for (const [id, dept, parent, name, role, type, skills] of AGENTS) {
    insAgent.run(id, dept, parent, name, role, type, JSON.stringify(skills), ts, ts);
  }
  db.prepare("INSERT OR IGNORE INTO settings (key,value) VALUES ('global_mode','simulation')").run();
}

const txDepth = new WeakMap();
export function tx(db, fn) {
  const depth = txDepth.get(db) || 0;
  if (depth > 0) { // nested: savepoint so inner failure rolls back only itself
    const sp = `sp_${depth}`;
    db.exec(`SAVEPOINT ${sp}`);
    txDepth.set(db, depth + 1);
    try { const r = fn(); db.exec(`RELEASE ${sp}`); return r; }
    catch (e) { db.exec(`ROLLBACK TO ${sp}`); db.exec(`RELEASE ${sp}`); throw e; }
    finally { txDepth.set(db, depth); }
  }
  db.exec('BEGIN');
  txDepth.set(db, 1);
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  finally { txDepth.set(db, 0); }
}
