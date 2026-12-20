/* V1.2 的最小、可测试监测规则；不依赖 DOM 或摄像头。 */
(function (root) {
  "use strict";

  function number(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  }

  function validateRoiConfig(config) {
    if (!config || config.configured !== true) return { ok: false, error: "ROI 尚未配置" };
    const area = config.normalized;
    if (!area) return { ok: false, error: "缺少 normalized ROI" };
    const values = [area.x, area.y, area.width, area.height].map(number);
    if (values.some((value) => value === null)) return { ok: false, error: "ROI 坐标必须是数字" };
    const [x, y, width, height] = values;
    if (width <= 0 || height <= 0 || x < 0 || y < 0 || x + width > 1 || y + height > 1) {
      return { ok: false, error: "ROI 必须位于 0–1 范围内且面积大于 0" };
    }
    return { ok: true, error: null };
  }

  function isBottomCenterInRoi(detection, imageWidth, imageHeight, roi) {
    if (!detection || !(imageWidth > 0) || !(imageHeight > 0) || !roi) return false;
    const centerX = (Number(detection.x) + Number(detection.width) / 2) / imageWidth;
    const bottomY = (Number(detection.y) + Number(detection.height)) / imageHeight;
    return centerX >= roi.x && centerX <= roi.x + roi.width && bottomY >= roi.y && bottomY <= roi.y + roi.height;
  }

  function filterDetections(detections, imageWidth, imageHeight, roi) {
    return (Array.isArray(detections) ? detections : []).map((detection) => ({
      ...detection,
      inRoi: isBottomCenterInRoi(detection, imageWidth, imageHeight, roi),
    }));
  }

  function median5(values) {
    const clean = (Array.isArray(values) ? values : [])
      .filter((value) => Number.isFinite(Number(value)))
      .slice(-5)
      .map(Number)
      .sort((a, b) => a - b);
    if (!clean.length) return null;
    return clean[Math.floor(clean.length / 2)];
  }

  function advanceAlarm(previous, count, now, threshold, upMs, downMs) {
    const next = { ...previous };
    if (next.status === "fault") return next;
    const over = Number(count) > Number(threshold);
    if (over) {
      next.releaseSince = 0;
      if (next.status === "normal") {
        if (!next.candidateSince) next.candidateSince = now;
        if (now - next.candidateSince >= upMs) {
          next.status = "alert";
          next.candidateSince = 0;
          next.alarmStartedAt = now;
          next.alarmStartedCount = Number(count);
          next.alarmAcknowledged = false;
          next.history = [...(next.history || []), { status: "ALERT", startedAt: now, count: Number(count), acknowledged: false }].slice(-20);
        }
      }
      return next;
    }
    next.candidateSince = 0;
    if (next.status === "alert") {
      if (!next.releaseSince) next.releaseSince = now;
      if (now - next.releaseSince >= downMs) {
        next.status = "normal";
        next.releaseSince = 0;
        next.alarmAcknowledged = false;
        next.history = [...(next.history || []), { status: "NORMAL", clearedAt: now, count: Number(count) }].slice(-20);
      }
    }
    return next;
  }

  root.CampusMonitorRules = { validateRoiConfig, isBottomCenterInRoi, filterDetections, median5, advanceAlarm };
})(typeof window !== "undefined" ? window : globalThis);
