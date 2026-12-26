/* ============================================================
 * pages/workbench.js — 2D 工作台（总指挥席）
 * 顶部：总经理席 + 今日派活/累计完成 + 完成排行（live 时后端数据）
 * 下方：部门工位图（总监席 + 员工工位，带负载条，点击进成员详情）
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.workbench = {
  render(root) {
    Shell.setTitle("工作台", true);
    Shell.updateModeBanner();
    Shell.updateNav("workbench");
    const S = Store;
    const U = S.U;
    const st = Store.get();

    /* 顶部统计（live 模式取后端，mock 模式取本地） */
    const statsBox = `<div id="wb-stats">${EmptyState.loading("加载总览…")}</div>`;
    const rankingBox = `<div id="wb-ranking">${EmptyState.loading("加载排行…")}</div>`;

    root.innerHTML = `
      <div class="card">
        <div class="mgr-seat">
          <div class="avatar">🦉</div>
          <div class="li-title" style="font-size:17px">Muse · 总经理席</div>
          <div class="li-row2">统一调度 · 任务总控</div>
        </div>
        ${statsBox}
      </div>
      <div class="card">${rankingBox}</div>
      <div class="card">
        <div class="card-hd"><h3>2D 工位图</h3><span class="ph-sub">技术部 · 产品部 · 商务部</span></div>
        <div id="wb-depts">${EmptyState.loading("加载部门…")}</div>
      </div>
    `;

    /* live：统计与排行走后端接口 */
    if (API.isLive()) {
      API.metrics.overview().then((r) => {
        const box = document.getElementById("wb-stats");
        if (!box) return;
        if (!r.success) { box.innerHTML = `<div class="hint">后端总览加载失败：${U.esc(r.error.message)}</div>`; return; }
        box.innerHTML = `
          <div class="wb-stats">
            <div class="stat"><b>${r.data.todayDispatched}</b><span>今日派活</span></div>
            <div class="stat"><b>${r.data.pendingReview}</b><span>待审核</span></div>
            <div class="stat"><b>${r.data.totalCompleted}</b><span>累计完成</span></div>
            <div class="stat"><b>${r.data.onlineAgents}/${r.data.totalAgents}</b><span>在线成员</span></div>
          </div>`;
      });
      API.metrics.ranking().then((r) => {
        const box = document.getElementById("wb-ranking");
        if (!box) return;
        if (!r.success) { box.innerHTML = `<div class="hint">排行加载失败：${U.esc(r.error.message)}</div>`; return; }
        box.innerHTML = `<div class="card-hd"><h3>完成排行（后端）</h3></div>
          ${r.data.rows.length ? r.data.rows.slice(0, 5).map((row, i) => `
            <div class="rk-row" data-nav="member-detail:${row.agent.id}">
              <span class="rk-no ${i < 3 ? "top" : ""}">${i + 1}</span>
              <div class="avatar" style="width:28px;height:28px;font-size:14px">${row.agent.avatar}</div>
              <div class="rk-name">${U.esc(row.agent.displayName)}</div>
              <div class="rk-load">${row.completed} 完成</div>
            </div>`).join("") : EmptyState.render("🏆", "暂无完成记录", "派个活完成任务后这里会出现排行")}`;
      });
    } else {
      /* mock：用本地统计 */
      API.metrics.overview().then((r) => {
        const box = document.getElementById("wb-stats");
        if (box) box.innerHTML = `
          <div class="wb-stats">
            <div class="stat"><b>${r.data.todayDispatched}</b><span>今日派活</span></div>
            <div class="stat"><b>${r.data.pendingReview}</b><span>待审核</span></div>
            <div class="stat"><b>${r.data.totalCompleted}</b><span>累计完成</span></div>
            <div class="stat"><b>${r.data.onlineAgents}/${r.data.totalAgents}</b><span>在线成员</span></div>
          </div>`;
      });
      API.metrics.ranking().then((r) => {
        const box = document.getElementById("wb-ranking");
        if (box) box.innerHTML = `<div class="card-hd"><h3>完成排行（演示）</h3></div>
          ${r.data.rows.slice(0, 5).map((row, i) => `
            <div class="rk-row" data-nav="member-detail:${row.agent.id}">
              <span class="rk-no ${i < 3 ? "top" : ""}">${i + 1}</span>
              <div class="avatar" style="width:28px;height:28px;font-size:14px">${row.agent.avatar}</div>
              <div class="rk-name">${U.esc(row.agent.displayName)}</div>
              <div class="rk-load">${row.completed} 完成 · 负载 ${row.load}/${row.max}</div>
            </div>`).join("")}`;
      });
    }

    /* 部门工位（组织数据在 live 下已由 organization 覆盖） */
    const deptBox = document.getElementById("wb-depts");
    const stNow = Store.get();
    deptBox.innerHTML = stNow.departments.map((d) => {
      const director = S.agentById(d.directorAgentId);
      const staff = S.agentsOfDept(d.id).filter((a) => a.agentType === "employee");
      return `
        <div class="dept">
          <div class="dept-hd">${U.esc(d.name)} · ${director.displayName} 总监</div>
          <div class="seats">
            <div class="seat director" data-nav="member-detail:${director.id}">
              <div class="avatar">${director.avatar}</div>
              <div class="seat-name">${U.esc(director.displayName)}</div>
              <div class="seat-role">总监</div>
              <div class="loadbar"><span style="width:${Math.min(100, S.activeLoad(director.id) / director.maxActiveTasks * 100)}%"></span></div>
            </div>
            ${staff.map((a) => `
              <div class="seat ${a.status !== "active" ? "off" : ""}" data-nav="member-detail:${a.id}">
                <div class="avatar">${a.avatar}</div>
                <div class="seat-name">${U.esc(a.displayName)}</div>
                <div class="seat-role">${a.status === "active" ? "在岗" : "离岗"}</div>
                <div class="loadbar"><span style="width:${Math.min(100, S.activeLoad(a.id) / a.maxActiveTasks * 100)}%"></span></div>
              </div>`).join("")}
          </div>
        </div>`;
    }).join("");
  },
};
