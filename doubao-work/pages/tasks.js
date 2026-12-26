/* ============================================================
 * pages/tasks.js — 任务中心
 * 筛选（状态/部门/模式/搜索/优先级）+ 任务列表
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.tasks = {
  render(root) {
    Shell.setTitle("任务中心", true);
    Shell.updateModeBanner();
    Shell.updateNav("tasks");
    const S = Store;
    const f = Store.get().taskFilter || { status: "all", mode: "all", dept: "all", keyword: "", priority: "all" };
    const U = S.U;

    root.innerHTML = `
      <div class="filters">
        <select class="select" id="f-status">
          <option value="all">全部状态</option>
          ${Object.keys(StatusTag.META).map((k) => `<option value="${k}" ${k === f.status ? "selected" : ""}>${StatusTag.label(k)}</option>`).join("")}
        </select>
        <select class="select" id="f-mode">
          <option value="all">全部模式</option>
          <option value="simulation" ${f.mode === "simulation" ? "selected" : ""}>演习</option>
          <option value="production" ${f.mode === "production" ? "selected" : ""}>实战</option>
        </select>
        <select class="select" id="f-dept">
          <option value="all">全部部门</option>
          ${S.get().departments.map((d) => `<option value="${d.id}" ${f.dept === d.id ? "selected" : ""}>${U.esc(d.name)}</option>`).join("")}
        </select>
        <select class="select" id="f-priority">
          <option value="all">全部优先级</option>
          <option value="high" ${f.priority === "high" ? "selected" : ""}>高</option>
          <option value="normal" ${f.priority === "normal" ? "selected" : ""}>普通</option>
          <option value="low" ${f.priority === "low" ? "selected" : ""}>低</option>
        </select>
        <input class="input" id="f-kw" placeholder="搜索标题 / 任务 ID" value="${U.esc(f.keyword)}" />
      </div>
      <div id="task-list">${EmptyState.loading("加载任务…")}</div>
    `;

    API.tasks.list(f).then((r) => {
      const box = document.getElementById("task-list");
      if (!box) return;
      const arr = r.data;
      /* 批次分组展示 */
      const batchIds = {};
      arr.forEach((t) => { if (t.batchId) { batchIds[t.batchId] = batchIds[t.batchId] || []; batchIds[t.batchId].push(t); } });
      const shown = new Set();
      let html = "";
      Object.keys(batchIds).forEach((bid) => {
        html += `<div class="page-hd" style="margin-top:4px"><h2 style="font-size:14px">批次 ${U.esc(bid)}（${batchIds[bid].length} 单）</h2></div>`;
        html += `<div class="list" style="margin-bottom:12px">${batchIds[bid].map((t) => { shown.add(t.id); return TaskItem.render(t); }).join("")}</div>`;
      });
      const rest = arr.filter((t) => !shown.has(t.id));
      if (rest.length) html += `<div class="list">${rest.map((t) => TaskItem.render(t)).join("")}</div>`;
      box.innerHTML = html || EmptyState.render("📭", "没有符合条件的任务", "调整筛选条件，或去「派个活」创建任务");
    });

    ["f-status", "f-mode", "f-dept", "f-priority"].forEach((id) => {
      document.getElementById(id).addEventListener("change", (e) => {
        f[e.target.id === "f-status" ? "status" : e.target.id === "f-mode" ? "mode" : e.target.id === "f-dept" ? "dept" : "priority"] = e.target.value;
        Store.set(Object.assign(Store.get(), { taskFilter: f }));
        Pages.tasks.render(root);
      });
    });
    document.getElementById("f-kw").addEventListener("input", (e) => {
      f.keyword = e.target.value;
      Store.set(Object.assign(Store.get(), { taskFilter: f }));
      Pages.tasks.render(root);
    });
  },
};
