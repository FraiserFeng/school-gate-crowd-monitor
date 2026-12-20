#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""不需要浏览器的前端结构验收。真实摄像头仍需人工点击。"""

from __future__ import annotations

import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / "index.html").read_text(encoding="utf-8")
app = (ROOT / "app.js").read_text(encoding="utf-8")
logic = (ROOT / "monitor_logic.js").read_text(encoding="utf-8")
ids = set(re.findall(r'id="([A-Za-z0-9_-]+)"', html))
refs = set(re.findall(r'\$\("([A-Za-z0-9_-]+)"\)', app))
missing = sorted(refs - ids)
assert not missing, f"DOM ids missing: {missing}"
assert html.index('src="monitor_logic.js"') < html.index('src="app.js"')
for required in ("/api/config", "/api/health", "/api/analyze", "median5", "filterDetections", "alert", "fault"):
    assert required in (app + logic), required
for removed in ("yellowThreshold", "orangeThreshold", "redThreshold", "scoreThreshold", "calibBtn", "camHeight"):
    assert removed not in html and removed not in app, removed
print("V1_2_FRONTEND_STATIC_TEST_PASS")
