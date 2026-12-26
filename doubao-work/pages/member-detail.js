/* ============================================================
 * pages/member-detail.js — 成员详情
 * 成员信息 / 模型配置入口 / 进行中任务
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.memberDetail = {
  render(root, params) {
    Shell.setTitle("成员详情", true);
    Shell.updateModeBanner();
    Shell.updateNav("members");
    const S = Store;
    const U = S.U;
    const id = params.id;
    const a = S.agentById(id);

    if (!a) {
      root.innerHTML = EmptyState.render("🕵️", "成员不存在", "该成员可能已被移出组织");
      return;
    }
    const dept = S.deptById(a.departmentId);
    const doing = S.get().tasks.filter((t) => t.assignedAgentId === id && ["queued", "accepted", "running", "blocked", "submitted", "revision_requested"].includes(t.status));

    root.innerHTML = `
      <div class="card">
        <div class="li-row1">
          <div class="avatar">${a.avatar}</div>
          <div class="li-title">${U.esc(a.displayName)}</div>
          <span class="tag ${a.status === "active" ? "s-completed" : "s-cancelled"}">${a.status === "active" ? "在岗" : "离岗"}</span>
        </div>
        <div class="li-row2" style="margin-top:6px">${U.esc(a.roleTitle)} · ${dept ? U.esc(dept.name) : "未分部门"} · 负载 ${S.activeLoad(id)}/${a.maxActiveTasks}</div>
        <div class="chips" style="margin-top:10px">${(a.skillTags || []).map((t) => `<span class="chip">${U.esc(t)}</span>`).join("")}</div>
        <div style="height:10px"></div>
        <div class="kv"><span class="k">默认模型</span><span class="v">${U.esc(a.modelId)}${a.keyTail ? `（Key 尾号 ${U.esc(a.keyTail)}）` : ""}</span></div>
        <div class="kv"><span class="k">任务上限</span><span class="v">${a.maxActiveTasks}</span></div>
        <div class="btn-row" style="margin-top:10px">
          <button class="btn ghost" data-nav="model-config:${id}">⚙️ 模型配置</button>
        </div>
      </div>

      <div class="card">
        <div class="card-hd"><h3>进行中任务（${doing.length}）</h3></div>
        <div class="list">${doing.length ? doing.map((t) => TaskItem.render(t)).join("") : EmptyState.render("🎈", "暂无进行中任务", "去「派个活」给他安排一个")}</div>
      </div>
    `;
  },
};
