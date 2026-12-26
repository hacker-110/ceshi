// Core business logic: organisation, task state machine, dispatch,
// simulation executor, production guard, provider config, metrics.
// Simulation never touches the network or any API key.
import { randomUUID } from 'node:crypto';
import { tx } from './db.mjs';
import { ApiError, encryptSecret, decryptSecret, validateBaseUrl, invokeChat } from './providers.mjs';

export { ApiError };
const now = () => new Date().toISOString();
const ACTIVE = ['accepted', 'running', 'revision_requested'];

const TRANSITIONS = {
  draft: ['queued', 'cancelled'],
  queued: ['accepted', 'cancelled'],
  accepted: ['running', 'cancelled'],
  running: ['submitted', 'failed', 'cancelled', 'blocked'],
  blocked: ['running', 'cancelled'],
  submitted: ['approved', 'revision_requested', 'completed'],
  revision_requested: ['running', 'cancelled'],
  approved: ['completed'],
  failed: ['queued', 'cancelled'],
  completed: [],
  cancelled: [],
};

export class Service {
  constructor(db, env = process.env) { this.db = db; this.env = env; }

  // ---------- helpers ----------
  agent(id) {
    const a = this.db.prepare('SELECT * FROM agents WHERE id=?').get(id);
    if (!a) throw new ApiError(404, 'AGENT_NOT_FOUND', `成员不存在：${id}`);
    return a;
  }
  task(id) {
    const t = this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
    if (!t) throw new ApiError(404, 'TASK_NOT_FOUND', `任务不存在：${id}`);
    return t;
  }
  load(agentId) {
    const ph = ACTIVE.map(() => '?').join(',');
    return this.db.prepare(
      `SELECT COUNT(*) AS n FROM tasks WHERE assigned_agent_id=? AND status IN (${ph})`
    ).get(agentId, ...ACTIVE).n;
  }
  queuedCount(agentId) {
    return this.db.prepare(
      "SELECT COUNT(*) AS n FROM tasks WHERE assigned_agent_id=? AND status='queued'"
    ).get(agentId).n;
  }
  modelBinding(agentId) {
    return this.db.prepare(`SELECT b.*, p.base_url, p.secret_tail, p.provider_name
      FROM agent_model_bindings b JOIN providers p ON p.id=b.provider_id
      WHERE b.agent_id=? AND b.is_default=1 AND b.is_enabled=1`).get(agentId) || null;
  }
  event(taskId, type, from, to, actor = 'system', payload = {}) {
    this.db.prepare(`INSERT INTO task_events (id,task_id,event_type,from_status,to_status,actor_id,payload_json,created_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(randomUUID(), taskId, type, from, to, actor, JSON.stringify(payload), now());
  }
  audit(actor, action, type, id, meta = {}) {
    this.db.prepare(`INSERT INTO audit_logs (id,actor_id,action,resource_type,resource_id,metadata_json,created_at)
      VALUES (?,?,?,?,?,?,?)`).run(randomUUID(), actor, action, type, id, JSON.stringify(meta), now());
  }
  transition(task, to, actor = 'system', payload = {}) {
    const allowed = TRANSITIONS[task.status] || [];
    if (!allowed.includes(to)) {
      throw new ApiError(409, 'ILLEGAL_TRANSITION', `任务状态不能从 ${task.status} 变为 ${to}`);
    }
    const ts = now();
    this.db.prepare(`UPDATE tasks SET status=?, updated_at=?,
      started_at=CASE WHEN ?='running' AND started_at IS NULL THEN ? ELSE started_at END,
      completed_at=CASE WHEN ? IN ('completed','cancelled') THEN ? ELSE completed_at END
      WHERE id=?`).run(to, ts, to, ts, to, ts, task.id);
    this.event(task.id, `status_${to}`, task.status, to, actor, payload);
    return this.task(task.id);
  }

  // ---------- organisation ----------
  listAgents() {
    return this.db.prepare('SELECT * FROM agents ORDER BY agent_type, id').all().map(a => {
      const binding = this.modelBinding(a.id);
      return {
        id: a.id, display_name: a.display_name, role_title: a.role_title,
        agent_type: a.agent_type, department_id: a.department_id,
        parent_agent_id: a.parent_agent_id, status: a.status,
        skill_tags: JSON.parse(a.skill_tags_json),
        max_active_tasks: a.max_active_tasks,
        active_count: this.load(a.id), queued_count: this.queuedCount(a.id),
        model: binding ? { model_id: binding.model_id, provider_name: binding.provider_name, key_tail: binding.secret_tail } : null,
      };
    });
  }
  organization() {
    return {
      departments: this.db.prepare('SELECT * FROM departments ORDER BY sort_order').all(),
      agents: this.listAgents(),
    };
  }
  patchAgent(id, patch) {
    const a = this.agent(id);
    const status = patch.status ?? a.status;
    if (!['active', 'paused', 'disabled'].includes(status)) throw new ApiError(422, 'INVALID_STATUS', '成员状态不合法');
    const max = patch.max_active_tasks ?? a.max_active_tasks;
    if (!Number.isInteger(max) || max < 1 || max > 50) throw new ApiError(422, 'INVALID_CAPACITY', '最大负载须为 1–50 的整数');
    this.db.prepare('UPDATE agents SET status=?, max_active_tasks=?, updated_at=? WHERE id=?')
      .run(status, max, now(), id);
    this.audit('user', 'agent_patch', 'agent', id, { status, max_active_tasks: max });
    return this.listAgents().find(x => x.id === id);
  }

  // ---------- provider config ----------
  async saveProvider(agentId, { base_url, api_key, model_id, provider_name = '', models = [] }, opts = {}) {
    this.agent(agentId);
    if (!model_id) throw new ApiError(422, 'MODEL_REQUIRED', '请选择模型');
    const base = await validateBaseUrl(base_url, opts.resolver);
    const existing = this.db.prepare('SELECT * FROM providers WHERE agent_id=?').get(agentId);
    let secret;
    if (api_key) secret = encryptSecret(api_key, this.env);
    else if (existing) secret = { ciphertext: existing.secret_ciphertext, iv: existing.secret_iv, tag: existing.secret_tag, tail: existing.secret_tail };
    else throw new ApiError(422, 'API_KEY_REQUIRED', '首次保存必须填写 API Key');
    const ts = now();
    const providerId = existing?.id || randomUUID();
    tx(this.db, () => {
      if (existing) {
        this.db.prepare(`UPDATE providers SET provider_name=?, base_url=?, secret_ciphertext=?, secret_iv=?,
          secret_tag=?, secret_tail=?, models_json=?, config_version=config_version+1, updated_at=? WHERE id=?`)
          .run(provider_name, base, secret.ciphertext, secret.iv, secret.tag, secret.tail,
            JSON.stringify(models), ts, providerId);
      } else {
        this.db.prepare(`INSERT INTO providers (id,agent_id,provider_name,base_url,secret_ciphertext,secret_iv,
          secret_tag,secret_tail,models_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
          .run(providerId, agentId, provider_name, base, secret.ciphertext, secret.iv, secret.tag,
            secret.tail, JSON.stringify(models), ts, ts);
      }
      this.db.prepare('DELETE FROM agent_model_bindings WHERE agent_id=?').run(agentId);
      this.db.prepare(`INSERT INTO agent_model_bindings (id,agent_id,provider_id,model_id,created_at,updated_at)
        VALUES (?,?,?,?,?,?)`).run(randomUUID(), agentId, providerId, model_id, ts, ts);
      this.audit('user', 'provider_save', 'agent', agentId, { base_url: base, model_id, key_tail: secret.tail });
    });
    return { agent_id: agentId, base_url: base, model_id, key_tail: secret.tail, models };
  }
  savedModels(agentId) {
    this.agent(agentId);
    const p = this.db.prepare('SELECT * FROM providers WHERE agent_id=?').get(agentId);
    if (!p) return { configured: false, models: [], model_id: null };
    const b = this.modelBinding(agentId);
    return { configured: true, base_url: p.base_url, key_tail: p.secret_tail,
      models: JSON.parse(p.models_json), model_id: b?.model_id ?? null };
  }
  clearProvider(agentId) {
    this.agent(agentId);
    tx(this.db, () => {
      this.db.prepare('DELETE FROM agent_model_bindings WHERE agent_id=?').run(agentId);
      this.db.prepare('DELETE FROM providers WHERE agent_id=?').run(agentId);
      this.audit('user', 'provider_clear', 'agent', agentId, {});
    });
    return { agent_id: agentId, configured: false };
  }

  // ---------- task creation & dispatch ----------
  validateCreate(input) {
    if (!input?.title?.trim() || !input?.description?.trim()) {
      throw new ApiError(422, 'TASK_FIELDS_REQUIRED', '任务标题和说明必填');
    }
    const mode = input.execution_mode ?? 'simulation';
    if (!['simulation', 'production'].includes(mode)) throw new ApiError(422, 'INVALID_MODE', '执行模式不合法');
    const dispatch = input.dispatch_mode ?? 'direct';
    if (!['direct', 'director'].includes(dispatch)) throw new ApiError(422, 'INVALID_DISPATCH', '派发模式不合法');
    const target = this.agent(input.target_agent_id);
    if (target.status !== 'active') throw new ApiError(422, 'AGENT_NOT_ACTIVE', `${target.display_name} 当前不可派活`);
    if (dispatch === 'direct' && target.agent_type !== 'employee') {
      throw new ApiError(422, 'DIRECT_TARGET_MUST_BE_EMPLOYEE', '直派对象必须是员工；派给总监请用总监派发');
    }
    if (dispatch === 'director' && target.agent_type !== 'director') {
      throw new ApiError(422, 'DIRECTOR_TARGET_MUST_BE_DIRECTOR', '总监派发对象必须是总监');
    }
    if (mode === 'production') {
      const candidates = dispatch === 'direct'
        ? [target]
        : [...this.subordinates(target.id), target];
      if (!candidates.some(c => this.modelBinding(c.id))) {
        throw new ApiError(422, 'MODEL_NOT_CONFIGURED', '实战模式：目标未配置有效模型，拒绝派发');
      }
    }
    return { mode, dispatch, target };
  }
  subordinates(directorId) {
    return this.db.prepare("SELECT * FROM agents WHERE parent_agent_id=? AND status='active' ORDER BY id")
      .all(directorId);
  }
  insertTask(fields) {
    const ts = now();
    const id = randomUUID();
    this.db.prepare(`INSERT INTO tasks (id,batch_id,parent_task_id,title,description,acceptance_criteria_json,
      priority,execution_mode,dispatch_mode,dispatch_reason,created_by,assigned_agent_id,submitted_to_agent_id,
      status,idempotency_key,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, fields.batch_id ?? null, fields.parent_task_id ?? null, fields.title, fields.description,
        JSON.stringify(fields.acceptance_criteria ?? []), fields.priority ?? 'normal',
        fields.execution_mode, fields.dispatch_mode, fields.dispatch_reason ?? '',
        fields.created_by ?? 'user', fields.assigned_agent_id, fields.submitted_to_agent_id,
        'queued', fields.idempotency_key ?? null, ts, ts);
    this.event(id, 'created', null, 'queued', fields.created_by ?? 'user',
      { dispatch_mode: fields.dispatch_mode, execution_mode: fields.execution_mode, reason: fields.dispatch_reason ?? '' });
    return this.task(id);
  }
  createTask(input) {
    if (input?.idempotency_key) {
      const existing = this.db.prepare('SELECT * FROM tasks WHERE idempotency_key=?').get(input.idempotency_key);
      if (existing) return { task: this.taskView(existing), deduplicated: true };
    }
    const { mode, dispatch, target } = this.validateCreate(input);
    return tx(this.db, () => {
      if (dispatch === 'direct') {
        const full = this.load(target.id) >= target.max_active_tasks;
        const task = this.insertTask({
          ...input, execution_mode: mode, dispatch_mode: dispatch,
          assigned_agent_id: target.id, submitted_to_agent_id: 'muse',
          dispatch_reason: full ? '员工已满载，排队等空名额' : '总经理直派员工',
        });
        return { task: this.taskView(task), deduplicated: false };
      }
      const parent = this.insertTask({
        ...input, execution_mode: mode, dispatch_mode: dispatch,
        assigned_agent_id: target.id, submitted_to_agent_id: 'muse',
        dispatch_reason: '总经理指派总监',
      });
      const child = this.dispatchDirectorTask(parent, target);
      return { task: this.taskView(this.task(parent.id)), child: child ? this.taskView(child) : null, deduplicated: false };
    });
  }
  // Director rule: subordinates first (least loaded, under capacity);
  // only when every subordinate is full may the director execute personally.
  dispatchDirectorTask(parent, director) {
    const subs = this.subordinates(director.id)
      .filter(s => parent.execution_mode !== 'production' || this.modelBinding(s.id))
      .sort((a, b) => this.load(a.id) - this.load(b.id) || a.id.localeCompare(b.id));
    const pick = subs.find(s => this.load(s.id) < s.max_active_tasks);
    if (pick) {
      const child = this.insertTask({
        title: parent.title, description: parent.description,
        acceptance_criteria: JSON.parse(parent.acceptance_criteria_json),
        priority: parent.priority, execution_mode: parent.execution_mode,
        dispatch_mode: 'director', parent_task_id: parent.id, batch_id: parent.batch_id,
        assigned_agent_id: pick.id, submitted_to_agent_id: director.id,
        created_by: director.id,
        dispatch_reason: `总监分派下属（负载 ${this.load(pick.id)}/${pick.max_active_tasks}）`,
      });
      this.db.prepare('UPDATE tasks SET dispatch_reason=? WHERE id=?')
        .run(`总监已分派给 ${pick.display_name}`, parent.id);
      this.event(parent.id, 'director_dispatched', parent.status, parent.status, director.id, { child_task_id: child.id, assignee: pick.id });
      return child;
    }
    const directorCanRun = this.load(director.id) < director.max_active_tasks &&
      (parent.execution_mode !== 'production' || this.modelBinding(director.id));
    const reason = directorCanRun
      ? '下属全部满载，总监亲自执行'
      : '下属与总监均满载（或实战未配模型），排队等待';
    this.db.prepare('UPDATE tasks SET dispatch_reason=? WHERE id=?').run(reason, parent.id);
    this.event(parent.id, directorCanRun ? 'director_self_execute' : 'queued_all_full',
      parent.status, parent.status, director.id, { reason });
    return null;
  }
  createBatch(items) {
    if (!Array.isArray(items) || !items.length || items.length > 50) {
      throw new ApiError(422, 'INVALID_BATCH', '批量派发需 1–50 条任务');
    }
    // Atomic pre-check: any invalid item rejects the whole batch.
    items.forEach(i => this.validateCreate(i));
    const batchId = randomUUID();
    const results = items.map(i => this.createTask({ ...i, batch_id: batchId }).task);
    return { batch_id: batchId, tasks: results };
  }

  // ---------- lifecycle ----------
  accept(taskId, actor) {
    const t = this.task(taskId);
    const assignee = this.agent(t.assigned_agent_id);
    if (this.load(assignee.id) >= assignee.max_active_tasks) {
      throw new ApiError(409, 'AGENT_AT_CAPACITY', `${assignee.display_name} 已满 ${assignee.max_active_tasks} 单，排队等待`);
    }
    return this.taskView(this.transition(t, 'accepted', actor || t.assigned_agent_id));
  }
  start(taskId, actor) {
    const t = this.task(taskId);
    return this.taskView(this.transition(t, 'running', actor || t.assigned_agent_id));
  }
  submit(taskId, { content, summary = '', self_check = {} } = {}, actor) {
    if (!content?.trim()) throw new ApiError(422, 'SUBMISSION_EMPTY', '提交内容不能为空');
    return tx(this.db, () => {
      const t = this.task(taskId);
      if (t.status !== 'running') throw new ApiError(409, 'ILLEGAL_TRANSITION', `任务状态 ${t.status} 不能提交`);
      const version = (this.db.prepare(
        'SELECT COALESCE(MAX(submission_version),0) AS v FROM task_submissions WHERE task_id=?'
      ).get(taskId).v) + 1;
      const subId = randomUUID();
      this.db.prepare(`INSERT INTO task_submissions (id,task_id,agent_id,submission_version,content,summary,self_check_json,created_at)
        VALUES (?,?,?,?,?,?,?,?)`).run(subId, taskId, t.assigned_agent_id, version, content, summary,
        JSON.stringify(self_check), now());
      const updated = this.transition(t, 'submitted', actor || t.assigned_agent_id, { submission_version: version });
      return { task: this.taskView(updated), submission_id: subId, submission_version: version };
    });
  }
  review(taskId, { reviewer_agent_id, decision, comment = '' }) {
    if (!['approved', 'revision_requested'].includes(decision)) {
      throw new ApiError(422, 'INVALID_DECISION', '审核决定不合法');
    }
    if (decision === 'revision_requested' && !comment.trim()) {
      throw new ApiError(422, 'REVIEW_COMMENT_REQUIRED', '退回修改必须填写意见');
    }
    return tx(this.db, () => {
      const t = this.task(taskId);
      if (t.status !== 'submitted') throw new ApiError(409, 'ILLEGAL_TRANSITION', `任务状态 ${t.status} 不能审核`);
      if (reviewer_agent_id !== t.submitted_to_agent_id) {
        throw new ApiError(403, 'NOT_REVIEWER', '只有提交对象可以审核这单');
      }
      const sub = this.db.prepare(
        'SELECT * FROM task_submissions WHERE task_id=? ORDER BY submission_version DESC LIMIT 1'
      ).get(taskId);
      this.db.prepare(`INSERT INTO task_reviews (id,task_id,submission_id,reviewer_agent_id,decision,comment,created_at)
        VALUES (?,?,?,?,?,?,?)`).run(randomUUID(), taskId, sub?.id ?? null, reviewer_agent_id, decision, comment, now());
      if (decision === 'revision_requested') {
        return { task: this.taskView(this.transition(t, 'revision_requested', reviewer_agent_id, { comment })) };
      }
      let updated = this.transition(t, 'approved', reviewer_agent_id, { comment });
      updated = this.transition(updated, 'completed', reviewer_agent_id, {});
      // Child approved by director -> parent becomes the director's summary
      // submission to the manager. Parent cannot close before this.
      let parent = null;
      if (t.parent_task_id) {
        const p = this.task(t.parent_task_id);
        if (p.status === 'queued' || p.status === 'running' || p.status === 'accepted') {
          const summary = `【总监汇总】下属 ${this.agent(t.assigned_agent_id).display_name} 已完成并通过总监审核。\n${sub?.content ?? ''}`;
          if (p.status === 'queued') this.transition(p, 'accepted', p.assigned_agent_id);
          const p2 = this.task(p.id);
          if (p2.status === 'accepted') this.transition(p2, 'running', p.assigned_agent_id);
          parent = this.submit(p.id, { content: summary, summary: '总监汇总提交总经理' }, p.assigned_agent_id).task;
        }
      }
      return { task: this.taskView(updated), parent };
    });
  }
  cancel(taskId, actor = 'user') {
    return tx(this.db, () => {
      const t = this.task(taskId);
      const updated = this.transition(t, 'cancelled', actor);
      for (const child of this.db.prepare('SELECT * FROM tasks WHERE parent_task_id=?').all(taskId)) {
        if (!['completed', 'cancelled'].includes(child.status)) {
          try { this.transition(child, 'cancelled', actor, { reason: '父任务取消' }); } catch { /* already terminal-ish */ }
        }
      }
      return this.taskView(updated);
    });
  }
  retry(taskId, actor = 'user') {
    const t = this.task(taskId);
    return this.taskView(this.transition(t, 'queued', actor));
  }

  // ---------- execution ----------
  executeSimulation(taskId) {
    const t = this.task(taskId);
    if (t.execution_mode !== 'simulation') {
      throw new ApiError(422, 'NOT_SIMULATION_TASK', '实战任务不能用演习执行器');
    }
    const child = this.db.prepare('SELECT * FROM tasks WHERE parent_task_id=? ORDER BY created_at DESC LIMIT 1').get(taskId);
    if (child && !['completed', 'cancelled'].includes(child.status)) {
      throw new ApiError(409, 'EXECUTE_CHILD_FIRST', '总监派发任务请执行下属子任务');
    }
    return tx(this.db, () => {
      let cur = this.task(taskId);
      if (cur.status === 'queued') cur = this.transition(cur, 'accepted', cur.assigned_agent_id);
      if (cur.status === 'accepted' || cur.status === 'revision_requested') {
        cur = this.transition(cur, 'running', cur.assigned_agent_id);
      }
      if (cur.status !== 'running') throw new ApiError(409, 'ILLEGAL_TRANSITION', `任务状态 ${cur.status} 不能执行`);
      const invId = randomUUID();
      const ts = now();
      this.db.prepare(`INSERT INTO model_invocations (id,task_id,agent_id,execution_mode,status,
        input_tokens,output_tokens,total_tokens,latency_ms,started_at,finished_at)
        VALUES (?,?,?,'simulation','simulated',0,0,0,0,?,?)`).run(invId, taskId, cur.assigned_agent_id, ts, ts);
      const content = `【演习模拟】${this.agent(cur.assigned_agent_id).display_name} 已模拟完成「${cur.title}」。\n` +
        `任务说明：${cur.description}\n本结果由本地模拟器生成，未调用真实接口，未消耗 Token。`;
      return this.submit(taskId, { content, summary: '演习模拟提交' }, cur.assigned_agent_id);
    });
  }
  async executeProduction(taskId, opts = {}) {
    const t = this.task(taskId);
    if (t.execution_mode !== 'production') throw new ApiError(422, 'NOT_PRODUCTION_TASK', '演习任务不能用实战执行器');
    if (this.env.AGENT_HQ_PRODUCTION_EXECUTION !== 'enabled') {
      throw new ApiError(501, 'PRODUCTION_EXECUTION_DISABLED',
        '实战执行未启用（需运营者显式开启 AGENT_HQ_PRODUCTION_EXECUTION），未调用任何接口、未消耗 Token');
    }
    const binding = this.modelBinding(t.assigned_agent_id);
    if (!binding) throw new ApiError(422, 'MODEL_NOT_CONFIGURED', '实战模式：执行人未配置有效模型，拒绝执行');
    const provider = this.db.prepare('SELECT * FROM providers WHERE id=?').get(binding.provider_id);
    let cur = t;
    if (cur.status === 'queued') cur = this.transition(cur, 'accepted', cur.assigned_agent_id);
    if (cur.status === 'accepted' || cur.status === 'revision_requested') {
      cur = this.transition(cur, 'running', cur.assigned_agent_id);
    }
    if (cur.status !== 'running') throw new ApiError(409, 'ILLEGAL_TRANSITION', `任务状态 ${cur.status} 不能执行`);
    const invId = randomUUID();
    const ts = now();
    this.db.prepare(`INSERT INTO model_invocations (id,task_id,agent_id,provider_id,model_id,execution_mode,status,started_at)
      VALUES (?,?,?,?,?,'production','running',?)`).run(invId, taskId, cur.assigned_agent_id, provider.id, binding.model_id, ts);
    try {
      const apiKey = decryptSecret(provider, this.env);
      const result = await invokeChat({
        baseUrl: provider.base_url, apiKey, model: binding.model_id,
        systemPrompt: this.agent(cur.assigned_agent_id).system_prompt,
        userPrompt: `任务：${cur.title}\n说明：${cur.description}\n验收标准：${JSON.parse(cur.acceptance_criteria_json).join('；')}`,
        idempotencyKey: invId,
      }, opts);
      this.db.prepare(`UPDATE model_invocations SET status='succeeded', provider_request_id=?,
        input_tokens=?, output_tokens=?, total_tokens=?, latency_ms=?, finished_at=? WHERE id=?`)
        .run(result.providerRequestId, result.usage.input, result.usage.output, result.usage.total, result.latencyMs, now(), invId);
      return this.submit(taskId, { content: result.content, summary: `实战模型 ${binding.model_id} 提交` }, cur.assigned_agent_id);
    } catch (e) {
      this.db.prepare(`UPDATE model_invocations SET status='failed', error_code=?, error_message_redacted=?, finished_at=? WHERE id=?`)
        .run(e.code || 'PROVIDER_CALL_FAILED', String(e.message).slice(0, 200), now(), invId);
      const cur2 = this.task(taskId);
      if (cur2.status === 'running') this.transition(cur2, 'failed', 'system', { error_code: e.code });
      throw e;
    }
  }

  // ---------- views & metrics ----------
  taskView(t) {
    return {
      id: t.id, batch_id: t.batch_id, parent_task_id: t.parent_task_id,
      title: t.title, description: t.description,
      acceptance_criteria: JSON.parse(t.acceptance_criteria_json),
      priority: t.priority, execution_mode: t.execution_mode,
      dispatch_mode: t.dispatch_mode, dispatch_reason: t.dispatch_reason,
      assigned_agent_id: t.assigned_agent_id, submitted_to_agent_id: t.submitted_to_agent_id,
      status: t.status, created_at: t.created_at, updated_at: t.updated_at,
      started_at: t.started_at, completed_at: t.completed_at,
    };
  }
  listTasks({ mode, status, agent_id, limit = 100 } = {}) {
    const where = [], args = [];
    if (mode) { where.push('execution_mode=?'); args.push(mode); }
    if (status) { where.push('status=?'); args.push(status); }
    if (agent_id) { where.push('assigned_agent_id=?'); args.push(agent_id); }
    const sql = `SELECT * FROM tasks ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY created_at DESC LIMIT ?`;
    return this.db.prepare(sql).all(...args, Math.min(Number(limit) || 100, 500)).map(t => this.taskView(t));
  }
  taskDetail(id) {
    const t = this.task(id);
    return {
      ...this.taskView(t),
      children: this.db.prepare('SELECT * FROM tasks WHERE parent_task_id=? ORDER BY created_at').all(id)
        .map(c => this.taskView(c)),
      events: this.db.prepare('SELECT * FROM task_events WHERE task_id=? ORDER BY created_at, rowid').all(id)
        .map(e => ({ ...e, payload: JSON.parse(e.payload_json), payload_json: undefined })),
      submissions: this.db.prepare('SELECT * FROM task_submissions WHERE task_id=? ORDER BY submission_version').all(id),
      reviews: this.db.prepare('SELECT * FROM task_reviews WHERE task_id=? ORDER BY created_at').all(id),
      invocations: this.db.prepare('SELECT * FROM model_invocations WHERE task_id=? ORDER BY started_at').all(id),
    };
  }
  metrics(mode = 'simulation') {
    if (!['simulation', 'production'].includes(mode)) throw new ApiError(422, 'INVALID_MODE', '执行模式不合法');
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
    const count = (sql, ...a) => this.db.prepare(sql).get(...a).n;
    return {
      execution_mode: mode,
      today_dispatched: count(`SELECT COUNT(*) n FROM tasks WHERE execution_mode=? AND parent_task_id IS NULL
        AND date(created_at, '+8 hours')=?`, mode, today),
      total_completed: count("SELECT COUNT(*) n FROM tasks WHERE execution_mode=? AND status='completed' AND parent_task_id IS NULL", mode),
      pending_review: count("SELECT COUNT(*) n FROM tasks WHERE execution_mode=? AND status='submitted'", mode),
      ranking: this.db.prepare(`SELECT assigned_agent_id AS agent_id, COUNT(*) AS completed
        FROM tasks WHERE execution_mode=? AND status='completed' GROUP BY assigned_agent_id
        ORDER BY completed DESC`).all(mode),
    };
  }
  getSettings() {
    const row = this.db.prepare("SELECT value FROM settings WHERE key='global_mode'").get();
    return { global_mode: row?.value ?? 'simulation' };
  }
  patchSettings({ global_mode }) {
    if (!['simulation', 'production'].includes(global_mode)) throw new ApiError(422, 'INVALID_MODE', '执行模式不合法');
    this.db.prepare("INSERT INTO settings (key,value) VALUES ('global_mode',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .run(global_mode);
    this.audit('user', 'settings_patch', 'settings', 'global_mode', { global_mode });
    return this.getSettings();
  }
}
