/* ============================================================
 * mock-data.js — 演习模式种子数据（SIMULATION ONLY）
 * ------------------------------------------------------------
 * 本文件全部数据为演示用模拟数据：
 *   - 成员、模型、任务、统计均为演示值，不代表真实系统状态；
 *   - 演习模式不调用接口、不消耗 Token（PRD §4.1）；
 *   - 真实业务数据必须来自后端 API（契约见 app/api.js）。
 * ============================================================ */
const MockData = (function () {
  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (d) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const ago = (min) => fmt(new Date(Date.now() - min * 60000));

  /* ---------- 部门（PRD §2.2 示意组织） ---------- */
  const departments = [
    { id: "dept-tech", name: "技术部", directorAgentId: "codex", description: "负责技术方案、数据分析与工程实现" },
    { id: "dept-product", name: "产品部", directorAgentId: "claude", description: "负责产品策划、内容运营与本地化" },
    { id: "dept-biz", name: "业务部", directorAgentId: "antigravity", description: "负责业务情报、热点追踪与办公效率" },
  ];

  /* ---------- 成员（演示数据，可配置，勿硬编码为系统固定值） ---------- */
  const agents = [
    {
      id: "muse", displayName: "Muse", avatar: "🦉", departmentId: null, parentAgentId: null,
      roleTitle: "总经理", agentType: "manager", status: "active",
      skillTags: ["全局调度", "任务派发", "最终审核"],
      systemPrompt: "全局接收用户指令，创建任务、选择派发策略、审核总监汇总结果。",
      providerName: "Muse 控制台", modelId: "muse-hq-default", modelFamily: "总部默认模型",
      maxActiveTasks: 5, stats: { completed: 0, successRate: 0, avgMinutes: 0 },
    },
    {
      id: "codex", displayName: "Codex", avatar: "⚙️", departmentId: "dept-tech", parentAgentId: "muse",
      roleTitle: "技术总监", agentType: "director", status: "active",
      skillTags: ["技术方案", "工程评审", "任务拆分"],
      systemPrompt: "接收总经理派发的技术类任务，按技能与负载分派给下属，审核汇总后提交。",
      providerName: "OpenAI", modelId: "gpt-4o", modelFamily: "GPT",
      maxActiveTasks: 5, stats: { completed: 41, successRate: 96, avgMinutes: 26 },
    },
    {
      id: "gemini", displayName: "Gemini", avatar: "✨", departmentId: "dept-tech", parentAgentId: "codex",
      roleTitle: "高级多模态工程师", agentType: "employee", status: "active",
      skillTags: ["多模态", "图像理解", "代码生成"],
      systemPrompt: "处理图像、视频等多模态理解任务与高级工程实现。",
      providerName: "Google", modelId: "gemini-2.5-pro", modelFamily: "Gemini",
      maxActiveTasks: 5, stats: { completed: 38, successRate: 92, avgMinutes: 31 },
    },
    {
      id: "deepseek", displayName: "DeepSeek", avatar: "🐋", departmentId: "dept-tech", parentAgentId: "codex",
      roleTitle: "高级分析师", agentType: "employee", status: "active",
      skillTags: ["数据分析", "推理", "长文总结"],
      systemPrompt: "负责数据分析、深度推理与长文归纳总结。",
      providerName: "DeepSeek", modelId: "deepseek-v3", modelFamily: "DeepSeek",
      maxActiveTasks: 5, stats: { completed: 35, successRate: 94, avgMinutes: 22 },
    },
    {
      id: "claude", displayName: "Claude", avatar: "🎨", departmentId: "dept-product", parentAgentId: "muse",
      roleTitle: "产品总监", agentType: "director", status: "active",
      skillTags: ["产品策划", "内容策略", "文案"],
      systemPrompt: "接收产品与运营类任务，分派给下属执行，审核汇总后提交总经理。",
      providerName: "Anthropic", modelId: "claude-sonnet-4", modelFamily: "Claude",
      maxActiveTasks: 5, stats: { completed: 44, successRate: 97, avgMinutes: 19 },
    },
    {
      id: "doubao", displayName: "豆包", avatar: "🫘", departmentId: "dept-product", parentAgentId: "claude",
      roleTitle: "运营专员", agentType: "employee", status: "active",
      skillTags: ["内容运营", "社媒文案", "标题库"],
      systemPrompt: "负责内容运营、社媒文案与标题库整理。",
      providerName: "豆包大模型", modelId: "doubao-pro-256k", modelFamily: "Doubao",
      maxActiveTasks: 5, stats: { completed: 47, successRate: 98, avgMinutes: 15 },
    },
    {
      id: "qwen", displayName: "Qwen", avatar: "🀄", departmentId: "dept-product", parentAgentId: "claude",
      roleTitle: "中文本地化专员", agentType: "employee", status: "active",
      skillTags: ["本地化", "校对", "中文润色"],
      systemPrompt: "负责中文内容本地化、校对与润色。",
      providerName: "阿里云", modelId: "qwen-max", modelFamily: "Qwen",
      maxActiveTasks: 5, stats: { completed: 29, successRate: 95, avgMinutes: 17 },
    },
    {
      id: "antigravity", displayName: "Antigravity", avatar: "🌐", departmentId: "dept-biz", parentAgentId: "muse",
      roleTitle: "业务总监", agentType: "director", status: "active",
      skillTags: ["业务情报", "调研", "定价"],
      systemPrompt: "接收业务类任务，分派给下属执行，审核汇总后提交总经理。",
      providerName: "Google", modelId: "antigravity-pro", modelFamily: "Antigravity",
      maxActiveTasks: 5, stats: { completed: 33, successRate: 93, avgMinutes: 24 },
    },
    {
      id: "grok", displayName: "Grok", avatar: "⚡", departmentId: "dept-biz", parentAgentId: "antigravity",
      roleTitle: "热点情报专员", agentType: "employee", status: "active",
      skillTags: ["热点追踪", "翻译", "情报汇总"],
      systemPrompt: "负责热点情报追踪、外文内容翻译与情报汇总。",
      providerName: "xAI", modelId: "grok-4", modelFamily: "Grok",
      maxActiveTasks: 5, stats: { completed: 27, successRate: 90, avgMinutes: 20 },
    },
    {
      id: "workbuddy", displayName: "WorkBuddy", avatar: "📎", departmentId: "dept-biz", parentAgentId: "antigravity",
      roleTitle: "办公效率专员", agentType: "employee", status: "active",
      skillTags: ["办公自动化", "表格", "流程整理"],
      systemPrompt: "负责办公自动化、表格处理与流程文档整理。",
      providerName: "Anthropic", modelId: "claude-haiku", modelFamily: "Claude",
      maxActiveTasks: 5, stats: { completed: 31, successRate: 91, avgMinutes: 18 },
    },
  ];

  /* ---------- 快捷任务模板（PRD §3.2，演示样例） ---------- */
  const templates = [
    { id: "tpl-1", title: "微信支付开通指南", description: "整理个人/商家微信支付开通的完整步骤与注意事项。", acceptance: "步骤完整、覆盖个人与商家场景、标注常见问题。" },
    { id: "tpl-2", title: "爆款标题库整理", description: "收集并归纳指定赛道的高表现标题，输出分类标题库。", acceptance: "按主题分类、每条含结构说明、输出可复制表格。" },
    { id: "tpl-3", title: "闲鱼选品调研", description: "调研闲鱼平台近期热门品类与定价区间。", acceptance: "给出 3 个推荐品类、价格区间与依据。" },
    { id: "tpl-4", title: "TikTok 评论翻译", description: "翻译指定 TikTok 视频下的评论并归纳观点。", acceptance: "译文准确、按情感分类、附原文对照。" },
    { id: "tpl-5", title: "虚拟商品定价表", description: "整理常见虚拟商品（会员、素材、课程）的市场定价。", acceptance: "按品类分层定价、标注数据来源与更新日期。" },
  ];

  /* ---------- 任务（演示数据：覆盖各状态与两种派发路径） ---------- */
  const tasks = [
    /* 1. 总经理直派 → 员工 → 提交总经理 → 审核通过（完整闭环示例） */
    {
      id: "T-1001", batchId: null, parentTaskId: null,
      title: "微信支付开通指南", description: "整理微信支付开通的完整步骤与注意事项，供团队参考。",
      acceptanceCriteria: ["覆盖个人与商家两种场景", "标注常见问题与客服入口", "步骤可照做"],
      priority: "normal", executionMode: "simulation", dispatchMode: "direct",
      createdBy: "muse", assignedAgentId: "doubao", submittedToAgentId: "muse",
      status: "completed", dueAt: null, createdAt: ago(140), startedAt: ago(132), completedAt: ago(98),
      events: [
        { type: "created", text: "Muse 创建任务（总经理直派 → 豆包）", at: ago(140) },
        { type: "dispatched", text: "任务派发至豆包", at: ago(139) },
        { type: "accepted", text: "豆包已接单，派发人为总经理 Muse", at: ago(136) },
        { type: "running", text: "豆包开始执行（演习模式，未调用接口）", at: ago(134) },
        { type: "submitted", text: "豆包提交结果 v1，提交对象：总经理 Muse", at: ago(110) },
        { type: "reviewed", text: "Muse 审核通过（无需修改）", at: ago(98) },
      ],
      submissions: [
        {
          version: 1, agentId: "doubao", createdAt: ago(110),
          summary: "完成开通步骤整理，覆盖个人与商家场景，附常见问题清单。",
          content: "一、个人开通：1. 进入「我-服务-钱包」…\n二、商家开通：1. 提交营业执照与对公账户…\n三、常见问题：实名失败、费率说明、客服入口 95017。\n（演示内容：模拟执行产物）",
          selfCheck: { acceptanceCriteriaPassed: 3, acceptanceCriteriaTotal: 3, knownLimitations: [] },
        },
      ],
      reviews: [
        { submissionId: 1, decision: "approve", reviewerAgentId: "muse", comment: "内容完整，通过。", createdAt: ago(98) },
      ],
      invocations: [
        { attempt: 1, provider: "—", model: "—", status: "skipped", tokens: 0, cost: "¥0.00", latencyMs: 0, note: "演习模式：未调用接口、未消耗 Token" },
      ],
    },

    /* 2. 总经理指派总监 → 总监分派下属 → 汇总提交总经理（待审核示例） */
    {
      id: "T-1002", batchId: null, parentTaskId: null,
      title: "爆款标题库整理", description: "收集并归纳小红书/抖音爆款标题，输出分类标题库。",
      acceptanceCriteria: ["按主题分类", "每条标题包含结构说明", "输出可复制的表格"],
      priority: "high", executionMode: "simulation", dispatchMode: "director",
      createdBy: "muse", assignedAgentId: "claude", submittedToAgentId: "muse",
      status: "submitted", dueAt: null, createdAt: ago(85), startedAt: ago(80), completedAt: null,
      events: [
        { type: "created", text: "Muse 创建任务（总经理指派总监 Claude）", at: ago(85) },
        { type: "accepted", text: "Claude 接收父任务", at: ago(82) },
        { type: "running", text: "Claude 拆解任务并分派下属：豆包、Qwen", at: ago(80) },
        { type: "submitted", text: "子任务全部完成，Claude 汇总提交总经理 Muse", at: ago(12) },
      ],
      submissions: [
        {
          version: 1, agentId: "claude", createdAt: ago(12),
          summary: "汇总豆包、Qwen 两份交付，输出 60 条分类标题库。",
          content: "【汇总交付】\n- 子任务 T-1002-1（豆包）：小红书赛道 30 条\n- 子任务 T-1002-2（Qwen）：抖音赛道 30 条\n已合并为按主题分类的标题库表格。\n（演示内容：模拟执行产物）",
          selfCheck: { acceptanceCriteriaPassed: 3, acceptanceCriteriaTotal: 3, knownLimitations: ["标题样本为演示数据"] },
        },
      ],
      reviews: [],
      invocations: [
        { attempt: 1, provider: "—", model: "—", status: "skipped", tokens: 0, cost: "¥0.00", latencyMs: 0, note: "演习模式：未调用接口、未消耗 Token" },
      ],
    },
    {
      id: "T-1002-1", batchId: null, parentTaskId: "T-1002",
      title: "爆款标题库整理 · 小红书赛道", description: "收集小红书赛道爆款标题 30 条并归纳结构。",
      acceptanceCriteria: ["30 条样本", "归纳 5 类结构模板", "标注来源赛道"],
      priority: "high", executionMode: "simulation", dispatchMode: "director",
      createdBy: "claude", assignedAgentId: "doubao", submittedToAgentId: "claude",
      status: "completed", createdAt: ago(79), startedAt: ago(76), completedAt: ago(30),
      events: [
        { type: "created", text: "Claude 拆解父任务并创建子任务，派发至豆包", at: ago(79) },
        { type: "accepted", text: "豆包已接单，提交对象：总监 Claude", at: ago(76) },
        { type: "submitted", text: "豆包提交结果 v1", at: ago(32) },
        { type: "reviewed", text: "Claude 审核通过", at: ago(30) },
      ],
      submissions: [
        { version: 1, agentId: "doubao", createdAt: ago(32), summary: "小红书赛道标题库 30 条。", content: "【演示数据】数字清单型 8 条、悬念型 6 条、痛点型 6 条、对比型 5 条、场景型 5 条。", selfCheck: { acceptanceCriteriaPassed: 3, acceptanceCriteriaTotal: 3, knownLimitations: [] } },
      ],
      reviews: [{ submissionId: 1, decision: "approve", reviewerAgentId: "claude", comment: "通过。", createdAt: ago(30) }],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "skipped", tokens: 0, cost: "¥0.00", latencyMs: 0, note: "演习模式" }],
    },
    {
      id: "T-1002-2", batchId: null, parentTaskId: "T-1002",
      title: "爆款标题库整理 · 抖音赛道", description: "收集抖音赛道爆款标题 30 条并归纳结构。",
      acceptanceCriteria: ["30 条样本", "归纳 5 类结构模板", "标注来源赛道"],
      priority: "high", executionMode: "simulation", dispatchMode: "director",
      createdBy: "claude", assignedAgentId: "qwen", submittedToAgentId: "claude",
      status: "completed", createdAt: ago(79), startedAt: ago(76), completedAt: ago(28),
      events: [
        { type: "created", text: "Claude 拆解父任务并创建子任务，派发至 Qwen", at: ago(79) },
        { type: "accepted", text: "Qwen 已接单，提交对象：总监 Claude", at: ago(76) },
        { type: "submitted", text: "Qwen 提交结果 v1", at: ago(30) },
        { type: "reviewed", text: "Claude 审核通过", at: ago(28) },
      ],
      submissions: [
        { version: 1, agentId: "qwen", createdAt: ago(30), summary: "抖音赛道标题库 30 条。", content: "【演示数据】热梗型 7 条、提问型 6 条、数字型 6 条、反转型 6 条、口语型 5 条。", selfCheck: { acceptanceCriteriaPassed: 3, acceptanceCriteriaTotal: 3, knownLimitations: [] } },
      ],
      reviews: [{ submissionId: 1, decision: "approve", reviewerAgentId: "claude", comment: "通过。", createdAt: ago(28) }],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "skipped", tokens: 0, cost: "¥0.00", latencyMs: 0, note: "演习模式" }],
    },

    /* 3. 直派 · 执行中 */
    {
      id: "T-1003", batchId: null, parentTaskId: null,
      title: "闲鱼选品调研", description: "调研闲鱼平台近期热门品类与定价区间。",
      acceptanceCriteria: ["给出 3 个推荐品类", "价格区间", "依据说明"],
      priority: "normal", executionMode: "simulation", dispatchMode: "direct",
      createdBy: "muse", assignedAgentId: "deepseek", submittedToAgentId: "muse",
      status: "running", dueAt: null, createdAt: ago(26), startedAt: ago(22), completedAt: null,
      events: [
        { type: "created", text: "Muse 创建任务（总经理直派 → DeepSeek）", at: ago(26) },
        { type: "accepted", text: "DeepSeek 已接单，派发人为总经理 Muse", at: ago(26) },
        { type: "running", text: "DeepSeek 执行中（演习模式）", at: ago(22) },
      ],
      submissions: [], reviews: [],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "running", tokens: 0, cost: "¥0.00", latencyMs: null, note: "演习模式" }],
    },

    /* 4. 直派 · 受阻（等待用户补充信息） */
    {
      id: "T-1004", batchId: null, parentTaskId: null,
      title: "TikTok 评论翻译", description: "翻译指定 TikTok 视频下的评论并归纳观点。",
      acceptanceCriteria: ["译文准确", "按情感分类", "附原文对照"],
      priority: "normal", executionMode: "simulation", dispatchMode: "direct",
      createdBy: "muse", assignedAgentId: "grok", submittedToAgentId: "muse",
      status: "blocked", dueAt: null, createdAt: ago(50), startedAt: ago(45), completedAt: null,
      events: [
        { type: "created", text: "Muse 创建任务（总经理直派 → Grok）", at: ago(50) },
        { type: "accepted", text: "Grok 已接单", at: ago(47) },
        { type: "blocked", text: "Grok 受阻：缺少视频链接或评论原文，等待用户补充", at: ago(40) },
      ],
      submissions: [], reviews: [],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "blocked", tokens: 0, cost: "¥0.00", latencyMs: null, note: "等待外部依赖" }],
    },

    /* 5. 总监派发 · 子任务被退回修改（演示修订流程） */
    {
      id: "T-1005", batchId: null, parentTaskId: null,
      title: "虚拟商品定价表", description: "整理常见虚拟商品（会员、素材、课程）的市场定价。",
      acceptanceCriteria: ["按品类分层定价", "标注数据来源", "更新日期"],
      priority: "normal", executionMode: "simulation", dispatchMode: "director",
      createdBy: "muse", assignedAgentId: "antigravity", submittedToAgentId: "muse",
      status: "running", dueAt: null, createdAt: ago(66), startedAt: ago(60), completedAt: null,
      events: [
        { type: "created", text: "Muse 创建任务（总经理指派总监 Antigravity）", at: ago(66) },
        { type: "accepted", text: "Antigravity 接收父任务", at: ago(63) },
        { type: "running", text: "Antigravity 分派下属 WorkBuddy 执行", at: ago(60) },
      ],
      submissions: [], reviews: [],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "running", tokens: 0, cost: "¥0.00", latencyMs: null, note: "演习模式" }],
    },
    {
      id: "T-1005-1", batchId: null, parentTaskId: "T-1005",
      title: "虚拟商品定价表 · 数据收集", description: "收集虚拟商品定价数据并制表。",
      acceptanceCriteria: ["覆盖 5 个品类", "标注来源", "更新日期"],
      priority: "normal", executionMode: "simulation", dispatchMode: "director",
      createdBy: "antigravity", assignedAgentId: "workbuddy", submittedToAgentId: "antigravity",
      status: "revision_requested", createdAt: ago(59), startedAt: ago(56), completedAt: null,
      events: [
        { type: "created", text: "Antigravity 创建子任务，派发至 WorkBuddy", at: ago(59) },
        { type: "accepted", text: "WorkBuddy 已接单", at: ago(56) },
        { type: "submitted", text: "WorkBuddy 提交结果 v1", at: ago(20) },
        { type: "reviewed", text: "Antigravity 退回修改：缺少数据来源与更新日期，请补充", at: ago(8) },
      ],
      submissions: [
        { version: 1, agentId: "workbuddy", createdAt: ago(20), summary: "初步定价表。", content: "【演示数据】会员类、素材类、课程类三个品类的初步定价区间。", selfCheck: { acceptanceCriteriaPassed: 1, acceptanceCriteriaTotal: 3, knownLimitations: ["缺少来源与日期"] } },
      ],
      reviews: [{ submissionId: 1, decision: "revision", reviewerAgentId: "antigravity", comment: "缺少数据来源与更新日期，请补充后重新提交。", createdAt: ago(8) }],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "skipped", tokens: 0, cost: "¥0.00", latencyMs: 0, note: "演习模式" }],
    },

    /* 6. 直派 · 执行失败（演示失败与重试） */
    {
      id: "T-1006", batchId: null, parentTaskId: null,
      title: "竞品 API 价格对比", description: "对比三家大模型 API 的价格与限流策略。",
      acceptanceCriteria: ["三家对比表", "限流说明", "单位成本"],
      priority: "high", executionMode: "simulation", dispatchMode: "direct",
      createdBy: "muse", assignedAgentId: "gemini", submittedToAgentId: "muse",
      status: "failed", dueAt: null, createdAt: ago(90), startedAt: ago(84), completedAt: null,
      events: [
        { type: "created", text: "Muse 创建任务（总经理直派 → Gemini）", at: ago(90) },
        { type: "accepted", text: "Gemini 已接单", at: ago(87) },
        { type: "running", text: "Gemini 执行中（第 1 次尝试）", at: ago(84) },
        { type: "failed", text: "执行失败（模拟错误）：供应商请求超时，可点击重试", at: ago(75) },
      ],
      submissions: [], reviews: [],
      invocations: [{ attempt: 1, provider: "—", model: "—", status: "failed", tokens: 0, cost: "¥0.00", latencyMs: 30000, errorCode: "SIM_TIMEOUT", note: "演习模式模拟超时，仅作失败流程演示" }],
    },

    /* 7. 实战模式 · 已取消（演示实战标识与取消，后端未接入故无法真实执行） */
    {
      id: "T-1007", batchId: null, parentTaskId: null,
      title: "发布公告文案校对", description: "校对下周产品发布公告文案。",
      acceptanceCriteria: ["错别字为零", "语气一致"],
      priority: "normal", executionMode: "production", dispatchMode: "direct",
      createdBy: "muse", assignedAgentId: "qwen", submittedToAgentId: "muse",
      status: "cancelled", dueAt: null, createdAt: ago(120), startedAt: null, completedAt: null,
      events: [
        { type: "created", text: "Muse 创建实战任务（直派 → Qwen）", at: ago(120) },
        { type: "queued", text: "后端未接入，任务保持排队", at: ago(119) },
        { type: "cancelled", text: "Muse 取消任务（原因：后端服务未接入，暂不实战执行）", at: ago(30) },
      ],
      submissions: [], reviews: [],
      invocations: [],
    },

    /* 8. 一键批量派发（PRD §3.3-C 演示：三个部门各 2 单） */
    ...[
      ["T-2001", "技术部周报汇总", "dept-tech", "codex", "汇总本周技术部各成员工作并输出周报。", "覆盖全部成员", "包含下周计划"],
      ["T-2002", "接口文档巡检", "dept-tech", "codex", "巡检现有 API 文档与实现的一致性。", "列出不一致项", "给出修改建议"],
      ["T-2003", "产品 FAQ 整理", "dept-product", "claude", "整理产品常见问题与标准回复。", "20 条以上", "分类清晰"],
      ["T-2004", "新功能测试点清单", "dept-product", "claude", "为即将上线的新功能输出测试点清单。", "覆盖主流程", "覆盖异常分支"],
      ["T-2005", "客户案例收集", "dept-biz", "antigravity", "收集 5 个典型客户案例并提炼卖点。", "5 个案例", "含数据支撑"],
      ["T-2006", "竞品动态监控", "dept-biz", "antigravity", "监控本周竞品动态并输出简报。", "至少 3 家竞品", "标注来源"],
    ].map(([id, title, deptId, dirId, desc, ac1, ac2]) => ({
      id, batchId: "B-20261226", parentTaskId: null,
      title, description: desc + "（批量派发任务，演示数据）",
      acceptanceCriteria: [ac1, ac2],
      priority: "normal", executionMode: "simulation", dispatchMode: "director",
      createdBy: "muse", assignedAgentId: dirId, submittedToAgentId: "muse",
      status: "queued", dueAt: null, createdAt: ago(6), startedAt: null, completedAt: null,
      events: [
        { type: "created", text: "Muse 批量派发（批次 B-20261226，技术部 2 单 / 产品部 2 单 / 业务部 2 单）", at: ago(6) },
        { type: "queued", text: "任务进入总监队列，等待接单", at: ago(6) },
      ],
      submissions: [], reviews: [], invocations: [],
      _deptId: deptId,
    })),
  ];

  /* ---------- 总部统计（演示值；真实值由后端 /api/v1/metrics 计算） ---------- */
  const metrics = {
    todayDispatched: 8,
    totalCompleted: 23,
    pendingReview: 1,
    onlineAgents: 10,
    totalAgents: 10,
    sim: { dispatched: 8, completed: 23, cost: "¥0.00", tokens: 0 },
    prod: { dispatched: 1, completed: 0, cost: "¥0.00", tokens: 0 },
  };

  return { departments, agents, templates, tasks, metrics };
})();
