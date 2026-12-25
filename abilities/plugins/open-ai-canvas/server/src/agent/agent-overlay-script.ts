/**
 * 注入到画布页面里的虚拟光标（源码以字符串形式随 shim 一起发布）
 *
 * 为什么必须注入到页面里，而不是画在插件自己的 React 面板上：
 * 画布是**另一个 origin** 的 web 应用，插件 UI 看不见它的内部布局；而且同一份页面
 * 会在两个地方出现——活动栏里的 iframe、以及「在浏览器打开」后的系统浏览器。只有
 * 把 overlay 放进页面本身，两处才同时有光标，也不需要对坐标做任何跨窗口换算。
 *
 * 为什么能拿到准确位置：画布画布把每个节点的外层 div 标了 `data-node-id={node.id}`
 * （web-dist 里 canvas-node-*.js），元素在带平移/缩放的 world layer 内，所以
 * `getBoundingClientRect()` 直接给出屏幕坐标。overlay 只读这个矩形，不自己算变换。
 *
 * 这段 JS 没有构建步骤（宿主只下载 boot.mjs），所以必须是自包含的 ES5 风格字符串：
 * 不引入模块、不用模板字符串、不依赖页面框架。
 */

/** overlay 的固定路径：注入的 <script> 与路由都指这里。 */
export const OVERLAY_PATH = "/__canvas/agent/overlay.js";

/** 注入标记：重复托管同一份 index.html 时不能叠出两个光标。 */
export const OVERLAY_MARKER = "data-open-ai-canvas-agent-overlay";

const SCRIPT = `(function () {
  "use strict";
  var w = window;
  if (w.__openAiCanvasAgentOverlay) return;
  w.__openAiCanvasAgentOverlay = true;
  try {
    if (w.localStorage && w.localStorage.getItem("openAiCanvas.agentCursor") === "off") return;
  } catch (e) {}

  var reduced = !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var host = null;
  var shadow = null;
  var cursorEl = null;
  var rippleLayer = null;
  var hudEl = null;
  var curX = 0;
  var curY = 0;
  var targetX = 0;
  var targetY = 0;
  // 人味移动：从起点到终点沿一条微弯的曲线，缓入缓出，而不是直线匀速。
  var startX = 0;
  var startY = 0;
  var startTime = 0;
  var moveDuration = 420;
  var ctrlX = 0;
  var ctrlY = 0;
  var pressing = false;
  var placed = false;
  var lastEventAt = 0;
  var frame = 0;
  var hudTimer = 0;
  // 用户自己在用鼠标时不画虚拟指针：两个指针同屏只会互相干扰。
  var userActiveUntil = 0;
  var idleTimer = 0;
  var dockEl = null;
  var dockText = null;
  var dockSteps = null;
  var dockTitle = null;
  var dockFollow = true;
  var dockCollapsed = false;
  // 用户在底部 dock 上点了「接管」：暂停智能体控制、把页面交还给人；再点一次交还控制。
  var userTakeover = false;
  // 用户点了「终止任务」：本页停止执行并隐藏 dock，直到收到新的控制指令。
  var stoppedByUser = false;
  var lastClickAt = 0;
  var stepCount = 0;
  // 活动栏内嵌：画布在 /__canvas/open 外壳页里，外壳页又在宿主的活动栏 iframe 里（三层）；
  // 外部浏览器打开同一个外壳页时只有两层。用 parent !== top 区分，而不是只看 !== top。
  var embedded = false;
  try { embedded = w.self !== w.top && w.parent !== w.top; } catch (e) { embedded = true; }
  var controlPolicy = { controlTab: true, controlExternal: true, active: false };
  var viewerCounts = { tab: 0, external: 0 };
  var surfaceEl = null;
  var surfaceBadge = null;
  var surfaceTimer = 0;
  var snapshotNodes = {};
  var snapshotSeq = 0;
  var shieldEl = null;
  var agentActive = false;

  function postResult(commandId, result) {
    if (!commandId) return;
    try {
      fetch("/__canvas/agent/command-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: commandId, result: result }),
      }).catch(function () {});
    } catch (e) {}
  }

  function elementLabelOf(node) {
    var text = (node.textContent || "").trim();
    if (text) return text.replace(/\s+/g, " ").slice(0, 80);
    var attr = node.getAttribute("aria-label") || node.getAttribute("title") || node.getAttribute("alt") || node.getAttribute("placeholder") || "";
    return String(attr).trim().slice(0, 80);
  }

  function isVisibleRect(rect) {
    return rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.right >= 0 && rect.top <= w.innerHeight && rect.left <= w.innerWidth;
  }

  /**
   * 页面快照：把可见的可交互元素整理成带稳定 ref 的列表（参考 ego 的 snapshot + @ref）。
   * Agent 用 ref 点击，不再依赖文本猜测；下一次快照会重建映射，旧的 ref 明确失效。
   */
  function collectInteractive() {
    snapshotSeq += 1;
    snapshotNodes = {};
    var next = 0;
    var elements = [];
    var nodes = document.querySelectorAll(
      'button, a, input, textarea, select, [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [contenteditable="true"]'
    );
    for (var i = 0; i < nodes.length && elements.length < 160; i += 1) {
      var node = nodes[i];
      var rect = node.getBoundingClientRect();
      if (!isVisibleRect(rect)) continue;
      var style = w.getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none" || style.pointerEvents === "none") continue;
      next += 1;
      var ref = "e" + next;
      snapshotNodes[ref] = node;
      elements.push({
        ref: ref,
        tag: node.tagName.toLowerCase(),
        role: node.getAttribute("role") || node.tagName.toLowerCase(),
        name: elementLabelOf(node),
        rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
        inViewport: true,
        disabled: Boolean(node.disabled) || node.getAttribute("aria-disabled") === "true",
      });
    }
    return {
      canvasId: shownCanvasId(),
      path: w.location.pathname,
      title: document.title,
      snapshotId: snapshotSeq,
      elements: elements,
    };
  }

  function waitCondition(command) {
    // 之前这里每次轮询（150ms）都先做一次全页 querySelectorAll(div, span, ...)，
    // 哪怕调用方给的是 ref/selector；大画布上一次就要几十毫秒，轮询一开宿主就卡住。
    // 现在只在真的需要按文本猜时才查，并且 findByText 本身已换成不触发布局的文本读取。
    var found = null;
    if (command.ref) {
      found = snapshotNodes[command.ref] || null;
      if (found && !document.body.contains(found)) found = null;
    } else if (command.selector) {
      try { found = document.querySelector(String(command.selector)); } catch (e) { found = null; }
    } else if (command.text) {
      found = findByText(command.text);
    }
    if (!found) return { matched: false, satisfied: command.state === "hidden" };
    var rect = found.getBoundingClientRect();
    var visible = isVisibleRect(rect);
    var state = command.state || "visible";
    if (state === "hidden") return { matched: true, satisfied: !visible, node: found };
    if (state === "enabled") return { matched: true, satisfied: visible && !found.disabled && found.getAttribute("aria-disabled") !== "true", node: found };
    if (state === "disabled") return { matched: true, satisfied: Boolean(found.disabled) || found.getAttribute("aria-disabled") === "true", node: found };
    return { matched: true, satisfied: visible, node: found };
  }

  function doScroll(command) {
    function centerNode(node) {
      if (!node) return false;
      try { node.scrollIntoView({ block: "center", inline: "center" }); } catch (e) {}
      var rect = node.getBoundingClientRect();
      return isVisibleRect(rect);
    }
    if (command.toRef) {
      var node = snapshotNodes[command.toRef];
      centerNode(node);
      var r = node ? node.getBoundingClientRect() : null;
      return { ok: Boolean(node), rect: r ? { x: Math.round(r.left), y: Math.round(r.top) } : null };
    }
    if (command.toNodeId) {
      var n = document.querySelector('[data-node-id="' + String(command.toNodeId).replace(/"/g, "") + '"]');
      if (n && !isVisibleRect(n.getBoundingClientRect())) runFit();
      centerNode(n);
      return { ok: Boolean(n) };
    }
    var dx = Number(command.dx || 0);
    var dy = Number(command.dy || 0);
    try {
      var el = document.elementFromPoint(Math.round(w.innerWidth / 2), Math.round(w.innerHeight / 2)) || w;
      el.dispatchEvent(new w.WheelEvent("wheel", { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true, clientX: w.innerWidth / 2, clientY: w.innerHeight / 2 }));
      w.scrollBy(dx, dy);
    } catch (e) {}
    return { ok: true, scrollY: w.scrollY, scrollX: w.scrollX };
  }

  function doKeyboard(command) {
    var target = null;
    if (command.ref) target = snapshotNodes[command.ref] || null;
    if (!target && command.selector) {
      try { target = document.querySelector(String(command.selector)); } catch (e) { target = null; }
    }
    if (!target) target = document.activeElement || document.body;
    try { if (target && typeof target.focus === "function") target.focus(); } catch (e) {}
    if (command.mode === "type") {
      var text = String(command.text || "");
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        var proto = target.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
        var setter = Object.getOwnPropertyDescriptor(proto, "value");
        if (setter && setter.set) setter.set.call(target, text);
        else target.value = text;
        target.dispatchEvent(new w.Event("input", { bubbles: true }));
        return { ok: true, typed: text.length };
      }
      if (target && target.isContentEditable) {
        target.textContent = text;
        target.dispatchEvent(new w.InputEvent("input", { bubbles: true }));
        return { ok: true, typed: text.length };
      }
      return { ok: false, error: "target-not-editable" };
    }
    var key = String(command.key || "");
    if (!key) return { ok: false, error: "key-required" };
    var keyTarget = (command.selector || command.ref) ? target : (document.activeElement || w);
    var eventTarget = command.selector || command.ref ? target : w;
    var init = { key: key, bubbles: true, cancelable: true };
    try {
      eventTarget.dispatchEvent(new w.KeyboardEvent("keydown", init));
      eventTarget.dispatchEvent(new w.KeyboardEvent("keyup", init));
    } catch (e) {}
    return { ok: true, key: key };
  }


  var TOOL_LABELS = {
    add_node: "新增节点", update_node: "修改节点", delete_node: "删除节点", duplicate_node: "复制节点",
    connect_nodes: "连线", delete_connection: "删除连线", list_connections: "查看连线",
    apply_workflow: "套用工作流", apply_operations: "批量操作", export_workflow: "导出工作流",
    run_generation: "执行生成", run_nodes: "顺序生成", wait_for_task: "等待任务", get_task: "查看任务",
    cancel_task: "取消任务", list_canvas_projects: "查看画布列表", get_canvas_project: "读取画布",
    create_canvas_project: "新建画布", delete_canvas_project: "删除画布",
    list_node_types: "查看节点类型", get_node_schema: "查看节点结构",
    focus_canvas_node: "定位节点", click_canvas: "点击页面", get_canvas_snapshot: "读取画布快照",
    get_canvas_state: "读取画布状态", list_canvas_models: "查看可用模型", get_account_quota: "查看额度",
    get_sync_status: "查看同步状态", share_canvas: "分享画布", list_workspace_projects: "查看工作区",
    list_workspace_units: "查看单元", list_assets: "查看素材", list_skills: "查看技能",
    get_skill: "读取技能", list_skill_files: "查看技能文件", read_skill_file: "读取技能文件",
    search_skill_files: "搜索技能", list_added_skills: "查看已加技能", set_skill_added: "增删技能",
    list_skill_presets: "查看技能预设"
  };

  function toolNameZh(tool) {
    return TOOL_LABELS[tool] || "画布操作";
  }

  function hitTest(x, y) {
    // 操控锁定时页面盖着交互盾；命中测试要把盾临时让开，否则 elementFromPoint 会命中盾本身。
    if (!shieldEl) return document.elementFromPoint(x, y);
    var prev = shieldEl.style.pointerEvents;
    shieldEl.style.pointerEvents = "none";
    var el = document.elementFromPoint(x, y);
    shieldEl.style.pointerEvents = prev;
    return el;
  }

  function setInteractionLock(locked) {
    if (!shieldEl) return;
    shieldEl.style.display = locked ? "block" : "none";
  }

  function box(style, html) {
    var el = document.createElement("div");
    el.style.cssText = style;
    if (html) el.innerHTML = html;
    return el;
  }

  function mount() {
    if (host) return;
    host = box("position:fixed;inset:0;z-index:2147483000;pointer-events:none;");
    host.setAttribute("aria-hidden", "true");
    shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

    var styleEl = document.createElement("style");
    styleEl.textContent =
      "@keyframes oac-surface-breathe{0%,100%{opacity:.55}50%{opacity:.95}}" +
      "@keyframes oac-dot-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.72);opacity:.45}}";
    shadow.appendChild(styleEl);

    // 智能体接管表面：整页青色描边 + 呼吸光晕 + 顶部徽标，表示「这一页正被智能体操作」。
    surfaceEl = box(
      "position:absolute;inset:0;pointer-events:none;border:2px solid rgba(34,211,238,.55);" +
        "box-shadow:inset 0 0 0 1px rgba(34,211,238,.18),inset 0 0 38px rgba(34,211,238,.10);" +
        "opacity:0;transition:opacity .35s ease;"
    );
    surfaceBadge = box(
      "position:absolute;top:12px;left:50%;transform:translate(-50%,-8px);pointer-events:none;" +
        "display:flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;" +
        "background:rgba(9,14,24,.86);color:#e0f2fe;border:1px solid rgba(34,211,238,.45);" +
        "box-shadow:0 8px 22px rgba(0,0,0,.35);font:12px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;" +
        "opacity:0;transition:opacity .25s ease,transform .25s ease;white-space:nowrap;",
      '<span style="width:7px;height:7px;border-radius:99px;background:#22d3ee;box-shadow:0 0 8px #22d3ee;animation:oac-dot-pulse 1.4s ease-in-out infinite;"></span>' +
        '<span>影策智能体正在操作</span>'
    );
    surfaceEl.appendChild(surfaceBadge);

    // 交互盾：智能体操控期间挡住人类对页面的点击/滚轮；取消跟随（暂停）后才允许操作。
    shieldEl = box("position:absolute;inset:0;display:none;pointer-events:auto;cursor:not-allowed;background:transparent;");
    var blockUser = function (event) {
      if (dockFollow) {
        event.preventDefault();
        event.stopPropagation();
        hud("影策智能体正在操作；点底部「接管」后可手动操作");
      }
    };
    ["pointerdown", "mousedown", "click", "dblclick", "contextmenu", "wheel", "touchstart"].forEach(function (name) {
      shieldEl.addEventListener(name, blockUser, { passive: false, capture: true });
    });

    rippleLayer = box("position:absolute;inset:0;");
    cursorEl = box(
      "position:absolute;left:0;top:0;width:28px;height:28px;opacity:0;" +
        "transform:translate3d(-4000px,-4000px,0);will-change:transform;" +
        "filter:drop-shadow(0 3px 6px rgba(0,0,0,.55)) drop-shadow(0 0 2px rgba(255,255,255,.9));",
      '<svg width="28" height="28" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M4.8 2.8 19.2 12.6l-6.6 1-3.5 6.4L4.8 2.8Z" fill="#0ea5e9" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>' +
        "</svg>"
    );
    hudEl = box(
      "position:absolute;left:0;top:0;max-width:min(320px,64vw);padding:5px 10px;border-radius:999px;" +
        "background:rgba(17,17,17,.86);color:#ffffff;opacity:0;" +
        "font:12px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;" +
        "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" +
        "box-shadow:0 4px 14px rgba(0,0,0,.28);transform:translate3d(-4000px,-4000px,0);" +
        "transition:opacity .18s ease;"
    );

    dockEl = box(
      "position:absolute;left:50%;bottom:18px;transform:translateX(-50%) translateY(6px);display:none;" +
        "align-items:center;gap:8px;width:auto;max-width:min(460px,calc(100vw - 24px));min-width:0;" +
        "padding:7px 8px 7px 10px;border-radius:16px;" +
        "background:#0b0d12;color:#f8fafc;" +
        "border:1px solid rgba(255,255,255,.10);" +
        "box-shadow:0 18px 48px rgba(0,0,0,.45),0 0 0 1px rgba(0,0,0,.5);" +
        "font:12px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;" +
        "pointer-events:auto;user-select:none;transition:opacity .2s ease,transform .2s ease;opacity:0;"
    );
    dockEl.innerHTML =
      '<span style="width:22px;height:22px;border-radius:7px;background:rgba(59,130,246,.18);display:grid;place-items:center;flex:0 0 auto;">' +
        '<span data-dot style="width:7px;height:7px;border-radius:99px;background:#60a5fa;box-shadow:0 0 8px #60a5fa;display:block;"></span>' +
      '</span>' +
      '<span style="display:flex;min-width:0;flex:1 1 auto;flex-direction:column;gap:0;">' +
        '<span data-title style="font-weight:650;font-size:12px;white-space:nowrap;">正在控制</span>' +
        '<span data-text style="color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:240px;font-size:11px;"></span>' +
      '</span>' +
      '<span data-steps style="color:#64748b;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:10.5px;flex:0 0 auto;"></span>' +
      '<button data-takeover type="button" style="cursor:pointer;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.10);color:#f8fafc;border-radius:999px;padding:4px 10px;font:11.5px/1.25 inherit;font-weight:600;white-space:nowrap;flex:0 0 auto;">接管</button>' +
      '<button data-stop type="button" style="cursor:pointer;border:1px solid rgba(248,113,113,.45);background:rgba(239,68,68,.16);color:#fecaca;border-radius:999px;padding:4px 10px;font:11.5px/1.25 inherit;font-weight:600;white-space:nowrap;flex:0 0 auto;">终止任务</button>';
    dockText = dockEl.querySelector("[data-text]");
    dockSteps = dockEl.querySelector("[data-steps]");
    dockTitle = dockEl.querySelector("[data-title]");
    var takeoverBtn = dockEl.querySelector("[data-takeover]");
    var stopBtn = dockEl.querySelector("[data-stop]");
    if (takeoverBtn) takeoverBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (!canControl()) {
        postPolicyEnable();
        return;
      }
      var nextMode = userTakeover ? "resume" : "takeover";
      postAgentControl(nextMode);
    });
    if (stopBtn) stopBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      postAgentControl("stop");
    });
    shadow.appendChild(surfaceEl);
    shadow.appendChild(rippleLayer);
    shadow.appendChild(shieldEl);
    shadow.appendChild(dockEl);
    shadow.appendChild(cursorEl);
    shadow.appendChild(hudEl);
    document.documentElement.appendChild(host);
    watchUserInput();
  }

  function postAgentControl(action) {
    try {
      fetch("/__canvas/agent/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action }),
      }).catch(function () {});
    } catch (e) {}
    applyControl(action === "takeover" ? "takeover" : action);
  }

  function postPolicyEnable() {
    try {
      fetch("/__canvas/agent/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ controlTab: true, controlExternal: true }),
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data) return;
          controlPolicy.controlTab = data.controlTab !== false;
          controlPolicy.controlExternal = data.controlExternal !== false;
          applyPolicyUi();
        })
        .catch(function () {});
    } catch (e) {}
  }

  function applyControl(mode) {
    if (mode === "stop") {
      stoppedByUser = true;
      agentActive = false;
      dockFollow = false;
      setInteractionLock(false);
      if (dockEl) { dockEl.style.opacity = "0"; dockEl.style.display = "none"; }
      if (surfaceEl) { surfaceEl.style.opacity = "0"; surfaceEl.style.animation = ""; }
      if (surfaceBadge) { surfaceBadge.style.opacity = "0"; }
      if (cursorEl) cursorEl.style.opacity = "0";
      if (hudEl) hudEl.style.opacity = "0";
      return;
    }
    if (mode === "takeover") {
      userTakeover = true;
      stoppedByUser = false;
      dockFollow = false;
      setInteractionLock(false);
      if (dockTitle) dockTitle.textContent = "你已接管";
      var takeBtn = dockEl && dockEl.querySelector("[data-takeover]");
      if (takeBtn) {
        takeBtn.textContent = "交还控制";
        takeBtn.style.background = "rgba(96,165,250,.22)";
        takeBtn.style.borderColor = "rgba(96,165,250,.55)";
      }
      return;
    }
    if (mode === "resume") {
      userTakeover = false;
      stoppedByUser = false;
      dockFollow = true;
      refreshPolicy();
      return;
    }
  }

  /** 智能体回合结束：收起 dock / 交互盾 / 光标，绝不把页面继续锁住。 */
  function deactivateAgent() {
    agentActive = false;
    setInteractionLock(false);
    if (surfaceTimer) { clearTimeout(surfaceTimer); surfaceTimer = null; }
    if (dockEl) { dockEl.style.opacity = "0"; dockEl.style.display = "none"; }
    if (surfaceEl) { surfaceEl.style.opacity = "0"; surfaceEl.style.animation = ""; }
    if (surfaceBadge) { surfaceBadge.style.opacity = "0"; }
    if (cursorEl) cursorEl.style.opacity = "0";
    if (hudEl) hudEl.style.opacity = "0";
  }

  /** 策略变化/回合状态变化后的界面反应。 */
  function applyPolicyUi() {
    mount();
    var takeBtn = dockEl && dockEl.querySelector("[data-takeover]");
    if (!canControl()) {
      // 关闭操控后仍保留可恢复入口，但绝不锁页面。
      deactivateAgent();
      resetTakeoverButton(takeBtn, "恢复操控", "rgba(96,165,250,.22)", "rgba(96,165,250,.55)");
      if (dockTitle) dockTitle.textContent = "智能体操控已暂停";
      if (dockText) dockText.textContent = "已暂停。点右侧「恢复操控」或在影策侧栏重新开启。";
      if (dockSteps) dockSteps.textContent = "";
      if (dockEl) {
        dockEl.style.display = "flex";
        dockEl.style.opacity = "1";
      }
      return;
    }
    if (stoppedByUser) {
      deactivateAgent();
      return;
    }
    // 权威 active 来自 shim：没有在跑的工具调用就立刻解除接管与交互盾。
    if (controlPolicy.active && !agentActive) {
      markAgentActive();
    } else if (!controlPolicy.active && agentActive) {
      agentActive = false;
    }
    if (!agentActive) {
      userTakeover = false;
      deactivateAgent();
      return;
    }
    if (takeBtn) {
      if (userTakeover) resetTakeoverButton(takeBtn, "交还控制", "rgba(96,165,250,.22)", "rgba(96,165,250,.55)");
      else resetTakeoverButton(takeBtn, "接管", "rgba(255,255,255,.10)", "rgba(255,255,255,.22)");
    }
    setInteractionLock(dockFollow && agentActive && !userTakeover);
    if (dockTitle) dockTitle.textContent = userTakeover ? "你已接管" : "正在控制";
    if (dockText && (!dockText.textContent || dockText.textContent.indexOf("已暂停") === 0 || dockText.textContent.indexOf("等待智能体") === 0)) {
      dockText.textContent = "智能体操作进行中…";
    }
    if (dockEl) {
      dockEl.style.display = "flex";
      w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
    }
  }

  function resetTakeoverButton(btn, text, bg, border) {
    if (!btn) return;
    btn.textContent = text;
    btn.style.background = bg;
    btn.style.borderColor = border;
  }

  function markAgentActive() {
    if (stoppedByUser) return;
    mount();
    agentActive = true;
    if (dockTitle) dockTitle.textContent = userTakeover ? "你已接管" : "正在控制";
    if (dockText && !userTakeover) dockText.textContent = "智能体操作进行中…";
    if (dockEl && dockEl.style.display !== "flex") {
      dockEl.style.display = "flex";
      w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
    }
    setInteractionLock(dockFollow && !userTakeover);
    if (!surfaceEl) return;
    surfaceEl.style.opacity = "1";
    if (surfaceBadge) {
      surfaceBadge.style.opacity = "1";
      surfaceBadge.style.transform = "translate(-50%,0)";
    }
    surfaceEl.style.animation = "oac-surface-breathe 2.6s ease-in-out infinite";
    if (surfaceTimer) clearTimeout(surfaceTimer);
    surfaceTimer = w.setTimeout(function () {
      if (!surfaceEl) return;
      surfaceEl.style.opacity = "0";
      surfaceEl.style.animation = "";
      if (surfaceBadge) {
        surfaceBadge.style.opacity = "0";
        surfaceBadge.style.transform = "translate(-50%,-8px)";
      }
    }, 9000);
  }

  function canControl() {
    // 两个面各自独立开关：活动栏内嵌页 / 外部浏览器分别决定是否执行点击与定位。
    return embedded ? controlPolicy.controlTab !== false : controlPolicy.controlExternal !== false;
  }

  function refreshPolicy() {
    try {
      fetch("/__canvas/agent/policy", { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data) return;
          if (typeof data.controlTab === "boolean") controlPolicy.controlTab = data.controlTab;
          if (typeof data.controlExternal === "boolean") controlPolicy.controlExternal = data.controlExternal;
          if (typeof data.active === "boolean") controlPolicy.active = data.active;
          if (!controlPolicy.active) {
            // 回合已经结束：终止标记与接管态都归零，下一次对话仍能正常接管。
            if (stoppedByUser) stoppedByUser = false;
            if (userTakeover) userTakeover = false;
          }
          if (data.viewers) {
            viewerCounts.tab = Number(data.viewers.tab || 0);
            viewerCounts.external = Number(data.viewers.external || 0);
          }
          applyPolicyUi();
        })
        .catch(function () {});
    } catch (e) {}
  }

  function paint() {
    frame = 0;
    if (!placed) return;
    if (reduced) {
      curX = targetX;
      curY = targetY;
    } else {
      var now = Date.now();
      var t = Math.min(1, (now - startTime) / moveDuration);
      // 缓入缓出，前段稍慢、中途加速、末段减速——像真的把鼠标移过去。
      var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var inv = 1 - eased;
      // 二次贝塞尔：起点 → 控制点 → 终点，控制点带一点横向偏移形成弧线。
      curX = inv * inv * startX + 2 * inv * eased * ctrlX + eased * eased * targetX;
      curY = inv * inv * startY + 2 * inv * eased * ctrlY + eased * eased * targetY;
      if (t < 1) frame = w.requestAnimationFrame(paint);
      else { curX = targetX; curY = targetY; }
    }
    cursorEl.style.transform =
      "translate3d(" + curX + "px," + curY + "px,0) scale(" + (pressing ? 0.82 : 1) + ")";
    hudEl.style.transform = "translate3d(" + (curX + 18) + "px," + (curY + 20) + "px,0)";
  }

  /** 点击时的按下-回弹：让观看者看出“真的按了一下”，而不是只闪一圈。 */
  function pressCursor() {
    if (!cursorEl) return;
    pressing = true;
    if (!frame && placed) {
      cursorEl.style.transform =
        "translate3d(" + curX + "px," + curY + "px,0) scale(0.82)";
    }
    w.setTimeout(function () {
      pressing = false;
      if (cursorEl) {
        cursorEl.style.transform =
          "translate3d(" + curX + "px," + curY + "px,0) scale(1)";
      }
    }, 140);
  }

  /**
   * 让 iframe 里的画布用上和顶层窗口同一套存储。
   *
   * 活动栏里的画布是「第三方 iframe」：Chrome 从 115 起按顶层站点分区
   * localStorage / cookie，于是用户在外部浏览器登录过，回到面板里仍然看到登录框——
   * 不是没登录，是存储被分成了两份。
   *
   * Storage Access API 就是浏览器为这种场景留的口子：必须在用户手势里调用。
   * 这里在首次真实点击后请求一次，失败就静默放弃（Safari 不允许，也不能伪造手势）。
   */
  function ensureStorageAccess() {
    try {
      if (!document.requestStorageAccess) return;
      var ask = function () {
        document.requestStorageAccess().catch(function () {});
      };
      if (document.hasStorageAccess) {
        document.hasStorageAccess().then(function (granted) {
          if (!granted) ask();
        }).catch(ask);
      }
    } catch (e) {}
  }

  // 用户动鼠标就暂时收起虚拟指针；停手一会儿再露出来，并能立刻接着跟随。
  function watchUserInput() {
    var hide = function (event) {
      if (event && event.isTrusted === false) return; // 自己合成的事件不算用户
      // 操控锁定（跟随中）时人类的移动不算「抢回控制」：光标继续保持可见并显示锁提示。
      if (dockFollow && agentActive) return;
      userActiveUntil = Date.now() + 1600;
      if (cursorEl && cursorEl.style.opacity !== "0") cursorEl.style.opacity = "0";
      if (idleTimer) return; // 已经在计时：指针已隐藏，不用每个 pointermove 重置定时器
      idleTimer = w.setTimeout(function () {
        idleTimer = 0;
        if (!placed || !cursorEl) return;
        if (Date.now() < userActiveUntil) {
          // 期间仍有移动，稍后再检查
          idleTimer = w.setTimeout(function () { idleTimer = 0; if (placed && cursorEl && Date.now() >= userActiveUntil) cursorEl.style.opacity = "1"; }, Math.max(50, userActiveUntil - Date.now()));
          return;
        }
        cursorEl.style.opacity = "1";
      }, 1700);
    };
    ["pointermove", "pointerdown", "wheel", "keydown"].forEach(function (name) {
      w.addEventListener(name, hide, { passive: true, capture: true });
    });
    // 登录态要在用户的真实点击里争取；只听一次动作就够，重复请求浏览器会直接拒绝。
    ["pointerdown", "click"].forEach(function (name) {
      w.addEventListener(name, function once(event) {
        if (event && event.isTrusted === false) return;
        ensureStorageAccess();
        w.removeEventListener(name, once, true);
      }, { passive: true, capture: true });
    });
  }

  function moveTo(x, y) {
    mount();
    lastEventAt = Date.now();
    if (!placed) {
      curX = x;
      curY = y;
      placed = true;
      cursorEl.style.opacity = "1";
    }
    // 用户刚动过鼠标时不抢注意力——但要记住位置，等他一停手就跟上。
    cursorEl.style.opacity = Date.now() < userActiveUntil ? "0" : "1";
    var dx = x - curX;
    var dy = y - curY;
    var dist = Math.sqrt(dx * dx + dy * dy);
    startX = curX;
    startY = curY;
    targetX = x;
    targetY = y;
    if (reduced || dist < 3) {
      curX = x;
      curY = y;
      if (!frame) frame = w.requestAnimationFrame(paint);
      return;
    }
    // 控制点取中点向法线方向偏一点：离得越远弧度越明显，但不超过距离的 12%。
    var bend = Math.min(90, dist * 0.12) * (dy >= 0 ? 1 : -1);
    ctrlX = (curX + x) / 2 - (dy / dist) * bend;
    ctrlY = (curY + y) / 2 + (dx / dist) * bend;
    moveDuration = Math.max(260, Math.min(720, 180 + dist * 0.55));
    startTime = Date.now();
    if (!frame) frame = w.requestAnimationFrame(paint);
  }

  function dockShow(text) {
    if (!dockEl) return;
    if (dockTitle) dockTitle.textContent = userTakeover ? "你已接管" : "正在控制";
    if (dockText) dockText.textContent = text;
    if (dockSteps) dockSteps.textContent = "";
    dockEl.style.display = "flex";
    w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
  }

  function hud(text) {
    if (!hudEl) return;
    if (dockText) dockText.textContent = text;
    if (dockSteps) dockSteps.textContent = stepCount > 0 ? "第 " + stepCount + " 步" : "";
    if (dockEl && dockEl.style.display === "none") {
      dockEl.style.display = "flex";
      w.requestAnimationFrame(function () { dockEl.style.opacity = "1"; });
    }
    if (dockFollow) hudEl.textContent = text;
    hudEl.style.opacity = "1";
    clearTimeout(hudTimer);
    hudTimer = w.setTimeout(function () {
      hudEl.style.opacity = "0";
    }, 2600);
  }

  function ripple(x, y, ok) {
    if (!rippleLayer) return;
    var color = ok === false ? "#f87171" : "#22d3ee";
    var dot = box(
      "position:absolute;left:0;top:0;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:999px;" +
        "border:2px solid " + color + ";opacity:.95;" +
        "transform:translate3d(" + x + "px," + y + "px,0) scale(.4);" +
        "transition:transform .52s cubic-bezier(.22,.61,.36,1),opacity .52s ease;"
    );
    rippleLayer.appendChild(dot);
    w.requestAnimationFrame(function () {
      dot.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(2.4)";
      dot.style.opacity = "0";
    });
    w.setTimeout(function () {
      if (dot.parentNode) dot.parentNode.removeChild(dot);
    }, 620);
  }

  // 圈出被操作的那个节点：涟漪只说“在这里点了一下”，矩形只能说“我改的是这一块”。
  function escapedAttr(value) {
    try {
      if (w.CSS && typeof w.CSS.escape === "function") return w.CSS.escape(String(value));
    } catch (e) {}
    return String(value).replace(/"/g, "");
  }

  function flash(nodeId) {
    if (!rippleLayer || !nodeId) return;
    var match = document.querySelectorAll('[data-node-id="' + escapedAttr(nodeId) + '"]');
    for (var i = 0; i < match.length; i += 1) {
      var rect = match[i].getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      var ring = box(
        "position:absolute;left:0;top:0;border-radius:10px;opacity:.95;" +
          "width:" + Math.round(rect.width) + "px;height:" + Math.round(rect.height) + "px;" +
          "border:2px solid #22d3ee;box-shadow:0 0 0 3px rgba(34,211,238,.22);" +
          "transform:translate3d(" + Math.round(rect.left) + "px," + Math.round(rect.top) + "px,0);" +
          "transition:opacity .45s ease;"
      );
      rippleLayer.appendChild(ring);
      w.setTimeout(function () {
        ring.style.opacity = "0";
      }, 1100);
      w.setTimeout(function () {
        if (ring.parentNode) ring.parentNode.removeChild(ring);
      }, 1700);
      return;
    }
  }


  // 节点在带平移/缩放的 world layer 里，getBoundingClientRect() 已经是屏幕坐标。
  // 找不到就是没渲染（别的画布、或者还没挂载），交给调用方降级，绝不编一个位置。
  function pointFor(nodeId) {
    if (!nodeId) return null;
    var nodes = document.querySelectorAll('[data-node-id="' + escapedAttr(nodeId) + '"]');
    for (var i = 0; i < nodes.length; i += 1) {
      var rect = nodes[i].getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      return {
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + Math.min(rect.height / 2, 140))
      };
    }
    return null;
  }

  function shownCanvasId() {
    var match = /\\/canvas\\/([^/?#]+)/.exec(w.location.pathname);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch (e) {
      return match[1];
    }
  }

  function label(event) {
    var text = toolNameZh(event.tool);
    if (event.title) text += " · " + event.title;
    if (event.phase === "settle") text += event.ok === false ? " ✗" : " ✓";
    return text;
  }

  function apply(event) {
    if (!event || typeof event.tool !== "string") return;
    if (!canControl() || stoppedByUser) return;
    mount();
    markAgentActive();
    var text = label(event);
    if (event.phase === "start") {
      stepCount += 1;
      if (!dockFollow) { hud(text); return; }
      var early = pointFor(event.nodeId);
      if (early) {
        if (!insideViewport(early)) runFit();
        moveTo(early.x, early.y);
        flash(event.nodeId);
      }
      hud(text);
      return;
    }

    // 别的画布上的操作不该在本页面里画一个光标：画布 id 对不上就只留文字。
    var open = shownCanvasId();
    if (open && event.canvasId && open !== event.canvasId) {
      hud(text);
      return;
    }

    if (!dockFollow) { hud(text); return; }
    // settle 后很快刷新策略：最后一个工具结束后 2.5 秒内就收起 dock/交互盾。
    if (event.phase === "settle") w.setTimeout(refreshPolicy, 1200);
    var point = pointFor(event.nodeId);
    if (!point) {
      // 刚落地的节点可能不在当前视口：自动适应画布，让画面跟着操作记录变化。
      runFit();
      var deadline = Date.now() + 5000;
      var waitPoint = function () {
        var later = pointFor(event.nodeId);
        if (later) { moveTo(later.x, later.y); hud(text); return; }
        if (Date.now() < deadline) w.setTimeout(waitPoint, 220);
        else hud(text);
      };
      w.setTimeout(waitPoint, 320);
      return;
    }
    if (!insideViewport(point)) runFit();
    moveTo(point.x, point.y);
    hud(text);
    w.setTimeout(function () {
      var fresh = pointFor(event.nodeId) || point;
      moveTo(fresh.x, fresh.y);
      // 业务写入没有鼠标点击：到达节点时做一次按下回弹 + 涟漪 + 节点高亮，
      // 让用户看到「智能体在这里动了一下」，而不是只有底部文字在变。
      pressCursor();
      flash(event.nodeId);
      ripple(fresh.x, fresh.y, event.ok);
    }, 380);
  }

  // 按可见文字找一个可点元素：优先精确匹配、最内层、可见且可接收指针的元素。
  function findByText(text) {
    var wanted = String(text || "").trim();
    if (!wanted) return null;
    var nodes = document.querySelectorAll(
      'button, [role="button"], a, [role="tab"], [role="menuitem"], [aria-label], [title], li, span, div'
    );
    var best = null;
    for (var i = 0; i < nodes.length; i += 1) {
      var node = nodes[i];
      // textContent 不触发 layout；innerText 会对每个候选元素强制回流，这是最贵的一步。
      var rawText = node.textContent || "";
      if (rawText.length > 160) rawText = "";
      var labels = [
        rawText.trim(),
        (node.getAttribute && (node.getAttribute("aria-label") || "")).trim(),
        (node.getAttribute && (node.getAttribute("title") || "")).trim()
      ];
      var matchRank = -1;
      for (var l = 0; l < labels.length; l += 1) {
        var label = labels[l];
        if (!label || label.length > 80) continue;
        if (label === wanted) { matchRank = 3; break; }
        if (label.indexOf(wanted) === 0) matchRank = Math.max(matchRank, 2);
        else if (label.indexOf(wanted) > 0) matchRank = Math.max(matchRank, 1);
      }
      if (matchRank < 0) continue;
      var rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.bottom < 0 || rect.right < 0 || rect.top > w.innerHeight || rect.left > w.innerWidth) continue;
      var style = w.getComputedStyle(node);
      if (style.pointerEvents === "none" || style.visibility === "hidden" || style.display === "none") continue;
      // 取最内层那个：外层容器也含同样的文字，点它只会点到空白。
      if (node.querySelector && node.querySelector("button, a, [role='button']")) continue;
      var area = rect.width * rect.height;
      var score = matchRank * 1000000 - area;
      if (!best || score > best.score) best = { node: node, score: score };
    }
    return best ? best.node : null;
  }

  function centerOf(node) {
    var rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
  }

  /**
   * 在页面上真的点一下。
   *
   * 三种定位方式（selector / text / x,y）都落到同一个屏幕坐标，然后往那个坐标上的
   * 元素派发一整套 pointer/mouse 事件——React 在根节点上监听冒泡，所以合成事件对
   * 画布自己的按钮和节点是有效的。
   *
   * 它不能跨出这个页面：Youth 主界面的侧边栏在另一个 origin 的另一个文档里，
   * 这里看不见也点不到。
   */
  function resolveClickPoint(spec) {
    var node = null;
    if (spec.ref) {
      node = snapshotNodes[String(spec.ref)] || null;
      if (node && !document.body.contains(node)) node = null;
    }
    if (!node && spec.selector) {
      try {
        var matches = document.querySelectorAll(String(spec.selector));
        for (var m = 0; m < matches.length; m += 1) {
          var mr = matches[m].getBoundingClientRect();
          if (mr.width > 0 && mr.height > 0) { node = matches[m]; break; }
        }
      } catch (e) {
        node = null;
      }
    }
    if (!node && spec.text) node = findByText(spec.text);

    var point = node ? centerOf(node) : null;
    if (!point && typeof spec.x === "number" && typeof spec.y === "number") {
      point = { x: Math.round(spec.x), y: Math.round(spec.y) };
    }
    if (!point) return null;

    if (node && typeof node.scrollIntoView === "function") {
      try { node.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
    }

    function hitsTarget(x, y, target) {
      var el = hitTest(x, y);
      if (!el) return null;
      if (!target) return el;
      if (el === target || target.contains(el) || el.contains(target)) return el;
      return null;
    }

    if (node) {
      var nr = node.getBoundingClientRect();
      // 在元素内部按 5x5 网格找真正能命中的像素点：中心被浮层盖住时换一个点。
      var fractions = [0.5, 0.35, 0.65, 0.2, 0.8];
      for (var fi = 0; fi < fractions.length; fi += 1) {
        for (var fj = 0; fj < fractions.length; fj += 1) {
          var px = Math.round(nr.left + nr.width * fractions[fi]);
          var py = Math.round(nr.top + nr.height * fractions[fj]);
          if (px < 0 || py < 0 || px > w.innerWidth || py > w.innerHeight) continue;
          var hit = hitsTarget(px, py, node);
          if (hit) return { x: px, y: py, node: hit, anchor: node };
        }
      }
      // 全被遮挡：退回中心点与元素本身（可能被别的组件覆盖，但坐标仍指对位置）。
      return { x: point.x, y: point.y, node: node, anchor: node };
    }
    return { x: point.x, y: point.y, node: hitTest(point.x, point.y) };
  }

  function dispatchClick(point, node) {
    var hit = hitTest(point.x, point.y);
    var target = hit || node;
    if (!target) return;
    var base = { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, button: 0 };
    var downTypes = ["pointerdown", "mousedown"];
    var upTypes = ["pointerup", "mouseup"];
    for (var i = 0; i < downTypes.length; i += 1) {
      var dt = downTypes[i];
      var DC = dt.indexOf("pointer") === 0 ? w.PointerEvent : w.MouseEvent;
      try { target.dispatchEvent(new DC(dt, Object.assign({}, base, { buttons: 1 }))); } catch (e) {}
    }
    for (var j = 0; j < upTypes.length; j += 1) {
      var ut = upTypes[j];
      var UC = ut.indexOf("pointer") === 0 ? w.PointerEvent : w.MouseEvent;
      try { target.dispatchEvent(new UC(ut, Object.assign({}, base, { buttons: 0 }))); } catch (e) {}
    }
    // 只触发一次 click：再调 target.click() 会派发第二个 click，按钮被点两次、
    // 页面在选中/未选中之间来回跳——用户看到的就是“一直在同一个页面跳动”。
    if (typeof target.click === "function") {
      try { target.click(); } catch (e) {}
    } else {
      try { target.dispatchEvent(new w.MouseEvent("click", base)); } catch (e) {}
    }
  }

  function performClick(spec) {
    var resolved = resolveClickPoint(spec);
    if (!resolved) return null;
    dispatchClick(resolved, resolved.node);
    return { x: resolved.x, y: resolved.y };
  }

  // 指令：用户想看到的那一下。活动事件是“刚才发生了什么”，指令是“现在给我看这个”。
  /**
   * 目标在视口外时的边缘指示。
   *
   * 为什么不直接平移画布：画布的视口是 React Flow 式的 transform，被应用自己持有；
   * 我们从外面改 transform，下一次应用重算就会跳回去，还会把用户的缩放弄坏。
   * 所以只做没有副作用的那一半：先礼貌地 scrollIntoView（有滚动容器时有效），
   * 再在屏幕边缘画一个箭头指向目标所在方向——"它在右下方"比"什么都没有"有用得多。
   */
  function edgeIndicator(point) {
    if (!rippleLayer) return;
    var vw = w.innerWidth;
    var vh = w.innerHeight;
    var margin = 28;
    var cx = Math.min(Math.max(point.x, margin), vw - margin);
    var cy = Math.min(Math.max(point.y, margin), vh - margin);
    var angle = Math.atan2(point.y - cy, point.x - cx) * 180 / Math.PI;

    var arrow = box(
      "position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:999px;" +
        "background:rgba(34,211,238,.16);border:1.5px solid #22d3ee;opacity:.95;" +
        "display:flex;align-items:center;justify-content:center;color:#22d3ee;" +
        "transform:translate3d(" + cx + "px," + cy + "px,0);transition:opacity .4s ease;",
      '<svg width="16" height="16" viewBox="0 0 24 24" style="transform:rotate(' + angle + 'deg)">' +
        '<path d="M4 12h12M13 7l5 5-5 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    );
    rippleLayer.appendChild(arrow);
    w.setTimeout(function () { arrow.style.opacity = "0"; }, 2200);
    w.setTimeout(function () { if (arrow.parentNode) arrow.parentNode.removeChild(arrow); }, 2700);
  }

  /** 目标是否在视口里（留一点余量，贴边的也算不在）。 */
  function insideViewport(point) {
    return point.x > 40 && point.y > 40 && point.x < w.innerWidth - 40 && point.y < w.innerHeight - 40;
  }

  var lastFitAt = 0;
  function runFit(force) {
    // 智能体连续操作时每个事件都可能触发 fit，画布每次 fit 都会重排整张图——
    // 1.2 秒内重复触发直接跳过，保证不把宿主 renderer 拖死。
    if (!force && Date.now() - lastFitAt < 1200) return;
    lastFitAt = Date.now();
    // 画布自带「适应画布」快捷键 Ctrl/Cmd+2：写完一批节点后如果视口还停在原处，
    // 用户会以为画布是空的/打不开。合成键盘事件触发，兜底点界面上的「适应画布」按钮。
    var sendKey = function (target, type, mod) {
      try {
        target.dispatchEvent(
          new w.KeyboardEvent(type, {
            key: "2",
            code: "Digit2",
            keyCode: 50,
            which: 50,
            ctrlKey: mod === "ctrl",
            metaKey: mod === "meta",
            bubbles: true,
            cancelable: true,
          })
        );
      } catch (e) {}
    };
    var mods = w.navigator && /Mac/i.test(w.navigator.platform || "") ? ["meta", "ctrl"] : ["ctrl", "meta"];
    var targets = [w, document];
    for (var ti = 0; ti < targets.length; ti += 1) {
      for (var mi = 0; mi < mods.length; mi += 1) {
        sendKey(targets[ti], "keydown", mods[mi]);
        sendKey(targets[ti], "keyup", mods[mi]);
      }
    }
    var fitButton = findByText("适应画布") || findByText("适应");
    if (fitButton && typeof fitButton.click === "function") fitButton.click();
  }

  function runCommand(command, commandId) {
    if (!command || typeof command.type !== "string") return;
    if (command.type === "control") {
      applyControl(command.mode);
      return;
    }
    if (command.type === "policy") {
      if (typeof command.controlTab === "boolean") controlPolicy.controlTab = command.controlTab;
      if (typeof command.controlExternal === "boolean") controlPolicy.controlExternal = command.controlExternal;
      applyPolicyUi();
      return;
    }
    if (stoppedByUser) return;
    if (!canControl()) return;
    if (command.type === "click" && Date.now() - lastClickAt < 500) return;
    if (userTakeover && (command.type === "click" || command.type === "focus" || command.type === "scroll")) return;
    markAgentActive();
    if (command.type === "toast") {
      mount();
      hud(String(command.text || ""));
      return;
    }

    if (command.type === "fit") {
      if (!canControl()) return;
      runFit(true);
      postResult(commandId, { ok: true });
      return;
    }

    if (command.type === "snapshot") {
      var snap = collectInteractive();
      postResult(commandId, { ok: true, ...snap });
      return;
    }

    if (command.type === "wait") {
      var timeoutMs = Math.max(200, Math.min(30000, Number(command.timeoutMs) || 3000));
      var deadline = Date.now() + timeoutMs;
      var pollWait = function () {
        var check = waitCondition(command);
        if (check.satisfied) {
          postResult(commandId, { ok: true, matched: check.matched });
          return;
        }
        if (Date.now() >= deadline) {
          postResult(commandId, { ok: true, matched: check.matched, satisfied: false, timeout: true });
          return;
        }
        w.setTimeout(pollWait, 250);
      };
      pollWait();
      return;
    }

    if (command.type === "scroll") {
      if (!canControl()) return;
      markAgentActive();
      postResult(commandId, doScroll(command));
      return;
    }

    if (command.type === "keyboard") {
      if (!canControl()) return;
      markAgentActive();
      postResult(commandId, doKeyboard(command));
      return;
    }

    if (command.type === "click") {
      stepCount += 1;
      pressCursor();
      mount();
      // 用户自己正握着鼠标时不抢：等他停手那一刻再点，否则两个指针互相打架。
      var run = function () {
        var resolved = resolveClickPoint(command);
        if (!resolved) {
          hud("没找到可点的目标: " + (command.text || command.selector || "坐标"));
          return;
        }
        // 先让光标沿弧线走到目标，到了再按下与点击：先点后移会让人以为点错了位置。
        moveTo(resolved.x, resolved.y);
        // 目标高亮框：让用户在看点击前就知道「要点的是这个」。
        if (resolved.anchor) {
          var ar = resolved.anchor.getBoundingClientRect();
          var ring = box(
            "position:absolute;left:0;top:0;border-radius:8px;border:2px solid #22d3ee;opacity:.95;" +
              "width:" + Math.max(8, Math.round(ar.width + 6)) + "px;height:" + Math.max(8, Math.round(ar.height + 6)) + "px;" +
              "transform:translate3d(" + Math.round(ar.left - 3) + "px," + Math.round(ar.top - 3) + "px,0);" +
              "box-shadow:0 0 0 3px rgba(34,211,238,.22);transition:opacity .35s ease;"
          );
          rippleLayer.appendChild(ring);
          w.setTimeout(function () { ring.style.opacity = "0"; }, 900);
          w.setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 1300);
        }
        var delay = reduced ? 30 : moveDuration + 40;
        w.setTimeout(function () {
          lastClickAt = Date.now();
          pressCursor();
          dispatchClick(resolved, resolved.node);
          ripple(resolved.x, resolved.y, true);
          hud(command.label || ("点击 " + (command.text || command.selector || command.ref || "坐标")));
          postResult(commandId, {
            ok: true,
            point: { x: resolved.x, y: resolved.y },
            target: resolved.anchor ? elementLabelOf(resolved.anchor) : "",
          });
        }, delay);
      };
      var wait = Math.max(0, userActiveUntil - Date.now());
      if (wait > 0) w.setTimeout(run, wait + 60);
      else run();
      return;
    }

    if (command.type !== "focus") return;
    pressCursor();

    mount();
    var text = command.label || command.nodeId || "focus";
    var open = shownCanvasId();
    if (open && command.canvasId && open !== command.canvasId) {
      hud(text);
      return;
    }
    var point = pointFor(command.nodeId);
    hud(text);
    if (point) {
      var node = document.querySelector('[data-node-id="' + String(command.nodeId).replace(/"/g, "") + '"]');
      if (node && typeof node.scrollIntoView === "function") {
        // 画布是 transform 视口，这一步通常无效，但代价为零，有滚动容器时能省一次手动平移。
        try { node.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); } catch (e) {}
      }
      if (!insideViewport(point)) { runFit(); }
      moveTo(point.x, point.y);
      flash(command.nodeId);
      w.setTimeout(function () { ripple(point.x, point.y, true); }, reduced ? 30 : moveDuration + 40);
      return;
    }

    // 数据刚写完时节点可能还没上屏（画布自己的同步有延迟）。等它出现再落光标，
    // 而不是把指令丢掉——用户看到的就是“光标随后跟上来”。
    var deadline = Date.now() + 6000;
    var waitNode = function () {
      var later = pointFor(command.nodeId);
      if (later) {
        moveTo(later.x, later.y);
        flash(command.nodeId);
        ripple(later.x, later.y, true);
        return;
      }
      if (Date.now() < deadline) w.setTimeout(waitNode, 250);
    };
    w.setTimeout(waitNode, 250);
  }

  /**
   * 打开页面后的驻留光标。
   *
   * 光标原本只在收到第一条事件时才出现——用户因此以为「虚拟鼠标没显示」。
   * 这里在页面右下角先放一个半透明指针，作为「通道已就绪」的可视信号；
   * 12 秒没有事件就淡出，不长期占屏。收到事件时 moveTo 会接管。
   */

  function connect() {
    if (!w.EventSource) {
      hud("这个页面由画布自己打开，光标不可用");
      return;
    }
    refreshPolicy();
    setInterval(refreshPolicy, 2000);
    w.addEventListener("focus", refreshPolicy);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) refreshPolicy();
    });
    var source = new w.EventSource("/__canvas/agent/events?surface=" + (embedded ? "tab" : "external"));
    var failures = 0;
    source.onopen = function () {
      failures = 0;
    };
    source.onerror = function () {
      failures += 1;
      // EventSource 自己会重连；连不上三次说明这个页面不是由影策托管打开的，
      // 说清楚比让用户对着一个不动的光标猜要好。
      if (failures === 3) hud("光标通道断开：这个画布可能不是由影策打开的");
    };
    source.onmessage = function (message) {
      var payload = null;
      try {
        payload = JSON.parse(message.data);
      } catch (e) {
        return;
      }
      if (payload && payload.type === "command") {
        runCommand(payload.command, payload.id);
        return;
      }
      if (payload && payload.type === "activity" && payload.replay === true) return;
      apply(payload);
    };
    // 断线由 EventSource 自己重连，这里不留定时器，也不在重连时清掉已有光标。
  }

  // 供诊断面板/控制台查看：光标有没有挂上、有没有收到过事件。
  w.__openAiCanvasAgentState = function () {
    return {
      mounted: !!host,
      placed: placed,
      cursorVisible: !!cursorEl && cursorEl.style.opacity !== "0",
      compact: compactMarks.length,
    };
  };

  /**
   * 窄宽下的顶部栏防换行。
   *
   * 画布顶栏在活动面板里被拖窄时，创作 / 时间线 这类标签会折成两行、挤压彼此。
   * 画布 CSS 允许换行，我们没有它的构建钩子，所以只能做**精确的最小干预**：
   *   1. 只看视口顶部 180px 内的元素；
   *   2. 用 Range 统计一段文字实际渲染成几行（rectCount > 1 才是真的换行，
   *      scrollWidth 判断不了换行）；
   *   3. 只给确实换行的元素加 "white-space:nowrap"，并用属性记下来，放宽后原样撤回。
   * 不用全局 nowrap 规则：那会把正文段落也一并毁掉。
   */
  var compactMarks = [];
  var compactTimer = 0;

  function textLineCount(el) {
    try {
      var range = document.createRange();
      range.selectNodeContents(el);
      var rects = range.getClientRects();
      if (!rects || rects.length === 0) return 0;
      // 同一个盒子的多行会给出多个 rect；水平并排的片段要去重，按 top 计数。
      var tops = {};
      for (var i = 0; i < rects.length; i += 1) {
        if (rects[i].width < 1 || rects[i].height < 1) continue;
        tops[Math.round(rects[i].top)] = true;
      }
      return Object.keys(tops).length;
    } catch (e) {
      return 0;
    }
  }

  function relaxCompact() {
    for (var i = 0; i < compactMarks.length; i += 1) {
      var el = compactMarks[i];
      el.style.whiteSpace = "";
      el.removeAttribute("data-oac-nowrap");
    }
    compactMarks = [];
  }

  function compactHeader() {
    // 关键：不要先全部撤回再重新加。每次撤回都会让顶栏实时折行又展开，
    // 看起来就是面板一直在闪烁跳动。只处理真正需要变化的元素。
    if (!w.innerWidth || w.innerWidth >= 1000) {
      if (compactMarks.length) relaxCompact();
      return;
    }
    var candidates = document.body ? document.body.querySelectorAll("header *, [role='tablist'] *, nav *") : [];
    var keep = [];
    for (var i = 0; i < candidates.length; i += 1) {
      var el = candidates[i];
      if (!el || el.nodeType !== 1) continue;
      var rect = el.getBoundingClientRect();
      if (rect.top > 180 || rect.height < 8 || rect.width < 8) continue;
      if (!el.firstChild || el.childElementCount > 3) continue;
      var already = el.getAttribute("data-oac-nowrap") === "1";
      if (!already && textLineCount(el) < 2) continue;
      if (!already) {
        el.style.whiteSpace = "nowrap";
        el.setAttribute("data-oac-nowrap", "1");
      }
      keep.push(el);
    }
    for (var j = 0; j < compactMarks.length; j += 1) {
      var old = compactMarks[j];
      if (keep.indexOf(old) >= 0) continue;
      old.style.whiteSpace = "";
      old.removeAttribute("data-oac-nowrap");
    }
    compactMarks = keep;
  }

  var compactRunning = false;
  var compactPending = false;
  function scheduleCompact() {
    if (!w.innerWidth || w.innerWidth >= 1000) {
      if (compactMarks.length) relaxCompact();
      return;
    }
    compactPending = true;
    // 连续 DOM 变更时不要每次 clearTimeout/setTimeout：只保留一个定时器，
    // 跑完如果期间又有变更再排下一次。旧写法在流式输出期间每秒上百次 timer 重排。
    if (compactTimer || compactRunning) return;
    compactTimer = w.setTimeout(function () {
      compactTimer = 0;
      compactPending = false;
      compactRunning = true;
      try { compactHeader(); } finally { compactRunning = false; }
      if (compactPending) scheduleCompact();
    }, 250);
  }

  function boot() {
    connect();
    scheduleCompact();
    // 面板被拖动改宽时也要重算；ResizeObserver 不存在就退回 resize。
    try {
      if (w.ResizeObserver && document.documentElement) {
        new w.ResizeObserver(scheduleCompact).observe(document.documentElement);
      } else {
        w.addEventListener("resize", scheduleCompact);
      }
    } catch (e) {
      w.addEventListener("resize", scheduleCompact);
    }
    // 画布是 SPA：路由切换会重建顶栏，DOM 变了要重新判定。节流在 scheduleCompact 里。
    try {
      new w.MutationObserver(scheduleCompact).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();`;

export const OVERLAY_SCRIPT = SCRIPT;

/**
 * 把 overlay 的 <script> 塞进 HTML。
 *
 * 只在 `</head>` 前插一行：画布的 index.html 是自己写的启动壳，没有任何构建钩子，
 * 插在 head 里才能保证页面脚本执行时 overlay 已经登记好（它本身是 defer 行为无关的）。
 */
export function injectOverlay(html: string): string {
  if (html.includes(OVERLAY_MARKER)) return html;
  const tag = `<script src="${OVERLAY_PATH}" ${OVERLAY_MARKER}></script>`;
  const headEnd = html.search(/<\/head\s*>/i);
  if (headEnd >= 0) return `${html.slice(0, headEnd)}${tag}${html.slice(headEnd)}`;
  // 没有 head 的极简 HTML 也不能吞掉：退到文档最前面，浏览器照样会执行它。
  return `${tag}${html}`;
}
