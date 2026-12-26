/* ============================================================
 * components/timeline.js — 任务事件时间线（只追加，不覆盖）
 * ============================================================ */
const Timeline = (function () {
  function render(events) {
    if (!events || !events.length) return EmptyState.render("⏳", "暂无事件记录");
    const items = events.slice().reverse().map((e) => `
      <div class="tl-item">
        <div class="tl-txt">${Store.U.esc(e.text)}</div>
        <div class="tl-time">${Store.U.esc(e.at)}</div>
      </div>`).join("");
    return `<div class="tl">${items}</div>`;
  }
  return { render };
})();
