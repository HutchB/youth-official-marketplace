/**
 * `/__canvas/open` 那张外壳页。
 *
 * 目的只有一个：**地址栏永远不变**。画布本体放在同源 iframe 里，切画布换的是
 * iframe 的 src，外层 URL 一直停在 `/__canvas/open`——系统浏览器因此可以复用同一个
 * 标签（同 URL 再开一次就是激活已有标签）。
 *
 * 为什么不用 302 直接跳 `/canvas/<id>`：跳完地址栏就变了，下一次打开又是新 URL，
 * 标签还是会叠加。这一层外壳是"一个标签看所有画布"的唯一实现方式。
 *
 * 页面对后端就绪与否是无感的：shim 起得来它就能显示；后端没起来时 iframe 里是 shim
 * 自己的准备进度页，而不是浏览器的"无法访问此网站"。
 */
export const OPEN_SHELL_PATH = "/__canvas/open";

const SHELL_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Open AI Canvas</title>
<style>
  html, body { margin: 0; height: 100%; background: #0b0b0c; color: #e6e6e8;
    font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
  #frame { border: 0; width: 100%; height: 100%; display: block; background: #0b0b0c; }
  #bar { position: fixed; inset: 0 0 auto 0; height: 0; }
  #hint { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
    background: rgba(17,17,19,.92); border: 1px solid rgba(255,255,255,.12); border-radius: 999px;
    padding: 6px 14px; opacity: 0; transition: opacity .2s ease; pointer-events: none; }
  #hint.show { opacity: 1; }
</style>
</head>
<body>
<iframe id="frame" title="Open AI Canvas" allow="clipboard-read; clipboard-write; fullscreen; download"></iframe>
<div id="bar"></div>
<div id="hint"></div>
<script>
(function () {
  "use strict";
  var frame = document.getElementById("frame");
  var hint = document.getElementById("hint");
  var current = "";

  function flash(text) {
    hint.textContent = text;
    hint.className = "show";
    setTimeout(function () { hint.className = ""; }, 2200);
  }

  function load(path) {
    if (!path || path === current) return;
    current = path;
    // 绝对地址 + 当前 origin：外壳页一旦被钉到固定 origin，iframe 必须跟着，
    // 否则 localStorage 会分成两套，用户在外面登录过、回到这里仍然看到登录框。
    frame.src = new URL(path, window.location.origin).href;
  }

  // 目标画布由服务端记住：MCP 工具改哪个画布，这里就跟到哪个。
  function poll() {
    fetch("/__canvas/open-target", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return;
        if (data.canvasId && data.path !== current) {
          load(data.path);
          flash("已切到画布 " + data.canvasId.slice(0, 6));
        } else if (!current) {
          load(data.path || "/");
        }
        if (data && data.origin && data.origin !== window.location.origin) {
          // 服务端自述的固定 origin 与当前页面不一致：整页搬过去，让两处用同一套存储。
          window.location.replace(data.origin + "/__canvas/open");
        }
      })
      .catch(function () { /* shim 重启中：下一次轮询自然会接上 */ });
  }

  poll();
  setInterval(poll, 1500);

  // iframe 里的画布自己跳路由（点项目卡片）时不改外层地址，只跟着换 src 之外什么都不做。
  frame.addEventListener("load", function () {
    try {
      var p = frame.contentWindow.location.pathname;
      if (p && p.indexOf("/canvas/") === 0) current = p;
    } catch (e) { /* 跨源时读不到，忽略 */ }
  });
})();
</script>
</body>
</html>`;

export function openShellPage(): string {
  return SHELL_HTML;
}
