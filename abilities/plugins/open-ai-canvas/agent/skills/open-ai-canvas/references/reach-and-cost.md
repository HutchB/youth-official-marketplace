# Reachability, tokens and what the plugin does with its permissions

Three questions come up every time someone installs this plugin: are the tools always in my context,
is the plugin "on" by default, and what can it touch. Short answers, with where to check.

## Are all 34 tools in every prompt?

No. The host defers anything whose name is namespaced `mcp_` / `plugin_`
(`packages/coding-agent/src/tool-policy/tool-disclosure.ts`, ADR-0208): the model sees one index line
per server and loads schemas through `tool_search` when it actually needs them.

What the plugin controls is the **size once loaded**. The catalog is kept terse on purpose —
tool descriptions are one line, and the long explanations live in this reference set instead of in
`tools/list`. If you add a tool, add its explanation here, not to the schema.

## Is the plugin "on" by default?

Three separate switches, and they do not move together:

| Switch | Default | Who flips it |
| --- | --- | --- |
| Plugin enabled | depends on how it was installed; the marketplace install asks the user | user (Plugins page) |
| Canvas chip in the composer | **off** (`defaultActive: false`) | user, per turn |
| Canvas activity tab | **off** (`initiallyVisible: false`) | user ("+" in the panel) or the chip |

The chip is the only thing that adds the "use the canvas this turn" instruction to the outgoing
prompt. Without it the agent has no reason to reach for these tools — but the tools are still
*registered*, because the host attaches every enabled plugin's MCP server regardless of the chip
(`apps/desktop/src/main/plugins/plugin-runtime-config-builder.ts`). Do not claim the tools are
unavailable when the chip is off; say the canvas was not put on the turn.

## What the plugin can touch

- `storage.*` — its own data directory only.
- `shell.openExternal` — opening the canvas page in the user's browser.
- `ai.models.list` / `ai.complete` — the host model bridge; the shim never sees host API keys.
- `media.provider.register` — registering canvas media models as host providers.
- `ui.slot.*` — the workspace view, activity tab, composer action, tool-call cards, turn summary.
- No network permission beyond loopback: the canvas, the shim and the browser all talk on 127.0.0.1.

## Where the canvas keeps its own secrets

In the canvas's database and its model channels — not in this plugin. The plugin stores one
encrypted session token (`data/session.json`, AES-256-GCM) so it can call the local API as the
signed-in user.
