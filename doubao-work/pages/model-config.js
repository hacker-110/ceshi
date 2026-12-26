/* ============================================================
 * pages/model-config.js — 模型配置中心
 * API 地址 / API Key / 协议 / 测试连接 / 模型列表 / 保存 / 清空
 * 安全约束（PRD §5）：Key 不落 localStorage / URL / 前端日志；
 * 测试连接不保存配置；清空需二次确认。
 * ============================================================ */
window.Pages = window.Pages || {};
Pages.modelConfig = {
  render(root, params) {
    Shell.setTitle("模型配置", true);
    Shell.updateModeBanner();
    Shell.updateNav("members");
    const S = Store;
    const U = S.U;
    const st = Store.get();
    const agent = S.agentById(params.id) || S.agentById("doubao");
    const cfg = st.providerConfigs[agent.id];

    /* live：模型/密钥由 Muse 后端统一管理，前端只读展示 */
    if (API.isLive()) {
      root.innerHTML = `
        <div class="card">
          <div class="li-row1">
            <div class="avatar">${agent.avatar}</div>
            <div class="li-title">${U.esc(agent.displayName)}</div>
            <span class="tag ${agent.modelId && agent.modelId !== "未配置模型" ? "s-completed" : "s-cancelled"}">${agent.modelId && agent.modelId !== "未配置模型" ? "已配置" : "未配置"}</span>
          </div>
          <div class="li-row2" style="margin-top:6px">${U.esc(agent.roleTitle)} · 默认模型 ${U.esc(agent.modelId)}</div>
        </div>
        <div class="card">
          <div class="card-hd"><h3>模型配置（Muse 后端管理）</h3></div>
          <div class="kv"><span class="k">当前模型</span><span class="v">${U.esc(agent.modelId)}${agent.keyTail ? `（Key 尾号 ${U.esc(agent.keyTail)}）` : ""}</span></div>
          <div class="hint" style="line-height:1.8">
            · 已连接 Muse 后端：模型与 API Key 统一由后端保存（生产密管），前端不落 Key（PRD §11.6）。<br>
            · 后端 v0.1 尚未开放「配置/更换模型」接口，此处为只读视图；配置入口后续由后端补齐后再开放。<br>
            · 未配置模型的 Agent，实战模式不允许执行（PRD §4.1）；演习模式不受影响。
          </div>
        </div>
        <div class="card">
          <div class="card-hd"><h3>规则说明</h3></div>
          <div class="hint" style="line-height:1.8">
            · 测试连接：仅临时校验并拉取模型列表，<b>不保存</b> Key 与配置（PRD §5.2）。<br>
            · Key 仅在输入时短暂存在内存，不写入 localStorage / URL / 日志（PRD §5.4）。<br>
            · 清空配置：二次确认；历史调用记录保留。
          </div>
        </div>`;
      return;
    }

    root.innerHTML = `
      <div class="card">
        <div class="li-row1">
          <div class="avatar">${agent.avatar}</div>
          <div class="li-title">${U.esc(agent.displayName)}</div>
          <span class="tag ${cfg && cfg.configured ? "s-completed" : "s-cancelled"}">${cfg && cfg.configured ? "已配置" : "未配置"}</span>
        </div>
        <div class="li-row2" style="margin-top:6px">${U.esc(agent.roleTitle)} · 默认模型 ${U.esc(agent.modelId)}</div>
      </div>

      <div class="card">
        <div class="card-hd"><h3>API 配置</h3></div>
        <div class="field"><label>成员</label>
          <select class="select" id="cfg-agent">
            ${st.agents.map((a) => `<option value="${a.id}" ${a.id === agent.id ? "selected" : ""}>${U.esc(a.displayName)} · ${U.esc(a.roleTitle)}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>API 地址（Base URL）</label>
          <input class="input" id="cfg-url" placeholder="https://api.example.com/v1" value="${cfg && cfg.configured ? U.esc(cfg.baseUrl) : ""}" />
          <div class="hint">自定义地址仅允许 https；后端需做 SSRF 防护（PRD §5.4）</div>
        </div>
        <div class="field"><label>API Key</label>
          <input class="input" id="cfg-key" type="password" placeholder="${cfg && cfg.configured ? "已保存（" + cfg.keyMasked + "），重新录入可覆盖" : "sk-..."}" autocomplete="off" />
          <div class="hint">Key 仅在输入时短暂存在内存，不写入 localStorage / URL / 日志；服务器保存后不回显明文（PRD §5.4）</div>
        </div>
        <div class="field"><label>协议类型</label>
          <select class="select" id="cfg-protocol">
            <option value="openai-compatible">OpenAI-compatible</option>
            <option value="anthropic-compatible">Anthropic-compatible</option>
            <option value="custom-adapter">专用适配器</option>
          </select>
        </div>
        <div class="btn-row" style="margin-bottom:12px">
          <button class="btn ghost" id="btn-test">🔌 测试连接</button>
          <button class="btn" id="btn-save">保存配置</button>
        </div>
        ${cfg && cfg.configured ? `<button class="btn danger" id="btn-clear">清空配置</button>` : ""}
        <div id="test-result"></div>
      </div>

      <div class="card">
        <div class="card-hd"><h3>已保存模型列表</h3><span class="ph-sub">${cfg && cfg.configured ? "版本 v" + cfg.version + " · 更新于 " + cfg.lastTestAt : "未保存配置"}</span></div>
        ${cfg && cfg.configured && cfg.models.length
          ? cfg.models.map((m) => `<div class="pick-item ${m === cfg.modelId ? "on" : ""}" data-sel-model="${U.esc(m)}"><div class="pi-info"><div class="pi-name">${U.esc(m)}${m === cfg.modelId ? "（默认）" : ""}</div></div><div class="pi-radio"></div></div>`).join("")
          : EmptyState.render("🧩", "暂无模型列表", "测试连接后可查看并选择模型")}
      </div>

      <div class="card">
        <div class="card-hd"><h3>规则说明</h3></div>
        <div class="hint" style="line-height:1.8">
          · 测试连接：仅临时校验并拉取模型列表，<b>不保存</b> Key 与配置（PRD §5.2）。<br>
          · 保存配置：校验通过后持久化（原型阶段保存在当前会话内存，刷新后需重新录入）。<br>
          · 清空配置：二次确认，删除本地引用，历史调用记录保留。<br>
          · 未配置模型的 Agent，实战模式不允许执行（PRD §4.1）。
        </div>
      </div>
    `;

    document.getElementById("cfg-agent").addEventListener("change", (e) => { location.hash = "#/model-config/" + e.target.value; });

    document.getElementById("btn-test").addEventListener("click", () => {
      const box = document.getElementById("test-result");
      box.innerHTML = `<div class="loading"><span class="spin"></span>正在测试连接（演习演示，未真实请求）…</div>`;
      API.agents.providerTest(agent.id, {
        baseUrl: document.getElementById("cfg-url").value,
        apiKey: document.getElementById("cfg-key").value,
      }).then((r) => {
        if (!r.success) {
          box.innerHTML = `<div class="review-block">测试失败：${U.esc(r.error.message)}（request_id: ${r.request_id}）</div>`;
          Toast.show("测试连接失败", "err");
          return;
        }
        box.innerHTML = `
          <div class="precheck" style="margin:0 0 10px">✅ 连接成功（${r.data.latencyMs}ms）· 可用模型 ${r.data.models.length} 个<br>${U.esc(r.data.note)}</div>
          <div class="chips">${r.data.models.map((m) => `<button class="chip" data-test-model="${U.esc(m)}">${U.esc(m)}</button>`).join("")}</div>`;
        box.querySelectorAll("[data-test-model]").forEach((chip) => {
          chip.addEventListener("click", () => { chip.classList.toggle("on"); });
        });
        Toast.show("测试连接成功（演示数据）", "ok");
      });
    });

    document.getElementById("btn-save").addEventListener("click", () => {
      const url = document.getElementById("cfg-url").value.trim();
      const key = document.getElementById("cfg-key").value;
      const testModels = Array.from(document.querySelectorAll("[data-test-model].on")).map((c) => c.getAttribute("data-test-model"));
      API.agents.providerSave(agent.id, {
        baseUrl: url, apiKey: key, protocol: document.getElementById("cfg-protocol").value,
        modelId: testModels[0] || (cfg && cfg.modelId) || agent.modelId,
        models: testModels.length ? testModels : (cfg && cfg.models) || [],
      }).then((r) => {
        if (r.success) {
          Toast.show("配置已保存（演示会话内存）· Key 掩码 " + r.data.keyMasked, "ok");
          Pages.modelConfig.render(root, params);
        } else {
          Toast.show(r.error.message, "err");
        }
      });
    });

    if (document.getElementById("btn-clear")) {
      document.getElementById("btn-clear").addEventListener("click", () => {
        Modal.confirm({
          title: "清空配置",
          body: `确认清空 ${agent.displayName} 的 API 配置？清空后该成员在实战模式将无法执行，历史调用记录保留。`,
          okLabel: "确认清空", danger: true,
          onOk: () => {
            API.agents.providerClear(agent.id).then(() => {
              Toast.show("配置已清空", "ok");
              Pages.modelConfig.render(root, params);
            });
          },
        });
      });
    }

    root.querySelectorAll("[data-sel-model]").forEach((btn) => {
      btn.addEventListener("click", () => {
        API.agents.switchModel(agent.id, btn.getAttribute("data-sel-model")).then(() => {
          Toast.show("默认模型已更新（仅影响新任务）", "ok");
          Pages.modelConfig.render(root, params);
        });
      });
    });
  },
};
