#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Small, single-model YOLOv8n person detector used by server.py."""

from __future__ import annotations

import io
import os
import time
from pathlib import Path
from threading import Lock

import cv2
import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / os.environ.get("YOLO_MODEL", "yolov8n.pt")
PREDICT_DEFAULTS = {
    "conf": float(os.environ.get("YOLO_CONF", "0.25")),
    "iou": float(os.environ.get("YOLO_IOU", "0.7")),
    "imgsz": int(os.environ.get("YOLO_IMGSZ", "640")),
    "max_det": 300,
    "device": None,
}


class DetectorBusyError(RuntimeError):
    """Raised when another request is already using the single YOLO model."""


class DetectorDecodeError(ValueError):
    """Raised when the request body is not a readable image."""


class YOLOPersonDetector:
    """Load YOLO once and expose JSON-friendly person detections."""

    def __init__(self, model_path: Path = MODEL_PATH):
        self.model_path = Path(model_path)
        self._model = None
        self._load_error: str | None = None
        self._lock = Lock()
        self._predict_lock = Lock()

    @property
    def loaded(self) -> bool:
        return self._model is not None

    @property
    def load_error(self) -> str | None:
        return self._load_error

    def load(self) -> None:
        if self._model is not None:
            return
        with self._lock:
            if self._model is not None:
                return
            try:
                from ultralytics import YOLO

                # Passing the project path means a downloaded model is cached here,
                # and a supplied local yolov8n.pt always wins over a global cache.
                self._model = YOLO(str(self.model_path))
                self._load_error = None
                print(f"YOLO 模型已加载: {self.model_path}")
            except Exception as exc:  # keep the health endpoint useful on setup errors
                self._load_error = f"{type(exc).__name__}: {exc}"
                raise

    def predict(self, image_bytes: bytes, confidence: float = PREDICT_DEFAULTS["conf"]) -> dict:
        self.load()
        image = self._decode(image_bytes)
        if not self._predict_lock.acquire(blocking=False):
            raise DetectorBusyError("YOLO 正在处理上一帧")
        started = time.perf_counter()
        try:
            results = self._model.predict(
                source=image,
                conf=max(0.01, min(float(confidence), 0.99)),
                iou=PREDICT_DEFAULTS["iou"],
                imgsz=PREDICT_DEFAULTS["imgsz"],
                max_det=PREDICT_DEFAULTS["max_det"],
                device=PREDICT_DEFAULTS["device"],
                classes=[0],  # COCO class 0 is person; never return other classes
                verbose=False,
            )
        finally:
            self._predict_lock.release()
        elapsed_ms = (time.perf_counter() - started) * 1000
        detections = []
        if results:
            result = results[0]
            boxes = result.boxes
            if boxes is not None:
                xyxy = boxes.xyxy.cpu().tolist()
                scores = boxes.conf.cpu().tolist()
                for coords, score in zip(xyxy, scores):
                    x1, y1, x2, y2 = [round(float(value), 2) for value in coords]
                    detections.append({
                        "x": x1,
                        "y": y1,
                        "width": round(max(0.0, x2 - x1), 2),
                        "height": round(max(0.0, y2 - y1), 2),
                        "confidence": round(float(score), 4),
                        "class": "person",
                    })
        height, width = image.shape[:2]
        return {
            "detections": detections,
            "count": len(detections),
            "inference_ms": round(elapsed_ms, 2),
            "image_width": int(width),
            "image_height": int(height),
            "model": "YOLOv8n",
            "classes": ["person"],
        }

    @staticmethod
    def _decode(image_bytes: bytes) -> np.ndarray:
        if not image_bytes:
            raise DetectorDecodeError("空图片")
        # PIL validates the JPEG blob before OpenCV decodes it; this gives a clear
        # error for accidental JSON/text uploads while keeping inference in OpenCV.
        try:
            with Image.open(io.BytesIO(image_bytes)) as image:
                image.verify()
        except Exception as exc:
            raise DetectorDecodeError(f"图片解码失败: {exc}") from exc
        encoded = np.frombuffer(image_bytes, dtype=np.uint8)
        decoded = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
        if decoded is None:
            raise DetectorDecodeError("无法解码 JPEG 图片")
        return decoded


detector = YOLOPersonDetector()


def run_image_test(image_bytes: bytes) -> dict:
    """Convenience entry point for the independent image inference smoke test."""
    return detector.predict(image_bytes)
