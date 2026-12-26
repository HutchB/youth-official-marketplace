# LightCraft

Browse a photo library and develop raw files inside Youth — the upstream LightCraft catalog and darkroom, with camera raw and DNG support.

插件把上游 LightCraft 的 web 应用放进活动面板的一个 iframe 里跑：同一份 wasm、同一份 JavaScript，
没有分支、没有重新编译，也没有我们另写的编辑器界面。站点就是上游为这一版发出来的
`lightcraft-web-0.17.0.zip`，打包前下载、校验 sha256 后原样装进包里——我们不重新编译它，也不改它一个字节。

## 上游钉在哪个 commit

| | |
| --- | --- |
| 上游仓库 | https://github.com/storytold/lightcraft |
| 制品 | `lightcraft-web-0.17.0.zip` |
| sha256 | `24df2d75857846ae3114293f3bef99a7b0fc83f09d329f178a76490622d389c0` |
| commit | `ebe247710867f8c47512fab1ff488f17815161e5` |
| 上游版本 | `0.17.0` |
| 站点 | 打包时下载，`web/` 不进 git |

`payload/manifest.json` 钉住上游的版本、commit、包名与摘要：打包前按 pin 下载那份 zip，下载内容的
sha256 与上游同版 `SHA256SUMS.txt` 里那一行必须同时对上，然后剥掉外层目录放进 `abilities/plugins/lightcraft/web/`。
要跟进上游，就把 pin 换成新一版的资产与摘要。

它的中文字形不在 wasm 里，而在站点的一个独立字体文件中：上游的 web 构建只在 `CRAFT_FONTS_DIR` 存在时才把它复制进站点，所以 `build.fonts` 钉了一个 craft-fonts 的 commit，构建脚本 checkout 它再构建。不取字体也能构建，代价是界面中文变成缺字方框。

站点里的 `*.wasm.gz` / `*.wasm.br` 是给会做 `Content-Encoding` 协商的服务器用的；插件协议只送原始字节，构建脚本按 `build.skipPrecompressed` 把它们删掉。

## 一次打开会经过什么

1. 面板从包里取 `web/index.html` 的**文本**。宿主给 `.html` 的 MIME 是 `application/octet-stream`，
   把 iframe 直接导航过去只会下载文件，不会执行脚本。
2. 在 `<head>` 前注入 `<base href>`——相对路径的 `./app.js` 与 `./*_bg.wasm` 才落在包里。
3. 紧跟一段 `history.replaceState`：`about:srcdoc` 本身没有 URL，而上游用
   `new URL("…_bg.wasm", location.href)` 找 wasm、用 `location.search` 读渲染降级标志。
   垫上之后 `location.href` 就是真实的插件 URL，`location.search` 是 `?nosw&hl=zh` 这样的真参数。
4. 宿主语言是中文、且这个构建允许时，注入界面语言种子。
5. `</body>` 前内联 `host-bridge.js`。
6. 拼好的文档交给 `srcdoc`。没有进程、没有端口、没有首次下载，也没有准备页。

编辑器和面板之间只走 `postMessage`，消息前缀是 `craft:`。

## 界面语言

画布里的界面语言由上游构建自己决定：它有自己的中文语言表就跟着变，没有就还是英文。
面板在宿主语言是中文时把 `navigator.language` / `navigator.languages` 换成中文，再交给上游；这只改“它读到的系统语言”，不替上游翻译，也不保证字形存在。
外壳（标签标题、状态条、本页说明）是另一回事：`src/features/editor/strings.ts` 中英双语，跟随 Youth 语言。

## 文件怎么进、怎么出

- **进**：在资源管理器选中文件 → 编辑器里按打开 → 插件读文件字节、`postMessage` 给页面。
- **出**：页面里保存/导出 → 页面把 blob 交给 `host-bridge.js` → 面板拿到字节 → 经宿主写回工作区。

浏览器入口（把同一页开在浏览器里）没有这条桥，用的是浏览器自己的选择框和下载。

## 开发

```bash
npm install
npm run check                                            # tsc --noEmit
npm run build                                            # tsc --noEmit && vite build
node scripts/build-craft-web.mjs        # 下载并校验上游站点（加 --if-missing 可跳过已就位的）
```

`src/**` 在十五支 craft 插件之间逐字节相同，唯一按应用不同的是 `src/app.config.ts`（还有
`plugin.json`、`payload/manifest.json`、`locales/` 与展示层文件）。这里就是源码：改共享行为要在十五支上
做同样的改动，`tests/craft-parity.test.mjs` 会在漏改时失败。

`web/` 不要手改：它是上游发的那份字节，下一次打包会重新覆盖。

## 权限

见 `plugin.json` 的 `permissions`：活动面板槽位、文件读写、工作区读取、Agent 工具注册与执行、技能控制。
没有服务权限——站点跑在面板的 iframe 里，不需要常驻进程，也没有回环端口。
