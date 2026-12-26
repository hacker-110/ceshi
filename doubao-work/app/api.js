/* ============================================================
 * api.js — API 适配层（双数据源）
 * ------------------------------------------------------------
 * 数据源一（mock，默认）：前端模拟执行器。演习模式演示数据，
 *   不调用接口、不消耗 Token（PRD §4.1），用于 M0 原型演示。
 * 数据源二（live）：Muse 后端（muse-work/server，临时契约 v0.1）。
 *   通过「统计页 → 联调设置」切换；所有业务数据来自真实接口，
 *   前后端字段在此层做规范化（snake_case → 前端驼峰结构）。
 *
 * 契约对齐（muse-work/docs/API.md，v0.1）：
 *   - 统一信封 {success, data, error:{code,message}|null, request_id}
 *   - 写操作 Authorization: Bearer <AGENT_HQ_ADMIN_TOKEN>（开发环境可空）
 *   - 状态机由后端校验：queued→accepted→running→submitted→approved→completed
 *   - 负载口径：accepted + running + revision_requested
 *   - 错误码稳定：AGENT_NOT_FOUND / TASK_NOT_FOUND / ILLEGAL_TRANSITION /
 *     AGENT_AT_CAPACITY / MODEL_NOT_CONFIGURED / NOT_REVIEWER / ...
 *   - GPT 冻结契约后以 gpt-work/contracts 为准
 * ============================================================ */
const API = (function () {
  const S = Store;
  const U = S.U;

  /* ---------- 接口契约（Muse 临时契约 v0.1，PRD §9 草案落地） ---------- */
  const ENDPOINTS = {
    health: { method: "GET", path: "/health" },
    organizationGet: { method: "GET", path: "/api/v1/organization" },
    agentsList: { method: "GET", path: "/api/v1/agents" },
    agentsGet: (id) => ({ method: "GET", path: `/api/v1/agents/${id}` }),
    agentsPatch: (id) => ({ method: "PATCH", path: `/api/v1/agents/${id}` }),
    providerTest: (id) => ({ method: "POST", path: `/api/v1/agents/${id}/provider/test` }),
    providerSave: (id) => ({ method: "PUT", path: `/api/v1/agents/${id}/provider` }),
    providerClear: (id) => ({ method: "DELETE", path: `/api/v1/agents/${id}/provider` }),
    agentModels: (id) => ({ method: "GET", path: `/api/v1/agents/${id}/models` }),
    tasksCreate: { method: "POST", path: "/api/v1/tasks" },
    tasksBatch: { method: "POST", path: "/api/v1/tasks/batch" },
    tasksList: { method: "GET", path: "/api/v1/tasks" },
    tasksGet: (id) => ({ method: "GET", path: `/api/v1/tasks/${id}` }),
    tasksEvents: (id) => ({ method: "GET", path: `/api/v1/tasks/${id}/events` }),
    tasksAction: (id, action) => ({ method: "POST", path: `/api/v1/tasks/${id}/${action}` }),
    metricsOverview: { method: "GET", path: "/api/v1/metrics/overview" },
    metricsRanking: { method: "GET", path: "/api/v1/metrics/agents/ranking" },
    settingsGet: { method: "GET", path: "/api/v1/settings" },
    settingsPatch: { method: "PATCH", path: "/api/v1/settings" },
  };

  /* ---------- 统一返回结构（PRD §9.1） ---------- */
  function ok(data) { return { success: true, data, request_id: U.rid("sim") }; }
  function fail(code, message) { return { success: false, error: { code, message }, request_id: U.rid("sim") }; }

  function isLive() { return S.get().backend.mode === "live"; }

  /* ============================================================
   * live 适配器：请求 Muse 后端 + 字段规范化
   * ============================================================ */
  function liveRequest(method, path, body) {
    const st = S.get();
    const headers = { "Content-Type": "application/json" };
    if (st.backend.token) headers.Authorization = "Bearer " + st.backend.token;
    return fetch(st.backend.baseUrl.replace(/\/$/, "") + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(async (res) => {
      let json = null;
      try { json = await res.json(); } catch (e) { /* 非 JSON */ }
      if (!json) throw { code: "HTTP_" + res.status, message: "后端响应异常（HTTP " + res.status + "）" };
      if (!json.success) throw { code: (json.error && json.error.code) || "UNKNOWN", message: (json.error && json.error.message) || "请求失败", request_id: json.request_id };
      return { success: true, data: json.data, request_id: json.request_id };
    }).catch((e) => {
      if (e && e.success === true) return e;
      if (e && e.code) return { success: false, error: { code: e.code, message: e.message }, request_id: e.request_id };
      return { success: false, error: { code: "NETWORK", message: "无法连接 Muse 后端（" + st.backend.baseUrl + "），请确认服务已启动" } };
    });
  }

  const AVATAR_FALLBACK = {
    muse: "🦉", codex: "⚙️", gemini: "✨", deepseek: "🐋", claude: "🎨",
    doubao: "🫘", qwen: "🀄", antigravity: "🌐", grok: "⚡", workbuddy: "📎",
  };
  const ROLE_TITLE = { manager: "总经理", director: "总监", employee: "员工" };

  function fmtIso(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : U.fmtTime(d);
  }

  function normAgent(a) {
    const mock = S.agentById(a.id);
    const model = a.model || {};
    return {
      id: a.id,
      displayName: a.display_name || a.displayName,
      roleTitle: a.role_title || (mock && mock.roleTitle) || ROLE_TITLE[a.agent_type] || "",
      agentType: a.agent_type || a.agentType,
      departmentId: a.department_id != null ? a.department_id : a.departmentId,
      parentAgentId: a.parent_agent_id != null ? a.parent_agent_id : a.parentAgentId,
      status: a.status,
      skillTags: a.skill_tags || a.skillTags || [],
      maxActiveTasks: a.max_active_tasks || a.maxActiveTasks || 5,
      active_count: a.active_count != null ? a.active_count : null,
      queued_count: a.queued_count != null ? a.queued_count : null,
      modelId: model.model_id || (mock && mock.modelId) || "未配置模型",
      providerName: model.provider_name || (mock && mock.providerName) || "",
      keyTail: model.key_tail || "",
      avatar: (mock && mock.avatar) || AVATAR_FALLBACK[a.id] || "🤖",
      systemPrompt: (mock && mock.systemPrompt) || "",
      stats: { completed: null, successRate: null, avgMinutes: null }, // 后端暂无成员绩效字段
      _fromLive: true,
    };
  }

  function normTask(t) {
    return {
      id: t.id,
      batchId: t.batch_id != null ? t.batch_id : t.batchId,
      parentTaskId: t.parent_task_id != null ? t.parent_task_id : t.parentTaskId,
      title: t.title, description: t.description,
      acceptanceCriteria: t.acceptance_criteria || t.acceptanceCriteria || [],
      priority: t.priority, executionMode: t.execution_mode || t.executionMode,
      dispatchMode: t.dispatch_mode || t.dispatchMode,
      dispatchReason: t.dispatch_reason || "",
      createdBy: t.created_by || "user",
      assignedAgentId: t.assigned_agent_id != null ? t.assigned_agent_id : t.assignedAgentId,
      submittedToAgentId: t.submitted_to_agent_id != null ? t.submitted_to_agent_id : t.submittedToAgentId,
      status: t.status,
      createdAt: fmtIso(t.created_at) || (t.createdAt || ""),
      startedAt: t.started_at ? fmtIso(t.started_at) : (t.startedAt || null),
      completedAt: t.completed_at ? fmtIso(t.completed_at) : (t.completedAt || null),
      events: [], submissions: [], reviews: [], invocations: [],
      _fromLive: true,
    };
  }

  function normEvent(e) {
    const p = e.payload || {};
    const from = e.from_status, to = e.to_status;
    const agentName = (id) => { const a = S.agentById(id); return a ? a.displayName : id; };
    let text = "";
    switch (e.event_type) {
      case "created":
        text = "任务创建（" + (p.dispatch_mode === "director" ? "总经理指派总监" : "总经理直派") + (p.reason ? " · " + p.reason : "") + "）";
        break;
      case "director_dispatched":
        text = "总监分派下属 " + agentName(p.assignee) + "（子任务 " + (p.child_task_id || "") + "）";
        break;
      case "director_self_execute":
        text = "下属全部满载，总监亲自执行";
        break;
      case "queued_all_full":
        text = "下属与总监均满载，排队等待";
        break;
      default:
        if (e.event_type && e.event_type.startsWith("status_")) {
          text = "状态流转：" + (from || "—") + " → " + (to || e.event_type.replace("status_", ""));
        } else {
          text = e.event_type || "事件";
        }
    }
    if (e.actor_id && !["system", "user"].includes(e.actor_id)) text += "（" + agentName(e.actor_id) + "）";
    return { type: e.event_type, text, at: fmtIso(e.created_at) || "", _fromLive: true };
  }

  function normSubmission(sb) {
    const selfCheck = sb.self_check || sb.self_check_json;
    return {
      version: sb.submission_version != null ? sb.submission_version : sb.version,
      agentId: sb.agent_id || sb.agentId,
      createdAt: fmtIso(sb.created_at) || sb.createdAt,
      summary: sb.summary || "",
      content: sb.content || "",
      selfCheck: typeof selfCheck === "string" ? (safeParse(selfCheck) || {}) : (selfCheck || sb.selfCheck || {}),
    };
  }
  function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  function normReview(rv) {
    return {
      submissionId: rv.submission_id != null ? rv.submission_id : rv.submissionId,
      decision: rv.decision === "approved" ? "approve" : rv.decision === "revision_requested" ? "revision" : rv.decision,
      reviewerAgentId: rv.reviewer_agent_id || rv.reviewerAgentId,
      comment: rv.comment || "",
      createdAt: fmtIso(rv.created_at) || rv.createdAt,
    };
  }

  function normInvocation(iv) {
    const tokens = (iv.input_tokens || 0) + (iv.output_tokens || 0);
    return {
      attempt: iv.attempt != null ? iv.attempt : 1,
      provider: iv.provider_name || "—", model: iv.model_id || "—",
      status: iv.status || "—",
      tokens: iv.total_tokens != null ? iv.total_tokens : tokens,
      cost: iv.estimated_cost != null ? `${iv.estimated_cost} ${iv.currency || "CNY"}` : "¥0.00",
      latencyMs: iv.latency_ms, errorCode: iv.error_code,
      note: iv.execution_mode === "simulation" ? "演习模式：未调用接口、未消耗 Token" : (iv.error_message_redacted || ""),
    };
  }

  function normDetail(d) {
    const t = normTask(d);
    t.children = (d.children || []).map(normTask);
    t.events = (d.events || []).map(normEvent);
    t.submissions = (d.submissions || []).map(normSubmission);
    t.reviews = (d.reviews || []).map(normReview);
    t.invocations = (d.invocations || []).map(normInvocation);
    return t;
  }

  /* 拉取组织与成员（live），替换本地演示数据 */
  function refreshOrg() {
    return liveRequest("GET", ENDPOINTS.organizationGet.path).then((r) => {
      if (!r.success) return r;
      const st = S.get();
      const agents = r.data.agents.map(normAgent);
      const departments = (r.data.departments || []).map((d) => {
        const director = agents.find((a) => a.agentType === "director" && a.departmentId === d.id);
        return { id: d.id, name: d.name, directorAgentId: director ? director.id : null, description: "" };
      });
      S.set(Object.assign(st, { agents, departments }));
      return r;
    });
  }

  /* ============================================================
   * 模拟执行器（mock 数据源，演习模式）
   * ============================================================ */
  const timers = {};

  function pushEvent(task, type, text) { task.events.push({ type, text, at: U.nowStr() }); }

  function transition(id, from, to, eventText) {
    const st = S.get();
    const task = st.tasks.find((t) => t.id === id);
    if (!task || task.status !== from) return false;
    task.status = to;
    if (eventText) pushEvent(task, to === "submitted" ? "submitted" : to === "accepted" ? "accepted" : to === "running" ? "running" : to === "failed" ? "failed" : to === "cancelled" ? "cancelled" : to === "blocked" ? "blocked" : "queued", eventText);
    if (to === "running") task.startedAt = task.startedAt || U.nowStr();
    S.set({ tasks: st.tasks.slice() });
    notify(eventText);
    return true;
  }
  function notify(text) {
    const st = S.get();
    if (text) Toast.show("🔔 " + text, "info", 1600);
    if (st.sound) Shell.beep();
  }
  function delay(fn, baseMs) {
    const st = S.get();
    return setTimeout(fn, baseMs * (st.turbo ? 0.15 : 1));
  }

  function submitVersion(task, agent) {
    const v = task.submissions.length + 1;
    task.submissions.push({
      version: v, agentId: agent.id, createdAt: U.nowStr(),
      summary: `【演习模式演示】${agent.displayName} 完成“${task.title}”的模拟执行。`,
      content: `【模拟交付 v${v}】\n任务：${task.title}\n执行人：${agent.displayName}（演习模式，未调用接口、未消耗 Token）\n本交付为演示数据，用于验证提交与审核链路。`,
      selfCheck: { acceptanceCriteriaPassed: (task.acceptanceCriteria || []).length, acceptanceCriteriaTotal: (task.acceptanceCriteria || []).length, knownLimitations: ["演习模式演示数据"] },
    });
  }

  function runDirectFlow(task, toAgent) {
    delay(() => transition(task.id, "queued", "accepted", `${toAgent.displayName} 已接单`), 1500);
    delay(() => transition(task.id, "accepted", "running", `${toAgent.displayName} 开始执行（演习模式，未调用接口）`), 2800);
    delay(() => {
      const st = S.get();
      const t = st.tasks.find((x) => x.id === task.id);
      if (!t || t.status !== "running") return;
      submitVersion(t, toAgent);
      t.status = "submitted";
      pushEvent(t, "submitted", `${toAgent.displayName} 提交结果 v${t.submissions.length}，提交对象：${S.agentById(t.submittedToAgentId).displayName}`);
      S.set({ tasks: st.tasks.slice() });
      notify(`${toAgent.displayName} 已提交“${t.title}”`);
    }, 4800);
  }

  function runDirectorFlow(parent) {
    delay(() => transition(parent.id, "queued", "accepted", `${S.agentById(parent.assignedAgentId).displayName} 接收任务`), 1500);
    delay(() => {
      const st = S.get();
      const p = st.tasks.find((t) => t.id === parent.id);
      if (!p || p.status !== "accepted") return;
      p.status = "running";
      pushEvent(p, "running", `${S.agentById(p.assignedAgentId).displayName} 拆解任务并选择下属分派`);
      const director = S.agentById(p.assignedAgentId);
      const dept = S.deptById(director.departmentId);
      const subs = S.agentsOfDept(dept.id).filter((a) => a.agentType === "employee" && a.status === "active" && S.activeLoad(a.id) < a.maxActiveTasks);
      const workers = subs.length ? subs.slice(0, 2) : [director];
      const note = subs.length ? "" : "（下属均已满载，总监亲自执行）";
      const children = workers.map((w, i) => {
        const child = {
          id: `${parent.id}-${i + 1}-${Date.now().toString(36)}`,
          batchId: null, parentTaskId: parent.id,
          title: `${parent.title} · 子任务${i + 1}`, description: parent.description,
          acceptanceCriteria: (parent.acceptanceCriteria || []).slice(),
          priority: parent.priority, executionMode: "simulation", dispatchMode: "director",
          createdBy: director.id, assignedAgentId: w.id, submittedToAgentId: director.id,
          status: "queued", dueAt: null, createdAt: U.nowStr(), startedAt: null, completedAt: null,
          events: [{ type: "created", text: `${director.displayName} 创建子任务，派发至 ${w.displayName}${note}`, at: U.nowStr() }],
          submissions: [], reviews: [], invocations: [],
        };
        st.tasks.push(child);
        return child;
      });
      S.set({ tasks: st.tasks.slice() });
      notify(`${director.displayName} 已将任务拆分为 ${children.length} 个子任务`);
      children.forEach((c) => runDirectFlow(c, S.agentById(c.assignedAgentId)));
      const watch = setInterval(() => {
        const cur = S.get();
        const kids = S.childrenOf(parent.id);
        if (!kids.length) { clearInterval(watch); return; }
        if (kids.every((k) => k.status === "completed" || k.status === "approved")) {
          clearInterval(watch);
          const parentNow = cur.tasks.find((t) => t.id === parent.id);
          if (!parentNow || parentNow.status !== "running") return;
          submitVersion(parentNow, director);
          parentNow.status = "submitted";
          pushEvent(parentNow, "submitted", `${director.displayName} 汇总子任务交付，提交总经理 Muse`);
          S.set({ tasks: cur.tasks.slice() });
          notify(`任务“${parent.title}”已汇总提交，等待总经理审核`);
        }
      }, 800);
    }, 3000);
  }

  function schedule(task) {
    if (task.dispatchMode === "director" && !task.parentTaskId) runDirectorFlow(task);
    else runDirectFlow(task, S.agentById(task.assignedAgentId));
  }

  /* ============================================================
   * 对外方法（按数据源分流）
   * ============================================================ */
  const organization = {
    get() {
      if (isLive()) return refreshOrg();
      const st = S.get();
      return Promise.resolve(ok({ name: "Muse Agent 总部", timezone: "Asia/Shanghai", departments: st.departments, agents: st.agents }));
    },
  };

  const agents = {
    list() {
      if (isLive()) return liveRequest("GET", ENDPOINTS.agentsList.path).then((r) => r.success ? ok(r.data.map(normAgent)) : r);
      const st = S.get();
      return Promise.resolve(ok(st.agents.map((a) => ({ ...a, active_count: S.activeLoad(a.id) }))));
    },
    get(id) {
      if (isLive()) return liveRequest("GET", ENDPOINTS.agentsGet(id).path).then((r) => r.success ? ok(normAgent(r.data)) : r);
      const a = S.agentById(id);
      return a ? Promise.resolve(ok(a)) : Promise.resolve(fail("AGENT_NOT_FOUND", "成员不存在"));
    },
    models(id) {
      /* live：后端 GET /agents/{id}/models → {configured, base_url, key_tail, models[], model_id} */
      if (isLive()) return liveRequest("GET", ENDPOINTS.agentModels(id).path).then((r) => {
        if (!r.success) return r;
        return ok({
          models: r.data.models || [],
          defaultModel: r.data.model_id || null,
          configured: !!r.data.configured,
          baseUrl: r.data.base_url || "",
          keyTail: r.data.key_tail || "",
        });
      });
      const a = S.agentById(id);
      if (!a) return Promise.resolve(fail("AGENT_NOT_FOUND", "成员不存在"));
      const cfg = S.get().providerConfigs[id] || {};
      const list = cfg.models || ["gpt-4o", "gpt-4o-mini", "doubao-pro-256k", "qwen-max", "claude-sonnet-4"];
      return Promise.resolve(ok({ providerName: a.providerName, models: list, defaultModel: cfg.modelId || a.modelId, configured: !!cfg.configured }));
    },
    providerTest(id, payload) {
      /* live：POST /agents/{id}/provider/test → {base_url, models}（后端不返回延迟，仅临时校验不保存） */
      if (isLive()) return liveRequest("POST", ENDPOINTS.providerTest(id).path, { base_url: payload.baseUrl, api_key: payload.apiKey }).then((r) => {
        if (!r.success) return r;
        return ok({
          ok: true, latencyMs: null,
          models: r.data.models || [],
          note: "来自 Muse 后端：测试连接仅临时校验并拉取模型列表，不保存配置（PRD §5.2）。",
        });
      });
      const a = S.agentById(id);
      if (!a) return Promise.resolve(fail("AGENT_NOT_FOUND", "成员不存在"));
      const url = (payload.baseUrl || "").trim();
      const key = (payload.apiKey || "").trim();
      if (!/^https?:\/\//i.test(url)) return Promise.resolve(fail("INVALID_BASE_URL", "API 地址需以 http(s):// 开头"));
      if (!key) return Promise.resolve(fail("KEY_REQUIRED", "请输入 API Key"));
      return new Promise((resolve) => {
        setTimeout(() => resolve(ok({
          ok: true, latencyMs: 186, models: ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini", "o3-mini"],
          note: "演习模式：测试结果为演示数据，未真实请求供应商，且不保存 Key。",
        })), 1200);
      });
    },
    providerSave(id, payload) {
      /* live：PUT /agents/{id}/provider → {agent_id, base_url, model_id, key_tail, models} */
      if (isLive()) return liveRequest("PUT", ENDPOINTS.providerSave(id).path, {
        base_url: payload.baseUrl, api_key: payload.apiKey, model_id: payload.modelId,
        provider_name: payload.providerName || "", models: payload.models || [],
      }).then((r) => {
        if (!r.success) return r;
        const out = { configured: true, keyMasked: r.data.key_tail || "****", modelId: r.data.model_id, baseUrl: r.data.base_url, models: r.data.models || [] };
        return refreshOrg().then(() => ok(out));
      });
      const a = S.agentById(id);
      if (!a) return Promise.resolve(fail("AGENT_NOT_FOUND", "成员不存在"));
      const st = S.get();
      const cfg = {
        baseUrl: payload.baseUrl, protocol: payload.protocol || "openai-compatible",
        keyMasked: maskKey(payload.apiKey), modelId: payload.modelId, models: payload.models || [],
        configured: true, lastTestAt: U.nowStr(), version: ((st.providerConfigs[id] || {}).version || 0) + 1,
      };
      st.providerConfigs[id] = cfg;
      S.set({ providerConfigs: st.providerConfigs });
      return Promise.resolve(ok({ configured: true, keyMasked: cfg.keyMasked, version: cfg.version }));
    },
    providerClear(id) {
      if (isLive()) return liveRequest("DELETE", ENDPOINTS.providerClear(id).path).then((r) => { if (r.success) refreshOrg(); return r; });
      const st = S.get();
      delete st.providerConfigs[id];
      S.set({ providerConfigs: st.providerConfigs });
      return Promise.resolve(ok({ configured: false }));
    },
    switchModel(id, modelId) {
      if (isLive()) {
        /* 后端契约 v0.1 无独立“换默认模型”接口；换模型 = 重新保存 Provider */
        return Promise.resolve(fail("NOT_SUPPORTED_LIVE", "联调版本：请到「模型配置」页重新保存配置以更换默认模型（后端契约 v0.1 无独立换模型接口）。"));
      }
      const a = S.agentById(id);
      if (!a) return Promise.resolve(fail("AGENT_NOT_FOUND", "成员不存在"));
      const st = S.get();
      const cfg = st.providerConfigs[id] || {};
      cfg.modelId = modelId;
      st.providerConfigs[id] = cfg;
      S.set({ providerConfigs: st.providerConfigs });
      return Promise.resolve(ok({ modelId, note: "换模型仅影响新任务；执行中的任务沿用启动时模型快照（PRD §6.2）" }));
    },
    setStatus(id, status) {
      if (isLive()) return liveRequest("PATCH", ENDPOINTS.agentsPatch(id).path, { status }).then((r) => { if (r.success) refreshOrg(); return r; });
      const st = S.get();
      const a = st.agents.find((x) => x.id === id);
      if (!a) return Promise.resolve(fail("AGENT_NOT_FOUND", "成员不存在"));
      a.status = status;
      S.set({ agents: st.agents.slice() });
      return Promise.resolve(ok({ id, status }));
    },
  };

  function maskKey(key) {
    const k = String(key || "");
    if (k.length <= 8) return "****";
    return k.slice(0, 3) + "****" + k.slice(-4);
  }

  const tasks = {
    list(filter) {
      if (isLive()) {
        const q = [];
        if (filter) {
          if (filter.mode && filter.mode !== "all") q.push("mode=" + filter.mode);
          if (filter.status && filter.status !== "all") q.push("status=" + filter.status);
          if (filter.agent) q.push("agent_id=" + filter.agent);
          if (filter.dept && filter.dept !== "all") {
            const dir = S.get().agents.find((a) => a.agentType === "director" && a.departmentId === filter.dept);
            if (dir) q.push("agent_id=" + dir.id);
          }
        }
        const path = ENDPOINTS.tasksList.path + (q.length ? "?" + q.join("&") : "");
        return liveRequest("GET", path).then((r) => {
          if (!r.success) return r;
          let arr = r.data.map(normTask);
          if (filter && filter.keyword) {
            const kw = filter.keyword.toLowerCase();
            arr = arr.filter((t) => t.title.toLowerCase().includes(kw) || t.id.toLowerCase().includes(kw));
          }
          if (filter && filter.priority && filter.priority !== "all") arr = arr.filter((t) => t.priority === filter.priority);
          return ok(arr);
        });
      }
      const st = S.get();
      let arr = st.tasks.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      if (filter) {
        if (filter.status && filter.status !== "all") arr = arr.filter((t) => t.status === filter.status);
        if (filter.mode && filter.mode !== "all") arr = arr.filter((t) => t.executionMode === filter.mode);
        if (filter.agent) arr = arr.filter((t) => t.assignedAgentId === filter.agent);
        if (filter.dept && filter.dept !== "all") {
          const ids = new Set([filter.dept, ...S.agentsOfDept(filter.dept).map((a) => a.id)]);
          arr = arr.filter((t) => ids.has(t.assignedAgentId));
        }
        if (filter.keyword) {
          const kw = filter.keyword.toLowerCase();
          arr = arr.filter((t) => t.title.toLowerCase().includes(kw) || t.id.toLowerCase().includes(kw));
        }
        if (filter.priority && filter.priority !== "all") arr = arr.filter((t) => t.priority === filter.priority);
      }
      return Promise.resolve(ok(arr));
    },
    get(id) {
      if (isLive()) return liveRequest("GET", ENDPOINTS.tasksGet(id).path).then((r) => r.success ? ok(normDetail(r.data)) : r);
      const t = S.taskById(id);
      if (!t) return Promise.resolve(fail("TASK_NOT_FOUND", "任务不存在"));
      return Promise.resolve(ok(t));
    },
    create(payload) {
      if (isLive()) {
        const st = S.get();
        const body = {
          title: payload.title, description: payload.description,
          acceptance_criteria: payload.acceptanceCriteria || [],
          priority: payload.priority || "normal",
          execution_mode: st.backend.backendMode || "simulation",
          dispatch_mode: payload.dispatchMode,
          target_agent_id: payload.assignedAgentId,
          idempotency_key: U.rid("dkey"),
        };
        return liveRequest("POST", ENDPOINTS.tasksCreate.path, body).then((r) => {
          if (!r.success) return r;
          return ok({ task: normTask(r.data.task), child: r.data.child ? normTask(r.data.child) : null, deduplicated: r.data.deduplicated });
        });
      }
      const st = S.get();
      if (!payload.title || !payload.description) return Promise.resolve(fail("TASK_FIELDS_REQUIRED", "任务标题与说明为必填"));
      st.seedCount += 1;
      const task = {
        id: `T-3${String(st.seedCount).padStart(3, "0")}`,
        batchId: payload.batchId || null, parentTaskId: null,
        title: payload.title, description: payload.description,
        acceptanceCriteria: payload.acceptanceCriteria || [],
        priority: payload.priority || "normal",
        executionMode: st.mode, dispatchMode: payload.dispatchMode,
        createdBy: "muse", assignedAgentId: payload.assignedAgentId,
        submittedToAgentId: "muse",
        status: "queued", dueAt: null,
        createdAt: U.nowStr(), startedAt: null, completedAt: null,
        events: [{ type: "created", text: `Muse 创建任务（${payload.dispatchMode === "director" ? "总经理指派总监" : "总经理直派"} → ${S.agentById(payload.assignedAgentId).displayName}）`, at: U.nowStr() }],
        submissions: [], reviews: [],
        invocations: [{ attempt: 1, provider: "—", model: "—", status: "queued", tokens: 0, cost: "¥0.00", latencyMs: null, note: "演习模式" }],
      };
      st.tasks.unshift(task);
      S.set({ tasks: st.tasks.slice() });
      schedule(task);
      return Promise.resolve(ok({ task, note: "演习模式：任务将由模拟执行器流转，不调用接口、不消耗 Token" }));
    },
    batchCreate(payload) {
      if (isLive()) {
        const st = S.get();
        const items = payload.items.map((it) => ({
          title: it.title, description: it.description,
          acceptance_criteria: it.acceptanceCriteria || [],
          priority: it.priority || "normal",
          execution_mode: st.backend.backendMode || "simulation",
          dispatch_mode: it.dispatchMode,
          target_agent_id: it.assignedAgentId,
        }));
        return liveRequest("POST", ENDPOINTS.tasksBatch.path, { items }).then((r) => {
          if (!r.success) return r;
          return ok({ batchId: r.data.batch_id, results: r.data.tasks.map((t) => ({ success: true, task: normTask(t) })) });
        });
      }
      const st = S.get();
      const batchId = "B-" + new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const results = [];
      payload.items.forEach((it) => { results.push(runSyncCreate(Object.assign({}, it, { batchId }))); });
      return Promise.resolve(ok({ batchId, results, note: "演习模式：批量创建的每个任务均独立生成 task_id、独立追踪（PRD §3.3-C）" }));
    },
    execute(id) {
      /* live：触发后端执行（演习=后端本地模拟；实战=受后端守卫控制） */
      if (isLive()) return liveRequest("POST", ENDPOINTS.tasksAction(id, "execute").path, {});
      const t = S.taskById(id);
      if (!t) return Promise.resolve(fail("TASK_NOT_FOUND", "任务不存在"));
      return Promise.resolve(ok({ task: t, note: "mock 数据源由前端模拟器自动流转，无需手动执行" }));
    },
    events(id) {
      if (isLive()) return liveRequest("GET", ENDPOINTS.tasksEvents(id).path).then((r) => r.success ? ok(r.data.map(normEvent)) : r);
      const t = S.taskById(id);
      return t ? Promise.resolve(ok(t.events)) : Promise.resolve(fail("TASK_NOT_FOUND", "任务不存在"));
    },
    review(id, payload) {
      if (isLive()) return liveRequest("POST", ENDPOINTS.tasksAction(id, "review").path, {
        reviewer_agent_id: payload.reviewer || "muse",
        decision: payload.decision === "approve" ? "approved" : "revision_requested",
        comment: payload.comment || "",
      });
      const st = S.get();
      const t = st.tasks.find((x) => x.id === id);
      if (!t) return Promise.resolve(fail("TASK_NOT_FOUND", "任务不存在"));
      if (t.status !== "submitted") return Promise.resolve(fail("ILLEGAL_TRANSITION", "仅已提交状态的任务可以审核"));
      if (payload.decision === "revision" && !(payload.comment || "").trim()) {
        return Promise.resolve(fail("REVIEW_COMMENT_REQUIRED", "退回修改必须填写修改意见"));
      }
      const latest = t.submissions[t.submissions.length - 1];
      t.reviews.push({ submissionId: latest ? latest.version : 1, decision: payload.decision, reviewerAgentId: "muse", comment: payload.comment || "", createdAt: U.nowStr() });
      if (payload.decision === "approve") {
        t.status = t.parentTaskId ? "completed" : "approved";
        pushEvent(t, "reviewed", `Muse 审核通过：${payload.comment || "无需修改"}`);
        if (!t.parentTaskId) t.completedAt = U.nowStr();
      } else {
        t.status = "revision_requested";
        pushEvent(t, "reviewed", `Muse 退回修改：${payload.comment}`);
        delay(() => {
          const cur = S.get();
          const curT = cur.tasks.find((x) => x.id === id);
          if (!curT || curT.status !== "revision_requested") return;
          curT.status = "running";
          pushEvent(curT, "running", `${S.agentById(curT.assignedAgentId).displayName} 按修改意见重新执行`);
          S.set({ tasks: cur.tasks.slice() });
          delay(() => {
            const cur2 = S.get();
            const curT2 = cur2.tasks.find((x) => x.id === id);
            if (!curT2 || curT2.status !== "running") return;
            submitVersion(curT2, S.agentById(curT2.assignedAgentId));
            curT2.status = "submitted";
            pushEvent(curT2, "submitted", `${S.agentById(curT2.assignedAgentId).displayName} 重新提交 v${curT2.submissions.length}`);
            S.set({ tasks: cur2.tasks.slice() });
            notify(`任务“${curT2.title}”已重新提交，等待审核`);
          }, 4000);
        }, 3000);
      }
      S.set({ tasks: st.tasks.slice() });
      return Promise.resolve(ok({ status: t.status }));
    },
    cancel(id, payload) {
      if (isLive()) return liveRequest("POST", ENDPOINTS.tasksAction(id, "cancel").path, {});
      const st = S.get();
      const t = st.tasks.find((x) => x.id === id);
      if (!t) return Promise.resolve(fail("TASK_NOT_FOUND", "任务不存在"));
      const cancellable = ["queued", "accepted", "running", "blocked", "submitted", "draft", "revision_requested"];
      if (!cancellable.includes(t.status)) return Promise.resolve(fail("ILLEGAL_TRANSITION", "当前状态不可取消"));
      clearTimeout(timers[id]);
      t.status = "cancelled";
      pushEvent(t, "cancelled", `Muse 取消任务${payload && payload.reason ? `（原因：${payload.reason}）` : ""}`);
      S.set({ tasks: st.tasks.slice() });
      return Promise.resolve(ok({ status: "cancelled" }));
    },
    retry(id) {
      if (isLive()) return liveRequest("POST", ENDPOINTS.tasksAction(id, "retry").path, {});
      const st = S.get();
      const t = st.tasks.find((x) => x.id === id);
      if (!t) return Promise.resolve(fail("TASK_NOT_FOUND", "任务不存在"));
      if (t.status !== "failed") return Promise.resolve(fail("ILLEGAL_TRANSITION", "仅失败任务可重试"));
      t.status = "queued";
      t.invocations.push({ attempt: t.invocations.length + 1, provider: "—", model: "—", status: "queued", tokens: 0, cost: "¥0.00", latencyMs: null, note: "演习模式：重试" });
      pushEvent(t, "queued", `Muse 发起重试（第 ${t.invocations.length} 次尝试）`);
      S.set({ tasks: st.tasks.slice() });
      schedule(t);
      return Promise.resolve(ok({ status: "queued", attempt: t.invocations.length }));
    },
  };

  function runSyncCreate(payload) {
    const st = S.get();
    if (!payload.title || !payload.description) return { success: false, error: { code: "TASK_FIELDS_REQUIRED", message: "标题与说明为必填" } };
    const target = S.agentById(payload.assignedAgentId);
    if (!target || target.status !== "active") return { success: false, error: { code: "TARGET_INVALID", message: "派发对象不存在或已停用" } };
    st.seedCount += 1;
    const task = {
      id: `T-3${String(st.seedCount).padStart(3, "0")}`,
      batchId: payload.batchId, parentTaskId: null,
      title: payload.title, description: payload.description,
      acceptanceCriteria: payload.acceptanceCriteria || [],
      priority: payload.priority || "normal", executionMode: "simulation",
      dispatchMode: payload.dispatchMode,
      createdBy: "muse", assignedAgentId: payload.assignedAgentId, submittedToAgentId: "muse",
      status: "queued", dueAt: null, createdAt: U.nowStr(), startedAt: null, completedAt: null,
      events: [{ type: "created", text: `Muse 批量派发（批次 ${payload.batchId}）→ ${target.displayName}`, at: U.nowStr() }],
      submissions: [], reviews: [],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "queued", tokens: 0, cost: "¥0.00", latencyMs: null, note: "演习模式" }],
    };
    st.tasks.unshift(task);
    schedule(task);
    return { success: true, task };
  }

  const metrics = {
    overview() {
      if (isLive()) {
        const m = S.get().backend.backendMode || "simulation";
        return liveRequest("GET", ENDPOINTS.metricsOverview.path + "?mode=" + m).then((r) => {
          if (!r.success) return r;
          return ok({
            todayDispatched: r.data.today_dispatched, totalCompleted: r.data.total_completed,
            pendingReview: r.data.pending_review,
            onlineAgents: S.get().agents.filter((a) => a.status === "active").length,
            totalAgents: S.get().agents.length,
            _backend: true, mode: m,
          });
        });
      }
      const st = S.get();
      const base = st.metrics;
      const finished = st.tasks.filter((t) => t.status === "completed" || t.status === "approved").length;
      return Promise.resolve(ok({
        todayDispatched: base.todayDispatched + st.seedCount,
        totalCompleted: base.totalCompleted + finished,
        pendingReview: S.pendingReviewCount(),
        onlineAgents: st.agents.filter((a) => a.status === "active").length,
        totalAgents: st.agents.length,
        sim: base.sim, prod: base.prod,
      }));
    },
    ranking(sortBy) {
      if (isLive()) {
        const m = S.get().backend.backendMode || "simulation";
        return liveRequest("GET", ENDPOINTS.metricsRanking.path + "?mode=" + m).then((r) => {
          if (!r.success) return r;
          const rows = r.data.map((x) => {
            const a = S.get().agents.find((ag) => ag.id === x.agent_id);
            return {
              agent: a || { id: x.agent_id, displayName: x.agent_id, avatar: "🤖", roleTitle: "", stats: {} },
              completed: x.completed, successRate: null, avgMinutes: null,
              load: a ? S.activeLoad(a.id) : 0, max: a ? a.maxActiveTasks : 5,
            };
          }).sort((x, y) => y.completed - x.completed);
          return ok({ sortBy: "completed", rows, _backend: true });
        });
      }
      const st = S.get();
      const by = sortBy || "completed";
      const rows = st.agents
        .filter((a) => a.agentType !== "manager")
        .map((a) => ({ agent: a, completed: a.stats.completed, successRate: a.stats.successRate, avgMinutes: a.stats.avgMinutes, load: S.activeLoad(a.id), max: a.maxActiveTasks }))
        .sort((x, y) => (by === "successRate" ? y.successRate - x.successRate : by === "avgMinutes" ? x.avgMinutes - y.avgMinutes : y.completed - x.completed));
      return Promise.resolve(ok({ sortBy: by, rows }));
    },
  };

  const settings = {
    get() {
      if (isLive()) return liveRequest("GET", ENDPOINTS.settingsGet.path);
      return Promise.resolve(ok({ global_mode: S.get().mode, theme: S.get().theme, sound: S.get().sound }));
    },
    patch(p) {
      if (isLive()) return liveRequest("PATCH", ENDPOINTS.settingsPatch.path, { global_mode: p.global_mode || S.get().backend.backendMode });
      const st = S.get();
      if (p.theme) st.theme = p.theme;
      if (typeof p.sound === "boolean") st.sound = p.sound;
      S.set(st);
      return Promise.resolve(ok({ theme: st.theme, sound: st.sound }));
    },
  };

  const mode = {
    get() { return S.get().mode; },
    switchTo(m) {
      const st = S.get();
      if (isLive()) {
        /* live：全局模式由后端 settings 维护，只影响新建任务（PRD §4.2） */
        return liveRequest("PATCH", ENDPOINTS.settingsPatch.path, { global_mode: m }).then((r) => {
          if (!r.success) return { ok: false, warning: "切换失败：" + r.error.message };
          st.backend.backendMode = r.data.global_mode;
          S.set(st);
          return { ok: true, warning: m === "production"
            ? "已切换实战模式（后端）：实战执行默认关闭，未配置模型的 Agent 无法执行；派发可能被后端拒绝。"
            : "已切换演习模式（后端）：新建任务使用模拟执行，不调用真实接口。" };
        });
      }
      st.mode = m;
      S.set(st);
      return m === "production"
        ? { ok: true, warning: "已切换实战模式：派发将要求真实后端与已配置模型；当前后端未接入，实战派发会被拒绝（PRD §4.2）。已创建任务仍按创建时固化的模式执行。" }
        : { ok: true, warning: "已切换演习模式：新建任务使用模拟执行器，不调用真实接口（PRD §4.2）。" };
    },
  };

  /* ---------- 联调控制 ---------- */
  const backend = {
    config() { return S.get().backend; },
    test(cfg) {
      const st = S.get();
      const base = ((cfg && cfg.baseUrl) || st.backend.baseUrl).replace(/\/$/, "");
      return fetch(base + "/health")
        .then((res) => res.json())
        .then((json) => {
          if (!json || !json.success) return { success: false, error: { code: "HEALTH_FAIL", message: "健康检查未通过" } };
          st.backend.health = json.data;
          st.backend.backendMode = json.data.global_mode || "simulation";
          S.set(st);
          return { success: true, data: json.data };
        })
        .catch(() => ({ success: false, error: { code: "NETWORK", message: "无法连接后端，请确认 Muse 服务已启动（默认 http://localhost:8787）" } }));
    },
    switchTo(modeName, cfg) {
      const st = S.get();
      if (cfg && cfg.baseUrl !== undefined) st.backend.baseUrl = cfg.baseUrl;
      if (cfg && cfg.token !== undefined) st.backend.token = cfg.token;
      st.backend.mode = modeName;
      S.set(st);
      if (modeName === "live") return refreshOrg().then(() => backend.test({}));
      return Promise.resolve({ success: true, data: null });
    },
  };

  return {
    ENDPOINTS,
    organization, agents, tasks, metrics, settings, mode, backend,
    isLive,
  };
})();
