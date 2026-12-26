/* ============================================================
 * pages/stats.js — 统计与排行榜 + 联调设置
 * 演习/实战分区统计（PRD §4.2、§6.5）+ 多维度排序；
 * 联调设置卡：数据源切换（演示 mock / Muse 后端 live）、
 * API 基地址与 Token 配置、健康检查。
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.stats = {
  render(root) {
    Shell.setTitle("统计与联调", true);
    Shell.updateModeBanner();
    Shell.updateNav("stats");
    const S = Store;
    const st = Store.get();
    const live = API.isLive();
    const seg = st.statsSeg || "simulation";
    const sortBy = st.statsSort || "completed";
    const backend = st.backend;

    const base = seg === "simulation" ? st.metrics.sim : st.metrics.prod;

    /* ── 联调设置卡 ── */
    const settingCard = `
      <div class="card">
        <div class="card-hd"><h3>🔌 联调设置（数据源）</h3></div>
        <div class="seg" id="seg-src">
          <button data-src="mock" class="${!live ? "on" : ""}">🧪 演示数据（前端模拟）</button>
          <button data-src="live" class="${live ? "on" : ""}">🦉 Muse 后端（真数据）</button>
        </div>
        <div class="field" style="margin-top:10px">
          <label>API 基地址</label>
          <input class="input" id="cfg-base" value="${S.U.escAttr(backend.baseUrl)}" placeholder="http://localhost:8787" ${live ? "disabled" : ""}>
        </div>
        <div class="field">
          <label>Admin Token（可选；写接口需要）</label>
          <input class="input" id="cfg-token" type="password" value="${S.U.escAttr(backend.token)}" placeholder="AGENT_HQ_ADMIN_TOKEN" ${live ? "disabled" : ""}>
        </div>
        <div class="btn-row">
          <button class="btn ghost" id="btn-health">🩺 测试连接</button>
          <button class="btn" id="btn-live">切换到 Muse 后端</button>
        </div>
        <div class="hint" id="health-line" style="margin-top:8px">数据源：${live ? "Muse 后端（已连接）" : "演示数据（前端模拟执行器）"}；页面底部模式横幅随数据源自动变化。</div>
      </div>`;

    /* live：统计来自后端；mock：本地演示统计 */
    if (live) {
      root.innerHTML = settingCard + `<div id="stats-body">${EmptyState.loading("加载后端统计…")}</div>`;
      API.metrics.overview().then((r0) => {
        const body = document.getElementById("stats-body");
        if (!body) return;
        if (!r0.success) {
          body.innerHTML = EmptyState.render("🔌", "获取统计失败", r0.error.message);
          return;
        }
        const m = r0.data;
        const online = st.agents.filter((a) => a.status === "active").length;
        body.innerHTML = `
          <div class="hint" style="margin:2px 0 8px">以下为 Muse 后端统计（${Store.get().backend.backendMode === "production" ? "实战" : "演习"}运行模式；演习/实战口径由后端分区）</div>
          <div class="sum-grid">
            <div class="sum-card"><div class="sc-num">${m.todayDispatched ?? "—"}</div><div class="sc-lbl">今日派活</div></div>
            <div class="sum-card"><div class="sc-num">${m.totalCompleted ?? "—"}</div><div class="sc-lbl">累计完成</div></div>
            <div class="sum-card"><div class="sc-num">${m.pendingReview ?? "—"}</div><div class="sc-lbl">待审核</div></div>
          </div>
          <div class="sum-grid" style="margin-bottom:12px">
            <div class="sum-card"><div class="sc-num" style="font-size:17px">—</div><div class="sc-lbl">费用（后端暂未统计）</div></div>
            <div class="sum-card"><div class="sc-num" style="font-size:17px">${online}/${st.agents.length}</div><div class="sc-lbl">在线成员</div></div>
            <div class="sum-card"><div class="sc-num" style="font-size:17px">—</div><div class="sc-lbl">平均完成耗时</div></div>
          </div>
          <div class="card">
            <div class="card-hd"><h3>成员排行（按完成数）</h3><span class="ph-sub">live 后端仅提供完成数口径</span></div>
            <div id="rank-box">${EmptyState.loading("加载排行…")}</div>
          </div>
          <div class="hint" style="margin:4px 2px">排行榜不支持仅按完成次数分配任务（PRD §3.4）；统计可追溯至任务事件与调用记录。</div>`;
        const box = document.getElementById("rank-box");
        API.metrics.ranking("completed").then((rr) => {
          if (!rr.success || !box) return;
          const rows = rr.data.rows;
          const max = Math.max(1, ...rows.map((x) => x.completed));
          box.innerHTML = rows.map((row, i) => {
            const agent = S.agentById(row.agent.id) || {};
            return `
              <div class="rank-item" data-nav="member-detail:${row.agent.id}">
                <span class="rk-no ${i < 3 ? "top" + (i + 1) : ""}">${i + 1}</span>
                <div class="avatar" style="width:34px;height:34px;font-size:17px">${agent.avatar || "🤖"}</div>
                <div style="flex:1;min-width:0">
                  <div style="font-size:13px;font-weight:700">${S.U.esc(row.agent.displayName)} <span style="font-weight:400;color:var(--c-text-3);font-size:11px">${S.U.esc(agent.roleTitle || "")}</span></div>
                  <div class="rk-bar"><i style="width:${Math.max(3, (row.completed / max) * 100)}%"></i></div>
                </div>
                <div style="font-size:13px;font-weight:800;color:var(--c-brand)">${row.completed} 次</div>
              </div>`;
          }).join("") || EmptyState.render("🏆", "暂无排行数据");
        });
      });
    } else {
      root.innerHTML = settingCard + `
        <div class="card" style="padding:10px;margin-top:12px">
          <div class="seg" id="seg-mode">
            <button data-seg="simulation" class="${seg === "simulation" ? "on" : ""}">🧪 演习数据</button>
            <button data-seg="production" class="${seg === "production" ? "on" : ""}">⚔️ 实战数据</button>
          </div>
        </div>

        <div class="sum-grid">
          <div class="sum-card"><div class="sc-num">${base.dispatched}</div><div class="sc-lbl">派发任务</div></div>
          <div class="sum-card"><div class="sc-num">${base.completed}</div><div class="sc-lbl">完成任务</div></div>
          <div class="sum-card"><div class="sc-num">${base.tokens}</div><div class="sc-lbl">Token</div></div>
        </div>
        <div class="sum-grid" style="margin-bottom:12px">
          <div class="sum-card"><div class="sc-num" style="font-size:17px">${base.cost}</div><div class="sc-lbl">估算费用</div></div>
          <div class="sum-card"><div class="sc-num" style="font-size:17px">${st.metrics.onlineAgents}/${st.metrics.totalAgents}</div><div class="sc-lbl">在线成员</div></div>
          <div class="sum-card"><div class="sc-num" style="font-size:17px">${S.pendingReviewCount()}</div><div class="sc-lbl">待审核</div></div>
        </div>

        ${seg === "production" ? `<div class="card">${EmptyState.render("🔌", "暂无实战数据", "当前为演示数据源（未接后端），实战任务不会产生调用记录与费用；演习与实战统计严格分区（PRD §4.2）")}</div>` : ""}

        <div class="card">
          <div class="card-hd">
            <h3>成员排行（${seg === "simulation" ? "演习" : "实战"}）</h3>
            <select class="select" id="sel-sort" style="width:auto">
              <option value="completed" ${sortBy === "completed" ? "selected" : ""}>按完成数</option>
              <option value="successRate" ${sortBy === "successRate" ? "selected" : ""}>按成功率</option>
              <option value="avgMinutes" ${sortBy === "avgMinutes" ? "selected" : ""}>按平均耗时</option>
            </select>
          </div>
          <div id="rank-box">${EmptyState.loading("加载排行…")}</div>
        </div>

        <div class="hint" style="margin:4px 2px">排行榜不支持仅按完成次数分配任务（PRD §3.4）；统计可追溯至任务事件与调用记录。</div>`;

      document.querySelectorAll("#seg-mode [data-seg]").forEach((btn) => {
        btn.addEventListener("click", () => {
          Store.set(Object.assign(Store.get(), { statsSeg: btn.getAttribute("data-seg") }));
          Pages.stats.render(root);
        });
      });
      document.getElementById("sel-sort").addEventListener("change", (e) => {
        Store.set(Object.assign(Store.get(), { statsSort: e.target.value }));
        Pages.stats.render(root);
      });

      API.metrics.ranking(sortBy).then((r) => {
        const box = document.getElementById("rank-box");
        if (!box) return;
        const max = Math.max(1, ...r.data.rows.map((x) => x.completed));
        const val = (x) => sortBy === "successRate" ? x.successRate : sortBy === "avgMinutes" ? (60 - x.avgMinutes) : x.completed;
        const maxVal = Math.max(1, ...r.data.rows.map(val));
        const valText = (x) => sortBy === "successRate" ? x.successRate + "%" : sortBy === "avgMinutes" ? x.avgMinutes + " 分" : x.completed + " 次";
        box.innerHTML = r.data.rows.map((row, i) => `
          <div class="rank-item" data-nav="member-detail:${row.agent.id}">
            <span class="rk-no ${i < 3 ? "top" + (i + 1) : ""}">${i + 1}</span>
            <div class="avatar" style="width:34px;height:34px;font-size:17px">${row.agent.avatar}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:13px;font-weight:700">${S.U.esc(row.agent.displayName)} <span style="font-weight:400;color:var(--c-text-3);font-size:11px">${S.U.esc(row.agent.roleTitle)} · 负载 ${row.load}/${row.max}</span></div>
              <div class="rk-bar"><i style="width:${Math.max(3, (val(row) / maxVal) * 100)}%"></i></div>
            </div>
            <div style="font-size:13px;font-weight:800;color:var(--c-brand)">${valText(row)}</div>
          </div>`).join("") || EmptyState.render("🏆", "暂无排行数据");
      });
    }

    /* ── 数据源切换逻辑（mock / live）── */
    document.querySelectorAll("#seg-src [data-src]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const src = btn.getAttribute("data-src");
        if (src === "mock") {
          API.backend.switchTo("mock").then(() => {
            Toast.show("已切换到演示数据（前端模拟执行器）", "ok");
            Pages.stats.render(root);
          });
        } else {
          const baseUrl = (document.getElementById("cfg-base").value || "http://localhost:8787").trim();
          const token = document.getElementById("cfg-token").value.trim();
          API.backend.switchTo("live", { baseUrl, token }).then((r) => {
            Toast.show(r.success ? "已切换到 Muse 后端，正在连接…" : r.error.message, r.success ? "ok" : "err");
            Pages.stats.render(root);
          });
        }
      });
    });
    document.getElementById("btn-live").addEventListener("click", () => {
      const baseUrl = (document.getElementById("cfg-base").value || "http://localhost:8787").trim();
      const token = document.getElementById("cfg-token").value.trim();
      API.backend.switchTo("live", { baseUrl, token }).then((r) => {
        Toast.show(r.success ? "已切换到 Muse 后端，正在连接…" : r.error.message, r.success ? "ok" : "err");
        Pages.stats.render(root);
      });
    });
    document.getElementById("btn-health").addEventListener("click", () => {
      const line = document.getElementById("health-line");
      const baseUrl = live ? backend.baseUrl : (document.getElementById("cfg-base").value || "http://localhost:8787").trim();
      line.textContent = "正在测试连接 " + baseUrl + " …";
      API.backend.test({ baseUrl }).then((r) => {
        if (r.success) {
          line.innerHTML = `✅ 连接成功：状态 <b>${S.U.esc(r.data.status || "ok")}</b> · 运行模式 <b>${S.U.esc(r.data.global_mode || "simulation")}</b> · 版本 ${S.U.esc(r.data.version || "?")}`;
        } else {
          line.innerHTML = "❌ " + S.U.esc(r.error.message);
        }
      });
    });
  },
};
