#!/usr/bin/env python3
"""Compatibility wrapper: implementation lives in ppt-master/scripts/ppt_doctor.py."""
from __future__ import annotations

import runpy
import sys
from pathlib import Path

TARGET = Path(__file__).resolve().parents[2] / "ppt-master" / "scripts" / "ppt_doctor.py"
if str(TARGET.parent) not in sys.path:
    sys.path.insert(0, str(TARGET.parent))
runpy.run_path(str(TARGET), run_name="__main__")
