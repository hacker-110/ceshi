/* ============================================================
 * pages/members.js — 成员列表（按部门分组）
 * 数据源：mock 同步 / live 异步（Muse 后端 /api/v1/agents）。
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.members = {
  render(root) {
    Shell.setTitle("团队成员", true);
    Shell.updateModeBanner();
    Shell.updateNav("members");
    const st = Store.get();
    const activeTab = Store.get().membersTab || "all";

    const draw = () => {
      const tabs = [{ id: "all", name: "全部" }].concat(st.departments.map((d) => ({ id: d.id, name: d.name })));
      const list = st.agents
        .filter((a) => activeTab === "all" || a.departmentId === activeTab)
        .map((a) => AgentCard.listItem(a))
        .join("");

      root.innerHTML = `
        <div class="card" style="padding:10px">
          <div class="seg">
            ${tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === activeTab ? "on" : ""}">${Store.U.esc(t.name)}</button>`).join("")}
          </div>
        </div>
        <div class="page-hd"><h2>成员列表</h2><span class="ph-sub">点击查看详情</span></div>
        <div class="list">${list || EmptyState.render("👥", "该部门暂无成员")}</div>
      `;

      root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          Store.set(Object.assign(Store.get(), { membersTab: btn.getAttribute("data-tab") }));
          Pages.members.render(root);
        });
      });
    };

    if (API.isLive() && !st.agents.length) {
      root.innerHTML = EmptyState.loading("从 Muse 后端加载成员…");
      API.agents.list().then((r) => {
        if (!r.success) {
          root.innerHTML = EmptyState.render("🔌", "加载失败", r.error.message);
          return;
        }
        Store.agents = r.data;
        draw();
      });
    } else {
      draw();
    }
  },
};
