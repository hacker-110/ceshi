/* ============================================================
 * store.js — 客户端状态与通用工具
 * 原型阶段状态保存在内存中；除主题偏好外不写 localStorage，
 * API Key 严禁写入 localStorage / URL / 前端日志（PRD §5.4、§5.3）。
 * ============================================================ */
const Store = (function () {
  const state = {
    mode: "simulation",           // simulation | production（全局模式）
    theme: "auto",                // auto | day | night
    sound: false,                 // 音效开关（默认关，PRD §6.6）
    turbo: false,                 // 全员加速（演示功能，仅加速模拟流转）
    agents: MockData.agents,
    departments: MockData.departments,
    tasks: MockData.tasks,
    templates: MockData.templates,
    metrics: Object.assign({}, MockData.metrics),
    providerConfigs: {},          // agentId -> { baseUrl, keyMasked, protocol, models:[], modelId, configured, lastTestAt }
    route: { name: "workbench", params: {} },
    seedCount: 0,                 // 新任务自增序号
    /* 联调配置：数据源切换（mock=前端模拟执行器 / live=Muse 后端） */
    backend: { mode: "mock", baseUrl: "http://localhost:8787", token: "", health: null, backendMode: "simulation" },
  };

  const listeners = new Set();
  function get() { return state; }
  function set(patch) { Object.assign(state, patch); emit(); }
  function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  function emit() { listeners.forEach((fn) => { try { fn(state); } catch (e) { /* 忽略监听器异常 */ } }); }

  /* ---------- 查询辅助 ---------- */
  function agentById(id) { return state.agents.find((a) => a.id === id) || null; }
  function deptById(id) { return state.departments.find((d) => d.id === id) || null; }
  function taskById(id) { return state.tasks.find((t) => t.id === id) || null; }
  function childrenOf(taskId) { return state.tasks.filter((t) => t.parentTaskId === taskId); }
  function tasksOf(agentId) { return state.tasks.filter((t) => t.assignedAgentId === agentId); }
  function agentsOfDept(deptId) { return state.agents.filter((a) => a.departmentId === deptId); }

  /* 负载口径：已接单 + 执行中 + 需修改（与 Muse 后端一致：accepted/running/revision_requested）。
     live 模式下以后端返回的 active_count 为准 */
  function activeLoad(agentId) {
    const a = agentById(agentId);
    if (a && a.active_count != null) return a.active_count;
    return state.tasks.filter(
      (t) => t.assignedAgentId === agentId && (t.status === "accepted" || t.status === "running" || t.status === "revision_requested")
    ).length;
  }

  /* 提交给总经理的待审核任务数 */
  function pendingReviewCount() {
    return state.tasks.filter((t) => t.status === "submitted" && t.submittedToAgentId === "muse").length;
  }

  /* ---------- 通用工具 ---------- */
  const U = {
    esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    },
    escAttr(s) { return U.esc(s); },
    pad: (n) => String(n).padStart(2, "0"),
    fmtTime(d) {
      if (!d) return "—";
      return `${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())} ${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`;
    },
    nowStr() { return U.fmtTime(new Date()); },
    rid(prefix) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; },
    isNight(h) { return h >= 18 || h < 6; },   // PRD §6.6 演示：18:00 夜班 / 06:00 白天
  };

  /* 页面在 live 模式下会直接赋值 Store.agents / Store.tasks，
     通过访问器把写入落到内部 state 并通知订阅者 */
  return {
    get, set, on, agentById, deptById, taskById, childrenOf, tasksOf, agentsOfDept, activeLoad, pendingReviewCount, U,
    get agents() { return state.agents; },
    set agents(v) { state.agents = v; emit(); },
    get tasks() { return state.tasks; },
    set tasks(v) { state.tasks = v; emit(); },
  };
})();
