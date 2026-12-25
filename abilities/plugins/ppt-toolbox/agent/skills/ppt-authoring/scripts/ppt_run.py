#!/usr/bin/env python3
"""运行一个使用 ppt_lib 的构建/编辑脚本：自动把本 scripts 目录加入 sys.path。"""
from __future__ import annotations

import runpy
import sys
from pathlib import Path


def main() -> int:
    if len(sys.argv) < 2:
        print("用法：python3 ppt_run.py <script.py> [args...]", file=sys.stderr)
        return 2
    script = sys.argv[1]
    scripts_dir = Path(__file__).resolve().parent
    master_scripts_dir = scripts_dir.parents[1] / "ppt-master" / "scripts"
    for directory in (str(master_scripts_dir), str(scripts_dir)):
        if directory not in sys.path:
            sys.path.insert(0, directory)
    sys.argv = [script, *sys.argv[2:]]
    try:
        runpy.run_path(script, run_name="__main__")
        return 0
    except SystemExit as exit_error:
        return int(exit_error.code or 0)


if __name__ == "__main__":
    raise SystemExit(main())
