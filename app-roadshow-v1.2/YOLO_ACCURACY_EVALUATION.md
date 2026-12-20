# YOLO 人数离线评估工具

V1.2 提供 `GROUND_TRUTH_TEMPLATE.csv` 和 `tests/evaluate_accuracy.py`。工具只计算离线帧级人数指标，不把推理成功率当成检测准确率，也不计算没有人工检测框标注支持的 Precision/Recall。

## 输入格式

人工标注文件必须包含：

```text
frame_id,source,scene_type,ground_truth_count
```

预测文件必须包含：

```text
frame_id,predicted_count
```

两个文件的 `frame_id` 集合必须完全一致。`predicted_count` 应是 V1.2 对同一帧、同一 ROI 的最终人数。

## 运行

```bash
/Users/wang/.pyenv/versions/3.11.5/bin/python tests/evaluate_accuracy.py \
  --ground-truth GROUND_TRUTH_TEMPLATE.csv \
  --predictions predictions.csv
```

输出：MAE、Mean Bias、人数完全一致比例、误差不超过 1 人比例，并按 `scene_type` 分组。当前项目没有授权人工标注数据，因此不得填写或报告伪造结果。
