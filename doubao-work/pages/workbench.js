/* ============================================================
 * pages/workbench.js — 总部工作台（2D）
 * 团队概览 / 数据摘要 / 完成次数排行 / 工位网格 / 最近任务 /
 * 底部操作区（模式切换 · 全员加速 · 派个活）
 * 数据源：mock（前端模拟）或 live（Muse 后端），经 API 层。
 * 说明：3D 场景为增强功能（PRD §6.1），本版本先交付 2D 降级视图。
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.workbench = {
  render(root) {
    Shell.setTitle("Muse Agent 总部", false);
    Shell.updateModeBanner();
    Shell.updateNav("workbench");
    const st = Store.get();
    const S = Store;

    root.innerHTML = EmptyState.loading("加载工作台…");

    /* live：拉成员/任务/统计；mock：直接渲染 */
    const boot = API.isLive()
      ? Promise.all([API.agents.list(), API.tasks.list({}), API.metrics.overview(), API.metrics.ranking("completed")]).then(([ag, tk, mt, rk]) => {
          if (ag.success) Store.agents = ag.data;
          if (tk.success) Store.tasks = tk.data;
          if (!ag.success || !tk.success) return { error: (ag.error || tk.error || { message: "后端不可达" }) };
          return { metrics: mt.success ? mt.data : null, ranking: rk.success ? rk.data.rows : [] };
        })
      : Promise.resolve({ metrics: null, ranking: null });

    boot.then((r) => {
      if (r.error) {
        root.innerHTML = EmptyState.render("🔌", "连接 Muse 后端失败", r.error.message + "（可在「统计/联调」页检查地址后重试）");
        return;
      }
      draw(r.metrics, r.ranking);
    });

    function draw(metrics, liveRanking) {
      const stNow = Store.get();
      const live = API.isLive();

      /* 数据摘要 */
      let overview;
      if (live && metrics) {
        overview = {
          todayDispatched: metrics.todayDispatched ?? "—",
          totalCompleted: metrics.totalCompleted ?? "—",
          pendingReview: metrics.pendingReview ?? "—",
        };
      } else {
        overview = {
          todayDispatched: stNow.metrics.todayDispatched + stNow.seedCount,
          totalCompleted: stNow.metrics.totalCompleted + stNow.tasks.filter((t) => t.status === "completed" || t.status === "approved").length,
          pendingReview: S.pendingReviewCount(),
        };
      }

      /* 排行榜（取前 3，live 用后端完成数口径） */
      let ranking;
      if (live && liveRanking) {
        ranking = liveRanking.slice(0, 3).map((x) => ({
          id: x.agent.id, displayName: x.agent.displayName, completed: x.completed,
          avatar: (S.agentById(x.agent.id) || {}).avatar,
        }));
      } else {
        ranking = stNow.agents
          .filter((a) => a.agentType !== "manager")
          .sort((x, y) => y.stats.completed - x.stats.completed)
          .slice(0, 3)
          .map((a) => ({ id: a.id, displayName: a.displayName, completed: a.stats.completed, avatar: a.avatar }));
      }
      const medals = ["🥇", "🥈", "🥉"];

      /* 部门工位（横向 2D 视图） */
      const deptCols = stNow.departments.map((d) => {
        const director = S.agentById(d.directorAgentId);
        const employees = S.agentsOfDept(d.id).filter((a) => a.id !== d.directorAgentId);
        return `
          <div class="dept-col">
            <div class="dc-hd">
              <h4>${S.U.esc(d.name)}</h4>
              <span class="dc-tag">${employees.length} 名员工</span>
            </div>
            ${director ? AgentCard.mini(director) : ""}
            ${employees.map((a) => AgentCard.mini(a)).join("")}
          </div>`;
      }).join("");

      /* 最近任务（live：后端最新；mock：本地演示数据） */
      const recent = stNow.tasks.filter((t) => !t.parentTaskId).slice(0, 3);
      const recentHtml = recent.length
        ? `<div class="list">${recent.map((t) => TaskItem.render(t)).join("")}</div>`
        : EmptyState.render("📭", "还没有任务", "点击底部「派个活」创建第一个任务");

      root.innerHTML = `
        <div class="gm-seat" data-nav="dispatch">
          <div class="gm-avatar">🦉</div>
          <div>
            <div class="gm-name">Muse · 总经理席</div>
            <div class="gm-role">点击进入全局调度</div>
          </div>
          <div class="gm-go">全局调度 →</div>
        </div>

        <div class="sum-grid">
          <div class="sum-card" data-nav="tasks"><div class="sc-num">${overview.todayDispatched}</div><div class="sc-lbl">今日派活</div></div>
          <div class="sum-card" data-nav="tasks"><div class="sc-num">${overview.totalCompleted}</div><div class="sc-lbl">累计完成</div></div>
          <div class="sum-card" data-nav="tasks"><div class="sc-num">${overview.pendingReview}</div><div class="sc-lbl">待审核</div></div>
        </div>

        <div class="card">
          <div class="card-hd"><h3>完成次数排行</h3><span class="ch-more" data-nav="stats">全部 →</span></div>
          ${ranking.length ? ranking.map((r, i) => {
            const agent = S.agentById(r.id) || {};
            return `
              <div class="rank-item" style="padding:8px 0;border:none" data-nav="member-detail:${r.id}">
                <span class="rk-no top${i + 1}">${medals[i]}</span>
                <div class="avatar" style="width:32px;height:32px;font-size:16px">${agent.avatar || "🤖"}</div>
                <div style="flex:1;min-width:0">
                  <div style="font-size:13px;font-weight:700">${S.U.esc(r.displayName)}</div>
                  <div class="rk-bar"><i style="width:${Math.min(100, r.completed)}%"></i></div>
                </div>
                <div style="font-size:13px;font-weight:800;color:var(--c-brand)">${r.completed} 次</div>
              </div>`;
          }).join("") : EmptyState.render("🏆", "暂无排行数据", "成员完成任务后这里会出现排行")}
        </div>

        <div class="page-hd"><h2>团队工位</h2><span class="ph-sub">2D 视图 · 左右滑动查看部门</span></div>
        <div class="dept-strip">${deptCols}</div>

        <div class="page-hd"><h2>最近任务</h2><span class="ch-more" style="color:var(--c-brand)" data-nav="tasks">任务中心 →</span></div>
        ${recentHtml}
      `;

      /* 底部操作区：模式切换 / 全员加速 / 派个活（PRD §6.1 底部操作区） */
      const bar = document.createElement("div");
      bar.className = "actionbar";
      bar.innerHTML = `
        <button class="ab-btn" id="ab-mode">🧪 演习模式</button>
        <button class="ab-btn" id="ab-turbo">⚡ 全员加速</button>
        <button class="ab-btn primary" id="ab-dispatch">✚ 派个活</button>`;
      root.appendChild(bar);
      root.parentElement.classList.add("has-actionbar");

      document.getElementById("ab-mode").addEventListener("click", () => {
        const st2 = Store.get();
        if (st2.backend.mode === "live") {
          /* live：演习/实战由后端运行模式决定，前端只读 */
          Toast.show("已连接 Muse 后端：演习/实战以后端运行模式为准（启动时由 AGENT_HQ_PRODUCTION_EXECUTION 决定）", "warn", 3800);
          return;
        }
        const m = st2.mode;
        const next = m === "simulation" ? "production" : "simulation";
        if (next === "production") {
          Modal.confirm({
            title: "切换实战模式",
            body: "即将进入实战模式。派发给已配置模型的 Agent 时会调用真实模型接口，可能产生 Token 费用。\n\n当前版本未接入 Muse 后端：实战派发将被拒绝，演示数据不受影响。是否继续切换？",
            okLabel: "确认切换",
            onOk: () => {
              const r = API.mode.switchTo("production");
              Toast.show(r.warning, "warn", 3200);
              refreshModeUI();
            },
          });
        } else {
          const r = API.mode.switchTo("simulation");
          Toast.show(r.warning, "ok");
          refreshModeUI();
        }
      });
      document.getElementById("ab-turbo").addEventListener("click", () => {
        const st3 = Store.get();
        st3.turbo = !st3.turbo;
        Store.set(st3);
        const btn = document.getElementById("ab-turbo");
        btn.classList.toggle("active", st3.turbo);
        Toast.show(st3.turbo ? "全员加速已开启（演示功能：仅加速模拟任务流转，不影响真实调度）" : "全员加速已关闭");
      });
      document.getElementById("ab-dispatch").addEventListener("click", () => { location.hash = "#/dispatch"; });

      function refreshModeUI() {
        Shell.updateModeBanner();
        const m = Store.get().mode;
        const btn = document.getElementById("ab-mode");
        if (btn) {
          btn.textContent = m === "simulation" ? "🧪 演习模式" : "⚔️ 实战模式";
          btn.classList.toggle("active", m === "production");
        }
      }
      refreshModeUI();
      if (live) {
        const btn = document.getElementById("ab-mode");
        const prod = Store.get().backend.backendMode === "production";
        btn.textContent = prod ? "⚔️ 实战（后端）" : "🧪 演习（后端）";
        btn.classList.toggle("active", prod);
      }
      const turboBtn = document.getElementById("ab-turbo");
      if (turboBtn && Store.get().turbo) turboBtn.classList.add("active");
    }
  },
};
