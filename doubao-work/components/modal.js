/* ============================================================
 * components/modal.js — 底部弹窗（确认 / 提示 / 自定义）
 * ============================================================ */
const Modal = (function () {
  let current = null;

  function open(opts) {
    close();
    const mask = document.createElement("div");
    mask.className = "modal-mask";
    mask.innerHTML = `
      <div class="modal">
        ${opts.title ? `<div class="m-title">${Store.U.esc(opts.title)}</div>` : ""}
        <div class="m-body">${opts.body || ""}</div>
        <div class="m-actions">
          ${(opts.actions || [{ label: "知道了", style: "primary", onClick: null }])
            .map((a) => `<button class="btn ${a.style === "danger" ? "danger" : a.style === "ghost" ? "ghost" : ""}" data-ma="${Store.U.esc(a.label)}">${Store.U.esc(a.label)}</button>`)
            .join("")}
        </div>
      </div>`;
    mask.addEventListener("click", (e) => {
      if (e.target === mask && opts.dismissable !== false) close();
    });
    mask.querySelectorAll("[data-ma]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const label = btn.getAttribute("data-ma");
        const action = (opts.actions || []).find((a) => a.label === label);
        if (action && action.onClick) {
          const shouldClose = action.onClick(close);
          if (shouldClose !== false) close();
        } else close();
      });
    });
    document.body.classList.add("lock");
    document.body.appendChild(mask);
    current = { mask, opts };
  }

  function confirm(opts) {
    open({
      title: opts.title,
      body: opts.body,
      dismissable: false,
      actions: [
        { label: opts.cancelLabel || "取消", style: "ghost", onClick: () => { if (opts.onCancel) opts.onCancel(); } },
        { label: opts.okLabel || "确定", style: opts.danger ? "danger" : "primary", onClick: () => { if (opts.onOk) opts.onOk(); } },
      ],
    });
  }

  function close() {
    if (current) {
      current.mask.remove();
      document.body.classList.remove("lock");
      current = null;
    }
  }

  return { open, confirm, close };
})();
