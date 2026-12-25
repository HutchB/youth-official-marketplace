#!/usr/bin/env python3
"""
PPT Master - Page Draft Materialization Tool

Materializes a planned page (`.ppt-toolbox/page-drafts.json`) into a real
`svg_output/NN_<type>.svg` page, renumbering affected pages, migrating notes
and outline references, and removing the draft in one recoverable transaction
(ADR 0002 / ADR 0003).

Usage:
    python3 scripts/apply_page_draft.py <project_path> --draft-id <id> --file <new.svg> [--type <type>]
        [--title <page-title>] [--outline-file <outline.md>] [--notes-file <notes.md>]
    python3 scripts/apply_page_draft.py <project_path> --repair

The new SVG is authored by the Executor first (usually under
`<project_path>/.ppt-toolbox/incoming/<draft-id>.svg`). `--outline-file` holds
the new page's outline body for `design_spec.md §IX`, and `--notes-file` holds
its speaker notes body. The tool performs one locked transaction: it inserts
the §IX Slide block and notes section in place, renumbers every
`#### Slide NN -` heading, updates `Page Count`, grows `notes/total.md`
consistently, migrates `notes.json`, `notes/<stem>.md`, and the SVG file names,
and records the rename map in `.ppt-toolbox/last-materialize.json`.

Exit codes: 0 success, 1 usage/state error, 2 interrupted transaction (rerun
with --repair).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

from console_encoding import configure_utf8_stdio

configure_utf8_stdio()

TOOLBOX_DIR = ".ppt-toolbox"
DRAFT_FILE = "page-drafts.json"
JOURNAL_FILE = "materialize-journal.json"
LOCK_FILE = "materialize.lock"
LAST_FILE = "last-materialize.json"
INCOMING_DIR = "incoming"
TEMP_DIR = "_rename-tmp"
SLIDE_DIRS = ("svg_output", "svg_final", "slides")
SLIDE_RE = re.compile(r"^(\d+)([_-])(.+)\.svg$", re.IGNORECASE)
SLIDE_HEADING_RE = re.compile(r"^(####\s+Slide\s+)(\d+)(\s+-\s+.*)$", re.MULTILINE)
TOTAL_HEADING_RE = re.compile(r"^(#\s+)(\d+)(_.*|\s+.*)$", re.MULTILINE)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def fail(message: str, code: int = 1) -> None:
    print(json.dumps({"status": "error", "error": message}, ensure_ascii=False))
    sys.exit(code)


def slide_dir_of(project: Path) -> Path:
    for name in SLIDE_DIRS:
        candidate = project / name
        if candidate.is_dir():
            return candidate
    fail(f"no slide directory found (expected one of: {', '.join(SLIDE_DIRS)})")
    raise SystemExit(1)


def natural_key(name: str) -> tuple[int, str]:
    match = SLIDE_RE.match(name)
    if not match:
        return (10**9, name.lower())
    return (int(match.group(1)), match.group(3).lower())


def read_json(path: Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def load_store(project: Path) -> dict:
    return read_json(project / TOOLBOX_DIR / DRAFT_FILE, {"schemaVersion": 1, "drafts": []})


def save_store(project: Path, store: dict) -> None:
    write_json(project / TOOLBOX_DIR / DRAFT_FILE, store)


def find_draft(store: dict, draft_id: str) -> dict:
    for draft in store.get("drafts", []):
        if draft.get("id") == draft_id:
            return draft
    fail(f"draft not found: {draft_id}")
    raise SystemExit(1)


def placement_label(placement: dict, page_count: int) -> str:
    kind = placement.get("type")
    if kind == "after-page":
        return f"after page {placement.get('page')}"
    if kind == "after-draft":
        return f"after draft {placement.get('draftId')}"
    return f"at end (after page {page_count})"


def merged_entries(slide_names: list[str], drafts: list[dict]) -> list[tuple[str, str]]:
    """Mirror mergeDeckEntries from src/domain/page-draft.ts."""
    entries: list[dict] = [{"type": "page", "slide": name} for name in slide_names]
    entries += [{"type": "draft", "draft": draft} for draft in drafts]
    placed: set[int] = set()
    result: list[tuple[str, str]] = []
    by_page = {name: i for i, name in enumerate(slide_names)}

    def emit(index: int, seen: set[int]) -> None:
        if index in seen:
            return
        seen.add(index)
        entry = entries[index]
        placed.add(index)
        if entry["type"] == "page":
            result.append(("page", entry["slide"]))
            return
        result.append(("draft", entry["draft"].get("id", "")))
        for child, candidate in enumerate(entries):
            if child in seen or candidate["type"] != "draft":
                continue
            if candidate["draft"].get("placement", {}).get("type") == "after-draft" and candidate["draft"]["placement"].get("draftId") == entry["draft"].get("id"):
                emit(child, seen)

    # after-page anchors in page order
    for page in slide_names:
        page_index = by_page[page]
        emit(page_index, set())
        for idx, entry in enumerate(entries):
            if idx in placed or entry["type"] != "draft":
                continue
            placement = entry["draft"].get("placement", {})
            if placement.get("type") == "after-page" and placement.get("page") == page:
                emit(idx, set())
    # end anchors, then orphan after-page / after-draft drafts in stored order
    for idx, entry in enumerate(entries):
        if idx in placed:
            continue
        if entry["type"] == "draft" and entry["draft"].get("placement", {}).get("type") == "end":
            emit(idx, set())
    for idx, entry in enumerate(entries):
        if idx not in placed and entry["type"] == "draft":
            emit(idx, set())
    for idx, entry in enumerate(entries):
        if idx not in placed and entry["type"] == "page":
            emit(idx, set())
    return result


def plan_order(slide_names: list[str], drafts: list[dict], draft_id: str) -> tuple[list[str], int]:
    entries = merged_entries(slide_names, drafts)
    order: list[str] = []
    insert_at = 0
    for kind, value in entries:
        if kind == "page":
            order.append(value)
        elif value == draft_id:
            insert_at = len(order)
    return order, insert_at


def target_name(number: int, suffix: str, width: int, sep: str = "_") -> str:
    return f"{number:0{width}d}{sep}{suffix}.svg"


def stem_of(name: str) -> str:
    return name[:-4] if name.lower().endswith(".svg") else name


def derive_suffix(incoming: Path, kind: str) -> str:
    stem = incoming.stem
    match = re.match(r"^\d+[_-](.+)$", stem)
    raw = match.group(1) if match else stem
    raw = re.sub(r"[^0-9A-Za-z_-]+", "_", raw).strip("_").lower()
    return raw or kind or "page"



def section_bounds(text: str, heading_re: re.Pattern) -> tuple[int, int] | None:
    match = heading_re.search(text)
    if not match:
        return None
    start = match.start()
    next_heading = re.search(r"^##\s+", text[match.end():], re.MULTILINE)
    end = match.end() + next_heading.start() if next_heading else len(text)
    return start, end


def insert_design_spec_outline(project: Path, journal: dict) -> bool:
    """Insert the new page's Slide block into §IX before renumbering; idempotent via marker."""
    spec = project / "design_spec.md"
    outline = journal.get("outlineText")
    if not spec.exists() or outline is None:
        return False
    draft_id = journal.get("draftId", "")
    marker = f"<!-- ppt-toolbox-draft:{draft_id} -->"
    text = spec.read_text(encoding="utf-8")
    if marker in text:
        return False
    section = section_bounds(text, re.compile(r"^##\s+[^\n]*\bIX\b[^\n]*$", re.MULTILINE))
    if not section:
        # No §IX section: nothing structured to patch; leave the spec for migrate_design_spec.
        return False
    start, end = section
    body = text[start:end]
    headings = list(re.finditer(r"^####\s+Slide\s+\d+\s+-\s+.*$", body, re.MULTILINE))
    insert_at = int(journal.get("insertAt", 0))
    title = journal.get("title") or "New Page"
    block_lines = [f"#### Slide {(insert_at + 1):02d} - {title}", "", outline.strip(), marker, ""]
    block = "\n".join(block_lines)
    if insert_at < len(headings):
        offset = start + headings[insert_at].start()
        updated = text[:offset] + block + "\n" + text[offset:]
    else:
        trailing = body.rstrip()
        offset = start + len(trailing)
        updated = text[:offset] + "\n\n" + block.rstrip() + "\n" + text[offset:]
    spec.write_text(updated, encoding="utf-8")
    return True


def insert_notes_section(project: Path, journal: dict) -> bool:
    """Insert the new page's speaker-notes section into notes/total.md; idempotent via marker."""
    notes = journal.get("notesText")
    if notes is None:
        return False
    total = project / "notes" / "total.md"
    if not total.exists():
        return False
    draft_id = journal.get("draftId", "")
    marker = f"<!-- ppt-toolbox-draft:{draft_id} -->"
    text = total.read_text(encoding="utf-8")
    if marker in text:
        return False
    insert_at = int(journal.get("insertAt", 0))
    width = int(journal.get("width", 2))
    new_name = journal.get("newName", "")
    stem = stem_of(new_name)
    match = SLIDE_RE.match(new_name)
    if match:
        number = int(match.group(1))
        suffix = match.group(3)
        heading = f"# {number:0{width}d}_{suffix}"
    else:
        heading = f"# {stem}"
    block_lines = [heading, "", notes.strip(), marker, "", "---", "", ""]
    block = "\n".join(block_lines)
    headings = list(re.finditer(r"^#\s+.*$", text, re.MULTILINE))
    if insert_at < len(headings):
        offset = headings[insert_at].start()
        updated = text[:offset] + block + text[offset:]
    else:
        trailing = text.rstrip()
        updated = trailing + "\n\n" + block
    total.write_text(updated, encoding="utf-8")
    return True


def strip_draft_markers(project: Path, draft_id: str) -> None:
    marker = f"<!-- ppt-toolbox-draft:{draft_id} -->"
    for path in (project / "design_spec.md", project / "notes" / "total.md"):
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")
        if marker not in text:
            continue
        updated = "\n".join(line for line in text.splitlines() if marker not in line)
        updated = re.sub(r"\n{3,}", "\n\n", updated)
        path.write_text(updated.rstrip() + "\n", encoding="utf-8")


def migrate_notes(project: Path, renames: dict[str, str], width: int) -> list[str]:
    moved: list[str] = []
    notes_dir = project / "notes"
    notes_json_path = project / "notes.json"
    if notes_json_path.exists():
        data = read_json(notes_json_path, {})
        if isinstance(data, dict):
            old_to_new = dict(renames)
            for old, new in renames.items():
                old_to_new[stem_of(old)] = stem_of(new)
                old_to_new[str(int(SLIDE_RE.match(old).group(1)))] = str(int(SLIDE_RE.match(new).group(1)))
                old_to_new[f"{int(SLIDE_RE.match(old).group(1)):02d}"] = f"{int(SLIDE_RE.match(new).group(1)):02d}"
            remapped: dict = {}
            changed = False
            for key, value in data.items():
                new_key = old_to_new.get(key, key)
                if new_key != key:
                    changed = True
                remapped[new_key] = value
            if changed:
                write_json(notes_json_path, remapped)
                moved.append("notes.json")
    if notes_dir.is_dir():
        for old, new in renames.items():
            src = notes_dir / f"{stem_of(old)}.md"
            dst = notes_dir / f"{stem_of(new)}.md"
            if src == dst:
                continue
            if src.exists():
                if dst.exists():
                    dst.unlink()
                src.replace(dst)
                moved.append(f"notes/{stem_of(new)}.md")
        total = notes_dir / "total.md"
        if total.exists():
            number_map: dict[str, str] = {}
            for old, new in renames.items():
                old_n = int(SLIDE_RE.match(old).group(1))
                new_n = int(SLIDE_RE.match(new).group(1))
                number_map[str(old_n)] = f"{new_n:0{width}d}"
                number_map[f"{old_n:02d}"] = f"{new_n:0{width}d}"
            text = total.read_text(encoding="utf-8")

            def repl(match: re.Match) -> str:
                mapped = number_map.get(match.group(2))
                return f"{match.group(1)}{mapped}{match.group(3)}" if mapped else match.group(0)

            updated = TOTAL_HEADING_RE.sub(repl, text)
            if updated != text:
                total.write_text(updated, encoding="utf-8")
                moved.append("notes/total.md")
    return moved


def migrate_design_spec(project: Path, page_count: int) -> list[str]:
    changed: list[str] = []
    spec = project / "design_spec.md"
    if not spec.exists():
        return changed
    text = spec.read_text(encoding="utf-8")
    counter = {"n": 0}

    def repl(match: re.Match) -> str:
        counter["n"] += 1
        return f"{match.group(1)}{counter['n']:02d}{match.group(3)}"

    updated = SLIDE_HEADING_RE.sub(repl, text)
    updated = re.sub(r"(\|\s*Page Count\s*\|\s*)\d+(\s*\|)", lambda m: f"{m.group(1)}{page_count}{m.group(2)}", updated)
    if updated != text:
        spec.write_text(updated, encoding="utf-8")
        changed.append("design_spec.md")
    return changed


def move_files(project: Path, slide_dir: Path, renames: dict[str, str], incoming: Path, new_name: str, journal: dict) -> None:
    temp_dir = project / TOOLBOX_DIR / TEMP_DIR
    temp_dir.mkdir(parents=True, exist_ok=True)
    staged: list[tuple[Path, Path]] = []
    # Phase 1: move every outgoing file to a temp path so overlapping names never collide.
    for index, (old, new) in enumerate(sorted(renames.items())):
        src = slide_dir / old
        if src.exists():
            temp = temp_dir / f"{index:04d}.svg"
            src.replace(temp)
            staged.append((temp, slide_dir / new))
        elif (slide_dir / new).exists():
            continue
        else:
            fail(f"INTERRUPTED: expected slide file missing: {old}", code=2)
    for temp, dst in staged:
        dst.parent.mkdir(parents=True, exist_ok=True)
        temp.replace(dst)
    # Phase 2: place the new page file.
    scratch = temp_dir / "incoming.svg"
    if incoming.exists():
        shutil.copyfile(incoming, scratch)
        scratch.replace(slide_dir / new_name)
    elif not (slide_dir / new_name).exists():
        fail(f"INTERRUPTED: incoming SVG missing: {incoming}", code=2)
    shutil.rmtree(temp_dir, ignore_errors=True)
    journal["status"] = "migrating"
    write_json(project / TOOLBOX_DIR / JOURNAL_FILE, journal)


def finish(project: Path, journal: dict, slide_dir: Path) -> dict:
    renames: dict[str, str] = journal["renames"]
    width = int(journal.get("width", 2))
    # Migrate existing notes before inserting the new section: the migration map would
    # otherwise renumber the freshly inserted heading a second time.
    moved = migrate_notes(project, renames, width)
    inserted_outline = insert_design_spec_outline(project, journal)
    inserted_notes = insert_notes_section(project, journal)
    specs = migrate_design_spec(project, int(journal["pageCount"]))
    # Remove the draft and any incoming file left behind.
    store = load_store(project)
    new_name = journal["newName"]
    remaining = []
    for draft in store.get("drafts", []):
        if draft.get("id") == journal["draftId"]:
            continue
        placement = draft.get("placement") or {}
        if placement.get("type") == "after-draft" and placement.get("draftId") == journal["draftId"]:
            draft = {**draft, "placement": {"type": "after-page", "page": new_name}, "updatedAt": now_iso()}
        remaining.append(draft)
    store["drafts"] = remaining
    save_store(project, store)
    incoming = project / TOOLBOX_DIR / INCOMING_DIR / f"{journal['draftId']}.svg"
    if incoming.exists():
        incoming.unlink()
    strip_draft_markers(project, journal["draftId"])
    write_json(project / TOOLBOX_DIR / LAST_FILE, {
        "draftId": journal["draftId"],
        "newName": new_name,
        "renames": renames,
        "at": int(datetime.now(timezone.utc).timestamp() * 1000),
    })
    journal_path = project / TOOLBOX_DIR / JOURNAL_FILE
    if journal_path.exists():
        journal_path.unlink()
    lock_path = project / TOOLBOX_DIR / LOCK_FILE
    if lock_path.exists():
        lock_path.unlink()
    migrated: list[str] = []
    for name in [*moved, *specs, *(["design_spec.md"] if inserted_outline else []), *(["notes/total.md"] if inserted_notes else [])]:
        if name not in migrated:
            migrated.append(name)
    return {
        "status": "ok",
        "draftId": journal["draftId"],
        "inserted": journal["newName"],
        "position": journal["insertAt"] + 1,
        "pageCount": journal["pageCount"],
        "renames": renames,
        "migrated": migrated,
    }


def repair(project: Path) -> None:
    journal_path = project / TOOLBOX_DIR / JOURNAL_FILE
    if not journal_path.exists():
        fail("no materialize journal to repair")
    journal = read_json(journal_path, {})
    if not journal.get("renames"):
        journal_path.unlink()
        lock_path = project / TOOLBOX_DIR / LOCK_FILE
        if lock_path.exists():
            lock_path.unlink()
        print(json.dumps({"status": "ok", "repaired": "empty journal removed"}))
        return
    slide_dir = project / (journal.get("slideDir") or "svg_output")
    slide_dir.mkdir(parents=True, exist_ok=True)
    renames: dict[str, str] = journal["renames"]
    new_name: str = journal["newName"]
    temp_dir = project / TOOLBOX_DIR / TEMP_DIR
    temp_dir.mkdir(parents=True, exist_ok=True)
    ordered = sorted(renames.items())
    # Phase 1: stash every file still sitting under an old name.
    for index, (old, _new) in enumerate(ordered):
        temp = temp_dir / f"{index:04d}.svg"
        src = slide_dir / old
        if temp.exists():
            continue
        if src.exists():
            src.replace(temp)
    # Phase 2: place every stashed file under its final name.
    for index, (_old, new) in enumerate(ordered):
        temp = temp_dir / f"{index:04d}.svg"
        if temp.exists():
            temp.replace(slide_dir / new)
    # Place the new page from the incoming staging or leftover temp copy.
    incoming_stage = project / TOOLBOX_DIR / INCOMING_DIR / f"{journal['draftId']}.svg"
    incoming_temp = temp_dir / "incoming.svg"
    if not (slide_dir / new_name).exists():
        if incoming_temp.exists():
            incoming_temp.replace(slide_dir / new_name)
        elif incoming_stage.exists():
            incoming_stage.replace(slide_dir / new_name)
    shutil.rmtree(temp_dir, ignore_errors=True)
    for new in renames.values():
        if not (slide_dir / new).exists():
            fail(f"INTERRUPTED: cannot repair, missing {new}", code=2)
    if not (slide_dir / new_name).exists():
        fail(f"INTERRUPTED: cannot repair, missing new page {new_name}", code=2)
    result = finish(project, journal, slide_dir)
    print(json.dumps({**result, "repaired": True}, ensure_ascii=False))


def discover_projects(path: Path) -> Path:
    path = path.resolve()
    if path.is_file():
        path = path.parent
    if (path / TOOLBOX_DIR).is_dir():
        return path
    fail(f"not a PPT Master project (missing {TOOLBOX_DIR}/): {path}")
    raise SystemExit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description="Materialize a page draft into a numbered SVG page.")
    parser.add_argument("project", help="PPT Master project directory")
    parser.add_argument("--draft-id", help="Draft id from .ppt-toolbox/page-drafts.json")
    parser.add_argument("--file", help="New SVG file authored for the draft")
    parser.add_argument("--type", default="", help="Page type suffix (default: derived from --file)")
    parser.add_argument("--title", default="", help="Title for the new page's Slide heading and outline")
    parser.add_argument("--outline-file", default="", help="Markdown body inserted under the new Slide heading in design_spec.md §IX")
    parser.add_argument("--notes-file", default="", help="Speaker notes body inserted into notes/total.md for the new page")
    parser.add_argument("--repair", action="store_true", help="Resume an interrupted materialization")
    args = parser.parse_args()

    project = discover_projects(Path(args.project))
    if args.repair:
        repair(project)
        return
    if not args.draft_id or not args.file:
        fail("--draft-id and --file are required")

    store = load_store(project)
    draft = find_draft(store, args.draft_id)
    journal_path = project / TOOLBOX_DIR / JOURNAL_FILE
    lock_path = project / TOOLBOX_DIR / LOCK_FILE
    if journal_path.exists() or lock_path.exists():
        fail("INTERRUPTED: a previous materialization is unfinished; run --repair first", code=2)

    slide_dir = slide_dir_of(project)
    slide_names = sorted(
        [entry.name for entry in slide_dir.iterdir() if entry.is_file() and SLIDE_RE.match(entry.name)],
        key=natural_key,
    )
    drafts = store.get("drafts", [])
    order, insert_at = plan_order(slide_names, drafts, args.draft_id)
    incoming = Path(args.file)
    if not incoming.is_absolute():
        candidate = project / incoming
        incoming = candidate if candidate.exists() else incoming.resolve()
    if not incoming.exists():
        fail(f"new SVG not found: {args.file}")

    width = len(SLIDE_RE.match(slide_names[0]).group(1)) if slide_names else 2
    width = max(width, 2)
    suffix = args.type or derive_suffix(incoming, str(draft.get("kind", "page")))
    final_names: list[str] = []
    for index in range(len(order) + 1):
        if index == insert_at:
            final_names.append(target_name(index + 1, suffix, width, "_"))
        else:
            order_index = index if index < insert_at else index - 1
            old = order[order_index]
            old_match = SLIDE_RE.match(old)
            final_names.append(target_name(index + 1, old_match.group(3), width, old_match.group(2)))
    new_name = final_names[insert_at]
    renames: dict[str, str] = {}
    cursor = 0
    for index in range(len(order) + 1):
        if index == insert_at:
            continue
        renames[order[cursor]] = final_names[index]
        cursor += 1

    staging = project / TOOLBOX_DIR / INCOMING_DIR / f"{args.draft_id}.svg"
    if incoming.resolve() != staging.resolve():
        staging.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(incoming, staging)

    def read_optional(path_text: str) -> str | None:
        if not path_text:
            return None
        path = Path(path_text)
        if not path.is_absolute():
            candidate = project / path
            path = candidate if candidate.exists() else path.resolve()
        if not path.exists():
            fail(f"file not found: {path_text}")
        return path.read_text(encoding="utf-8")

    title = args.title.strip() or str(draft.get("brief") or "").strip()[:60] or "New Page"
    journal = {
        "schemaVersion": 1,
        "draftId": args.draft_id,
        "status": "renaming",
        "startedAt": now_iso(),
        "slideDir": slide_dir.name,
        "width": width,
        "insertAt": insert_at,
        "newName": new_name,
        "pageCount": len(order) + 1,
        "renames": renames,
        "title": title,
        "outlineText": read_optional(args.outline_file),
        "notesText": read_optional(args.notes_file),
    }
    write_json(project / TOOLBOX_DIR / LOCK_FILE, {
        "draftId": args.draft_id,
        "startedAt": now_iso(),
        "pid": os.getpid(),
        "affected": sorted(set(renames.values()) | {new_name}),
    })
    write_json(journal_path, journal)
    move_files(project, slide_dir, renames, staging, new_name, journal)
    # Mark draft working before finalizing.
    for item in drafts:
        if item.get("id") == args.draft_id:
            item["status"] = "working"
            item["updatedAt"] = now_iso()
    save_store(project, store)
    result = finish(project, journal, slide_dir)
    result["placement"] = placement_label(draft.get("placement", {}), len(order))
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
