/* ============================================================
 * pages/dispatch.js — 派个活面板
 * 任务内容 / 快捷模板 / 交付要求 / 验收标准 / 执行模式 /
 * 派发对象（员工/总监/部门）/ 派发策略（直派/总监派发/批量）/
 * 预检查提示 / 派发摘要确认 / 逐项创建结果（PRD §3.2、§3.3）
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.dispatch = {
  /* 交互状态直接挂组件顶层：render 与事件处理器统一通过 self.xxx 访问。
     切勿再嵌一层 state，否则初值取不到（如 self.batchDepts 为 undefined），
     切到「批量派发」渲染部门计数时会抛 Cannot read properties of undefined。 */
  strategy: "direct",
  targetAgentId: null,
  batchDepts: {},
  batchCount: 2,

  render(root) {
    Shell.setTitle("派个活", true);
    Shell.updateModeBanner();
    Shell.updateNav("dispatch-fab");
    const S = Store;
    const st = Store.get();
    const self = Pages.dispatch;
    const U = S.U;

    /* 预检查摘要（随选择实时更新） */
    function precheckHtml() {
      const modeLine = API.isLive()
        ? (st.backend.backendMode === "production"
            ? "已连接 Muse 后端（实战）：派发由后端校验模型/密钥，真实调用需后端开启实战执行。"
            : "已连接 Muse 后端（演习）：创建与状态流转均为真实后端数据，演习不调用接口。")
        : (st.mode === "simulation"
            ? "当前为演示模式（未接后端）：前端模拟执行器流转任务状态，仅用于交互演示。"
            : "当前为实战模式：后端未接入，实战派发将被拒绝（未配置模型的 Agent 也不允许实战执行）。");
      let targetLine = "尚未选择派发对象。";
      if (self.strategy === "direct" && self.targetAgentId) {
        const a = S.agentById(self.targetAgentId);
        targetLine = `直派对象：${a.displayName}（负载 ${S.activeLoad(a.id)}/${a.maxActiveTasks}，模型 ${a.modelId}）。`;
      } else if (self.strategy === "director" && self.targetAgentId) {
        const a = S.agentById(self.targetAgentId);
        targetLine = `指派总监：${a.displayName}。总监将按技能与负载自动分派下属；下属满载时总监亲自执行（PRD §3.4）。`;
      } else if (self.strategy === "batch") {
        const n = Object.values(self.batchDepts).reduce((s, c) => s + c, 0);
        targetLine = n ? `批量派发：已选 ${Object.keys(self.batchDepts).length} 个部门、共 ${n} 单（每单独立 task_id）。` : "尚未选择部门。";
      }
      return `<div class="precheck">预检查：${U.esc(modeLine)}<br>${U.esc(targetLine)}</div>`;
    }

    /* 目标选择器 */
    const segOpts = self.strategy === "batch"
      ? [{ id: "dept", label: "部门" }]
      : self.strategy === "director"
        ? [{ id: "director", label: "总监" }]
        : [{ id: "employee", label: "员工" }];
    const segActive = self.strategy === "batch" ? "dept" : self.strategy === "director" ? "director" : "employee";

    let pickerHtml = "";
    if (segActive === "employee" || segActive === "director") {
      const type = segActive === "employee" ? "employee" : "director";
      pickerHtml = st.agents
        .filter((a) => a.agentType === type && a.status === "active")
        .map((a) => {
          const dept = S.deptById(a.departmentId);
          return `
          <button class="pick-item ${self.targetAgentId === a.id ? "on" : ""}" data-agent="${a.id}">
            <div class="avatar" style="width:34px;height:34px;font-size:17px">${a.avatar}</div>
            <div class="pi-info">
              <div class="pi-name">${U.esc(a.displayName)} · ${U.esc(a.roleTitle)}</div>
              <div class="pi-sub">${dept ? U.esc(dept.name) + " · " : ""}负载 ${S.activeLoad(a.id)}/${a.maxActiveTasks} · 模型 ${U.esc(a.modelId)}</div>
            </div>
            <div class="pi-radio"></div>
          </button>`;
        }).join("");
    } else {
      pickerHtml = st.departments.map((d) => {
        const cnt = self.batchDepts[d.id] || 0;
        const director = S.agentById(d.directorAgentId);
        return `
          <div class="pick-item ${cnt ? "on" : ""}" data-dept="${d.id}" style="cursor:pointer">
            <div class="pi-info">
              <div class="pi-name">${U.esc(d.name)}（总监：${director.displayName}）</div>
              <div class="pi-sub">选择后设置该部门单数</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              <button class="btn sm ghost" data-count-minus="${d.id}" style="padding:4px 10px">－</button>
              <span style="font-weight:800;min-width:26px;text-align:center">${cnt}</span>
              <button class="btn sm ghost" data-count-plus="${d.id}" style="padding:4px 10px">＋</button>
            </div>
          </div>`;
      }).join("");
    }

    root.innerHTML = `
      <div class="card">
        <div class="card-hd"><h3>任务内容</h3></div>
        <div class="chips" id="tpl-chips">
          ${st.templates.map((t) => `<button class="chip" data-tpl="${t.id}">${U.esc(t.title)}</button>`).join("")}
        </div>
        <div style="height:10px"></div>
        <div class="field"><label class="req">任务标题</label><input class="input" id="f-title" placeholder="例如：整理本周竞品动态" /></div>
        <div class="field"><label class="req">任务说明 / 目标</label><textarea class="textarea" id="f-desc" placeholder="描述任务目标与背景"></textarea></div>
        <div class="field"><label>交付要求</label><textarea class="textarea" id="f-deliverable" placeholder="交付物格式、数量等（可选）"></textarea></div>
        <div class="field"><label>验收标准</label><textarea class="textarea" id="f-acceptance" placeholder="每行一条验收标准（可选）"></textarea></div>
        <div class="field"><label>优先级</label>
          <select class="select" id="f-priority"><option value="normal">普通</option><option value="high">高</option><option value="low">低</option></select>
        </div>
        <div class="field"><label>执行模式</label>
          <div class="hint">创建时固化执行模式（PRD §4.2）：<b>${st.mode === "simulation" ? "演习模式（模拟数据，不消耗 Token）" : "实战模式"}</b></div>
        </div>
      </div>

      <div class="card">
        <div class="card-hd"><h3>派发策略</h3></div>
        <div class="seg" id="seg-strategy">
          <button data-strategy="direct" class="${self.strategy === "direct" ? "on" : ""}">直派员工</button>
          <button data-strategy="director" class="${self.strategy === "director" ? "on" : ""}">指派总监</button>
          <button data-strategy="batch" class="${self.strategy === "batch" ? "on" : ""}">批量派发</button>
        </div>
        <div class="hint" style="margin-top:6px">直派：员工提交直接到总经理；指派总监：总监分派下属并汇总后提交总经理；批量：一键派发多单（PRD §3.3）</div>
        <div style="height:12px"></div>
        <div class="field"><label>派发对象</label>
          <div class="seg" id="seg-target" style="margin-bottom:10px">
            ${segOpts.map((o) => `<button data-tgt="${o.id}" class="on">${o.label}</button>`).join("")}
          </div>
          <div class="pick-list">${pickerHtml}</div>
        </div>
        ${precheckHtml()}
        <button class="btn" id="btn-dispatch">派出去</button>
      </div>
      <div id="dispatch-results"></div>
    `;

    /* 模板快捷填充（只预填内容，不直接派发，PRD §3.2） */
    root.querySelectorAll("[data-tpl]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const tpl = st.templates.find((t) => t.id === chip.getAttribute("data-tpl"));
        document.getElementById("f-title").value = tpl.title;
        document.getElementById("f-desc").value = tpl.description;
        document.getElementById("f-acceptance").value = tpl.acceptance;
        Toast.show("已填充模板内容，请确认派发对象后派出去");
      });
    });

    /* 策略切换 */
    root.querySelectorAll("#seg-strategy [data-strategy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        self.strategy = btn.getAttribute("data-strategy");
        self.targetAgentId = null;
        Pages.dispatch.render(root);
      });
    });

    /* 目标选择 */
    root.querySelectorAll("[data-agent]").forEach((btn) => {
      btn.addEventListener("click", () => {
        self.targetAgentId = btn.getAttribute("data-agent");
        Pages.dispatch.render(root);
      });
    });
    root.querySelectorAll("[data-count-plus]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-count-plus");
        self.batchDepts[id] = Math.min(3, (self.batchDepts[id] || 0) + 1);
        Pages.dispatch.render(root);
      });
    });
    root.querySelectorAll("[data-count-minus]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-count-minus");
        self.batchDepts[id] = Math.max(0, (self.batchDepts[id] || 0) - 1);
        if (!self.batchDepts[id]) delete self.batchDepts[id];
        Pages.dispatch.render(root);
      });
    });

    /* 派发 */
    document.getElementById("btn-dispatch").addEventListener("click", () => {
      const title = document.getElementById("f-title").value.trim();
      const desc = document.getElementById("f-desc").value.trim();
      const deliverable = document.getElementById("f-deliverable").value.trim();
      const acceptance = document.getElementById("f-acceptance").value.split("\n").map((s) => s.trim()).filter(Boolean);
      const priority = document.getElementById("f-priority").value;
      if (!title || !desc) { Toast.show("请填写任务标题与说明", "warn"); return; }

      const base = { title, description: desc + (deliverable ? "\n交付要求：" + deliverable : ""), acceptanceCriteria: acceptance, priority };
      let summary = "", items = [];

      if (self.strategy === "batch") {
        const deptIds = Object.keys(self.batchDepts).filter((id) => self.batchDepts[id] > 0);
        if (!deptIds.length) { Toast.show("请选择批量派发部门与单数", "warn"); return; }
        deptIds.forEach((id) => {
          const d = S.deptById(id);
          const n = self.batchDepts[id];
          for (let i = 1; i <= n; i++) items.push(Object.assign({}, base, { title: `${title}（${d.name}-${i}）`, assignedAgentId: d.directorAgentId, dispatchMode: "director" }));
        });
        summary = `本次将创建 ${items.length} 个独立任务，${deptIds.map((id) => `${S.deptById(id).name} ${self.batchDepts[id]} 单`).join("、")}；当前为演习模式，不调用真实接口。`;
      } else if (self.targetAgentId) {
        items = [Object.assign({}, base, { assignedAgentId: self.targetAgentId, dispatchMode: self.strategy })];
        const a = S.agentById(self.targetAgentId);
        summary = `本次将创建 1 个任务，${self.strategy === "direct" ? `直派员工 ${a.displayName}` : `指派总监 ${a.displayName}（由总监分派下属并汇总）`}；当前为演习模式，不调用真实接口。`;
      } else {
        Toast.show("请选择派发对象", "warn");
        return;
      }

      /* 派发摘要确认（PRD §6.3） */
      Modal.confirm({
        title: "派发摘要",
        body: summary,
        okLabel: "确认派出去",
        onOk: () => {
          const p = self.strategy === "batch" ? API.tasks.batchCreate({ items }) : API.tasks.create(items[0]);
          p.then((r) => {
            /* 先重置状态并重渲染表单，再填充结果区 */
            self.targetAgentId = null;
            self.batchDepts = {};
            Pages.dispatch.render(root);
            const box = document.getElementById("dispatch-results");
            if (!r.success) {
              box.innerHTML = `<div class="card" style="border-color:var(--c-danger)"><div class="m-title" style="color:var(--c-danger)">派发失败</div><div class="m-body" style="margin:6px 0 0">${U.esc(r.error.message)}</div></div>`;
              Toast.show("派发失败：" + r.error.message, "err");
              return;
            }
            if (self.strategy === "batch") {
              const created = r.data.results.filter((x) => x.success).map((x) => x.task);
              box.innerHTML = `<div class="card"><div class="card-hd"><h3>批量派发结果（逐项）</h3><span class="ph-sub">批次 ${r.data.batchId}</span></div>
                ${r.data.results.map((x) => x.success
                  ? `<div class="li-row2" style="padding:6px 0">✅ ${U.esc(x.task.title)} · <span data-nav="task-detail:${x.task.id}" style="color:var(--c-brand)">${x.task.id}</span> · ${API.isLive() ? "已触发执行" : "已进入队列"}</div>`
                  : `<div class="li-row2" style="padding:6px 0;color:var(--c-danger)">❌ ${U.esc(x.error.message)}</div>`).join("")}
                <div class="hint">每个任务独立生成 task_id、独立追踪，与批次 ${r.data.batchId} 关联（PRD §3.3-C）</div></div>`;
              if (API.isLive()) created.forEach((t) => API.tasks.execute(t.id));
            } else {
              box.innerHTML = `<div class="card" style="border-color:var(--c-ok)"><div class="card-hd"><h3>派发成功</h3></div>
                <div class="li-row2">任务 ${U.esc(r.data.task.id)} 已创建${API.isLive() ? "并触发后端执行（模拟提交）" : "并进入队列，模拟执行器将自动流转（接单 → 执行 → 提交）"}。</div>
                <div style="height:8px"></div><button class="btn sm" data-nav="task-detail:${r.data.task.id}">查看任务详情</button></div>`;
              if (API.isLive()) API.tasks.execute(r.data.task.id);
            }
            Toast.show(API.isLive() ? "已派发到 Muse 后端" : "派发成功（演示模式，未调后端）", "ok");
            box.scrollIntoView({ behavior: "smooth" });
          });
        },
      });
    });
  },
};
