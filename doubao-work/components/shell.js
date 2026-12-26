/* ============================================================
 * components/shell.js — 应用外壳：顶栏 / 模式横幅 / 底部导航 /
 * 昼夜模式 / 音效（WebAudio 演示）
 * ============================================================ */
const Shell = (function () {
  const NAV_ITEMS = [
    { name: "workbench", label: "总部", icon: "🏢", href: "#/workbench" },
    { name: "tasks", label: "任务", icon: "📋", href: "#/tasks" },
    { name: "dispatch-fab", label: "", icon: "", href: "#/dispatch", fab: true, fabLabel: "派个活" },
    { name: "members", label: "成员", icon: "👥", href: "#/members" },
    { name: "stats", label: "统计", icon: "📊", href: "#/stats" },
  ];

  let audioCtx = null;

  function init() {
    /* 顶栏 */
    const topbar = document.getElementById("topbar");
    topbar.innerHTML = `
      <button class="tb-back" id="tb-back" style="visibility:hidden">‹</button>
      <div class="tb-title" id="tb-title">Muse Agent 总部</div>
      <button class="tb-btn" id="tb-theme" title="昼夜模式">☀️</button>`;
    document.getElementById("tb-back").addEventListener("click", () => { if (history.length > 1) history.back(); else location.hash = "#/workbench"; });
    document.getElementById("tb-theme").addEventListener("click", cycleTheme);

    /* 底部导航 */
    const nav = document.getElementById("bottom-nav");
    nav.innerHTML = NAV_ITEMS.map((n) =>
      n.fab
        ? `<div class="nav-fab"><a class="fab" href="${n.href}" data-navname="${n.name}">＋</a><div class="fab-label">${n.fabLabel}</div></div>`
        : `<button data-navname="${n.name}" onclick="location.hash='${n.href}'"><span class="n-ic">${n.icon}</span>${n.label}</button>`
    ).join("");

    /* 昼夜自动切换：18:00 夜班 / 06:00 白天（PRD §6.6，可手动覆盖） */
    applyTheme();
    setInterval(() => {
      if (Store.get().theme === "auto") applyTheme();
    }, 60 * 1000);
  }

  function applyTheme() {
    const theme = Store.get().theme;
    const night = theme === "night" || (theme === "auto" && Store.U.isNight(new Date().getHours()));
    document.documentElement.setAttribute("data-theme", night ? "night" : "day");
    const btn = document.getElementById("tb-theme");
    if (btn) btn.textContent = night ? "🌙" : "☀️";
  }

  function cycleTheme() {
    const st = Store.get();
    const next = st.theme === "auto" ? "day" : st.theme === "day" ? "night" : "auto";
    st.theme = next;
    Store.set(st);
    applyTheme();
    Toast.show(next === "auto" ? "昼夜模式：自动（18:00 夜班 / 06:00 白天）" : next === "night" ? "已切换夜间模式" : "已切换白天模式");
  }

  /* 顶栏标题与返回键 */
  function setTitle(title, showBack) {
    document.getElementById("tb-title").textContent = title;
    document.getElementById("tb-back").style.visibility = showBack ? "visible" : "hidden";
  }

  /* 模式横幅（PRD §4.1：演习模式必须醒目提示） */
  function updateModeBanner() {
    const banner = document.getElementById("mode-banner");
    if (!banner) return;
    const st = Store.get();
    if (st.backend.mode === "live") {
      const prod = st.backend.backendMode === "production";
      banner.className = "mode-banner " + (prod ? "prod" : "sim");
      banner.innerHTML = prod
        ? '<span class="mb-dot"></span>已连接 Muse 后端 · 实战模式 · 真实调用受后端守卫（未配模型拒绝执行）'
        : '<span class="mb-dot"></span>已连接 Muse 后端 · 演习模式 · 真实数据 · 演习不调用接口、不消耗 Token';
      return;
    }
    const m = Store.get().mode;
    banner.className = "mode-banner " + (m === "simulation" ? "sim" : "prod");
    banner.innerHTML = m === "simulation"
      ? '<span class="mb-dot"></span>演习模式 · 模拟数据 · 未调用接口 · 未消耗 Token'
      : '<span class="mb-dot"></span>实战模式 · 后端未接入，实战派发将被拒绝（已创建任务按固化模式执行）';
  }

  /* 底部导航高亮 */
  function updateNav(name) {
    document.querySelectorAll("#bottom-nav [data-navname]").forEach((el) => {
      el.classList.toggle("on", el.getAttribute("data-navname") === name);
    });
  }

  /* 音效（WebAudio 简单提示音；默认关闭，PRD §6.6） */
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine"; osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.2);
    } catch (e) { /* 音频不可用时静默 */ }
  }

  return { init, setTitle, updateModeBanner, updateNav, beep, applyTheme };
})();
