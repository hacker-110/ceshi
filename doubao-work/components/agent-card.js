/* ============================================================
 * components/agent-card.js — 成员卡片（列表 / 工位迷你卡）
 * ============================================================ */
const AgentCard = (function () {
  const U = Store.U;

  /* 成员列表项 */
  function listItem(agent) {
    const S = Store;
    const load = S.activeLoad(agent.id);
    const statusLabel = agent.status === "active" ? "在线" : agent.status === "paused" ? "已暂停" : "已停用";
    return `
      <button class="list-item" data-nav="member-detail:${agent.id}" style="width:100%">
        <div class="li-row1">
          <div class="avatar">${agent.avatar}</div>
          <div class="li-title">${U.esc(agent.displayName)}</div>
          <span class="tag ${agent.status === "active" ? "s-completed" : "s-cancelled"}">${statusLabel}</span>
        </div>
        <div class="li-row2">
          <span>${U.esc(agent.roleTitle)}</span>·
          <span>${U.esc(agent.modelId || "未配置模型")}</span>·
          <span>负载 ${load}/${agent.maxActiveTasks}</span>
        </div>
      </button>`;
  }

  /* 工位迷你卡（2D 总部场景） */
  function mini(agent) {
    const load = Store.activeLoad(agent.id);
    return `
      <button class="member-mini" data-nav="member-detail:${agent.id}" style="width:100%">
        <div class="mm-avatar">${agent.avatar}</div>
        <div class="mm-info">
          <div class="mm-name">${U.esc(agent.displayName)}</div>
          <div class="mm-role">${U.esc(agent.roleTitle)}</div>
        </div>
        <div class="mm-load">${load}/${agent.maxActiveTasks} 单</div>
      </button>`;
  }

  return { listItem, mini };
})();
