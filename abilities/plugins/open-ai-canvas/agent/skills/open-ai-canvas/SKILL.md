---
name: open-ai-canvas
description: Drive the local Open Canvas app — build and edit canvases (nodes, edges, workflows), run and wait on generations, automate batches, and make every change visible on the user's open canvas page with a following cursor. Also the entry point to 30 bundled craft skills (short-drama, ecommerce, canvas operation) that load on demand, and to the canvas's runtime skill library. Use when the user wants an image/video/short-drama pipeline, asks what the canvas can do, or wants the canvas to visibly react while you work.
version: 2.1.0
---

# Open Canvas

The canvas is a **local web app** served by this plugin. It owns the model channels, the asset
library, 30 bundled craft skills and the runtime skill library; you own the conversation. You reach it through MCP tools that
talk to its HTTP API.

Two facts decide almost every mistake made with this plugin:

1. **A write is not a visible change.** `add_node` changes data. The canvas page shows it when it
   next syncs. If the user is watching, your edit happens off-screen. `focus_canvas_node` is the
   only tool that puts something on their screen — use it after edits, not instead of them.
2. **Nothing runs on its own.** `apply_workflow` writes a graph; generation costs money and only
   happens when you call `run_generation` / `run_nodes` or pass `run: true` with `{"run": true}` nodes.

## Preconditions

- `backend-not-ready` → ask the user to start the canvas in the plugin panel, retry once.
- `401` / "No active session" → the user must open the canvas and sign in once. Never present a
  401 as "not found".
- Before any write, `get_canvas_snapshot` for the current revision if the canvas may have moved.

## Tool map

| Job | Tools |
| --- | --- |
| Find work | `list_canvas_projects`, `list_workspace_projects`, `get_canvas_project` |
| Orient cheaply | `get_canvas_snapshot` (counts + ids + positions) — prefer over `get_canvas_state` |
| Create / edit | `create_canvas_project`, `add_node`, `update_node`, `delete_node`, `duplicate_node` |
| Wire | `connect_nodes`, `delete_connection`, `list_connections` |
| Build a pipeline | `apply_workflow` (one request, idempotent by key), `build_drama_workflow` (short drama: text + image + video nodes in one call), `export_workflow` (reuse a layout) |
| Node vocabulary | `list_node_types`, `get_node_schema` — call before guessing metadata |
| Generate | `run_generation` (one node), `run_nodes` (ordered, stops at first failure) |
| Wait | `wait_for_task` — after a timeout, instead of polling `get_task` |
| Stop | `cancel_task` — cheaper than waiting when the result is no longer wanted |
| Budget | `get_account_quota`, `list_canvas_models` — check before a run that costs money |
| Sync | `get_sync_status` — is the revision you read the one the backend holds |
| Share | `share_canvas` — external action; confirm with the user, `revoke: true` to undo |
| Workspace | `list_workspace_projects` → `list_workspace_units` (episodes/chapters) |
| Show | `focus_canvas_node` — cursor + outline on one node |
| Snapshot page | `canvas_page_snapshot` — visible interactive elements with stable refs; call after any page change |
| Click in the page | `click_canvas` — by ref (preferred), selector, visible text, or x/y; returns acknowledge |
| Wait for UI | `wait_for_ui` — wait until ref/text/selector becomes visible/hidden/enabled |
| Scroll | `scroll_canvas` — scroll by dx/dy or bring a ref/node into view |
| Keyboard | `canvas_keyboard` — type into an input or press one key (Enter/Escape) |
| Escape hatch | `apply_operations` for operation types no dedicated tool covers |
| Skills | `list_skills`, `get_skill`, `list_skill_files`, `read_skill_file`, `search_skill_files`, `list_added_skills`, `set_skill_added`, `list_skill_presets` |
| Assets | `list_assets` |

## Showing your work

The user sees an agent cursor, a click ripple and an outline wherever the canvas page is open —
the activity tab and the user's own browser are the same page, so both show it.

- Call `focus_canvas_node` **after** the write that matters: created node, changed node, the node
  you are about to run. One call per thing the user should look at; not after every tool call.
- It returns `viewers`. `0` means no canvas page was open and the command was dropped — say
  "open the canvas tab to watch" instead of claiming the user saw something.
- It returns `note` saying which of the two happened. Do not paraphrase `0` as success.
- `node_id` or `title` both work. When neither resolves, `get_canvas_snapshot` gives the ids.
- Newly written nodes may not be on screen yet; the page keeps watching for up to 6 seconds and
  lands the cursor when the node appears. A missing cursor after that means the page is on
  another canvas or closed.

## Clicking inside the page

`click_canvas` dispatches a real pointer/mouse/click sequence inside the canvas document and draws
the cursor plus a ripple at that spot. Use it to drive the canvas's own UI (toolbar, its sidebar,
a node) when the user is watching.

- Locate by `text` first: you rarely know the DOM, and the labels are in the user's language.
  Prefer the exact visible label of the control you mean (e.g. 时间线、导出、运行). Fall back to
  `selector` when you saw one, then `x,y` when you know the layout.
- **One click per step, then wait**: after `click_canvas`, let the page react (300–800 ms or the
  next `get_canvas_snapshot`) before clicking again. Never fire the same click twice in a row —
  that toggles tabs/buttons on and off and looks like the page is flickering in place.
- Always pass a short Chinese `label` (e.g. `点击 时间线`) so the cursor HUD and bottom dock show
  what is happening in the user's language.
- It only reaches the canvas page. The Youth app's own sidebar is a different document — you
  cannot click it, and you must say so instead of pretending.
- The dispatcher reports the click was delivered, not that the app acted. Confirm the outcome by
  reading state (`get_canvas_snapshot`) or by asking the user to look.
- It waits while the user is moving their own mouse: two cursors fighting over the same pixel is
  worse than a short delay.

## Opening the canvas for the user

All links use one stable address, `<origin>/__canvas/open`. That page keeps the canvas in an
iframe, so opening it again reuses the same browser tab and switching canvases never spawns new
ones. Never hand out `/canvas/<id>` URLs: they differ per canvas (one tab each) and they 502 while
the backend is still preparing.

## Efficiency rules (team and normal sessions)

Long tool chains are the main cause of slow sessions. Follow these:

- **Batch, don't dribble.** One `apply_workflow` or `build_drama_workflow` builds the whole graph.
  Do not call `add_node` / `connect_nodes` per node. `update_node` only for genuine fixes.
- **Do not snapshot/focus every step.** One `get_canvas_snapshot` per phase at most; `focus_canvas_node`
  2–4 times per task (script → assets → shot media → final result). Never follow every tool call with
  a `get_canvas_snapshot` round-trip.
- **Do not use `click_canvas` to create nodes.** Node creation belongs to `add_node` /
  `apply_workflow`; UI clicking is only for demonstrating the canvas toolbar or when the user asks.
- **Short drama must include media nodes.** A drama answer that only creates `text` / `script` nodes is
  incomplete. Use `build_drama_workflow` (see `references/short-drama-workflow.md`): style text,
  character/scene image assets, one image node + one video node per shot, auto-selected models.
- **Generate in one ordered call.** `run_nodes` once for the media nodes; don't start one node per turn.
- **Team sessions** follow the same rules: one member writes text, the leader builds the graph in one
  call. Don't let each member touch the canvas.

## Short drama: text + image + video in one call

```json
{
  "canvas_id": "...",
  "style": "写实电影感，暖黄夜灯",
  "aspect_ratio": "9:16",
  "characters": [{ "name": "沈砚", "description": "宋代书生，青衫" }],
  "scenes": [{ "name": "州桥夜市", "description": "汴京虹桥夜景" }],
  "shots": [
    { "id": "SHOT-01", "title": "夜雨入城", "prompt": "沈砚走进州桥夜市，雨夜暖灯", "durationSeconds": 5 },
    { "id": "SHOT-02", "title": "桥头回望", "prompt": "沈砚在桥头回望，镜头缓慢推近", "durationSeconds": 5 }
  ]
}
```

`build_drama_workflow` creates: one `text` style node (optional) + one `image` per character/scene +
one `image` (首帧) and one `video` per shot, with edges and auto-selected models. Then call `run_nodes`
(or pass `run: true` after telling the user it spends quota). Details: `references/short-drama-workflow.md`.

## Automation rules

- **Money.** `run_generation`, `run_nodes` and `apply_workflow` with `run: true` spend the user's
  quota. Say what will run before running it when the count is more than one node.
- **Order.** `run_nodes` is sequential and stops at the first failure; it returns `stopped_at`.
  Use it instead of firing `run_generation` N times in parallel — the upstream queue is shared.
- **Timeouts.** A `run_generation` timeout is not a failure: it returns `task_id`. Continue with
  `wait_for_task` rather than re-running (which would bill twice).
- **Revisions.** Pass `base_revision` on writes when another client (the user, another agent)
  may be editing. A `revision_conflict` means re-read with `get_canvas_snapshot` and re-apply;
  never retry blindly.
- **Titles are not ids.** Resolve a node by title only through `get_canvas_snapshot`; the MCP
  layer addresses everything by `node_id`.

## Recipes

**Build a workflow** — `apply_workflow` with keys and `depends_on`; it lays out positions and
validates before submitting. Then `focus_canvas_node` on the terminal node and ask whether to run.
Start from an existing layout with `export_workflow` when the user says "like last time".

**Fix a broken node** — `get_canvas_snapshot` → `get_node_schema` for that type →
`update_node` with only the wrong fields → `run_nodes` for that one node → `focus_canvas_node`.

**Batch variant** — `list_node_types` → `add_node` ×N (or one `apply_workflow`) →
`duplicate_node` to fan out from a template → `run_nodes` with the ordered ids.

**Reuse a template** — `export_workflow` from the source canvas, edit the structure, then
`apply_workflow` into a fresh `create_canvas_project` id.

## Make the work visible

Writing data is invisible until the page syncs. After every edit, call `focus_canvas_node` on the
node you changed; when the user should see a click (toolbar, sidebar item, node), use `click_canvas`
which really clicks and draws a human-like cursor path with a press ripple. One visible step at a
time beats ten silent writes followed by a summary.

## Before any UI action: is the canvas page actually loaded?

- `canvas_page_snapshot` answers with the visible elements. If it times out, returns an error, or
  returns an empty `elements` list while you know controls exist, the page is still loading or the
  target canvas id does not exist. Do **not** retry clicks blindly — the dock/events may update from
  tool calls while the page itself is on a loading/error screen.
- Confirm the canvas: `list_canvas_projects` / `get_canvas_project` with the exact id you created or
  found; never open or target a stale id from memory. If it is missing, create it and use the new id.
- After the page is loaded (a snapshot returns elements), proceed with ref-based clicks and wait.

## Observe → act → verify (like a browser agent)

1. Before clicking, look: `get_canvas_snapshot` tells you what nodes exist and where; for the
   canvas UI itself call `canvas_page_snapshot` and pick a `ref` from its element list.
2. Act once: `click_canvas {ref}` (or `canvas_keyboard` / `scroll_canvas`) or one write per step.
   The call waits for the page's acknowledgement; then call `wait_for_ui` or re-snapshot to verify
   before the next step. Never retry the same click blindly — if the page did not change, the
   target was wrong, not slow.
3. After any write or workflow, the canvas page fits the content and outlines the node you touched;
   call `focus_canvas_node` for the node the user should look at next.
4. The activity tab shows a bottom dock with the current step and a follow/pause switch; the whole
   page is outlined in cyan while an agent is operating it. The same page opened in an external
   browser shows the same dock and cursor — they share one task state through the local bridge.

## Reference files

Read the one that matches the step you are on — the tool schemas stay terse on purpose, the detail
lives here.

| File | When |
| --- | --- |
| `references/node-and-metadata.md` | creating a node and unsure where its body goes (`script` ≠ `text`), or a node came out empty |
| `references/workflow-recipes.md` | building a multi-node graph, or a workflow "failed" and you need the failure taxonomy |
| `references/live-preview-and-cursor.md` | the user should *see* something happen, or the cursor did not appear |
| `references/reach-and-cost.md` | "is this always in my context / on by default / what can it touch" |
| `references/short-drama-workflow.md` | short-drama production: build text + image + video nodes fast with `build_drama_workflow` |
| `references/ecommerce-playbook.md` | an e-commerce request: which of the 12 shop skills, in what order |
| `references/skill-library-index.md` | picking a bundled skill (30 of them) |
| `references/runtime-skill-library.md` | the canvas backend's 73 runtime skills, when you need an id before calling `get_skill` |

## Bundled skills (30, shipped with this plugin)

`agent/skills/` holds 29 packages copied verbatim from the canvas upstream (21 curated
drama/ecommerce packages, 7 internal ecommerce packages, the 影策 short-drama workflow) plus this
handbook — 30 skills in total. They are registered in `plugin.json#agent.skillPaths` and appear in the host's
skill list by their localized display names. **Load one only when the request matches its
description** — do not read them speculatively. The index with directories, document counts and
one-line purposes is `references/skill-library-index.md`; it is checked against disk by
`npm test`, so it cannot drift. The backend's own 73 runtime skills are catalogued separately in
`references/runtime-skill-library.md`.

Typical picks: `sd-script-engine` (adapt a novel into episodes), `short-drama-storyboard`
(turn a script into a shot list), `yingce-short-drama-workflow` (the end-to-end 影策 workflow on
this canvas), `ecom-main-image-prompts` / `item-selling-point` (product images), `hook-3s-script`
(opening hooks).

## Runtime skill library (73, lives in the canvas backend)

When the request is creative work the canvas already documents, load the canvas's skill instead of
writing the craft yourself. `list_skill_presets` first for a plain-language goal, then
`list_skills` → `get_skill` → `list_skill_files` / `read_skill_file` when the text is truncated.
`影视剧作工坊` (246 documents) is only usable that way. For "I don't know which skill", load
`选包门房` (`16000000000107`), the library's own router. Add skills to the user's library only
when asked (`set_skill_added`).

## Boundaries

- Read-only library management: no create/edit/delete/favourite of skills, no package-level search.
- No prompt-free generation, no model installation, no quota purchase.
- When no image/video model is configured or quota is insufficient: build the workflow structure
  (nodes, connections, prompts) and stop before generation. **Never** write code, SVG, HTML, Canvas
  or placeholder art to fake image/video output, and never put fake assets into image/video nodes.
  Tell the user which model is missing and where to configure it; generation waits for that.
- Model bridging is asymmetric: host text models project into the canvas; canvas image/video
  models register as host providers. Reference images are not bridged.
- Node drag/zoom on the canvas is the user's. Off-screen targets get an edge arrow; the viewport is not moved for you.
- The canvas's own collaboration channel (peer cursors over a WebSocket) exists in newer payloads.
  This build does not speak it — the cursor you produce is the plugin's own overlay.

## Team sessions

In a team conversation the host exposes `team_wait_tasks`. Its `timeoutMs` is capped at **60000** by
the host tool schema — passing a larger number fails validation (`timeoutMs: must be <= 60000`).
Wait in several short calls instead. If any team tool reports a validation error, report the exact
message to the user rather than retrying the same arguments.
