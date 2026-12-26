/* ============================================================
 * components/task-item.js — 任务列表项
 * ============================================================ */
const TaskItem = (function () {
  const U = Store.U;
  function render(task) {
    const assignee = Store.agentById(task.assignedAgentId);
    return `
      <button class="list-item" data-nav="task-detail:${task.id}" style="width:100%">
        <div class="li-row1">
          <div class="li-title">${U.esc(task.title)}</div>
          ${StatusTag.render(task.status)}
        </div>
        <div class="li-row2">
          <span>${task.id}</span>
          <span class="tag-mode ${task.executionMode === "simulation" ? "sim" : "prod"}" style="padding:0 8px">${task.executionMode === "simulation" ? "演习" : "实战"}</span>
          ${task.batchId ? `<span>批次 ${task.batchId}</span>` : ""}
          <span>${assignee ? assignee.avatar + " " + U.esc(assignee.displayName) : "—"}</span>
          <span>${task.dispatchMode === "director" && !task.parentTaskId ? "总监派发" : task.parentTaskId ? "子任务" : "直派"}</span>
        </div>
      </button>`;
  }
  return { render };
})();
