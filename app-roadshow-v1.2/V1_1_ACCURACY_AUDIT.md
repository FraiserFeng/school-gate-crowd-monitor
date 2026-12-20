# V1.1 YOLO 行人检测准确性审计

## 审计范围与结论

审计基于 `/Users/wang/Downloads/app-v1.1-work`，未修改业务代码。当前代码链路在尺寸和坐标语义上是自洽的，未发现可以仅凭静态代码证明的框偏移或非 person 计数问题；但没有授权的图片/视频和人工标注帧，因此本轮不能给出真实 MAE、Mean Bias、Exact Match、Precision 或 Recall。

当前最重要的准确性限制是可复现参数没有集中记录：`imgsz`、`iou`、`max_det`、`device` 依赖 Ultralytics 默认值，无法在不同环境中完整复现参数组合。没有标注集前不调整这些参数，避免无证据调参。

## 当前数据链路

1. 浏览器通过 `getUserMedia` 请求摄像头，理想输入为 1280×720；实际分辨率使用 `video.videoWidth/video.videoHeight`。
2. `app.js:194-198` 将视频帧按宽度最多 960 等比例缩放到隐藏 Canvas，再用 `drawImage` 写入。
3. `app.js:199` 以 JPEG quality 0.82 调用 `canvas.toBlob`，`app.js:205-208` 以 `Content-Type: image/jpeg` 上传。
4. `server.py:88-93` 读取 Blob，`detector.py:95-106` 用 Pillow 校验并用 OpenCV 解码；解码得到的 BGR 数组保持上传图片尺寸。
5. `detector.py:59-64` 调用 Ultralytics YOLO，显式只传 `classes=[0]`，即 COCO `person`。
6. `detector.py:71-82` 将 YOLO 的 `xyxy` 坐标转换为原始解码图像坐标系中的 `x/y/width/height`。
7. `detector.py:83-92` 返回 `image_width/image_height`、检测框、置信度、人数和推理耗时。
8. `app.js:214-223` 保存返回尺寸和检测框，人数来自 `data.count`，绘制调用 `drawDetections`。
9. `app.js:376-390` 使用 `max(display/source)` 和居中偏移匹配 `object-fit: cover` 的视频显示区域；这与检测图像尺寸和画布显示尺寸的语义一致。

## 参数审计

| 参数 | 当前值/来源 | 结论 |
|---|---|---|
| 模型 | 项目根目录 `yolov8n.pt` | 已明确，YOLOv8n |
| 类别 | `classes=[0]` | 只统计 person |
| confidence | 前端默认 0.15，经请求头传递；后端默认 0.25 | 可复现但未集中配置 |
| imgsz | 未显式设置，使用 Ultralytics 默认值（当前环境 8.4.204） | 需要在有标注集后集中记录 |
| IoU/NMS | 未显式设置，使用 Ultralytics 默认值 | 当前无法判断对遮挡目标的影响 |
| max_det | 未显式设置，使用 Ultralytics 默认值 | 未证明存在上限导致漏检 |
| device | 未显式设置，使用 Ultralytics 自动选择 | 当前环境未做 CPU/GPU 对比 |
| JPEG | quality 0.82，最大宽 960，保持宽高比 | 速度/信息损失尚未在标注集对比 |

## 已确认的正确性

- 后端返回坐标是解码图片坐标，不是 Canvas 显示坐标。
- 前端使用后端返回的 `image_width/image_height` 进行比例和 `object-fit: cover` 偏移换算。
- 前端不重新检测、不从画面推算人数；显示人数来自当前成功响应的 `data.count`。
- 检测结果为 0 时，后端返回 `count: 0` 和空 `detections`，与请求失败路径区分；失败路径不会把人数改成 0。
- 没有跨帧去重或累计计数，符合 V1.1 的“当前有效视频帧中可见行人数”定义。
- 当前没有人数平滑，`raw_count` 与显示值语义相同；因此不存在平滑隐藏快速增加的问题，但显示可能抖动。

## 发现的问题

### A-01：推理参数未集中、未显式记录

- 严重程度：P1（可复现性与准确性调优风险）。
- 位置：`detector.py:59-64`、`server.py:91-92`、`index.html:290`。
- 证据：只显式传入 `conf` 和 `classes`，`imgsz/iou/max_det/device` 依赖库默认值。
- 复现：更换 Ultralytics 版本或调用方式后运行同一图片，默认预处理/NMS 参数可能变化。
- 建议：先建立授权标注集，再将候选参数集中配置，并用同一帧集比较速度与 MAE；本阶段不盲改。

### A-02：缺少授权人工标注测试集

- 严重程度：P0（无法对准确率优化做实证验收）。
- 位置：工作副本缺少 `test_data/evaluation` 素材；仅建立了 `ground_truth.csv` schema。
- 证据：工作副本没有图片、视频或 CSV 标注行；项目也没有学校监控素材。
- 复现：扫描工作副本无 `.jpg/.png/.mp4/.mov/.webm`，`ground_truth.csv` 只有表头。
- 建议：由项目方提供至少 30–50 帧、已获授权且去除不必要个人信息的素材，再计算 MAE、Mean Bias、Exact Match。

## 当前准确性基线

未测量。工作副本的 10 分钟合成 JPEG 测试只验证服务连续推理，不含行人，不能作为人数准确率或漏检率数据。没有人工框标注，也不报告检测框 Precision/Recall。

## 尚无法判断

- 远距离小目标和多人遮挡的漏检率。
- JPEG quality 0.82 与更高质量的准确性差异。
- 640/960/更高 `imgsz` 对当前电脑速度和准确性的权衡。
- NMS IoU、max_det 对相邻行人分离的影响。
- 当前摄像头真实宽高比变化下的视觉框偏移；静态公式正确，但需要真实浏览器人工验收。
