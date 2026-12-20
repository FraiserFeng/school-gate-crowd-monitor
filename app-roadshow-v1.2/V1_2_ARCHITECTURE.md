# V1.2 架构与数据流

## 目标

单摄像头、单归一化矩形 ROI、本地 YOLOv8n、当前有效视频帧的 ROI 人数和单阈值持续报警。V1.2 不接学校监控，不保存原始视频，不做身份追踪。

## 数据流

```text
摄像头
  -> video.videoWidth/video.videoHeight
  -> Canvas 等比例缩放（最大宽 960）
  -> JPEG Blob
  -> POST /api/analyze
  -> Pillow 校验 + OpenCV 解码
  -> 单例 YOLOv8n（classes=[0]，V1.1 参数不变）
  -> 原始 detections/count/image_width/image_height
  -> 前端坐标映射与 ROI 底部中心点判断
  -> ROI 原始人数
  -> 最近 5 次有效 ROI 人数中位数
  -> NORMAL / ALERT / FAULT
```

## 运行组件

- `server.py`：静态文件、`/api/health`、`/api/config`、`/api/analyze`。
- `detector.py`：本地 `yolov8n.pt` 单例加载、JPEG 解码、person 检测、推理锁和错误分类。
- `config/roi.json`：唯一监测区域配置，归一化矩形；当前文件是 DEMO 测试配置，不是学校实际 ROI。
- `monitor_logic.js`：无 DOM 的 ROI、5 次中位数和单阈值报警规则，供前端和 Node 自动化测试共用。
- `app.js`：摄像头取帧、请求序号/超时保护、框绘制、ROI 计数、故障状态和声音交互。

## 状态与有效性

- `raw_count`：最近一次成功 YOLO 响应中的原始人数。
- `roi_count`：该成功帧中底部中心点在 ROI 内的人数。
- `display_count`：最近 5 次成功且未过期 `roi_count` 的中位数。
- 成功检测到 0 人会进入历史；请求失败、摄像头中断、ROI 错误和超过 5 秒无结果不会写入 0。
- 故障会清空旧人数和平滑历史；恢复后必须先收到新的有效 YOLO 帧，才能重新进入 NORMAL 或 ALERT。

## 报警状态

- `NORMAL`：摄像头、ROI、后端和数据均有效，人数未持续超过阈值。
- `ALERT`：ROI 显示人数严格大于唯一报警阈值，连续 2 秒后触发；报警开始时间、人数和确认状态写入内存历史。
- `FAULT`：摄像头、后端、推理、ROI 或数据过期异常，覆盖 NORMAL/ALERT。
- 人数回到阈值以内连续 3 秒后解除 ALERT。声音必须由用户先点击启用；确认后不重复播放当前报警。

## 保留的 V1.1 稳定机制

保留模型单次加载、模型级 try-lock、前端单请求在途、请求序号、AbortController、健康检查超时和 5 秒数据过期保护。未引入新模型、跟踪器或复杂滤波器。
