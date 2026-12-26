/* ============================================================
 * main.js — 应用入口与 hash 路由
 * 路由表见 docs/routes.md
 * ============================================================ */
(function () {
  const ROUTES = {
    workbench: Pages.workbench,
    members: Pages.members,
    "member-detail": Pages.memberDetail,
    dispatch: Pages.dispatch,
    tasks: Pages.tasks,
    "task-detail": Pages.taskDetail,
    "model-config": Pages.modelConfig,
    stats: Pages.stats,
  };

  const root = document.getElementById("app");

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    const [path, query] = raw.split("?");
    const parts = path.split("/").filter(Boolean);
    const params = {};
    if (query) query.split("&").forEach((kv) => { const [k, v] = kv.split("="); params[k] = decodeURIComponent(v || ""); });
    return { name: parts[0] || "workbench", params: parts[1] ? Object.assign({ id: decodeURIComponent(parts[1]) }, params) : params };
  }

  function render() {
    const route = parseHash();
    const page = ROUTES[route.name] || ROUTES.workbench;
    Store.set(Object.assign(Store.get(), { route }));
    /* 清理上一页的操作区残留 */
    root.parentElement.classList.remove("has-actionbar");
    document.querySelectorAll(".actionbar").forEach((el) => el.remove());
    try {
      page.render(root, route.params);
    } catch (e) {
      root.innerHTML = EmptyState.render("⚠️", "页面渲染出错", String(e && e.message ? e.message : e));
      if (window.console) console.error("[doubao] render error:", e);
    }
    window.scrollTo(0, 0);
  }

  /* 事件委托：data-nav 统一导航 */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-nav]");
    if (!el) return;
    const nav = el.getAttribute("data-nav");
    const [name, id] = nav.split(":");
    location.hash = id ? `#/${name}/${encodeURIComponent(id)}` : `#/${name}`;
  });

  window.addEventListener("hashchange", render);

  /* 启动 */
  Shell.init();
  if (!location.hash) location.hash = "#/workbench";
  render();

  /* 状态变化时刷新模式横幅（模拟流转期间保持标识准确） */
  Store.on(() => { Shell.updateModeBanner(); });
})();
