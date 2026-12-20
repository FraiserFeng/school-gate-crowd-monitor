# V1.2 配置指南

## 现场只需要确认三项

1. 摄像头来源：浏览器当前授权的本机摄像头。
2. 监测区域：`config/roi.json` 的归一化矩形 ROI。
3. 报警人数阈值：页面“报警人数阈值”输入框。

YOLO confidence、IoU、imgsz、max_det、device、平滑长度、请求超时、报警持续时间和解除持续时间均为内部固定规则，不向普通使用者开放。

## ROI 文件

示例结构：

```json
{
  "name": "AUTHORIZED_GATE_ROI",
  "environment": "authorized-local-test",
  "configured": true,
  "normalized": { "x": 0.10, "y": 0.20, "width": 0.80, "height": 0.70 }
}
```

四个坐标均为 0–1 的比例，`x + width <= 1`、`y + height <= 1`。系统用检测框底部中心点判断是否计入。当前副本的 `DEMO_ONLY` 配置只是独立测试区域，不能推断学校门口实际区域。

## 报警阈值

页面设置中的唯一人数阈值仅用于本地演示和验收。学校实际阈值必须由授权管理人员根据现场容量和管理规则确定；在确认前不得把演示阈值当成学校正式规则。

## 配置错误

缺失文件、JSON 无效、`configured` 不是 `true` 或矩形越界时，`GET /api/config` 返回错误，前端进入 `FAULT`，不显示绿色正常，也不统计旧数据。
