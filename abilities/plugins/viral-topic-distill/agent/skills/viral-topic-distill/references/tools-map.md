# 工具映射表

本表把 32 个待映射工具文件逐一对应到本仓库的可运行产物，所有命令均在仓库根目录执行。已存在的模板目录脚本与字幕时序领域模块直接复用，其余在 `scripts/viral-tools/` 下提供等价实现与测试。

| 工具文件 | 本仓库对应产物 | 用途 / 何时使用 | 测试覆盖 |
| --- | --- | --- | --- |
| `tools/build-template-catalog.mjs` | `scripts/build-viral-template-catalog.mjs` | 生成 `references/template-catalog.md`，`--check` 校验目录是否最新 | `tests/viral-template-catalog.test.mjs`、`tests/viral-tools.test.mjs` |
| `tools/update_font_library.py` | `scripts/viral-tools/update-font-library.mjs` | 校验 4 个字体角色在编辑器字体映射与下拉选项中的覆盖；`--check` / `--print` | `tests/viral-tools.test.mjs` |
| `tools/video/asr-faster-whisper/README.md` | `scripts/viral-tools/media-adapters/asr/README.md` | 语音转写适配器协议、依赖、环境变量与自检说明 | `tests/viral-tools.test.mjs` |
| `tools/video/asr-faster-whisper/asr.py` | `scripts/viral-tools/media-adapters/asr/asr.py` | JSON Lines 语音转写；`--self-test` 校验协议编解码 | `tests/viral-tools.test.mjs` |
| `tools/video/capture-hyperframes-shaders.mjs` | `scripts/viral-tools/effect-catalog/capture-shaders.mjs` | 从特效目录生成 `shaders.json` 片段，`--check` 校验确定性 | `tests/viral-tools.test.mjs` |
| `tools/video/check-cues.ts` | `scripts/viral-tools/check-cues.mjs` | 字幕/音效 cue 时序检查 CLI 与导出函数，`--self-test` | `tests/viral-tools.test.mjs` |
| `tools/video/cue-curve.ts` | `scripts/viral-tools/check-cues.mjs` | 节拍/时序纯函数（重叠、过短、过长、语速过快、空档） | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-cues.json` | `scripts/viral-tools/effect-catalog/cues.json` | 12 个特效预设的 cue 时间表 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-excluded.json` | `scripts/viral-tools/effect-catalog/excluded.json` | 不进入可用目录的预设及原因 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-page-scripts.mjs` | `scripts/viral-tools/effect-catalog/page-scripts.mjs` | 离线预览页首尾内联脚本与无脚本提示 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-patches.mjs` | `scripts/viral-tools/effect-catalog/patches.mjs` | 为预设补齐性能与可访问性 CSS 补丁 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-rules.mjs` | `scripts/viral-tools/effect-catalog/rules.mjs` | 预设关键帧编译为 CSS 与目录结构校验 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-scripts.mjs` | `scripts/viral-tools/effect-catalog/scripts.mjs` | 预览页元数据与控制脚本构建（播放/暂停/重播） | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-shaders.json` | `scripts/viral-tools/effect-catalog/shaders.json` | 由 `capture-shaders.mjs` 生成的着色器参数片段 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-unverified.json` | `scripts/viral-tools/effect-catalog/unverified.json` | 待人工复核条目的清单与原因 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/clipper-lib-6.4.2.min.js` | （不引入 · excluded-vendor） | 第三方多边形裁剪库；当前特效目录仅用纯 CSS/Canvas，不携带该资产 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/d3-delaunay-6.0.4.min.js` | （不引入 · excluded-vendor） | 第三方三角剖分库；特效目录不需要 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/d3-maps.entry.js` | （不引入 · excluded-vendor） | 第三方地图入口脚本；以纯 CSS/Canvas 预设替代 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/d3-maps.min.js` | （不引入 · excluded-vendor） | 第三方地图库压缩产物；不引入 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/es-atlas-0.6.0-autonomous_regions.json` | （不引入 · excluded-vendor） | 第三方地图边界数据；不随目录分发 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/us-atlas-3.0.1-states-10m.json` | （不引入 · excluded-vendor） | 第三方地图边界数据；不随目录分发 | `tests/viral-tools.test.mjs` |
| `tools/video/hyperframes-vendor/world-atlas-2.0.2-countries-110m.json` | （不引入 · excluded-vendor） | 第三方地图边界数据；不随目录分发 | `tests/viral-tools.test.mjs` |
| `tools/video/ocr-rapidocr/README.md` | `scripts/viral-tools/media-adapters/ocr/README.md` | 文字识别适配器协议、依赖、环境变量与自检说明 | `tests/viral-tools.test.mjs` |
| `tools/video/ocr-rapidocr/ocr.py` | `scripts/viral-tools/media-adapters/ocr/ocr.py` | JSON Lines 图片文字识别；`--self-test` 校验协议编解码 | `tests/viral-tools.test.mjs` |
| `tools/video/port-fonts.d.mts` | `scripts/viral-tools/effect-catalog/port-fonts.d.mts` | 字体角色映射模块的类型声明 | `tests/viral-tools.test.mjs` |
| `tools/video/port-fonts.mjs` | `scripts/viral-tools/effect-catalog/port-fonts.mjs` | 字体族/角色到 CSS 字体栈的解析与转换 | `tests/viral-tools.test.mjs` |
| `tools/video/port-hyperframes.mjs` | `scripts/viral-tools/effect-catalog/port-catalog.mjs` | 编译特效目录（合并 cues、字体栈、关键帧 CSS），`--check [--out file]` | `tests/viral-tools.test.mjs` |
| `tools/video/render-effects.ts` | `scripts/viral-tools/effect-catalog/render-effect-sheet.mjs` | 生成确定性离线预览页 `effect-sheet.html`，`--check` | `tests/viral-tools.test.mjs` |
| `tools/video/threads.py` | `scripts/viral-tools/thread-budget.mjs` | 按 CPU 与容器配额计算线程数（默认上限 4），`--self-test` | `tests/viral-tools.test.mjs` |
| `tools/video/tts-sherpa-kokoro/README.md` | `scripts/viral-tools/media-adapters/tts/README.md` | 语音合成适配器协议、依赖、环境变量与自检说明 | `tests/viral-tools.test.mjs` |
| `tools/video/tts-sherpa-kokoro/tts.py` | `scripts/viral-tools/media-adapters/tts/tts.py` | JSON Lines 语音合成；`--self-test` 校验协议编解码 | `tests/viral-tools.test.mjs` |
| `tools/video/verify-examples.ts` | `scripts/viral-tools/effect-catalog/verify-examples.mjs` | 校验目录完整性、excluded/unverified 一致性与 cue 时序，`--check` | `tests/viral-tools.test.mjs` |

补充文件：`scripts/viral-tools/effect-catalog/catalogue.json` 为 12 个预设的源目录（名称、类别、时长、关键帧、字体角色、cues），`effect-sheet.html` 为 `render-effect-sheet.mjs` 生成的离线预览页。

## 脚本如何使用

```bash
# 线程预算：打印当前环境可用线程数（默认上限 4）
node scripts/viral-tools/thread-budget.mjs
VIRAL_TOOL_THREADS=3 node scripts/viral-tools/thread-budget.mjs --self-test

# 字幕 / 音效 cue 时序校验
node scripts/viral-tools/check-cues.mjs --self-test
node scripts/viral-tools/check-cues.mjs scripts/viral-tools/effect-catalog/cues.json

# 字体角色覆盖校验与 Markdown 清单输出
node scripts/viral-tools/update-font-library.mjs --check
node scripts/viral-tools/update-font-library.mjs --print

# 特效目录：编译、校验、预览页、着色器片段
node scripts/viral-tools/effect-catalog/verify-examples.mjs --check
node scripts/viral-tools/effect-catalog/port-catalog.mjs --print
node scripts/viral-tools/effect-catalog/capture-shaders.mjs --check
node scripts/viral-tools/effect-catalog/render-effect-sheet.mjs --check

# 媒体适配器协议自检（缺重依赖时不导入第三方库）
python3 scripts/viral-tools/media-adapters/asr/asr.py --self-test
python3 scripts/viral-tools/media-adapters/ocr/ocr.py --self-test
python3 scripts/viral-tools/media-adapters/tts/tts.py --self-test

# 全量测试
node --test tests/viral-tools.test.mjs
```

媒体适配器统一使用 JSON Lines：stdin 一行请求、stdout 一行响应；缺少依赖时退出码为 `2` 并在 stderr 说明。

## 已排除的第三方 vendor 资产

`hyperframes-vendor/` 下的 7 个文件（裁剪库、Delaunay/地图脚本与三份 atlas 地理数据 JSON）不引入本仓库：
特效目录只使用纯 CSS 关键帧与 Canvas 绘制，不携带第三方渲染库、地图数据或外部网络资源。
地图/几何类动效由 `chapter-wipe`、`gradient-sweep` 等纯 CSS 预设替代；若后续确实需要地图可视化，应在独立脚本中评估体积、许可与离线可用性后再引入。
