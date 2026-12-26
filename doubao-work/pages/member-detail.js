/* ============================================================
 * pages/member-detail.js — 成员详情
 * 岗位 / 技能 / 模型 / 负载 / 绩效 / 当前与最近任务 / 换模型 /
 * API 配置入口 / 暂停启用（管理员权限）
 * 数据源：成员资料与任务经 API 层（mock 同步 / live 异步）。
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.memberDetail = {
  render(root, params) {
    Shell.setTitle("成员详情", true);
    Shell.updateModeBanner();
    Shell.updateNav("members");
    const S = Store;
    const U = S.U;

    root.innerHTML = EmptyState.loading("加载成员…");

    const boot = () => {
      if (API.isLive()) {
        /* live：成员列表与任务均需异步拉取 */
        return API.agents.list().then((r) => {
          if (!r.success) return null;
          Store.agents = r.data;
          const agent = S.agentById(params.id);
          if (!agent) return null;
          return API.tasks.list({ agent: agent.id }).then((t) => {
            if (t.success) {
              const seen = new Set((Store.tasks || []).map((x) => x.id));
              Store.tasks = (Store.tasks || []).concat(t.data.filter((x) => !seen.has(x.id)));
            }
            return agent;
          });
        });
      }
      return Promise.resolve(S.agentById(params.id));
    };

    boot().then((agent) => {
      if (!agent) {
        root.innerHTML = EmptyState.render("❓", "成员不存在", "请返回成员列表重新选择");
        return;
      }
      draw(agent);
    });

    function draw(agent) {
      const tasks = S.tasksOf(agent.id);
      const current = tasks.filter((t) => ["queued", "accepted", "running", "revision_requested"].includes(t.status));
      const recent = tasks.filter((t) => ["submitted", "approved", "completed", "failed", "cancelled"].includes(t.status)).slice(0, 4);

      root.innerHTML = `
        <div class="card">
          <div class="li-row1">
            <div class="li-title" style="font-size:17px">${agent.avatar} ${U.esc(agent.displayName)} <span class="tag s-${agent.status === "active" ? "completed" : "cancelled"}">${agent.status === "active" ? "在岗" : "停用"}</span></div>
            <button class="btn ghost" id="btn-admin">${agent.status === "active" ? "⏸ 停用" : "▶ 启用"}</button>
          </div>
          <div class="li-row2" style="margin:6px 0 2px">${U.esc(agent.roleTitle)}</div>
          <div class="tags" style="margin:4px 0 10px">${(agent.skillTags || []).map((t) => `<span class="tag">${U.esc(t)}</span>`).join("")}</div>
          <div class="kv"><span class="k">ID</span><span class="v">${U.esc(agent.id)}</span></div>
          <div class="kv"><span class="k">部门</span><span class="v">${U.esc(agent.departmentId || "—")}</span></div>
          <div class="kv"><span class="k">上级</span><span class="v">${agent.parentAgentId ? ((S.agentById(agent.parentAgentId) || {}).displayName || agent.parentAgentId) : "Muse（总经理）"}</span></div>
          <div class="kv"><span class="k">模型</span><span class="v">${agent.modelId} <span class="hint">${agent.keyTail ? "Key 尾号 " + U.esc(agent.keyTail) : ""}</span></span></div>
          <div class="kv"><span class="k">负载</span><span class="v">${S.activeLoad(agent.id)} / ${agent.maxActiveTasks}${agent.queued_count ? `（排队 ${agent.queued_count}）` : ""}</span></div>
        </div>

        <div class="card">
          <div class="card-hd"><h3>绩效</h3></div>
          <div class="stat-grid">
            <div class="stat-item"><div class="st-num">${(agent.stats && agent.stats.completed != null) ? agent.stats.completed : "—"}</div><div class="st-lb">完成</div></div>
            <div class="stat-item"><div class="st-num">${(agent.stats && agent.stats.successRate != null) ? agent.stats.successRate + "%" : "—"}</div><div class="st-lb">成功率</div></div>
            <div class="stat-item"><div class="st-num">${(agent.stats && agent.stats.avgMinutes != null) ? agent.stats.avgMinutes + " 分" : "—"}</div><div class="st-lb">平均耗时</div></div>
            <div class="stat-item"><div class="st-num">—</div><div class="st-lb">累计费用</div></div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd"><h3>模型配置</h3></div>
          <div class="kv"><span class="k">当前模型</span><span class="v">${agent.modelId || "未配置"}</span></div>
          <div class="btn-row"><button class="btn" id="btn-model">⚙️ 更换/配置模型</button><button class="btn ghost" id="btn-api">🔑 API 配置</button></div>
          <div class="hint" style="margin-top:8px">API Key 只写入 Muse 后端存储（生产密管），绝不落浏览器 localStorage（PRD §11.6）</div>
        </div>

        <div class="card">
          <div class="card-hd"><h3>当前任务（${current.length}）</h3><span class="ph-sub">口径：排队/已接/执行中/待返工</span></div>
          <div class="list" style="border:none;box-shadow:none">${current.length ? current.map((t) => TaskItem.render(t)).join("") : EmptyState.render("☕", "当前无任务", "该成员暂无进行中的任务")}</div>
        </div>

        <div class="card">
          <div class="card-hd"><h3>最近任务（${recent.length}）</h3></div>
          <div class="list" style="border:none;box-shadow:none">${recent.length ? recent.map((t) => TaskItem.render(t)).join("") : EmptyState.render("📭", "无历史任务")}</div>
        </div>
      `;

      document.getElementById("btn-model").addEventListener("click", () => S.go("model-config", agent.id));
      document.getElementById("btn-api").addEventListener("click", () => S.go("model-config", agent.id));
      document.getElementById("btn-admin").addEventListener("click", () => {
        Modal.open({
          title: `${agent.status === "active" ? "停用" : "启用"} ${agent.displayName}`,
          body: `确认${agent.status === "active" ? "停用" : "启用"}该成员？${agent.status === "active" ? "停用后不再派发新任务。" : "启用后恢复派发。"}`,
          actions: [
            { label: "取消", style: "ghost", onClick: null },
            { label: "确认", style: "primary", onClick: () => {
              API.agents.setStatus(agent.id, agent.status === "active" ? "inactive" : "active").then((r) => {
                if (r.success) { Toast.show(agent.status === "active" ? "已停用" : "已启用", "ok"); }
                else Toast.show(r.error.message, "err");
                /* 刷新页面 */
                boot().then((a) => { if (a) draw(a); });
              });
            } },
          ],
        });
      });
    }
  },
};
