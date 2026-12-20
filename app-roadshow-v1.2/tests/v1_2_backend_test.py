#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V1.2 后端单元与接口测试；使用空白合成 JPEG，不访问摄像头。"""

from __future__ import annotations

import concurrent.futures
import json
import sys
import types
import urllib.error
import urllib.request
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from detector import DetectorDecodeError, YOLOPersonDetector, PREDICT_DEFAULTS, detector
from server import validate_roi_config


def request_json(url: str, body: bytes | None = None):
    headers = {"Content-Type": "image/jpeg"} if body is not None else {}
    request = urllib.request.Request(url, data=body, headers=headers, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read())


class Tensor:
    def __init__(self, values):
        self.values = values

    def cpu(self):
        return self

    def tolist(self):
        return self.values


def test_detector_shape_and_class_filter():
    image = np.zeros((50, 80, 3), dtype=np.uint8)
    ok, encoded = cv2.imencode(".jpg", image)
    assert ok
    fake = YOLOPersonDetector(Path("fake-local.pt"))
    fake._model = SimpleNamespace(
        predict=lambda **kwargs: [SimpleNamespace(boxes=SimpleNamespace(
            xyxy=Tensor([[1, 2, 11, 22]]), conf=Tensor([0.8])
        ))]
    )
    result = fake.predict(encoded.tobytes())
    assert result["count"] == 1
    assert result["image_width"] == 80 and result["image_height"] == 50
    assert result["detections"][0] == {"x": 1.0, "y": 2.0, "width": 10.0, "height": 20.0, "confidence": 0.8, "class": "person"}
    assert "classes=[0]" in __import__("inspect").getsource(YOLOPersonDetector.predict)
    assert PREDICT_DEFAULTS["imgsz"] == 640


def test_decode_and_roi():
    try:
        detector._decode(b"not-a-jpeg")
    except DetectorDecodeError:
        pass
    else:
        raise AssertionError("invalid JPEG was accepted")
    assert validate_roi_config({"configured": True, "normalized": {"x": 0.1, "y": 0.1, "width": 0.5, "height": 0.5}})[0]
    assert not validate_roi_config({"configured": True, "normalized": {"x": 0.8, "y": 0, "width": 0.5, "height": 0.2}})[0]
    assert not validate_roi_config({"configured": True, "normalized": {"x": float("nan"), "y": 0, "width": 0.5, "height": 0.2}})[0]


def test_model_load_failure_without_network():
    original = sys.modules.get("ultralytics")
    sys.modules["ultralytics"] = types.SimpleNamespace(YOLO=lambda *_args, **_kwargs: (_ for _ in ()).throw(RuntimeError("synthetic load failure")))
    try:
        failed = YOLOPersonDetector(Path("missing-local.pt"))
        try:
            failed.load()
        except RuntimeError:
            pass
        assert "synthetic load failure" in (failed.load_error or "")
    finally:
        if original is None:
            sys.modules.pop("ultralytics", None)
        else:
            sys.modules["ultralytics"] = original


def integration(base_url: str):
    image = np.zeros((480, 640, 3), dtype=np.uint8)
    ok, encoded = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
    assert ok
    body = encoded.tobytes()
    health_status, health = request_json(f"{base_url}/api/health")
    config_status, config = request_json(f"{base_url}/api/config")
    valid_status, valid = request_json(f"{base_url}/api/analyze", body)
    invalid_status, invalid = request_json(f"{base_url}/api/analyze", b"not-a-jpeg")
    assert health_status == 200 and health["ok"] and health["classes"] == ["person"]
    assert config_status == 200 and config["ok"] and validate_roi_config(config["roi"])[0]
    assert valid_status == 200 and valid["ok"] and valid["count"] == 0
    assert invalid_status == 400 and invalid["error_type"] == "decode"

    def call(_):
        return request_json(f"{base_url}/api/analyze", body)[0]

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        statuses = list(pool.map(call, range(8)))
    assert 200 in statuses and 429 in statuses, statuses
    print(json.dumps({"health": health_status, "config": config_status, "valid": valid_status, "invalid": invalid_status, "concurrent_8": statuses}, ensure_ascii=False))


if __name__ == "__main__":
    test_detector_shape_and_class_filter()
    test_decode_and_roi()
    test_model_load_failure_without_network()
    if len(sys.argv) > 1:
        integration(sys.argv[1].rstrip("/"))
    print("V1_2_BACKEND_TEST_PASS")
