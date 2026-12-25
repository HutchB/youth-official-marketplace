# ADR 0001：ACP 可见性标记改为 Markdown 编辑式提示行

## 背景

billion-context 代理在执行 `compress` / `decompress` / `search_context` / `acp_status` 等操作后，
会向 assistant 文本流注入 `📦 [ACP] Compressed …`、`📊 [ACP] acp_status result:`、失败时 `❌ [ACP] …`
等可见性标记。宿主只把它们当普通 Markdown 文本渲染，没有插件级文本块渲染钩子；这些 emoji 图标和
原始英文行与对话内容混在一起，视觉上像机器日志，也容易被误认为 AI 自己写的状态。

## 决策

保持协议与解析契约不变（每行仍包含 `[ACP]`，`acp_status` 仍带 `acp_status result:` 与
`[acp-status]` 报告体），只把可见文本形状改为 GFM 引用块 + 粗体标签 + 行内代码操作名：

```markdown
> **[ACP]** `compress` · Compressed m001–m012 · saved 2.4K tokens
> **[ACP]** `compress` · **FAILED** · …
> **[ACP]** acp_status result:
[acp-status]
…
[/acp-status]
```

宿主会把引用块渲染为左侧强调色细线 + 次级文字，行内代码渲染为浅底代码胶囊，因此标记在消息流里
自然成为一条克制的“旁注”，不再依赖 emoji，也不需要宿主新增渲染钩子。服务端构建脚本
`scripts/acp-marker-format.mjs` 在打包 `service/billion-context-service.zip` 时确定性地替换
vendor bundle 里的 `buildVisibilityMarker` 和标记识别正则；正则同时兼容旧 emoji 形状，避免历史文本
或流式分片失效。系统提示中的 `MARKER_INTEGRITY_NOTE` 同步改成新形状，继续约束模型不要伪造标记。

## 影响

- 代理仍能在流式响应中正确吞掉模型伪造的标记行、剥离历史标记、统计 marker 行并识别 `acp_status` 报告体。
- 旧的 emoji 标记仍然可解析和剥离，但新生成的标记不再出现 emoji。
- `scripts/build-service.mjs --check` 会校验打过补丁的 zip 与固定依赖安装结果一致；修改 vendor 文本必须走
  该脚本，不得手改 `service/node_modules`。
