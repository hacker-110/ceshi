/* ============================================================
 * components/status-tag.js — 任务状态标签（状态机由后端校验，
 * 前端仅负责展示，不得直接把状态置为 completed）
 * ============================================================ */
const StatusTag = (function () {
  const META = {
    draft: { label: "草稿", cls: "s-draft" },
    queued: { label: "排队中", cls: "s-queued" },
    accepted: { label: "已接单", cls: "s-accepted" },
    running: { label: "执行中", cls: "s-running" },
    blocked: { label: "受阻", cls: "s-blocked" },
    submitted: { label: "待审核", cls: "s-submitted" },
    revision_requested: { label: "需修改", cls: "s-revision_requested" },
    approved: { label: "已通过", cls: "s-approved" },
    completed: { label: "已完成", cls: "s-completed" },
    failed: { label: "失败", cls: "s-failed" },
    cancelled: { label: "已取消", cls: "s-cancelled" },
  };
  function render(status) {
    const m = META[status] || { label: status, cls: "s-draft" };
    return `<span class="tag ${m.cls}">${m.label}</span>`;
  }
  function label(status) {
    return (META[status] || { label: status }).label;
  }
  return { render, label, META };
})();
