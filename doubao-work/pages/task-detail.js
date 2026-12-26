/* ============================================================
 * pages/task-detail.js — 任务详情
 * 元信息 / 派发路径 / 验收标准 / 子任务 / 提交版本 / 审核记录 /
 * 事件时间线 / 模型调用与费用 / 按状态操作（审核/取消/重试）
 * 数据源：mock（前端模拟）或 live（Muse 后端），经 API 层统一。
 * 联调说明：live 模式下审核人 = 任务提交对象（总经理或总监），
 * 用于完整演练「总监审子任务 → 总监汇总 → 总经理终审」链路。
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.taskDetail = {
  render(root, params) {
    Shell.setTitle("任务详情", true);
    Shell.updateModeBanner();
    Shell.updateNav("tasks");
    const S = Store;
    const U = S.U;

    /* 清理上一页轮询 */
    if (window._taskPoll) { clearTimeout(window._taskPoll); window._taskPoll = null; }

    root.innerHTML = EmptyState.loading("加载任务…");

    const load = () => {
      API.tasks.get(params.id).then((r) => {
        if (!r.success) {
          root.innerHTML = EmptyState.render("❓", "任务不存在", r.error.message);
          return;
        }
        const task = r.data;
        if (["queued", "accepted", "running", "revision_requested", "blocked"].includes(task.status)) {
          window._taskPoll = setTimeout(load, 3000); /* 状态流转期间自动刷新 */
        }
        draw(task);
      });
    };

    const draw = (task) => {
      const assignee = S.agentById(task.assignedAgentId);
      const submitTo = S.agentById(task.submittedToAgentId);
      const children = task.children || S.childrenOf(task.id);
      const parent = task.parentTaskId ? S.taskById(task.parentTaskId) : null;

      /* 派发路径（PRD §6.4） */
      const chain = parent ? ["muse", parent.assignedAgentId, task.assignedAgentId] : ["muse", task.assignedAgentId];
      const pathHtml = chain.map((id, i) => {
        const a = S.agentById(id);
        return `${i ? '<span class="pc-arrow">→</span>' : ""}<span class="pc-node">${a ? a.avatar + " " + U.esc(a.displayName) : "—"}</span>`;
      }).join("");

      /* 提交版本与审核 */
      const subsHtml = (task.submissions || []).length
        ? task.submissions.map((sb) => `
          <div class="sub-block">
            <div class="sb-hd">📦 提交 v${sb.version} <span class="tag s-submitted">${U.esc((S.agentById(sb.agentId) || {}).displayName || sb.agentId || "")}</span></div>
            <div class="li-row2">${U.esc(sb.summary || "")} · ${U.esc(sb.createdAt)}</div>
            <div class="sb-body">${U.esc(sb.content)}</div>
            ${(task.reviews || []).filter((rv) => String(rv.submissionId) === String(sb.version)).map((rv) => `
              <div class="review-block">审核：${rv.decision === "approve" ? "✅ 通过" : "↩️ 退回修改"} · ${U.esc((S.agentById(rv.reviewerAgentId) || {}).displayName || "")}<br>${U.esc(rv.comment || "无意见")} · ${U.esc(rv.createdAt)}</div>`).join("")}
          </div>`).join("")
        : EmptyState.render("📦", "尚无提交记录");

      /* 模型调用记录（演习恒为 0） */
      const invHtml = (task.invocations || []).length
        ? task.invocations.map((iv) => `
          <div class="kv"><span class="k">第 ${iv.attempt} 次</span><span class="v">${U.esc(iv.note || "")}${iv.errorCode ? " · " + U.esc(iv.errorCode) : ""}</span></div>
          <div class="kv"><span class="k">Token/费用</span><span class="v">${iv.tokens} tokens · ${U.esc(iv.cost)}${iv.latencyMs ? " · " + iv.latencyMs + "ms" : ""}</span></div>`).join("")
        : `<div class="hint">暂无模型调用记录（演习模式不调用接口；实战调用记录由后端写入）</div>`;

      /* 操作按钮（由状态与提交对象决定；live 下审核人 = 提交对象） */
      const reviewer = submitTo || { id: "muse", displayName: "Muse" };
      let actions = "";
      if (task.status === "submitted") {
        actions += `<div class="hint" style="margin-bottom:10px">当前提交对象：${reviewer.avatar} ${U.esc(reviewer.displayName)}${API.isLive() ? "（联调：以提交对象身份审核）" : ""}</div>`;
        actions += `<div class="btn-row"><button class="btn" id="btn-approve">✅ 审核通过</button><button class="btn danger" id="btn-revision">↩️ 退回修改</button></div>`;
      }
      if (["queued", "accepted", "running", "blocked", "submitted", "revision_requested"].includes(task.status)) {
        actions += `<div class="btn-row" style="margin-top:10px"><button class="btn ghost" id="btn-cancel">取消任务</button></div>`;
      }
      if (task.status === "failed") {
        actions += `<div class="btn-row" style="margin-top:10px"><button class="btn" id="btn-retry">🔁 重试任务</button></div>`;
      }

      root.innerHTML = `
        <div class="card">
          <div class="li-row1">
            <div class="li-title" style="font-size:17px">${U.esc(task.title)}</div>
            ${StatusTag.render(task.status)}
          </div>
          <div class="li-row2" style="margin:8px 0">
            <span>${U.esc(task.id)}</span>
            <span class="tag-mode ${task.executionMode === "simulation" ? "sim" : "prod"}" style="padding:0 8px">${task.executionMode === "simulation" ? "演习" : "实战"}</span>
            <span>${task.priority === "high" ? "🔴 高" : task.priority === "low" ? "🟢 低" : "🟡 普通"}优先级</span>
            ${task.batchId ? `<span>批次 ${U.esc(task.batchId)}</span>` : ""}
          </div>
          ${task.dispatchReason ? `<div class="li-row2" style="margin:0 0 8px">📌 ${U.esc(task.dispatchReason)}</div>` : ""}
          <div class="kv"><span class="k">任务说明</span><span class="v" style="white-space:pre-wrap">${U.esc(task.description)}</span></div>
          <div class="kv"><span class="k">验收标准</span><span class="v"><ul class="ac-list">${(task.acceptanceCriteria || []).map((c) => `<li class="done">${U.esc(c)}</li>`).join("") || "<li>未填写</li>"}</ul></span></div>
          <div class="kv"><span class="k">派发路径</span><span class="v"><div class="path-chain">${pathHtml}</div></span></div>
          <div class="kv"><span class="k">负责人</span><span class="v">${assignee ? assignee.avatar + " " + U.esc(assignee.displayName) : "—"}</span></div>
          <div class="kv"><span class="k">提交对象</span><span class="v">${submitTo ? submitTo.avatar + " " + U.esc(submitTo.displayName) : "—"}</span></div>
          <div class="kv"><span class="k">创建时间</span><span class="v">${U.esc(task.createdAt)}</span></div>
          ${parent ? `<div class="kv"><span class="k">父任务</span><span class="v"><a data-nav="task-detail:${parent.id}" style="color:var(--c-brand)">${U.esc(parent.title)}</a></span></div>` : ""}
        </div>

        ${children.length ? `
        <div class="card">
          <div class="card-hd"><h3>子任务（${children.length}）</h3><span class="ph-sub">子任务完成 ≠ 父任务完成（PRD §10.1）</span></div>
          <div class="list" style="border:none;box-shadow:none">${children.map((c) => TaskItem.render(c)).join("")}</div>
        </div>` : ""}

        <div class="card">
          <div class="card-hd"><h3>提交与审核</h3><span class="ph-sub">重新提交不覆盖旧版本</span></div>
          ${subsHtml}
        </div>

        <div class="card">
          <div class="card-hd"><h3>模型调用与费用</h3></div>
          ${invHtml}
        </div>

        <div class="card">
          <div class="card-hd"><h3>事件时间线</h3></div>
          ${Timeline.render(task.events)}
        </div>

        ${actions ? `<div class="card">${actions}</div>` : ""}
        <button class="btn ghost" id="btn-refresh" style="margin-bottom:12px">🔄 刷新状态</button>
      `;

      document.getElementById("btn-refresh").addEventListener("click", () => {
        clearTimeout(window._taskPoll);
        load();
      });

      if (document.getElementById("btn-approve")) {
        document.getElementById("btn-approve").addEventListener("click", () => {
          Modal.open({
            title: `审核通过（${reviewer.displayName}）`,
            body: `确认通过「${task.title}」的提交 v${(task.submissions || []).length}？`,
            actions: [
              { label: "取消", style: "ghost", onClick: null },
              { label: "通过", style: "primary", onClick: () => {
                API.tasks.review(task.id, { decision: "approve", comment: "通过", reviewer: task.submittedToAgentId }).then((r) => {
                  if (r.success) Toast.show("已通过", "ok"); else Toast.show(r.error.message, "err");
                  load();
                });
              } },
            ],
          });
        });
      }
      if (document.getElementById("btn-revision")) {
        document.getElementById("btn-revision").addEventListener("click", () => {
          Modal.open({
            title: "退回修改",
            body: `<div class="field"><label>修改意见（必填）</label><textarea class="textarea" id="rv-comment" placeholder="说明需要修改的内容"></textarea></div>`,
            actions: [
              { label: "取消", style: "ghost", onClick: null },
              { label: "退回", style: "danger", onClick: () => {
                const comment = document.getElementById("rv-comment").value.trim();
                if (!comment) { Toast.show("退回修改必须填写修改意见", "warn"); return false; }
                API.tasks.review(task.id, { decision: "revision", comment, reviewer: task.submittedToAgentId }).then((r) => {
                  if (r.success) Toast.show("已退回修改", "warn"); else Toast.show(r.error.message, "err");
                  load();
                });
              } },
            ],
          });
        });
      }
      if (document.getElementById("btn-cancel")) {
        document.getElementById("btn-cancel").addEventListener("click", () => {
          Modal.open({
            title: "取消任务",
            body: `<div class="field"><label>取消原因（可选）</label><textarea class="textarea" id="cc-reason" placeholder="例如：需求变更"></textarea></div><div class="hint">取消后不可恢复。</div>`,
            actions: [
              { label: "再想想", style: "ghost", onClick: null },
              { label: "确认取消", style: "danger", onClick: () => {
                API.tasks.cancel(task.id, { reason: document.getElementById("cc-reason").value.trim() }).then((r) => {
                  if (r.success) Toast.show("任务已取消", "ok"); else Toast.show(r.error.message, "err");
                  load();
                });
              } },
            ],
          });
        });
      }
      if (document.getElementById("btn-retry")) {
        document.getElementById("btn-retry").addEventListener("click", () => {
          API.tasks.retry(task.id).then((r) => {
            if (!r.success) { Toast.show(r.error.message, "err"); return; }
            Toast.show("已重新排队", "ok");
            if (API.isLive()) {
              API.tasks.execute(task.id).then((r2) => {
                Toast.show(r2.success ? "已触发后端重新执行" : r2.error.message, r2.success ? "ok" : "err");
                load();
              });
            } else load();
          });
        });
      }
    };

    load();
  },
};
