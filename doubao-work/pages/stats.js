/* ============================================================
 * pages/stats.js — 统计中心
 * 总览 / 完成排行（可切换排序）/ 联调设置（数据源/基地址/Token/健康检查）
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.stats = {
  sortBy: "completed",

  render(root) {
    Shell.setTitle("统计中心", true);
    Shell.updateModeBanner();
    Shell.updateNav("stats");
    const S = Store;
    const U = S.U;
    const st = Store.get();

    root.innerHTML = `
      <div class="card">
        <div class="card-hd"><h3>任务总览</h3></div>
        <div id="stats-overview">${EmptyState.loading("加载总览…")}</div>
      </div>
      <div class="card">
        <div class="card-hd"><h3>完成排行</h3>
          <select class="select" id="rank-sort" style="width:auto;padding:4px 8px">
            <option value="completed">按完成数</option>
            <option value="successRate">按成功率</option>
            <option value="avgMinutes">按平均耗时</option>
          </select>
        </div>
        <div id="stats-ranking">${EmptyState.loading("加载排行…")}</div>
      </div>
      <div class="card">
        <div class="card-hd"><h3>联调设置（前后端）</h3></div>
        <div class="field"><label>数据源</label>
          <div class="seg" id="backend-mode">
            <button data-bm="mock" class="${st.backend.mode === "mock" ? "on" : ""}">演示（内置模拟）</button>
            <button data-bm="live" class="${st.backend.mode === "live" ? "on" : ""}">Muse 后端（真实接口）</button>
          </div>
          <div class="hint" id="backend-hint">${backendHint()}</div>
        </div>
        <div class="field"><label>后端地址</label><input class="input" id="b-base" value="${U.esc(st.backend.baseUrl)}" placeholder="http://localhost:8787" /></div>
        <div class="field"><label>Token（可选）</label><input class="input" id="b-token" type="password" value="${U.esc(st.backend.token)}" placeholder="AGENT_HQ_ADMIN_TOKEN" /></div>
        <div class="btn-row">
          <button class="btn ghost" id="btn-health">🩺 健康检查</button>
          <button class="btn" id="btn-switch">应用设置</button>
        </div>
        <div id="backend-health"></div>
      </div>
    `;

    function backendHint() {
      if (st.backend.mode === "live") {
        const h = st.backend.health;
        return h
          ? `已连接 Muse 后端 v${h.version} · ${h.global_mode === "production" ? "实战" : "演习"}模式 · 实战执行${h.production_execution === "enabled" ? "已开启" : "关闭"}`
          : "已切换至 Muse 后端数据源；请先点「健康检查」确认服务可用。";
      }
      return "演示模式：数据来自前端内置模拟器（演习）。切换到 Muse 后端后，所有页面改为请求真实接口。";
    }

    function paintOverview(r) {
      const box = document.getElementById("stats-overview");
      if (!box) return;
      if (!r.success) { box.innerHTML = `<div class="hint">加载失败：${U.esc(r.error.message)}</div>`; return; }
      const d = r.data;
      box.innerHTML = `
        <div class="wb-stats">
          <div class="stat"><b>${d.todayDispatched}</b><span>今日派活</span></div>
          <div class="stat"><b>${d.pendingReview}</b><span>待审核</span></div>
          <div class="stat"><b>${d.totalCompleted}</b><span>累计完成</span></div>
          <div class="stat"><b>${d.onlineAgents}/${d.totalAgents}</b><span>在线成员</span></div>
        </div>`;
    }

    function paintRanking(r) {
      const box = document.getElementById("stats-ranking");
      if (!box) return;
      if (!r.success) { box.innerHTML = `<div class="hint">加载失败：${U.esc(r.error.message)}</div>`; return; }
      const rows = r.data.rows;
      box.innerHTML = rows.length ? rows.map((row, i) => `
        <div class="rk-row" data-nav="member-detail:${row.agent.id}">
          <span class="rk-no ${i < 3 ? "top" : ""}">${i + 1}</span>
          <div class="avatar" style="width:28px;height:28px;font-size:14px">${row.agent.avatar}</div>
          <div class="rk-name">${U.esc(row.agent.displayName)}</div>
          <div class="rk-load">${r.data.sortBy === "avgMinutes" ? (row.avgMinutes != null ? row.avgMinutes + " 分/单" : "—") : r.data.sortBy === "successRate" ? (row.successRate != null ? row.successRate + "%" : "—") : row.completed + " 完成"}</div>
        </div>`).join("") : EmptyState.render("🏆", "暂无完成记录", "完成任务后这里会出现排行");
    }

    function refresh() {
      API.metrics.overview().then(paintOverview);
      API.metrics.ranking(Pages.stats.sortBy).then(paintRanking);
    }

    refresh();

    document.getElementById("rank-sort").addEventListener("change", (e) => {
      Pages.stats.sortBy = e.target.value;
      refresh();
    });

    document.getElementById("btn-health").addEventListener("click", () => {
      const box = document.getElementById("backend-health");
      box.innerHTML = `<div class="loading"><span class="spin"></span>健康检查中…</div>`;
      API.backend.test({ baseUrl: document.getElementById("b-base").value.trim() }).then((r) => {
        if (!r.success) {
          box.innerHTML = `<div class="hint" style="color:var(--c-danger)">健康检查失败：${U.esc(r.error.message)}</div>`;
          return;
        }
        const h = r.data;
        box.innerHTML = `<div class="precheck" style="margin-top:8px">✅ 服务正常：Muse v${U.esc(h.version)} · ${U.esc(h.global_mode)} · 实战执行：${U.esc(h.production_execution)} · 鉴权：${U.esc(h.auth)}</div>`;
      });
    });

    document.getElementById("btn-switch").addEventListener("click", () => {
      const mode = document.querySelector("#backend-mode [data-bm].on").getAttribute("data-bm");
      const baseUrl = document.getElementById("b-base").value.trim() || "http://localhost:8787";
      const token = document.getElementById("b-token").value.trim();
      const btn = document.getElementById("btn-switch");
      btn.disabled = true; btn.textContent = "切换中…";
      API.backend.switchTo(mode, { baseUrl, token }).then((r) => {
        btn.disabled = false; btn.textContent = "应用设置";
        if (!r.success) { Toast.show("切换失败：" + r.error.message, "err"); return; }
        Toast.show(mode === "live" ? "已切换到 Muse 后端数据源" : "已切换到演示数据源", "ok");
        Pages.stats.render(root);
      });
    });

    root.querySelectorAll("#backend-mode [data-bm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll("#backend-mode [data-bm]").forEach((b) => b.classList.remove("on"));
        btn.classList.add("on");
      });
    });
  },
};
