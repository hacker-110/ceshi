/* ============================================================
 * components/empty-state.js — 空状态 / 加载占位
 * ============================================================ */
const EmptyState = (function () {
  function render(icon, title, desc) {
    return `
      <div class="empty">
        <div class="em-ic">${icon || "🗂️"}</div>
        <div class="em-title">${Store.U.esc(title || "暂无数据")}</div>
        ${desc ? `<div class="em-desc">${Store.U.esc(desc)}</div>` : ""}
      </div>`;
  }
  function loading(text) {
    return `<div class="loading"><span class="spin"></span>${Store.U.esc(text || "加载中…")}</div>`;
  }
  return { render, loading };
})();
