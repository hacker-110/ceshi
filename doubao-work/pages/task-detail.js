/* ============================================================
 * pages/task-detail.js — 任务详情
 * 任务信息 / 状态流转时间线 / 提交与审核 / 操作（执行/重试/取消/审核）
 * live 模式下流转中每 3 秒轮询刷新；审核人 = 任务的提交对象
 * （直派任务提交对象为总经理；子任务提交对象为总监）
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.taskDetail = {
  _timers: {},

  render(root, params) {
    Shell.setTitle("任务详情", true);
    Shell.updateModeBanner();
    Shell.updateNav("tasks");
    const S = Store;
    const U = S.U;
    const id = params.id;
    const self = Pages.taskDetail;
    if (self._timers[id]) { clearInterval(self._timers[id]); delete self._timers[id]; }

    function load() {
      API.tasks.get(id).then((r) => {
        if (!r.success) {
          root.innerHTML = EmptyState.render("🕵️", "任务不存在", r.error.message);
          return;
        }
        const t = r.data;
        paint(t);
        /* live：流转中每 3s 轮询；进入终态停止 */
        if (API.isLive() && ["queued", "accepted", "running", "submitted", "revision_requested"].includes(t.status)) {
          self._timers[id] = setInterval(() => {
            API.tasks.get(id).then((r2) => {
              if (r2.success) {
                paint(r2.data);
                if (["completed", "approved", "cancelled", "failed"].includes(r2.data.status)) {
                  clearInterval(self._timers[id]);
                  delete self._timers[id];
                }
              }
            });
          }, 3000);
        }
      });
    }

    function paint(t) {
      const assignee = S.agentById(t.assignedAgentId);
      const submitTo = S.agentById(t.submittedToAgentId) || S.agentById("muse");
      const kids = S.childrenOf(t.id);
      const acts = [];
      if (t.status === "queued") acts.push(`<button class="btn sm" data-act="execute">▶ 开始执行</button>`);
      if (t.status === "failed") acts.push(`<button class="btn sm" data-act="retry">↻ 重试</button>`);
      if (["queued", "accepted", "running", "blocked", "submitted", "revision_requested"].includes(t.status)) acts.push(`<button class="btn sm danger ghost" data-act="cancel">✕ 取消</button>`);

      root.innerHTML = `
        <div class="card">
          <div class="li-row1">
            <span class="li-title" style="flex:1">${U.esc(t.title)}</span>
            ${StatusTag.render(t.status)}
          </div>
          <div class="li-row2" style="margin-top:6px">${U.esc(t.id)}${t.batchId ? " · 批次 " + U.esc(t.batchId) : ""}${t.parentTaskId ? " · 子任务（父任务 " + U.esc(t.parentTaskId) + "）" : ""} · 优先级 ${U.esc(t.priority)} · ${t.executionMode === "production" ? "实战" : "演习"}</div>
          <div class="hint" style="margin-top:8px">${U.esc(t.description)}</div>
          ${(t.acceptanceCriteria || []).length ? `<div class="acc">${t.acceptanceCriteria.map((c, i) => `<div class="acc-item">✓ ${U.esc(c)}</div>`).join("")}</div>` : ""}
          <div class="kv"><span class="k">执行人</span><span class="v" data-nav="member-detail:${t.assignedAgentId}">${assignee ? assignee.avatar + " " + U.esc(assignee.displayName) : t.assignedAgentId}</span></div>
          <div class="kv"><span class="k">提交对象</span><span class="v" data-nav="member-detail:${t.submittedToAgentId || "muse"}">${submitTo.avatar} ${U.esc(submitTo.displayName)}（${U.esc(submitTo.roleTitle)}）</span></div>
          <div class="kv"><span class="k">创建时间</span><span class="v">${U.esc(t.createdAt)}</span></div>
          <div class="kv"><span class="k">派发方式</span><span class="v">${t.dispatchMode === "director" ? "总监派发（总监分派下属并汇总）" : "总经理直派"}</span></div>
          ${acts.length ? `<div class="btn-row" style="margin-top:12px">${acts.join("")}</div>` : ""}
          ${t.status === "submitted" ? `<div class="btn-row" style="margin-top:12px"><button class="btn sm" data-act="approve">✔ 审核通过</button><button class="btn sm danger ghost" data-act="revision">↩ 退回修改</button></div>` : ""}
          ${t.status === "revision_requested" ? `<div class="btn-row" style="margin-top:12px"><button class="btn sm" data-act="approve">✔ 审核通过</button></div>` : ""}
        </div>

        ${kids.length ? `<div class="card"><div class="card-hd"><h3>子任务（${kids.length}）</h3></div><div class="list">${kids.map((k) => TaskItem.render(k)).join("")}</div></div>` : ""}

        <div class="card">
          <div class="card-hd"><h3>状态流转时间线</h3></div>
          <div class="timeline">${t.events.slice().reverse().map((e) => Timeline.render(e)).join("")}</div>
        </div>

        ${t.submissions.length ? `<div class="card"><div class="card-hd"><h3>提交记录（${t.submissions.length} 版）</h3></div>
          ${t.submissions.slice().reverse().map((sb, idx) => {
            const agent = S.agentById(sb.agentId);
            return `<div class="sub-block" style="margin-bottom:12px">
              <div class="li-row2">v${sb.version} · ${agent ? U.esc(agent.displayName) : sb.agentId} · ${U.esc(sb.createdAt)}</div>
              <div class="hint" style="margin-top:4px">${U.esc(sb.summary || sb.content || "")}</div>
              ${sb.selfCheck ? `<div class="hint">自检：验收项 ${sb.selfCheck.acceptanceCriteriaPassed}/${sb.selfCheck.acceptanceCriteriaTotal}${(sb.selfCheck.knownLimitations || []).length ? " · 已知局限：" + sb.selfCheck.knownLimitations.join("、") : ""}</div>` : ""}
            </div>`;
          }).join("")}
        </div>` : ""}

        ${t.reviews.length ? `<div class="card"><div class="card-hd"><h3>审核记录</h3></div>
          ${t.reviews.slice().reverse().map((rv) => {
            const reviewer = S.agentById(rv.reviewerAgentId);
            return `<div class="review-block" style="margin-bottom:8px">
              <div class="li-row2">${rv.decision === "approve" ? "✅ 通过" : "↩ 退回修改"} · ${reviewer ? U.esc(reviewer.displayName) : rv.reviewerAgentId} · ${U.esc(rv.createdAt)}</div>
              ${rv.comment ? `<div class="hint" style="margin-top:4px">${U.esc(rv.comment)}</div>` : ""}
            </div>`;
          }).join("")}
        </div>` : ""}

        ${t.invocations && t.invocations.length ? `<div class="card"><div class="card-hd"><h3>调用记录</h3></div>
          ${t.invocations.map((iv) => `<div class="kv"><span class="k">第 ${iv.attempt} 次 · ${U.esc(iv.provider)} / ${U.esc(iv.model)}</span><span class="v">${U.esc(iv.status)} · ${iv.tokens} tokens · ${U.esc(iv.cost)}${iv.note ? " · " + U.esc(iv.note) : ""}</span></div>`).join("")}
        </div>` : ""}
      `;

      root.querySelectorAll("[data-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.getAttribute("data-act");
          if (act === "approve" || act === "revision") {
            const revision = act === "revision";
            Modal.prompt({
              title: revision ? "退回修改" : "审核通过",
              placeholder: revision ? "必须填写修改意见（否则后端拒绝）" : "审核意见（可选）",
              okLabel: revision ? "确认退回" : "确认通过",
              onOk: (comment) => {
                API.tasks.review(id, { decision: revision ? "revision" : "approve", comment, reviewer: t.submittedToAgentId || "muse" }).then((r) => {
                  if (!r.success) { Toast.show(r.error.message, "err"); return; }
                  Toast.show(revision ? "已退回修改" : "已审核通过", "ok");
                  load();
                });
              },
            });
          } else if (act === "execute") {
            API.tasks.execute(id).then((r) => { Toast.show(r.success ? "已触发执行" : r.error.message, r.success ? "ok" : "err"); if (r.success) load(); });
          } else if (act === "retry") {
            API.tasks.retry(id).then((r) => { Toast.show(r.success ? "已重新排队" : r.error.message, r.success ? "ok" : "err"); if (r.success) load(); });
          } else if (act === "cancel") {
            Modal.prompt({
              title: "取消任务", placeholder: "取消原因（可选）", okLabel: "确认取消", danger: true,
              onOk: (reason) => {
                API.tasks.cancel(id, { reason }).then((r) => { Toast.show(r.success ? "已取消" : r.error.message, r.success ? "ok" : "err"); if (r.success) load(); });
              },
            });
          }
        });
      });
    }

    load();
  },
};
