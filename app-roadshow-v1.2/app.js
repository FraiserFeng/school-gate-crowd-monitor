(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const dom = {
    video: $("video"), overlay: $("overlay"), overlayCtx: $("overlay").getContext("2d"),
    capture: $("capture"), captureCtx: $("capture").getContext("2d"),
    count: $("count"), inferenceMs: $("inferenceMs"), dataAge: $("dataAge"),
    statusText: $("statusText"), header: $("header"), title: $("title"), alarm: $("alarm"),
    ticker: $("tickerText"), snapshot: $("snapshot"), log: $("log"), loading: $("loading"),
    videoState: $("videoState"), fps: $("fps"), settingsBtn: $("settingsBtn"),
    settingsPanel: $("settingsPanel"), closeSettings: $("closeSettings"), alarmThreshold: $("alarmThreshold"),
    modeSelect: $("modeSelect"), modeBadge: $("modeBadge"),
    serviceBadge: $("serviceBadge"), simRange: $("simCountRange"), simCount: $("simCount"),
    soundEnable: $("soundEnableBtn"), ackAlarm: $("ackAlarmBtn"), roiName: $("roiName"), roiStatus: $("roiStatus"),
    rawCount: $("rawCount"), roiCount: $("roiCount"),
  };

  const RULES = window.CampusMonitorRules;
  if (!RULES || typeof RULES.validateRoiConfig !== "function") {
    document.body.innerHTML = `<div style="padding:2rem;font-family:sans-serif;color:#c00;">
      <h2>前端资源加载失败</h2>
      <p>找不到 <code>window.CampusMonitorRules</code>，请确认 <code>index.html</code> 已正确引入 <code>monitor_logic.js</code>，并尝试按 <kbd>Ctrl+F5</kbd> 强制刷新浏览器。</p>
    </div>`;
    throw new Error("CampusMonitorRules not loaded");
  }
  const ALERT_UP_MS = 2000;
  const ALERT_CLEAR_MS = 3000;
  const COLORS = { normal: "#00ff7f", alert: "#ff2a2a", fault: "#ff6347", roi: "#00f0ff", outside: "#7f8c99" };
  const LABELS = { normal: "正常", alert: "报警", fault: "故障" };
  const state = {
    mode: localStorage.getItem("campus-monitor-mode") || "real",
    stream: null, cameraReady: false, serviceOk: false, configOk: false, configError: "", roi: null, inFlight: false,
    requestSerial: 0, activeController: null, healthInFlight: false,
    healthSerial: 0, healthController: null,
    lastValidAt: 0, dataExpired: false, lastDetections: [], lastImageSize: { width: 1, height: 1 },
    lastRawCount: null, lastRoiCount: null, lastCount: null, validHistory: [], lastStatus: "normal",
    candidateSince: 0, releaseSince: 0, alarmStartedAt: 0, alarmStartedCount: null,
    alarmAcknowledged: false, alarmSoundPlayed: false, alarmHistory: [], audio: null, soundEnabled: false,
    lastVideoTime: null, lastVideoAdvanceAt: 0,
    frameCounter: 0, fpsWindow: performance.now(), logKeys: new Set(),
  };

  init();

  function init() {
    bindEvents();
    loadSettings();
    resizeOverlay();
    window.addEventListener("resize", resizeOverlay);
    window.addEventListener("beforeunload", stopCamera);
    setMode(state.mode, false);
    setInterval(() => pollFrame(), 500);
    setInterval(() => checkHealth(), 5000);
    setInterval(() => updateDataAge(), 1000);
    loadConfig();
    checkHealth();
    startCamera();
    hideLoading();
    log("前端已启动，等待 YOLOv8n 服务与视频流");
  }

  function bindEvents() {
    dom.settingsBtn.addEventListener("click", () => dom.settingsPanel.classList.add("open"));
    dom.closeSettings.addEventListener("click", () => dom.settingsPanel.classList.remove("open"));
    dom.modeSelect.addEventListener("change", () => setMode(dom.modeSelect.value, true));
    dom.simRange.addEventListener("input", () => { dom.simCount.value = dom.simRange.value; renderSimulation(); });
    dom.simCount.addEventListener("input", () => { const value = clampInt(dom.simCount.value, 0, 100); dom.simCount.value = value; dom.simRange.value = value; renderSimulation(); });
    dom.alarmThreshold.addEventListener("change", saveSettings);
    dom.soundEnable.addEventListener("click", toggleSound);
    dom.ackAlarm.addEventListener("click", acknowledgeAlarm);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && dom.settingsPanel.classList.contains("open")) dom.settingsPanel.classList.remove("open");
    });
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("campus-monitor-settings") || "null");
      if (!saved) return;
      Object.entries(saved).forEach(([key, value]) => {
        if (dom[key] && key !== "modeSelect") dom[key].value = value;
      });
    } catch { /* localStorage is optional */ }
  }

  function saveSettings() {
    const settings = {};
    settings.alarmThreshold = dom.alarmThreshold.value;
    try { localStorage.setItem("campus-monitor-settings", JSON.stringify(settings)); } catch { /* ignore */ }
    updateMetrics(state.lastCount, state.lastRawCount, state.lastRoiCount);
    if (state.mode === "simulation") renderSimulation();
  }

  function setMode(mode, announce) {
    state.requestSerial += 1;
    state.healthSerial += 1;
    state.activeController?.abort();
    if (state.healthController) state.healthController.abort();
    state.healthController = null;
    state.healthInFlight = false;
    state.mode = mode === "simulation" ? "simulation" : "real";
    dom.modeSelect.value = state.mode;
    dom.modeBadge.textContent = state.mode === "simulation" ? "独立模拟" : "YOLO 实时";
    dom.modeBadge.classList.toggle("simulation", state.mode === "simulation");
    localStorage.setItem("campus-monitor-mode", state.mode);
    resetValidData(state.mode === "simulation");
    state.lastValidAt = state.mode === "simulation" ? Date.now() : 0;
    state.lastStatus = "normal";
    state.candidateSince = 0;
    state.releaseSince = 0;
    state.alarmAcknowledged = false;
    state.alarmSoundPlayed = false;
    clearOverlay();
    if (state.mode === "simulation") {
      showVideoState("独立模拟模式：人数来自滑块，不读取 YOLO 检测框", false);
      setServiceBadge("模拟数据", "ready");
      renderSimulation();
      if (announce) log("已切换到独立模拟模式，真实 YOLO 数据已隔离");
    } else {
      // Simulation timestamps/counts must never be reused as real YOLO data.
      state.serviceOk = false;
      state.inFlight = false;
      dom.inferenceMs.textContent = "--";
      dom.dataAge.textContent = "等待有效 YOLO 数据";
      updateMetrics(null, null, null);
      setServiceBadge("AI 服务检查中", "checking");
      showVideoState("等待 YOLO 有效检测结果", true);
      checkHealth();
      if (announce) log("已切换到 YOLO 实时模式");
      updateOperationalStatus();
    }
  }

  async function loadConfig() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch("/api/config", { cache: "no-store", signal: controller.signal });
      const data = await response.json();
      if (!response.ok || !data.ok || !RULES.validateRoiConfig(data.roi).ok) {
        throw new Error(data.error || "ROI 配置无效");
      }
      state.roi = data.roi.normalized;
      state.configOk = true;
      state.configError = "";
      dom.roiName.textContent = data.roi.name || "已配置区域";
      dom.roiStatus.textContent = data.roi.environment === "demo" ? "测试配置" : "已配置";
      dom.roiStatus.style.color = "#00ff7f";
      clearOverlay();
      updateOperationalStatus();
    } catch (error) {
      state.roi = null;
      state.configOk = false;
      state.configError = error.name === "AbortError" ? "ROI 配置检查超时" : error.message;
      dom.roiName.textContent = "不可用";
      dom.roiStatus.textContent = state.configError;
      dom.roiStatus.style.color = "#ff6347";
      enterFault(`配置错误：${state.configError}`);
    } finally {
      clearTimeout(timeout);
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      markCameraError("浏览器不支持摄像头访问");
      return;
    }
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false,
      });
      dom.video.srcObject = state.stream;
      await new Promise((resolve) => { dom.video.onloadedmetadata = resolve; });
      await dom.video.play();
      state.cameraReady = true;
      state.lastVideoTime = dom.video.currentTime;
      state.lastVideoAdvanceAt = Date.now();
      state.stream.getVideoTracks().forEach((track) => {
        track.addEventListener("ended", () => markCameraError("摄像头中断：视频轨道已结束"), { once: true });
      });
      if (state.mode === "simulation") showVideoState("独立模拟模式：人数来自滑块，不读取 YOLO 检测框", false);
      else if (state.lastValidAt) hideVideoState();
      else showVideoState("等待 YOLO 有效检测结果", true);
      resizeOverlay();
      log("摄像头已启动");
      updateOperationalStatus();
    } catch (error) {
      markCameraError(`摄像头中断：${error.message || "未获得权限"}`);
    }
  }

  function stopCamera() {
    state.activeController?.abort();
    state.stream?.getTracks().forEach((track) => track.stop());
    state.stream = null;
    state.cameraReady = false;
    if (state.mode === "real") enterFault("摄像头中断");
  }

  async function checkHealth() {
    if (state.mode === "simulation") return;
    if (state.healthInFlight) return;
    const healthId = ++state.healthSerial;
    const modeAtStart = state.mode;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    state.healthController = controller;
    state.healthInFlight = true;
    try {
      const response = await fetch("/api/health", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (healthId !== state.healthSerial || modeAtStart !== state.mode) return;
      state.serviceOk = Boolean(data.ok);
      setServiceBadge(state.serviceOk ? "YOLOv8n 在线" : "YOLO 服务异常", state.serviceOk ? "ready" : "offline");
      if (data.roi_config_ok === false) {
        state.configOk = false;
        state.configError = data.roi_config_error || "ROI 配置无效";
        enterFault(`配置错误：${state.configError}`);
      }
      if (state.configOk && state.serviceOk && state.cameraReady && state.lastValidAt && Date.now() - state.lastValidAt <= 5000) {
        hideVideoState();
      } else if (!state.cameraReady) {
        showVideoState("摄像头中断，等待摄像头恢复", true);
      } else if (!state.configOk) {
        showVideoState(`配置错误：${state.configError || "ROI 不可用"}`, true);
      } else if (state.serviceOk) {
        showVideoState("等待 YOLO 有效检测结果", true);
      } else {
        showVideoState(data.error || "YOLO 后端正在加载或不可用", true);
      }
      updateOperationalStatus();
    } catch (error) {
      if (healthId !== state.healthSerial || modeAtStart !== state.mode) return;
      state.serviceOk = false;
      enterFault(`YOLO 后端中断：${error.name === "AbortError" ? "健康检查超时" : error.message}`);
      setServiceBadge("AI 服务中断", "offline");
      showVideoState(`YOLO 后端中断：${error.name === "AbortError" ? "健康检查超时" : error.message}`, true);
      updateOperationalStatus();
    } finally {
      clearTimeout(timeout);
      if (state.healthController === controller) {
        state.healthController = null;
        state.healthInFlight = false;
      }
    }
  }

  async function pollFrame() {
    if (state.mode === "simulation") { renderSimulation(); return; }
    if (state.inFlight || !state.cameraReady || dom.video.readyState < 2 || !dom.video.videoWidth) {
      if (!state.cameraReady || dom.video.readyState < 2 || !dom.video.videoWidth) markCameraError("视频中断：没有可用视频帧");
      return;
    }
    const now = Date.now();
    if (dom.video.currentTime !== state.lastVideoTime) {
      state.lastVideoTime = dom.video.currentTime;
      state.lastVideoAdvanceAt = now;
    } else if (now - state.lastVideoAdvanceAt > 3000) {
      markCameraError("视频帧停止更新");
      return;
    }
    state.inFlight = true;
    const requestId = ++state.requestSerial;
    const modeAtStart = state.mode;
    const controller = new AbortController();
    state.activeController = controller;
    try {
      const maxWidth = 960;
      const scale = Math.min(1, maxWidth / dom.video.videoWidth);
      dom.capture.width = Math.round(dom.video.videoWidth * scale);
      dom.capture.height = Math.round(dom.video.videoHeight * scale);
      dom.captureCtx.drawImage(dom.video, 0, 0, dom.capture.width, dom.capture.height);
      const blob = await new Promise((resolve) => dom.capture.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob) throw new Error("无法生成 JPEG 帧");
      const timeout = setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch("/api/analyze", {
          method: "POST", body: blob, signal: controller.signal,
          headers: { "Content-Type": "image/jpeg" },
        });
      } finally { clearTimeout(timeout); }
      if (response.status === 429) {
        logOnce("yolo-busy", "YOLO 正忙，跳过本帧");
        return;
      }
      if (!response.ok) throw new Error(`YOLO HTTP ${response.status}`);
      const data = await response.json();
      if (!data.ok) throw new Error(data.error || "YOLO 返回失败");
      if (requestId !== state.requestSerial || modeAtStart !== state.mode || controller.signal.aborted) return;
      if (!state.configOk || !state.roi) throw new Error(state.configError || "ROI 配置无效");
      state.serviceOk = true;
      state.lastValidAt = Date.now();
      state.dataExpired = false;
      if (state.lastStatus === "fault") {
        state.lastStatus = "normal";
        state.candidateSince = 0;
        state.releaseSince = 0;
        log("收到新的有效检测，监测状态恢复");
      }
      const detections = Array.isArray(data.detections) ? data.detections : [];
      state.lastImageSize = { width: data.image_width || dom.capture.width, height: data.image_height || dom.capture.height };
      state.lastDetections = RULES.filterDetections(detections, state.lastImageSize.width, state.lastImageSize.height, state.roi);
      state.lastRawCount = Number.isFinite(Number(data.count)) ? Number(data.count) : detections.length;
      state.lastRoiCount = state.lastDetections.filter((detection) => detection.inRoi).length;
      console.log("[DEBUG] detections:", detections.length, "raw:", state.lastRawCount, "roi:", state.lastRoiCount, "roi cfg:", state.roi, "img:", state.lastImageSize);
      state.validHistory = [...state.validHistory, state.lastRoiCount].slice(-5);
      state.lastCount = RULES.median5(state.validHistory);
      dom.inferenceMs.textContent = `${Number(data.inference_ms || 0).toFixed(0)} ms`;
      dom.snapshot.src = dom.capture.toDataURL("image/jpeg", 0.55);
      state.frameCounter += 1;
      drawDetections(state.lastDetections);
      updateMetrics(state.lastCount, state.lastRawCount, state.lastRoiCount);
      applyAlarm(state.lastCount);
      setServiceBadge("YOLOv8n 在线", "ready");
      hideVideoState();
      updateOperationalStatus();
    } catch (error) {
      if (requestId !== state.requestSerial || modeAtStart !== state.mode) return;
      state.serviceOk = false;
      enterFault(`YOLO 后端中断：${error.name === "AbortError" ? "请求超时" : error.message}`);
      setServiceBadge("AI 服务中断", "offline");
      showVideoState(`YOLO 后端中断：${error.name === "AbortError" ? "请求超时" : error.message}`, true);
      logOnce("inference-error", `YOLO 请求失败：${error.message}`);
      updateOperationalStatus();
    } finally {
      if (state.activeController === controller) {
        state.activeController = null;
        state.inFlight = false;
      }
    }
  }

  function renderSimulation() {
    const count = clampInt(dom.simCount.value, 0, 100);
    state.lastRawCount = null;
    state.lastRoiCount = count;
    state.lastCount = count;
    state.validHistory = [count];
    state.lastValidAt = Date.now();
    state.dataExpired = false;
    dom.inferenceMs.textContent = "模拟";
    dom.dataAge.textContent = "模拟数据 · 非 YOLO";
    clearOverlay();
    updateMetrics(count, null, count);
    applyAlarm(count);
    updateOperationalStatus();
  }

  function updateDataAge() {
    if (state.mode === "simulation") return;
    if (!state.lastValidAt) {
      dom.dataAge.textContent = state.dataExpired ? "数据过期" : "等待有效数据";
      updateOperationalStatus();
      return;
    }
    const age = (Date.now() - state.lastValidAt) / 1000;
    dom.dataAge.textContent = age > 5 ? `数据过期 ${age.toFixed(0)}s` : `${age.toFixed(1)}s 前有效`;
    if (age > 5) {
      enterFault("数据过期：超过 5 秒没有有效 YOLO 检测结果");
      updateOperationalStatus();
    }
  }

  function updateOperationalStatus() {
    if (state.mode === "simulation") return;
    const expired = !state.lastValidAt || Date.now() - state.lastValidAt > 5000;
    if (!state.configOk) return renderStatus("fault", `配置错误：${state.configError || "ROI 不可用"}`);
    if (!state.cameraReady) return renderStatus("fault", "摄像头中断");
    if (!state.serviceOk) return renderStatus("fault", "YOLO 服务中断");
    if (expired) return renderStatus("fault", state.dataExpired ? "数据过期" : "等待有效检测");
    renderStatus(state.lastStatus, `${LABELS[state.lastStatus]}：当前 ${state.lastCount} 人`);
  }

  function applyAlarm(count) {
    const now = Date.now();
    const before = state.lastStatus;
    const next = RULES.advanceAlarm({
      status: state.lastStatus,
      candidateSince: state.candidateSince,
      releaseSince: state.releaseSince,
      alarmStartedAt: state.alarmStartedAt,
      alarmStartedCount: state.alarmStartedCount,
      alarmAcknowledged: state.alarmAcknowledged,
      history: state.alarmHistory,
    }, count, now, clampInt(dom.alarmThreshold.value, 0, 10000), ALERT_UP_MS, ALERT_CLEAR_MS);
    state.lastStatus = next.status;
    state.candidateSince = next.candidateSince;
    state.releaseSince = next.releaseSince;
    state.alarmStartedAt = next.alarmStartedAt;
    state.alarmStartedCount = next.alarmStartedCount;
    state.alarmAcknowledged = next.alarmAcknowledged;
    state.alarmHistory = next.history || [];
    if (before !== state.lastStatus) {
      state.alarmSoundPlayed = false;
      log(state.lastStatus === "alert" ? `报警触发：连续超过 ${dom.alarmThreshold.value} 人` : "报警解除：人数恢复正常");
    }
    const threshold = clampInt(dom.alarmThreshold.value, 0, 10000);
    if (state.lastStatus === "normal" && count > threshold && state.candidateSince) {
      renderStatus("normal", `正常 · 超过阈值，持续 ${(Math.max(0, ALERT_UP_MS - (now - state.candidateSince)) / 1000).toFixed(1)}s`);
    } else if (state.lastStatus === "alert" && count <= threshold && state.releaseSince) {
      renderStatus("alert", `报警 · 解除条件持续 ${(Math.max(0, ALERT_CLEAR_MS - (now - state.releaseSince)) / 1000).toFixed(1)}s`);
    } else {
      renderStatus(state.lastStatus, `${LABELS[state.lastStatus]}：当前 ${count} 人`);
    }
  }

  function renderStatus(status, message) {
    const color = COLORS[status] || COLORS.fault;
    document.documentElement.style.setProperty("--status", color);
    dom.header.className = status;
    dom.statusText.textContent = LABELS[status] || "故障";
    dom.statusText.className = `status-badge ${status}`;
    dom.ticker.textContent = message;
    if (status === "alert") startAlarm(); else stopAlarm(status === "normal");
  }

  function startAlarm() {
    dom.alarm.classList.add("active");
    if (state.soundEnabled && !state.alarmAcknowledged && !state.alarmSoundPlayed) {
      beep();
      state.alarmSoundPlayed = true;
    }
  }

  function stopAlarm(resetAcknowledgement) {
    dom.alarm.classList.remove("active");
    if (resetAcknowledgement) {
      state.alarmAcknowledged = false;
      state.alarmSoundPlayed = false;
    }
  }

  async function toggleSound() {
    if (!state.audio) state.audio = new (window.AudioContext || window.webkitAudioContext)();
    if (state.audio.state === "suspended") await state.audio.resume();
    state.soundEnabled = !state.soundEnabled;
    dom.soundEnable.textContent = state.soundEnabled ? "🔊 声音已启用" : "🔇 启用声音";
    dom.soundEnable.classList.toggle("active", state.soundEnabled);
    log(state.soundEnabled ? "声音警报已启用" : "声音警报已关闭");
    if (state.soundEnabled && state.lastStatus === "alert" && !state.alarmAcknowledged) startAlarm();
  }

  function acknowledgeAlarm() {
    if (state.lastStatus !== "alert") {
      log("当前没有需要确认的红色警报");
      return;
    }
    state.alarmAcknowledged = true;
    const lastAlarm = state.alarmHistory.at(-1);
    if (lastAlarm && lastAlarm.status === "ALERT") lastAlarm.acknowledged = true;
    dom.alarm.classList.remove("active");
    state.alarmSoundPlayed = true;
    log("报警已确认；人数恢复正常后状态才会解除");
    dom.ticker.textContent = `报警已确认：当前 ${state.lastCount} 人，请继续处理`;
  }

  function beep() {
    if (!state.audio || state.audio.state !== "running") return;
    const oscillator = state.audio.createOscillator();
    const gain = state.audio.createGain();
    oscillator.type = "square"; oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, state.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, state.audio.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, state.audio.currentTime + 0.28);
    oscillator.connect(gain).connect(state.audio.destination);
    oscillator.start(); oscillator.stop(state.audio.currentTime + 0.3);
  }

  function drawDetections(detections) {
    clearOverlay();
    const source = state.lastImageSize;
    const scale = Math.max(dom.overlay.width / source.width, dom.overlay.height / source.height);
    const offsetX = (dom.overlay.width - source.width * scale) / 2;
    const offsetY = (dom.overlay.height - source.height * scale) / 2;
    detections.forEach((d, index) => {
      const x = offsetX + d.x * scale, y = offsetY + d.y * scale;
      const width = d.width * scale, height = d.height * scale;
      const color = d.inRoi ? COLORS.roi : COLORS.outside;
      dom.overlayCtx.strokeStyle = color; dom.overlayCtx.lineWidth = 2; dom.overlayCtx.strokeRect(x, y, width, height);
      dom.overlayCtx.fillStyle = "rgba(0,0,0,.72)"; dom.overlayCtx.fillRect(x, Math.max(0, y - 19), 105, 19);
      dom.overlayCtx.fillStyle = color; dom.overlayCtx.font = "bold 11px Orbitron, sans-serif";
      dom.overlayCtx.fillText(`${d.inRoi ? "ROI" : "外部"} #${index + 1} ${(Number(d.confidence) * 100).toFixed(0)}%`, x + 5, Math.max(13, y - 5));
    });
  }

  function drawRoi() {
    if (!state.roi) return;
    const source = state.lastImageSize;
    const scale = Math.max(dom.overlay.width / source.width, dom.overlay.height / source.height);
    const offsetX = (dom.overlay.width - source.width * scale) / 2;
    const offsetY = (dom.overlay.height - source.height * scale) / 2;
    const x = offsetX + state.roi.x * source.width * scale;
    const y = offsetY + state.roi.y * source.height * scale;
    const width = state.roi.width * source.width * scale;
    const height = state.roi.height * source.height * scale;
    dom.overlayCtx.strokeStyle = COLORS.roi;
    dom.overlayCtx.lineWidth = 3;
    dom.overlayCtx.setLineDash([10, 6]);
    dom.overlayCtx.strokeRect(x, y, width, height);
    dom.overlayCtx.setLineDash([]);
    dom.overlayCtx.fillStyle = COLORS.roi;
    dom.overlayCtx.font = "bold 12px Orbitron, sans-serif";
    dom.overlayCtx.fillText("MONITOR ROI", x + 6, Math.max(16, y + 16));
  }

  function clearOverlay() { dom.overlayCtx.clearRect(0, 0, dom.overlay.width, dom.overlay.height); drawRoi(); }

  function updateMetrics(count, rawCount, roiCount) {
    dom.count.textContent = count === null || count === undefined ? "--" : count;
    dom.rawCount.textContent = rawCount === null || rawCount === undefined ? "--" : rawCount;
    dom.roiCount.textContent = roiCount === null || roiCount === undefined ? "--" : roiCount;
    const now = performance.now();
    if (now - state.fpsWindow >= 1000) { dom.fps.textContent = state.frameCounter; state.frameCounter = 0; state.fpsWindow = now; }
  }

  function resizeOverlay() {
    const rect = dom.video.getBoundingClientRect();
    dom.overlay.width = Math.max(1, rect.width || 640); dom.overlay.height = Math.max(1, rect.height || 480);
  }

  function resetValidData(keepTimestamp = false) {
    if (!keepTimestamp) state.lastValidAt = 0;
    state.dataExpired = false;
    state.lastDetections = [];
    state.lastRawCount = null;
    state.lastRoiCount = null;
    state.lastCount = null;
    state.validHistory = [];
    dom.inferenceMs.textContent = keepTimestamp ? "模拟" : "--";
    dom.dataAge.textContent = keepTimestamp ? "模拟数据 · 非 YOLO" : "等待有效数据";
    updateMetrics(null, null, null);
    clearOverlay();
  }

  function enterFault(message) {
    if (state.mode === "simulation") return;
    resetValidData(false);
    state.dataExpired = message.includes("数据过期");
    state.lastStatus = "fault";
    state.candidateSince = 0;
    state.releaseSince = 0;
    state.alarmAcknowledged = false;
    state.alarmSoundPlayed = false;
    dom.dataAge.textContent = message.includes("数据过期") ? "数据过期" : "等待有效数据";
    renderStatus("fault", message);
    showVideoState(message, true);
  }

  function markCameraError(message) {
    state.cameraReady = false;
    enterFault(message);
    updateOperationalStatus();
    logOnce("camera-error", message);
  }
  function showVideoState(message, isError) { dom.videoState.textContent = message; dom.videoState.classList.toggle("hidden", false); dom.videoState.style.borderColor = isError ? "#ff6347" : "#ffd700"; }
  function hideVideoState() { dom.videoState.classList.add("hidden"); }
  function setServiceBadge(text, type) { dom.serviceBadge.textContent = text; dom.serviceBadge.className = `service-badge ${type}`; }
  function hideLoading() { window.setTimeout(() => dom.loading.classList.add("hidden"), 350); }
  function log(message) { const line = document.createElement("div"); line.textContent = `[${new Date().toLocaleTimeString()}] ${message}`; dom.log.prepend(line); while (dom.log.children.length > 30) dom.log.lastElementChild.remove(); }
  function logOnce(key, message) { if (state.logKeys.has(key)) return; state.logKeys.add(key); log(message); }
  function clampInt(value, min, max) { return Math.max(min, Math.min(max, parseInt(value, 10) || 0)); }
})();
