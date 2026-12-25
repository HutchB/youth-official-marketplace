# Yongsi & Chengzi MES

Marketplace plugin that connects the KTG-MES manufacturing execution system to Youth:
sign in once, and the agent gets every MES endpoint as an agent-visible tool, plus per-domain
flow playbooks (agent skills), a workbench overview, a read-only tool catalog, and a
playbooks overview. Questions are asked in normal Youth conversations with the plugin's
visible skill selected; the plugin's workbench shows the overview, tool catalog and bundled
playbooks and never runs a chat of its own.

The host retired agent profiles in ADR-0186 (the `agent.agents` manifest field is ignored).
The plugin therefore no longer ships a specialist agent: the specialist's working method
(domain routing, query-before-write, restate-and-confirm, communication habits) now lives in
the visible `mes-public` skill so every conversation that loads it keeps the same discipline.

## Layout

| Piece | Path |
| --- | --- |
| Assembly entry (registration only) | `src/index.tsx` |
| MES protocol, connection state, tool classification | `src/domain/` |
| Agent tool registration (`mes_*` tools + entry tools) | `src/tools/register-tools.ts` |
| Workbench UI (connection / overview / tool catalog / playbooks) | `src/features/` |
| Shared UI primitives and hooks | `src/shared/` |
| Flow playbooks packaged as skills | `agent/skills/` |
| Runtime i18n catalogs | `locales/` |
| Marketplace presentation | `ability.json`, `presentation/detail.json`, `presentation/detail.zh.json` |

## How it works

- **Connection**: server URL + username live in plugin storage (`settings.json`); the password
  goes to the host's encrypted credential store. Every MCP call injects
  `X-MES-Username` / `X-MES-Password` headers at request time, so no credential ever lands in a
  config file or the plugin package.
- **Device authorization sign-in (RFC 8628)**: sign in without ever giving the plugin a
  password, using the standard OAuth 2.0 Device Authorization Grant, so any standard OAuth
  client can reuse the same contract:
  `POST /oauth/device_authorization` (sends `client_id` plus client name/version, platform,
  device name and purpose as plain text for the authorize page and later tracking) → open the
  returned `verification_uri_complete` (`/device-auth/authorize?user_code=…`) in the browser →
  poll `POST /oauth/token` with
  `grant_type=urn:ietf:params:oauth:grant-type:device_code`, honoring the standard error codes
  (`authorization_pending`, `slow_down`, `expired_token`, `access_denied`); the access token is
  handed over **once**. While waiting, the connection card shows the `user_code` (RFC 8628
  anti-phishing) so the user can compare it with the code displayed on the authorize page
  before confirming. The returned MES JWT is stored in the encrypted credential store and
  every MCP call switches to `Authorization: Bearer <token>`. Authorizing clears the stored
  password; when the token expires, authorize again from the connection card (`authUrl`
  overrides the web URL, otherwise it is derived from the server URL). The device
  authorization form also carries the MCP server URL (saved before the flow starts), so
  mixed setups (local MCP + remote web, or the reverse) don't need a detour through the
  password tab; if the token is granted but the MCP reconnect fails, the card shows the
  failure and the status pill turns red instead of claiming a successful connection.

  When the app starts, the plugin auto-reconnects with the saved credentials; a failed
  auto-reconnect (expired/revoked token, unreachable MCP server) stays in the workbench login
  card as an "expired sign-in" state with a re-authorize button — it does not pop a global
  error toast. Only actions you trigger yourself (save/test/authorize) surface a toast on
  failure. The login card also has a **Refresh** action (top-right, and inside the red error
  box) for any unconnected state: it cancels an in-flight device authorization, clears the
  stale error/authorization result plus the cached overview, workorder and message data and
  the tool-result cache, reloads the saved settings, and retries the connection with the
  saved credentials — or falls back to a clean login card when nothing is saved.
- **Tool surface**: on connect the plugin fetches `tools/list` from the MES MCP endpoint
  (stateless Streamable HTTP over plain JSON-RPC POST) and registers each tool as `mes_<name>`
  with an enriched description (domain tag, write discipline, skill pointer). The catalog is
  cached in plugin storage so the tools register immediately on next launch.
- **Write discipline**: write tools require `confirm=true`; the server rejects anything else.
  The playbooks (the visible `mes-public` skill carries the general working method) require the
  agent to restate every change and wait for explicit user approval before sending `confirm=true`.
- **No in-plugin chat**: the workbench shows the workbench overview, the tool catalog and the
  playbooks page, but never runs a chat of its own.
  Questions go through normal Youth conversations where the user selects the Yongsi & Chengzi
  MES skill (the visible `mes-public` skill, presented under the plugin name) or just asks;
  skills are loaded there (for example via `@skill:mes-public`). The model follows the
  session's model selection (the manifest cannot pin one).
- **Tool catalog**: the workbench tools tab classifies every MES tool into 查 / 增 / 改 / 删
  (query / create / update / delete). MES server annotations only expose readOnly/destructive
  hints, so the plugin keeps an explicit per-tool operation map (`WRITE_OPERATIONS` in
  `src/domain/tool-catalog.ts`) with a safe fallback; update and delete are marked as high-risk.
  No MES server change is needed.

## MCP 1.8.0 sync

The plugin targets the mes-mcp 1.8.0 tool surface (69 tools):

- `home_summary` and the board/report tools (`sales_board_query`, `purchase_board_query`,
  `stock_daily_query`, `transaction_statistics`) were retired by MCP 1.7.0, along with
  `list_sn` and `stocktaking_query`. The workbench overview no longer calls `home_summary`:
  it composes `workorder_query(scope=schedule_summary)`,
  `workorder_query(scope=with_tasks, status=PRODUCING)`, `pending_query(scope=counts)`,
  `list_stock_alarm`, `approval_write(action=pending_counts)` and
  `message_query(my_list / unread_count)`. Full reports stay on the MES web page.
- New hubs `system_query` (organization domain), `intent_order_write`, `vendor_cert_write`
  and `outsource_write` are mapped in `src/domain/tool-catalog.ts`; `task_write(batch_schedule)`
  and `task_query(scope=gantt)` `locked` are covered by the updated `mes-production` skill.
- The 9 SKILL.md files under `agent/skills/` are synced from mes-mcp `skill/` (1.7.0/1.8.0
  content). `mes-public` additionally keeps the plugin entry "通用工作方式" section.

## Skills & coexistence

The plugin ships the MES skill pack synced from mes-mcp under `agent/skills/`: `mes-public`
(general working method plus purchase requisitions / approvals / messages / master data —
the user-visible entry skill) plus domain playbooks `mes-production`, `mes-feedback`,
`mes-process`, `mes-warehouse`, `mes-purchase`, `mes-sales`, `mes-quality` and `mes-equipment`.
Skill names use the `mes-` prefix: Youth keeps skills in a global name table where a duplicate
name is shadowed by the first loaded one, so any other plugin shipping skills with the same
names would conflict. Tool descriptions reference these skills so the model loads the right
playbook, and `mes-public` keeps the working discipline that used to live in the retired
specialist agent prompt.
The workbench's skills tab renders the same catalog (`src/domain/skill-catalog.ts`) as a
catalog + detail layout: the collaboration flow (ask → load playbook → call tools → restate
and confirm writes), each playbook's flow steps, its write tools and the SKILL.md source.
`manifest.test.ts` keeps the catalog aligned with `agent/skills/` and
`plugin.json#agent.skillPresentation`, and locks the removal of the retired specialist
manifest/files.

## Develop

```bash
npm install
npm run check        # tsc --noEmit
npm test             # vitest (domain units + jsdom workbench tests)
npm run build        # vite build (dist/, not committed)
```

Optional local install into a running Desktop:

```bash
npm run install:vetta   # build + pack + add
npx vetta-plugin-cli reload yongsi-mes
```

## Configure

There are two places to configure the connection; they share one runtime config:

- **Plugin detail page**: the `ui.slot.ability-detail` setup panel at the top
  (`features/ability-setup/`) shows the three onboarding steps, the connection form, live status and
  an "Open MES workbench" button.
- **MES workbench**: the connection card (with the same onboarding steps and form) while
  unconfigured, and a compact status summary once connected.

The login card defaults to **device authorization** and shows no address fields by default:
the MCP server URL ships pre-filled (`DEFAULT_BASE_URL` in `src/domain/connection-settings.ts`),
and both it and the optional MES web URL live behind the 「高级设置 / Advanced」 toggle. The
**MES web URL** (`authUrl`, stored in `settings.json`) is the **site root URL**
(`scheme://host[:port]`, e.g. `http://localhost:8081` or `http://39.106.67.57`),
not a full page URL; only set it when the web page lives on a different host/port than MCP
(local dev: MCP `:8765`, web dev server `:8081`). A saved explicit web URL stays effective
even while the advanced section is collapsed. The plugin appends the fixed paths itself:
`/prod-api/oauth/device_authorization` and `/prod-api/oauth/token` for the RFC 8628 endpoints,
the server-issued `verification_uri_complete` (`/device-auth/authorize?user_code=…`) for the
authorize page, and opens the root URL for the "Open MES web" shortcut. A pasted full
authorize/API URL is normalized back to its origin on save. When empty, the web URL is derived
from the server URL by dropping the `:8765` port (so `http://127.0.0.1:8765` derives
`http://127.0.0.1`) and the derived value is **not** persisted to `settings.json`. "Disconnect"
clears the stored password/token but keeps the URL/username.

On the first activation while still unconfigured, the plugin shows a one-time toast pointing to
the detail page / workbench (`notify.setupGuide`); the flag lives in plugin storage
`onboarding.json`.

## Client identity headers (audit / tracing)

Every request to the MES MCP endpoint (`POST <baseUrl>/mcp`) carries, besides the credential
headers, a set of client identity headers so the gateway / backend can distinguish MCP calls from
ordinary system API calls and attribute them to a specific client:

| Header | Value | Meaning |
| --- | --- | --- |
| `X-MES-Client` | `yongsi-mes` | stable machine id of the client (ASCII slug) |
| `X-MES-Client-Type` | `mcp-plugin` | call category: `mcp-plugin` / `mcp-external` / `web` / `system` |
| `X-MES-Client-Version` | plugin version, e.g. `0.1.0` | client version (`ctx.plugin.version`) |
| `X-MES-Client-Platform` | `youth-desktop` | runtime platform of the client |
| `X-MES-Request-Id` | uuid per request | one id per JSON-RPC POST, for log correlation |

The headers are declared in `src/domain/mcp-client.ts` (`DEFAULT_MES_CLIENT`, `createRequestId`).
Any other MCP client that wants to call the same gateway can send the same contract with its own
`X-MES-Client` / `X-MES-Client-Type` values; the gateway should record them as self-declared audit
metadata (they are **not** an authorization mechanism — access control stays with the credential
headers or bearer token). On the MES side the gateway should log these fields with each tool call
and forward the client id / request id to the backend audit record (e.g. via an `X-MES-Call-Source`
column), defaulting to `unknown` when a client sends no headers.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Login check fails with 用户不存在/密码错误 | Wrong credentials | Re-enter the account in the connection card |
| 设备授权页打不开 / 授权一直等待 | MES web URL wrong or `/device-auth/authorize` page not deployed, or backend lacks `/oauth/device_authorization` + `/oauth/token` | Check the web URL (derived from the server URL unless `authUrl` is set); deploy the MES frontend page and backend RFC 8628 endpoints |
| 发起授权报 HTTP 429 / too many requests | Same public IP created too many device codes in a minute (server-side rate limit) | Wait about a minute and start again |
| 发起授权报 OutOfMemoryError / 系统异常 | MES backend predates 2026-12-17: its JSON body reader looped forever on `application/json` requests (see the backend bug-fix note 设备授权JSON请求体读取死循环) | Upgrade/deploy the MES backend with the fixed `OAuthDeviceTokenController` |
| 授权成功但插件显示连接失败 | Token granted but the MCP reconnect failed (`check_login` / `tools/list`) | Check the MCP server URL on the card and that the local/remote MCP service is running; the exact error is shown on the card |
| 登录失败 / 授权失败后红色提示一直留着 | Stale error or authorization result stays on the card | Click 「刷新」 on the login card (top-right, or inside the red error box): it clears the result, retries with the saved credentials, or returns to a clean login card |
| Bearer token 已失效（设备授权模式连接报错） | MES JWT expired | Re-run 「在浏览器登录并授权」 from the connection card |
| Tools list empty after connect | `tools/list` failed | Check the server URL; the error is shown on the card and as a toast |
| Agent says 未连接 | Plugin not connected | Open the workbench, sign in; the agent's `mes_status` / `mes_open_workbench` tools guide this |
| Write rejected | `confirm` missing or button-level permission denied | The server message is surfaced verbatim; restate and confirm, or use an account with the permission |
