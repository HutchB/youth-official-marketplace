---
description: Materialize a planned page or apply a page edit request in an existing PPT Master project.
---

# Apply a Page Draft / Edit Request

Conditional stage of Generate PPTX for an **existing project** when the PPT Toolkit workspace hands over an edit request (ADR 0002 / ADR 0003). The request is one of:

- **New page** — a planned page (draft id like `pd_xxx`) in `.ppt-toolbox/page-drafts.json`; insert a new SVG at the requested placement.
- **Page rewrite** — re-author one existing `svg_output/<NN>_<type>.svg`.
- **Region rewrite** — change only the framed region of one page.

## 1. Read the request and the draft

1. If the request names a draft id, call `ppt_page_drafts` (`operation: "list"`) or read `<project_path>/.ppt-toolbox/page-drafts.json`. Claim it with `operation: "claim"` before authoring so the workspace shows it as working.
2. If the project has `.ppt-toolbox/materialize-journal.json` or `.ppt-toolbox/materialize.lock`, a previous materialization was interrupted: run
   `python3 ${SKILL_DIR}/scripts/apply_page_draft.py <project_path> --repair` first. Never start a second insertion while either exists.
3. Read `design_spec.md` (especially §IX) and `spec_lock.md` for the design lock. A new page and a rewritten page follow the same visual system and naming rules as the rest of the deck — do not open a new confirmation stage and do not change the lock. In Youth this flow assumes the default autonomous Guided project (with `design_spec.md` and `spec_lock.md`).

## 2. Author the change

- **New page**: write the new page SVG to `<project_path>/.ppt-toolbox/incoming/<draft-id>.svg`. Choose a lowercase snake_case page type suffix (or reuse the kind from the draft: `section`, `compare`, `steps`, `data`, `summary`). Replace the draft's `brief` placeholder with the real page content — the same content standard as any Executor page.
- **Page rewrite**: overwrite the target `svg_output/<NN>_<type>.svg` in place. No renumbering happens; re-export afterwards.
- **Region rewrite**: change only elements inside the requested box (percent coordinates are relative to the page). Keep everything outside the box untouched.

Run the normal SVG quality gate (`scripts/svg_quality_checker.py`) on every changed page before materializing.

## 3. Stage the page documents

Do **not** edit `design_spec.md` or `notes/total.md` by hand — the materialization tool updates them atomically inside the same transaction and touched pages are locked until it finishes.

For a new page, write two (or three) staging files next to the SVG:

1. `<project_path>/.ppt-toolbox/incoming/<draft-id>.outline.md` — only the outline body bullets for the new page; the tool wraps them in the `#### Slide NN - <title>` block in `design_spec.md §IX` at the intended position.
2. `<project_path>/.ppt-toolbox/incoming/<draft-id>.notes.md` — only the speaker-notes body when notes are enabled; the tool adds the `# NN_<title>` heading and `---` separator in `notes/total.md`.
3. Do not hand-edit `spec_lock.md`: it is derived from `design_spec.md`. After materializing, refresh it with `python3 ${SKILL_DIR}/scripts/project_manager.py compile-lock <project_path>` and validate with `python3 ${SKILL_DIR}/scripts/project_manager.py validate <project_path>`.

## 4. Materialize

```bash
python3 ${SKILL_DIR}/scripts/apply_page_draft.py <project_path> \
  --draft-id <draft-id> \
  --file .ppt-toolbox/incoming/<draft-id>.svg \
  --type <page-type> \
  --title "<page title>" \
  --outline-file .ppt-toolbox/incoming/<draft-id>.outline.md \
  --notes-file .ppt-toolbox/incoming/<draft-id>.notes.md
```

The script performs one locked, recoverable transaction:

- takes `.ppt-toolbox/materialize.lock` so a second run cannot touch the affected pages;
- renumbers `svg_output/NN_<type>.svg` after the insertion point (two-phase moves);
- places the new SVG at its final numbered name;
- inserts the new `#### Slide NN - <title>` block in `design_spec.md §IX` and the new section in `notes/total.md` at the matching position;
- migrates `notes/<stem>.md`, `notes.json` keys, `notes/total.md` headings, §IX slide headings and `Page Count`;
- rewrites remaining drafts anchored `after-draft <draft-id>` to `after-page <new file>`;
- removes the draft from `.ppt-toolbox/page-drafts.json`, clears the lock, and records the rename map in `.ppt-toolbox/last-materialize.json` so the workspace can follow the selected page.

Then refresh the derived lock and validate the project:

```bash
python3 ${SKILL_DIR}/scripts/project_manager.py compile-lock <project_path>
python3 ${SKILL_DIR}/scripts/project_manager.py validate <project_path>
```

On interruption it exits with code 2 and keeps `.ppt-toolbox/materialize-journal.json`; rerun with `--repair` to finish. Then call `ppt_page_drafts` (`operation: "complete"`, `file: "<new page>"`) only if the draft still exists; normally it is already gone.

## 5. Report

- Call `ppt_show_workspace` so the workspace picks up the new page (the planning slot becomes the real page).
- Tell the user the page is authored and that the PPTX still reflects the previous export: ask them to re-export (or continue to the export step) when they are ready. Do not claim the deck is exported.
