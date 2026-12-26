/* ============================================================
 * components/toast.js — 轻提示
 * ============================================================ */
const Toast = (function () {
  let rootEl = null;
  function root() {
    if (!rootEl) {
      rootEl = document.createElement("div");
      rootEl.className = "toast-root";
      document.body.appendChild(rootEl);
    }
    return rootEl;
  }
  function show(msg, type = "info", ms = 2200) {
    const el = document.createElement("div");
    el.className = "toast " + (type === "info" ? "" : type);
    el.textContent = msg;
    root().appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .25s"; }, ms - 300);
    setTimeout(() => el.remove(), ms);
  }
  return { show };
})();
