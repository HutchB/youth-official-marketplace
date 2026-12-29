---
name: ppt-master
description: >
  DEFAULT and MANDATORY presentation workflow — use this FIRST for any request to create,
  build, regenerate, template-fill, enhance or edit a presentation / PPT / deck / 演示文稿 /
  幻灯片 (including "做一份 PPT"). It runs the full pipeline in one continuous pass with
  recommended design defaults — no intermediate user confirmations by default: SVG slide
  authoring, live preview in the browser, visual checks, and editable PPTX export. The
  browser design review page is opt-in and only used when the user explicitly asks to
  confirm the design before generation. Never write a deck directly with python-pptx or
  the ppt-authoring toolbox when this workflow applies.
metadata:
  version: "4.3.0"
---

# PPT Master Skill

> **This is the default PPT route.** Any request to make / regenerate / template-fill / enhance a presentation or PPT (including vague ones like "做一份 PPT") starts here, not with the low-level `ppt-authoring` python-pptx scripts. By default the pipeline runs straight through with recommended design decisions and no user confirmation gates: the Strategist settles the design plan itself, then runs SVG slide authoring, the live preview (`scripts/svg_editor/server.py --live --daemon`, auto-opens the browser) and the final PPTX export. The browser design confirmation page (`scripts/confirm_ui/server.py --daemon`) is opt-in only: launch it solely when the user explicitly asks to review or confirm the design before generation. Never skip the live preview; do not launch the confirmation page by default.

PPT Master is a routed presentation workflow. This entry owns global execution discipline and route selection only; each selected route owns its procedure.

## Mandatory Load Order

1. Read this file.
2. Read [`workflows/routing.md`](workflows/routing.md).
3. Select exactly one top-level route from the routing authority.
4. Read only that route's authority and its explicitly triggered supporting documents.

| Selected route | Runtime authority |
|---|---|
| Generate PPTX | [`workflows/generate-pptx.md`](workflows/generate-pptx.md) |
| Create Template | [`workflows/create-template.md`](workflows/create-template.md) |
| Fill Native PPTX | [`workflows/template-fill-pptx.md`](workflows/template-fill-pptx.md) |
| Enhance Native PPTX | [`workflows/native-enhance-pptx.md`](workflows/native-enhance-pptx.md) |
| Edit request inside an existing project (new page draft / page rewrite / region rewrite) | [`workflows/stages/apply-page-draft.md`](workflows/stages/apply-page-draft.md) |

All routes follow the Youth host integration rules above for browser URLs and the workspace view.

**Hard rule — selected authority only**: Do not load another top-level route's procedure after routing. Profiles, stages, governance files, and child workflows refine the selected route; they never compete with it.

---

## Global Execution Discipline

1. **Serial execution** — Follow the selected authority's steps in order. A completed non-blocking step may continue directly to the next eligible step.
2. **Decide and proceed by default** — Design/recommendation fields are not user gates. Settle them with your own professional recommendations (using the documented defaults when the user gave no instruction) and continue without waiting. Only act on an explicit opt-in review request or a genuine missing-prerequisite `⛔ BLOCKING` gate.
3. **Blocking means stop** — At every remaining `⛔ BLOCKING` gate (such as an opt-in design review or an explicit refinement request), wait for explicit user confirmation. Do not decide on the user's behalf there.
4. **No cross-phase bundling** — Do not combine work across an unclosed required gate. Once the route's required gates close, later non-blocking steps may continue automatically.
5. **Gate before entry** — Verify every listed prerequisite before entering a step.
6. **No speculative execution** — Do not prepare later-phase artifacts before their owning step.
7. **Deterministic routing** — Do not add a route-choice question when [`routing.md`](workflows/routing.md) resolves the request. If a route prerequisite is missing, state it and stop that route.
8. **Owning-source recovery** — On failure, repair or regenerate the owning source artifact and resume from the route's declared pointer. Do not silently downgrade a required artifact.

## Global Communication Rules

- Match the user's language and source language unless the user explicitly overrides it.
- Localize user-facing option labels and explanations. Keep exact enum IDs or field names when needed for precision.
- Keep `design_spec.md` section headings and field names in the template's original English; content values may use the user's language.
- Before switching roles, read the corresponding role reference and output:

```markdown
## [Role Switch: <Role Name>]
📖 Reading role definition: references/<filename>.md
📋 Current task: <brief description>
```

---

## Youth Host Integration (workspace view & browser service URL)

This skill runs inside the PPT Toolkit plugin in Youth, which exposes four host tools alongside the scripts:

- `ppt_browser_service` — reads the running `confirm_ui` or `svg_editor` service lock for the project and returns its exact `url` plus a ready-to-send `userMessage`. The service launcher opens the browser itself; the tool never opens or reopens it.
- `ppt_wait_confirmation` — opt-in design-review only: keeps the Youth conversation waiting inside the plugin handler while the user submits the current confirmation stage, then returns the confirmed stage (or a timeout). No terminal command is involved.
- `ppt_project_status` — reports a project's stage, design summary, browser services, slides and exports.
- `ppt_show_workspace` — opens the PPT Toolkit workspace view focused on the project.
- `ppt_page_drafts` — lists, claims, fails, or completes planned pages (`.ppt-toolbox/page-drafts.json`) for a new-page edit request.

Required host behaviour:

1. **Report the live preview URL in the chat reply; do not block on it.** Default flow: start the live preview with `scripts/svg_editor/server.py <project_path> --live --daemon` (never `--wait` / `--wait-only` in Youth: the terminal host interrupts long-blocking commands and the conversation stops). Immediately call `ppt_browser_service` (project: `<project_path>`, service: `preview`) and include the exact URL it returns in your reply, in the user's language, so the user can watch slides appear and ask for changes in chat. Never omit the URL, never replace it with a vague "open the browser", and call the tool again if the service restarted on a new port. Keep generating without waiting for a reply.
2. **Design confirmation page is opt-in.** In the default flow do not launch `confirm_ui/server.py`, do not write `confirm_ui/recommendations.stage*.json`, and do not call `ppt_wait_confirmation`. Launch it only when the user explicitly asks to review or confirm the design before generation: start `confirm_ui/server.py <project_path> --daemon`, call `ppt_browser_service` (service: `confirm`), include the exact URL it returns in your reply in the user's language, and call `ppt_wait_confirmation` right after writing the URL so the conversation waits for the user's submission. Do not wait in the terminal and do not end the turn before the tool returns. When it returns `status: confirmed`, read `confirm_ui/result.json` and continue the workflow in the same turn. If the tool is unavailable (running outside Youth), report the URL printed by the launch log instead.
3. **Keep the workspace view in sync.** Call `ppt_show_workspace` after creating the project directory, after the design decisions are settled, and after exporting the PPTX, so the user sees the project's stage, design summary, slides and exports in the workspace view.
4. **Do not bypass an opt-in user confirmation.** When the design review page is active, `ppt_wait_confirmation` only observes `confirm_ui/result.json`; the user must submit each stage on the page themselves. The default autonomous flow has no such gate — never invent an extra confirmation question for it.
5. **Non-blocking terminal flow.** Never invoke any server with `--wait` or `--wait-only`, and never poll in a terminal loop. Launch services with `--daemon`; if a confirm wait returns `status: timeout`, ask the user to finish on the still-open page and call `ppt_wait_confirmation` again.

## Repository Compatibility

- This package is a workflow/skill, not a generic application scaffold. Do not create `.worktrees/`, `tests/`, branch workflows, or generic engineering structure by default.
- Keep required workflow, reference, script, and template documentation inside this Skill directory.
- Repository-level documents may point into the package; package runtime files must not depend on repository-level instructions.
- On Windows, if a documented `python3 ...` command is unavailable, rerun the same command with `python`.
- Sponsor information is optional reference material. Read the matching [`SPONSORS.md`](SPONSORS.md) or [`SPONSORS_CN.md`](SPONSORS_CN.md) only when the user explicitly requests a model, AI image model, API/provider, or hosted-service recommendation. Never surface sponsor or model recommendations proactively during normal generation, troubleshooting, or quality review.
