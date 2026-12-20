#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V1.1 后端可重复冒烟测试，不使用摄像头或个人素材。"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import sys
import urllib.error
import urllib.request

import cv2
import numpy as np


def request_json(url: str, body: bytes | None = None, content_type: str | None = None):
    headers = {}
    if body is not None:
        headers["Content-Type"] = content_type or "image/jpeg"
    request = urllib.request.Request(url, data=body, headers=headers, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            payload = {"raw": raw}
        return exc.code, payload


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:5012")
    args = parser.parse_args()
    base = args.base_url.rstrip("/")

    image = np.zeros((480, 640, 3), dtype=np.uint8)
    ok, encoded = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
    if not ok:
        print("JPEG 编码失败", file=sys.stderr)
        return 2
    body = encoded.tobytes()

    health_status, health = request_json(f"{base}/api/health")
    valid_status, valid = request_json(f"{base}/api/analyze", body)
    invalid_status, invalid = request_json(f"{base}/api/analyze", b"not-a-jpeg")

    def concurrent_call(_):
        return request_json(f"{base}/api/analyze", body)[0]

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        concurrent_statuses = list(pool.map(concurrent_call, range(8)))

    result = {
        "health": {"status": health_status, "ok": health.get("ok"), "model": health.get("model")},
        "valid_jpeg": {"status": valid_status, "ok": valid.get("ok"), "count": valid.get("count"), "has_image_size": "image_width" in valid and "image_height" in valid},
        "invalid_jpeg": {"status": invalid_status, "error_type": invalid.get("error_type")},
        "concurrent_8": {"statuses": concurrent_statuses, "busy_responses": concurrent_statuses.count(429)},
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))

    passed = (
        health_status == 200
        and health.get("ok") is True
        and valid_status == 200
        and valid.get("ok") is True
        and isinstance(valid.get("count"), int)
        and invalid_status == 400
        and invalid.get("error_type") == "decode"
        and 200 in concurrent_statuses
        and 429 in concurrent_statuses
    )
    print("SMOKE_TEST_PASS" if passed else "SMOKE_TEST_FAIL")
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
