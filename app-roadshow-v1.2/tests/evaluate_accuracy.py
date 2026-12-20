#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用人工人数与预测人数计算可复现的离线评估指标。"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path


def read_csv(path: Path, required: set[str]) -> dict[str, dict]:
    with path.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    if not rows:
        return {}
    missing = required - set(rows[0])
    if missing:
        raise ValueError(f"{path}: missing columns {sorted(missing)}")
    result = {}
    for row in rows:
        result[row["frame_id"]] = row
    return result


def metric_rows(rows: list[tuple[str, int, int]]) -> dict:
    if not rows:
        return {"frame_count": 0, "mae": None, "mean_bias": None, "exact_match_rate": None, "within_one_rate": None}
    errors = [predicted - truth for _, truth, predicted in rows]
    return {
        "frame_count": len(rows),
        "mae": round(sum(abs(error) for error in errors) / len(errors), 6),
        "mean_bias": round(sum(errors) / len(errors), 6),
        "exact_match_rate": round(sum(error == 0 for error in errors) / len(errors), 6),
        "within_one_rate": round(sum(abs(error) <= 1 for error in errors) / len(errors), 6),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ground-truth", required=True, type=Path)
    parser.add_argument("--predictions", required=True, type=Path, help="frame_id,predicted_count CSV")
    args = parser.parse_args()
    truth = read_csv(args.ground_truth, {"frame_id", "source", "scene_type", "ground_truth_count"})
    predictions = read_csv(args.predictions, {"frame_id", "predicted_count"})
    if set(truth) != set(predictions):
        raise ValueError("ground truth 与 predictions 的 frame_id 集合必须完全一致")
    rows = [(frame_id, int(truth[frame_id]["ground_truth_count"]), int(predictions[frame_id]["predicted_count"])) for frame_id in truth]
    result = {"overall": metric_rows(rows), "by_scene_type": {}}
    for scene in sorted({truth[frame_id]["scene_type"] for frame_id in truth}):
        result["by_scene_type"][scene] = metric_rows([row for row in rows if truth[row[0]]["scene_type"] == scene])
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
