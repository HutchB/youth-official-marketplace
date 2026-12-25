# Side Chat

Youth 桌面插件工程（插件 id：`side-chat`）。

**本文件不讲规则，只告诉你去哪读。** 规则在手册里，手册随 SDK 升级；写在这里的任何一条都会
停在这个工程创建那天。两者冲突时一律以手册为准。

## 第一步：装依赖，找到手册

```bash
npm install
npx vetta-plugin-cli docs --check-latest
```

`npm install` 必须先跑：`vetta-plugin-cli` 是 `@vetta-org/plugin-cli` 的命令名，装完才在
`node_modules/.bin` 里。还没装就想跑，用全名 `npx @vetta-org/plugin-cli docs`。

它打印手册目录的**绝对路径**与手册对应的 SDK 版本。**不要硬编码这个路径**：工作区可能把依赖
提升到仓库根，一仓多插件时各插件还可能钉不同版本。

## 第二步：按顺序读手册

| 顺序 | 文件 | 何时读 |
| --- | --- | --- |
| 1 | `README.md` | **总是先读**：能力矩阵、信任模型、**不可违反的红线**、导航 |
| 2 | `getting-started.md` | 首次写代码、构建、安装调试 |
| 3 | `manifest.md` | 写/改 `plugin.json` |
| 4 | `permissions.md` | 选定权限列表之前 |
| 5 | 按扩展点选读 | `ui-slots.md` / `conversation-and-agent.md` / `ai.md` / `styling-and-pitfalls.md` |

实现任一扩展点**之前**再读对应那章，不要凭记忆写 SDK API——这套合同变化很快。

## 常用命令

```bash
npm run build     # 产出 dist/（.vettapkg 由受保护 CI 构建）
npm run check     # tsc --noEmit
npm run test      # vitest
```

## 本移植版与上游的差异

- 主对话的正文由本插件自己累积：宿主只有 `message-added` / `message-updated` 事件，没有
  「把整段对话交给我」的接口，见 `src/index.tsx` 的 `createTranscript()`。
- 回复的 Markdown 用本地渲染器（`react-markdown`）：宿主的 `theme-ui/plugin-ui` 没有对外
  开放 Markdown 组件。
- 清空确认用宿主的 `Popover` + `PopoverContent`，没有 `PopoverBubbleContent`。
