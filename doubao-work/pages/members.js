/* ============================================================
 * pages/members.js — 成员面板
 * 部门分组 + 成员卡片（状态/负载/模型），点击进成员详情
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.members = {
  render(root) {
    Shell.setTitle("成员面板", true);
    Shell.updateModeBanner();
    Shell.updateNav("members");
    const S = Store;
    const U = S.U;
    const st = Store.get();

    const content = st.departments.map((d) => `
      <div class="card">
        <div class="card-hd"><h3>${U.esc(d.name)}</h3><span class="ph-sub">${S.agentsOfDept(d.id).filter((a) => a.status === "active").length} 在岗</span></div>
        <div class="agent-grid">
          ${S.agentsOfDept(d.id).map((a) => AgentCard.render(a)).join("")}
        </div>
      </div>`).join("");

    root.innerHTML = `
      <div class="page-hd">
        <h2>成员面板</h2>
        <span class="ph-sub">${st.agents.length} 位成员 · ${st.departments.length} 个部门</span>
      </div>
      ${content}
    `;

    /* 数据源说明（live 时成员数据来自后端 organization） */
    if (API.isLive()) {
      const hint = document.createElement("div");
      hint.className = "hint";
      hint.style.marginBottom = "12px";
      hint.textContent = "已连接 Muse 后端：成员、部门与状态均来自后端 organization 接口。";
      root.insertBefore(hint, root.firstChild);
    }
  },
};
