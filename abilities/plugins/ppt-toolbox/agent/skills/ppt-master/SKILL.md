---
name: ppt-master
description: >
  DEFAULT and MANDATORY presentation workflow — use this FIRST for any request to create,
  build, regenerate, template-fill, enhance or edit a presentation / PPT / deck / 演示文稿 /
  幻灯片 (including "做一份 PPT"). It runs the full pipeline: browser confirmation page
  (design confirmation in the user's browser), SVG slide authoring, live preview in the
  browser, visual checks, and editable PPTX export. Never write a deck directly with
  python-pptx or the ppt-authoring toolbox when this workflow applies.
metadata:
  version: "4.2.0"
---

# PPT Master Skill

> **This is the default PPT route.** Any request to make / regenerate / template-fill / enhance a presentation or PPT (including vague ones like "做一份 PPT") starts here, not with the low-level `ppt-authoring` python-pptx scripts. The pipeline owns the user gates: the browser confirmation page (`scripts/confirm_ui/server.py --daemon`, auto-opens the browser), the SVG slide authoring, the live preview (`scripts/svg_editor/server.py --live --daemon`, auto-opens the browser), and the final PPTX export. Do not skip the confirmation page or the preview page.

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
2. **Blocking means stop** — At every `⛔ BLOCKING` gate, wait for explicit user confirmation. Do not decide on the user's behalf.
3. **No cross-phase bundling** — Do not combine work across an unclosed gate. Once the route's final user gate closes, later non-blocking steps may continue automatically.
4. **Gate before entry** — Verify every listed prerequisite before entering a step.
5. **No speculative execution** — Do not prepare later-phase artifacts before their owning step.
6. **Deterministic routing** — Do not add a route-choice question when [`routing.md`](workflows/routing.md) resolves the request. If a route prerequisite is missing, state it and stop that route.
7. **Owning-source recovery** — On failure, repair or regenerate the owning source artifact and resume from the route's declared pointer. Do not silently downgrade a required artifact.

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
- `ppt_wait_confirmation` — keeps the Youth conversation waiting inside the plugin handler while the user submits the current confirmation stage, then returns the confirmed stage (or a timeout). No terminal command is involved.
- `ppt_project_status` — reports a project's stage, confirmed design summary, browser services, slides and exports.
- `ppt_show_workspace` — opens the PPT Toolkit workspace view focused on the project.
- `ppt_page_drafts` — lists, claims, fails, or completes planned pages (`.ppt-toolbox/page-drafts.json`) for a new-page edit request.

Required host behaviour:

1. **Always report the browser URL in the chat reply.** Start the confirmation page with `confirm_ui/server.py <project_path> --daemon` and the live preview with `scripts/svg_editor/server.py <project_path> --live --daemon` (never `--wait` / `--wait-only` in Youth: the terminal host interrupts long-blocking commands and the conversation stops). After starting a service (and after an in-browser editor launch), call `ppt_browser_service` with the project path and include the exact URL it returns in your reply, in the user's language. Tell the user they can open that page to confirm or modify the design before slides are generated. Never omit the URL, never replace it with a vague "open the browser", and call the tool again if the service restarted on a new port. For the confirmation service, call `ppt_wait_confirmation` right after writing the URL: it keeps this conversation waiting in the plugin handler and returns as soon as the user submits the current stage (or after the timeout). Do not wait in the terminal and do not end the turn before the tool returns. When it returns `status: confirmed`, read `confirm_ui/result.json` and continue the workflow in the same turn. If the tool is unavailable (running outside Youth), report the URL printed by the launch log instead.
2. **Keep the workspace view in sync.** Call `ppt_show_workspace` after creating the project directory, after final confirmation is received, and after exporting the PPTX, so the user sees the project's stage, design summary, slides and exports in the workspace view.
3. **Do not bypass the user's confirmation.** `ppt_wait_confirmation` only observes `confirm_ui/result.json`; the design confirmation gate (`⛔ BLOCKING`) still requires the user to submit it themselves on the page.
4. **Non-blocking terminal flow.** Never invoke `confirm_ui/server.py` with `--wait` or `--wait-only`, and never poll in a terminal loop. Launch with `--daemon`, call `ppt_browser_service`, report the URL, then call `ppt_wait_confirmation` and keep the conversation waiting until it returns. If it returns `status: timeout`, ask the user to finish on the still-open page and call `ppt_wait_confirmation` again.

## Repository Compatibility

- This package is a workflow/skill, not a generic application scaffold. Do not create `.worktrees/`, `tests/`, branch workflows, or generic engineering structure by default.
- Keep required workflow, reference, script, and template documentation inside this Skill directory.
- Repository-level documents may point into the package; package runtime files must not depend on repository-level instructions.
- On Windows, if a documented `python3 ...` command is unavailable, rerun the same command with `python`.
- Sponsor information is optional reference material. Read the matching [`SPONSORS.md`](SPONSORS.md) or [`SPONSORS_CN.md`](SPONSORS_CN.md) only when the user explicitly requests a model, AI image model, API/provider, or hosted-service recommendation. Never surface sponsor or model recommendations proactively during normal generation, troubleshooting, or quality review.
