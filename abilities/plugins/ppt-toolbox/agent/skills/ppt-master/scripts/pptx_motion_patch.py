#!/usr/bin/env python3
"""
PPT Master - PPTX Motion Patch

Patch page transitions and object animations on an existing PPTX in place
through OOXML, delegating effect semantics, XML writing, and validation to the
shared transition and animation cores.

Usage:
    python3 scripts/pptx_motion_patch.py deck.pptx --transition fade --slides all
    python3 scripts/pptx_motion_patch.py deck.pptx --animate fade --slides 1,3-5
    python3 scripts/pptx_motion_patch.py deck.pptx --clear --slides 2

Examples:
    python3 scripts/pptx_motion_patch.py deck.pptx \\
        --transition push --direction left \\
        --animate wipe_up --duration 600 --delay 100 --slides 1,3-5

Dependencies:
    Same repository dependencies as pptx_animations.py and pptx_transitions.py.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

_SCRIPTS_DIR = Path(__file__).resolve().parent
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))

from console_encoding import configure_utf8_stdio  # noqa: E402

configure_utf8_stdio()

from pptx_animations import (  # noqa: E402
    create_sequence_timing_xml,
    normalize_animation_effect,
    normalize_animation_trigger,
    validate_slide_animation_structure,
)
from pptx_transitions import (  # noqa: E402
    AdvanceUpdate,
    EnterUpdate,
    apply_slide_motion_xml,
    describe_transition_effect,
    parse_source_xml,
    serialize_source_xml,
    validate_slide_transition_xml,
)

PML_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
DRAWINGML_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
P14_NS = "http://schemas.microsoft.com/office/powerpoint/2010/main"
MC_NS = "http://schemas.openxmlformats.org/markup-compatibility/2006"

_SLIDE_PART_RE = re.compile(r"ppt/slides/slide([1-9]\d*)\.xml")
_SLIDE_ORDER = ("cSld", "clrMapOvr", "transition", "timing", "extLst")
_SHAPE_TAGS = frozenset({"sp", "pic", "graphicFrame", "grpSp", "cxnSp"})
_TRANSITIONS = ("fade", "push", "wipe", "dissolve", "cut", "cover", "none")
_DIRECTION_ALIASES = {
    "l": "left",
    "r": "right",
    "u": "up",
    "d": "down",
    "left": "left",
    "right": "right",
    "up": "up",
    "down": "down",
    "up_left": "up_left",
    "up_right": "up_right",
    "down_left": "down_left",
    "down_right": "down_right",
}
_ANIMATION_ALIASES = {"wipe-up": "wipe_up"}


class MotionPatchError(ValueError):
    """User-facing patch error."""


def _qn(namespace: str, tag: str) -> str:
    return f"{{{namespace}}}{tag}"


def _local(element: ET.Element) -> str:
    return element.tag.rsplit("}", 1)[-1]


def parse_slides(spec: str, total: int) -> list[int]:
    if spec.strip().lower() == "all":
        return list(range(1, total + 1))
    selected: set[int] = set()
    for chunk in spec.split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        match = re.fullmatch(r"(\d+)(?:-(\d+))?", chunk)
        if not match:
            raise MotionPatchError(f"cannot parse slide range: {chunk}")
        start = int(match.group(1))
        end = int(match.group(2) or start)
        if start < 1 or end < start or end > total:
            raise MotionPatchError(f"slide range {chunk} is outside 1..{total}")
        selected.update(range(start, end + 1))
    return sorted(selected)


def read_package(path: Path) -> dict[str, bytes]:
    try:
        with zipfile.ZipFile(path, "r") as archive:
            bad = archive.testzip()
            if bad is not None:
                raise MotionPatchError(f"corrupt ZIP entry: {bad}")
            return {
                info.filename: archive.read(info.filename)
                for info in archive.infolist()
            }
    except zipfile.BadZipFile as exc:
        raise MotionPatchError(f"not a valid ZIP/PPTX package: {path}") from exc


def write_package_atomic(path: Path, entries: dict[str, bytes]) -> None:
    ordered = sorted(
        entries.items(),
        key=lambda item: (item[0] != "[Content_Types].xml", item[0]),
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(
        prefix=".ppt-motion-",
        suffix=".pptx",
        dir=str(path.parent),
    )
    os.close(fd)
    try:
        with zipfile.ZipFile(
            temp_name,
            "w",
            compression=zipfile.ZIP_DEFLATED,
            compresslevel=6,
        ) as archive:
            for name, data in ordered:
                info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data, compresslevel=6)
        os.replace(temp_name, path)
    except BaseException:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def slide_parts(entries: dict[str, bytes]) -> list[tuple[int, str]]:
    parts: list[tuple[int, str]] = []
    for name in entries:
        match = _SLIDE_PART_RE.fullmatch(name)
        if match:
            parts.append((int(match.group(1)), name))
    return sorted(parts)


def slide_shape_ids(root: ET.Element) -> list[int]:
    ids: list[int] = []
    sp_tree = root.find(f"{_qn(PML_NS, 'cSld')}/{_qn(PML_NS, 'spTree')}")
    if sp_tree is None:
        return ids
    for child in sp_tree:
        if _local(child) not in _SHAPE_TAGS:
            continue
        c_nv_pr = child.find(f".//{_qn(PML_NS, 'cNvPr')}")
        if c_nv_pr is None:
            continue
        value = c_nv_pr.get("id")
        if value and value.isdigit() and int(value) > 0:
            ids.append(int(value))
    return ids


def _parse_timing_fragment(timing_xml: str) -> ET.Element:
    if not timing_xml.strip():
        raise MotionPatchError("animation writer returned an empty timing fragment")
    wrapper = (
        f'<wrapper xmlns:p="{PML_NS}" xmlns:a="{DRAWINGML_NS}" '
        f'xmlns:r="{REL_NS}" xmlns:p14="{P14_NS}" xmlns:mc="{MC_NS}">'
        f"{timing_xml}</wrapper>"
    )
    children = list(ET.fromstring(wrapper))
    if len(children) != 1:
        raise MotionPatchError("animation writer returned an unexpected fragment")
    return children[0]


def _remove_timing_carriers(root: ET.Element) -> None:
    for child in list(root):
        if child.tag == _qn(PML_NS, "timing"):
            root.remove(child)
        elif child.tag == _qn(MC_NS, "AlternateContent") and any(
            node.tag == _qn(PML_NS, "timing") for node in child.iter()
        ):
            root.remove(child)


def _insert_timing(root: ET.Element, timing: ET.Element) -> None:
    _remove_timing_carriers(root)
    insert_at = len(root)
    for index, child in enumerate(root):
        if _local(child) == "extLst":
            insert_at = index
            break
    root.insert(insert_at, timing)


def _register_flags() -> None:
    for prefix, namespace in (
        ("p", PML_NS),
        ("a", DRAWINGML_NS),
        ("r", REL_NS),
        ("p14", P14_NS),
        ("mc", MC_NS),
    ):
        ET.register_namespace(prefix, namespace)


def _normalize_direction(direction: str | None, effect: str) -> str | None:
    options = describe_transition_effect(effect).get("effect_options", {})
    if "direction" not in options:
        if direction is not None:
            raise MotionPatchError(
                f"transition '{effect}' does not accept --direction"
            )
        return None
    resolved = _DIRECTION_ALIASES.get((direction or "left").strip().lower())
    if resolved is None:
        raise MotionPatchError(f"unknown transition direction: {direction}")
    allowed = options["direction"].get("values", [])
    if resolved not in allowed:
        raise MotionPatchError(
            f"transition '{effect}' does not support direction '{resolved}'"
        )
    return resolved


def _normalize_animation(animate: str) -> str:
    candidate = _ANIMATION_ALIASES.get(animate, animate.replace("-", "_"))
    try:
        return normalize_animation_effect(
            candidate,
            allow_none=False,
            allow_modes=False,
        )
    except ValueError as exc:
        raise MotionPatchError(str(exc)) from exc


def _validate_slide_xml(name: str, slide_xml: str | bytes) -> None:
    errors = list(validate_slide_transition_xml(slide_xml))
    data = (
        slide_xml.encode("utf-8")
        if isinstance(slide_xml, str)
        else slide_xml
    )
    try:
        root = ET.fromstring(data)
    except ET.ParseError as exc:
        raise MotionPatchError(f"{name}: slide XML is not parseable: {exc}") from exc
    errors.extend(
        validate_slide_animation_structure(
            root,
            require_supported_effects=False,
        )
    )
    if errors:
        raise MotionPatchError(f"{name}: " + "; ".join(errors))


def apply_transition(
    slide_xml: str,
    *,
    transition: str,
    duration_ms: int,
    direction: str | None,
) -> str:
    policy = "none" if transition == "none" else "replace"
    effect = None if transition == "none" else transition
    effect_options = None
    if effect is not None:
        resolved_direction = _normalize_direction(direction, effect)
        if resolved_direction is not None:
            effect_options = {"direction": resolved_direction}
    try:
        updated, _uses_timings = apply_slide_motion_xml(
            slide_xml,
            enter=EnterUpdate(
                policy=policy,
                effect=effect,
                duration=duration_ms / 1000,
                effect_options=effect_options,
            ),
            advance=AdvanceUpdate(mode="preserve"),
        )
    except ValueError as exc:
        raise MotionPatchError(str(exc)) from exc
    return updated


def apply_animation(
    slide_xml: str,
    *,
    animate: str,
    duration_ms: int,
    delay_ms: int,
    trigger: str,
) -> str:
    _register_flags()
    try:
        root = parse_source_xml(slide_xml)
    except ET.ParseError as exc:
        raise MotionPatchError(f"slide XML is not parseable: {exc}") from exc
    if animate == "none":
        _remove_timing_carriers(root)
        try:
            return serialize_source_xml(root, slide_xml).decode("utf-8")
        except ValueError as exc:
            raise MotionPatchError(str(exc)) from exc
    effect = _normalize_animation(animate)
    ids = slide_shape_ids(root)
    if not ids:
        raise MotionPatchError("slide has no animatable top-level shapes")
    targets = [
        (shape_id, delay_ms, effect, duration_ms / 1000)
        for shape_id in ids
    ]
    try:
        timing_xml = create_sequence_timing_xml(
            targets,
            duration=duration_ms / 1000,
            trigger=normalize_animation_trigger(trigger),
        )
    except ValueError as exc:
        raise MotionPatchError(str(exc)) from exc
    _insert_timing(root, _parse_timing_fragment(timing_xml))
    try:
        return serialize_source_xml(root, slide_xml).decode("utf-8")
    except ValueError as exc:
        raise MotionPatchError(str(exc)) from exc


def apply_motion(
    entries: dict[str, bytes],
    slides: list[int],
    *,
    clear: bool = False,
    transition: str | None = None,
    direction: str | None = None,
    transition_duration_ms: int = 500,
    animate: str | None = None,
    duration_ms: int = 500,
    delay_ms: int = 0,
    trigger: str = "on-click",
) -> list[str]:
    parts = slide_parts(entries)
    by_number = {number: name for number, name in parts}
    changed: list[str] = []
    for slide_number in slides:
        name = by_number.get(slide_number)
        if name is None:
            raise MotionPatchError(
                f"slide {slide_number} does not exist (deck has {len(parts)} slides)"
            )
        try:
            slide_xml = entries[name].decode("utf-8")
        except UnicodeDecodeError as exc:
            raise MotionPatchError(f"{name}: slide XML is not UTF-8") from exc

        if clear:
            slide_xml = apply_transition(
                slide_xml,
                transition="none",
                duration_ms=transition_duration_ms,
                direction=None,
            )
            slide_xml = apply_animation(
                slide_xml,
                animate="none",
                duration_ms=duration_ms,
                delay_ms=delay_ms,
                trigger=trigger,
            )
        else:
            if transition is not None:
                slide_xml = apply_transition(
                    slide_xml,
                    transition=transition,
                    duration_ms=transition_duration_ms,
                    direction=direction,
                )
            if animate is not None:
                slide_xml = apply_animation(
                    slide_xml,
                    animate=animate,
                    duration_ms=duration_ms,
                    delay_ms=delay_ms,
                    trigger=trigger,
                )

        _validate_slide_xml(name, slide_xml)
        entries[name] = slide_xml.encode("utf-8")
        changed.append(name)
    return changed


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("input", help=".pptx file to patch in place")
    parser.add_argument("--slides", default="all", help="slide range: all or 1,3-5")
    parser.add_argument("--transition", choices=_TRANSITIONS)
    parser.add_argument(
        "--direction",
        choices=tuple(sorted(_DIRECTION_ALIASES)),
        default=None,
        help="push/wipe/cover direction (default: left)",
    )
    parser.add_argument(
        "--transition-duration",
        type=int,
        default=500,
        help="transition duration in ms (1..600000, default 500)",
    )
    parser.add_argument(
        "--animate",
        metavar="EFFECT",
        help=(
            "entrance/animation effect name or none "
            "(fade, appear, wipe_up, or a canonical preset)"
        ),
    )
    parser.add_argument(
        "--trigger",
        choices=("on-click", "with-previous", "after-previous"),
        default="on-click",
        help="object-animation start mode (default: on-click)",
    )
    parser.add_argument(
        "--duration",
        type=int,
        default=500,
        help="animation duration in ms (100..10000, default 500)",
    )
    parser.add_argument(
        "--delay",
        type=int,
        default=0,
        help="animation delay in ms (0..10000, default 0)",
    )
    parser.add_argument(
        "--clear",
        action="store_true",
        help="remove transition effect and object timing on selected slides",
    )
    parser.add_argument("--json", action="store_true", help="emit JSON result")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if not 1 <= args.transition_duration <= 600000:
            raise MotionPatchError("--transition-duration must be 1..600000 ms")
        if not 100 <= args.duration <= 10000:
            raise MotionPatchError("--duration must be 100..10000 ms")
        if not 0 <= args.delay <= 10000:
            raise MotionPatchError("--delay must be 0..10000 ms")
        if not (args.transition or args.animate or args.clear):
            raise MotionPatchError(
                "specify at least one of --transition, --animate, --clear"
            )
        source = Path(args.input)
        if not source.is_file():
            raise MotionPatchError(f"file not found: {source}")
        entries = read_package(source)
        total = len(slide_parts(entries))
        slides = parse_slides(args.slides, total)
        changed = apply_motion(
            entries,
            slides,
            clear=args.clear,
            transition=args.transition,
            direction=args.direction,
            transition_duration_ms=args.transition_duration,
            animate=args.animate,
            duration_ms=args.duration,
            delay_ms=args.delay,
            trigger=args.trigger,
        )
        write_package_atomic(source, entries)
    except MotionPatchError as exc:
        if args.json:
            print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        else:
            print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps({"ok": True, "changed": changed}, ensure_ascii=False))
    else:
        print(f"Updated {len(changed)} slide(s) in {source}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
