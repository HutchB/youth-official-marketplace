# Boardmix plugin

Puts [boardmix](https://boardmix.cn/) — the hosted whiteboard product — inside an Youth
activity tab, and gives the agent a small set of tools that can move that tab around.

There is no reimplementation here and no bundled copy of the site: the tab holds one Electron
`<webview>` pointed at `https://boardmix.cn`, so the canvas, templates, AI generation, comments
and export are whatever boardmix currently ships. The plugin owns the shell and the routing, not
the product.

```text
src/
  index.tsx                        # definePlugin: tab + tools + automation slot + prompt hook
  domain/
    boardmix-destinations.ts       # the only place a hostname is written down
    boardmix-entry.ts              # entry state, seed ladder, load-failure rules
    boardmix-run.ts                # what a run is: recipes, step plan, landing
    boardmix-intent.ts             # the three signals that start a run
  features/boardmix-workspace/
    services/entry-target.ts       # the origin gate every navigation passes through
    services/tab-registry.ts       # the handle the tools talk to
    services/automation.ts         # runAutomation: one step at a time, persisted
    services/run-store.ts          # run.json + a 600 ms poll for cross-realm readers
    hooks/use-boardmix-entry.ts    # reads/writes entry/state.json
    hooks/use-automation-run.ts    # the live run, if there is one
    components/boardmix-surface.tsx# the only owner of the <webview>
    components/automation-*.tsx    # overlay in the panel, slot in the conversation
  hooks/prompt-submit-automation.ts# UserPromptSubmit: act first, then tell the model
  tools/                           # ctx.agent.registerTool() only
  hooks/input-action.ts            # 输入栏的「白板」开关（挂胶囊 + decoratePrompt）
agent/skills/                      # five skills; references/ holds the on-demand detail
```

## How the tab decides where to open

`boardmix-destinations.ts` pins the origin (`https://boardmix.cn`) and a handful of destinations
(`/app/`, `/app/recent-file`, `/app/create`, the AI entries, the login prefix). It does not pin a
deep link: boardmix is a SPA and its internal paths move.

`boardmix-entry.ts` builds a three-level ladder — the address the panel last landed on, then the
workspace root, then the site root — and the surface walks down it when a main-frame load fails
with anything other than `0` (success) or `-3` (aborted). Sub-frame failures are ignored: an ad or
an embedded player failing is not a reason to lose the user's page.

The landing address is written back to `entry/state.json` through `ctx.storage`, but only after
`boardmixUrlOf()` has accepted it (https, boardmix host). A redirect to a foreign origin is
therefore never persisted and never becomes the next seed.

Every programmatic navigation — including the agent's — goes through
`resolveEntryTarget()`, which answers `{ ok: true, url }` or
`{ ok: false, reason: "origin-not-allowed" | "invalid-url" }`. The gate is one function, so a new
tool cannot forget it.

## Agent surface

| Tool | What it does |
| --- | --- |
| `boardmix_open` | Opens the tab (or reuses it) and reports the snapshot |
| `boardmix_goto` | Navigates to a destination key or a boardmix URL, through the gate |
| `boardmix_new` | Sends the tab to the blank-board entry |
| `boardmix_ai` | Sends the tab to the AI PPT / flowchart / chat entry |
| `boardmix_tab_status` | Reads the snapshot; never opens the tab |
| `boardmix_open_in_browser` | Hands the current address to the system browser |
| `boardmix_automate` | Runs one recipe (focus / create / ai-ppt / ai-flowchart / ai-chat / open-url) as a sequence of steps and returns the run |
| `boardmix_read` | Lists the controls on screen with the viewport point to click |
| `boardmix_act` | Sends real clicks, keys and typing, and reports every step |
| `boardmix_shot` | Captures the panel as a PNG — the only way to see the canvas |
| `boardmix_diagram` | Stages Mermaid as a `.mmd` in the project and, with `apply`, pastes it so Boardmix's own importer draws it (ADR bm-0002) |
| `boardmix_ai_prompt` | Puts a written prompt into the in-page AI composer, and sends it only when asked (ADR bm-0003) |

The navigation tools return one envelope: `{ ok, open, url, origin, phase, seedLevel, landedAt, next }`,
serialized as JSON; `next` is a sentence the model can act on, not a code. The page tools report what the
DOM actually held (`items`, `shot`, `steps`); the two semantic tools report what the product did with the
text they were given (`staged`, `applied`, `delivered`, `sent`).

The canvas does have a full object-model API inside the shipped bundle (`createSticky`, `createMM`,
`move`, `setTextContent`, …), but it is bound to an internal SDK bridge rather than to the page, so a
cross-origin panel cannot call it. That is why there is no `boardmix_create_shape`. What *is* supported — and what the last two rows use — is handing the
product text it already knows how to turn into shapes: Mermaid (`bm-0002`), and its own AI prompt box
(`bm-0003`).

`boardmix_new`, `boardmix_ai` and the handoff recipes of `boardmix_automate` say so with
`needsUserAction: true`; the semantic tools say it with `send: false` and an explicit points line.

## Automation runs before the answer

A run is a record, not a message. `UserPromptSubmit` fires before the model replies, so a prompt that
names boardmix (or 白板 / whiteboard) already has the panel walking to its destination while the answer
is still being written. `automation/run.json` holds `{ id, recipe, status, steps[], landing }` and is
written on every transition, so what the UI shows is where the run actually is. Only three intent
signals are recognised on purpose — a wide match would drag unrelated questions into the panel.

The same record is displayed twice: as a `pointer-events-none` overlay in the corner of the panel,
and as a tool-call slot keyed on `boardmix_automate`, whose result *is* the run. Plugin tools cannot
emit `details.cards`, so those two surfaces are the available ones. The run's facts also go back to
the model through `additionalContexts`, including "do not call `boardmix_open` again" and "you cannot
read, click or export the canvas".

The five skills under `agent/skills/` carry the part that is not a tool call. Only each skill's
`name` and `description` enter the model's context, so the description is what actually routes:
it states the outcome, then `Use when …`, then `Do NOT use for …` and where to go instead. The
body loads on demand and keeps a fixed shape — one rule, a routing table, a workflow, a definition
of done, and what not to say. Details that only matter mid-task (the envelope fields, the page map,
Mermaid recipes, a workshop timeline, prompt templates, the import/export matrix) sit in each
skill's `references/` and are read only when that step is reached.

There is no persona any more (ADR `bm-0004`): declaring `agent.agents[]` made the host create a
library agent the user did not ask for. What that persona used to say now lives where it is actually
read — the skills' `description` fields (that is what routes), the router's table, and the composer
toggle's `decoratePrompt`, which contributes the three-route order to a turn only while the board is
toggled on or the chip is hanging.

## Developing

```bash
cd abilities/plugins/boardmix
npm install          # @vetta-org/* resolve to ../../../../.tooling/open-youth/packages
npm run check        # tsc --noEmit
npm test             # vitest run
npm run build        # vite build, emits dist/ and release/*.vettapkg
```

`dist/` and `release/` are build output and are not committed; the marketplace build produces the
signed package in CI.
One trap worth knowing before bumping a dependency: CI checks out the OpenYouth tooling at the
commit named in `.youth/publish.json` and rewrites `@vetta-org/*` to that checkout. A range
that the pinned SDK does not satisfy (for example `^0.3.11` while the pin ships `0.3.10`) makes npm
fall back to the public registry, and the build fails with `E404 @vetta-org/plugin-sdk`. Keep
these ranges wide enough to accept the pinned version, and only narrow them once the pin moves.

Tests cover the two places where a mistake is expensive: the entry ladder and origin gate
(`src/domain/boardmix-entry.test.ts`) and the surface's reaction to `dom-ready`, `did-navigate`
and `did-fail-load` (`components/boardmix-surface.test.tsx`, with a stand-in for the Electron
guest).

## Known limits

- Boardmix is a hosted product: the panel needs a network connection, and offline use is not
  possible.
- The plugin does not proxy, cache or mirror boardmix traffic.
- The agent can route the tab, not operate the canvas.
- Free-tier quotas and watermarks are boardmix's, not the plugin's, and are neither included nor
  worked around here.
