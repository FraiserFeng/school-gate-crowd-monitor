#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""校园人流监测 YOLO 后端：静态页面 + JPEG 帧推理 API。"""

from __future__ import annotations

import os
import sys
import time
import json
import math
import shutil
import socket
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, parse_qs, urlparse

# detector 延迟导入：未安装 OpenCV/YOLO 时仍可启动服务，仅在调用 /api/analyze 时加载。


PORT = 5000
ROOT = Path(__file__).resolve().parent
ROI_CONFIG_PATH = ROOT / "config" / "roi.json"
UPLOAD_DIR = ROOT / "uploads"
MAX_UPLOAD_SIZE = 200 * 1024 * 1024  # 200 MB


def ensure_upload_dir():
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def get_local_ip() -> str:
    """获取本机局域网 IP，用于手机扫码访问。"""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(0.5)
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def safe_filename(name: str) -> str:
    """清理上传文件名，防止路径遍历。"""
    name = os.path.basename(name.replace("\\", "/"))
    name = name.strip()
    if not name:
        name = "unnamed"
    # 保留空格、点和常见字符
    return name


def validate_roi_config(config: dict) -> tuple[bool, str | None]:
    if not isinstance(config, dict) or config.get("configured") is not True:
        return False, "ROI 尚未配置"
    area = config.get("normalized")
    if not isinstance(area, dict):
        return False, "缺少 normalized ROI"
    try:
        x, y = float(area["x"]), float(area["y"])
        width, height = float(area["width"]), float(area["height"])
    except (KeyError, TypeError, ValueError):
        return False, "ROI 坐标必须是数字"
    if any(not math.isfinite(value) for value in (x, y, width, height)) or width <= 0 or height <= 0 or x < 0 or y < 0 or x + width > 1 or y + height > 1:
        return False, "ROI 必须位于 0–1 范围内且面积大于 0"
    return True, None


def load_roi_config(path: Path = ROI_CONFIG_PATH) -> tuple[dict | None, str | None]:
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None, "ROI 配置文件不存在"
    except (OSError, json.JSONDecodeError) as exc:
        return None, f"ROI 配置读取失败: {exc}"
    valid, error = validate_roi_config(config)
    return (config if valid else None), error


ROI_CONFIG, ROI_CONFIG_ERROR = load_roi_config()


def json_bytes(obj: dict) -> bytes:
    import json
    return json.dumps(obj, ensure_ascii=False).encode("utf-8")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[{self.log_date_time_string()}] {self.client_address[0]} - {fmt % args}")

    def _send_json(self, obj: dict, status: int = 200):
        body = json_bytes(obj)
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (ConnectionAbortedError, BrokenPipeError):
            # 客户端已提前断开，无需处理或打印堆栈
            pass

    def _send_file(self, path: Path, content_type: str):
        try:
            data = path.read_bytes()
        except FileNotFoundError:
            self._send_error_silent(404)
            return
        try:
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except (ConnectionAbortedError, BrokenPipeError):
            pass

    def _send_error_silent(self, code: int):
        try:
            self.send_error(code)
        except (ConnectionAbortedError, BrokenPipeError):
            pass

    def _handle_file_download(self):
        query = parse_qs(urlparse(self.path).query)
        name = (query.get("name") or [""])[0]
        if not name:
            self._send_json({"ok": False, "error": "缺少文件名"}, 400)
            return
        target = UPLOAD_DIR / safe_filename(name)
        if not target.exists() or not target.is_file():
            self._send_error_silent(404)
            return
        try:
            data = target.read_bytes()
        except OSError:
            self._send_json({"ok": False, "error": "读取文件失败"}, 500)
            return
        # 兼容中文文件名
        from urllib.parse import quote
        encoded = quote(target.name)
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{encoded}")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
        except (ConnectionAbortedError, BrokenPipeError):
            pass

    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])
        if path in ("/", "/index.html"):
            self._send_file(ROOT / "index.html", "text/html; charset=utf-8")
        elif path == "/app.js":
            self._send_file(ROOT / "app.js", "text/javascript; charset=utf-8")
        elif path == "/monitor_logic.js":
            self._send_file(ROOT / "monitor_logic.js", "text/javascript; charset=utf-8")
        elif path == "/styles.css":
            self._send_file(ROOT / "styles.css", "text/css; charset=utf-8")
        elif path == "/api/health":
            loaded, model_path, load_error = False, "", None
            try:
                from detector import detector as det
                loaded = det.loaded
                model_path = str(det.model_path)
                load_error = det.load_error
            except Exception as exc:
                load_error = f"detector 初始化失败: {exc}"
            self._send_json({
                "ok": loaded,
                "model": "YOLOv8n",
                "classes": ["person"],
                "model_path": model_path,
                "inference_defaults": None,
                "roi_config_ok": ROI_CONFIG_ERROR is None,
                "roi_config_error": ROI_CONFIG_ERROR,
                "error": load_error,
            })
        elif path == "/api/config":
            self._send_json({
                "ok": ROI_CONFIG_ERROR is None,
                "roi": ROI_CONFIG,
                "error": ROI_CONFIG_ERROR,
            }, 200 if ROI_CONFIG_ERROR is None else 500)
        elif path == "/file-transfer.html":
            self._send_file(ROOT / "file-transfer.html", "text/html; charset=utf-8")
        elif path == "/api/server-info":
            port = self.server.server_port
            self._send_json({
                "ok": True,
                "url": f"http://{get_local_ip()}:{port}/file-transfer.html",
                "ip": get_local_ip(),
                "port": port,
            })
        elif path == "/api/file-list":
            ensure_upload_dir()
            files = []
            for f in sorted(UPLOAD_DIR.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
                if f.is_file():
                    st = f.stat()
                    files.append({
                        "name": f.name,
                        "size": st.st_size,
                        "time": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
                    })
            self._send_json({"ok": True, "files": files})
        elif path == "/api/file-download":
            self._handle_file_download()
        elif path == "/favicon.ico":
            self._send_error_silent(404)
        else:
            self._send_error_silent(404)

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/analyze":
            self._handle_analyze()
        elif path == "/api/file-upload":
            self._handle_file_upload()
        else:
            self._send_error_silent(404)

    def _handle_analyze(self):
        from detector import DetectorBusyError, DetectorDecodeError, detector as det
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 15 * 1024 * 1024:
            self._send_json({"ok": False, "error": "JPEG 请求体为空或超过 15MB"}, 413)
            return
        image_bytes = self.rfile.read(length)
        try:
            result = det.predict(image_bytes)
            result.update({"ok": True, "server_time": time.time()})
            self._send_json(result)
        except DetectorDecodeError as exc:
            self._send_json({"ok": False, "error_type": "decode", "error": str(exc)}, 400)
        except DetectorBusyError as exc:
            self._send_json({"ok": False, "error_type": "busy", "error": str(exc)}, 429)
        except Exception as exc:
            print(f"YOLO 推理失败: {type(exc).__name__}: {exc}")
            status = 503 if det.load_error and not det.loaded else 500
            error_type = "model_not_ready" if status == 503 else "inference"
            self._send_json({
                "ok": False,
                "error_type": error_type,
                "error": f"YOLO 服务异常: {exc}",
                "model": "YOLOv8n",
            }, status)

    def _handle_file_upload(self):
        ensure_upload_dir()
        content_type = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in content_type:
            self._send_json({"ok": False, "error": "请求体必须是 multipart/form-data"}, 400)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            self._send_json({"ok": False, "error": "请求体为空"}, 400)
            return
        if length > MAX_UPLOAD_SIZE:
            self._send_json({"ok": False, "error": f"文件超过 {MAX_UPLOAD_SIZE // 1024 // 1024}MB 限制"}, 413)
            return
        body = self.rfile.read(length)
        # 解析 multipart
        boundary = None
        for part in content_type.split(";"):
            part = part.strip()
            if part.startswith("boundary="):
                boundary = part[len("boundary="):].strip('"')
                break
        if not boundary:
            self._send_json({"ok": False, "error": "无法解析 boundary"}, 400)
            return
        boundary_b = ("--" + boundary).encode()
        idx = body.find(boundary_b)
        if idx == -1:
            self._send_json({"ok": False, "error": "解析 multipart 失败"}, 400)
            return
        # 简单解析：找到第一个 filename="..." 的内容
        filename_marker = b'filename="'
        fm = body.find(filename_marker)
        if fm == -1:
            self._send_json({"ok": False, "error": "未找到文件字段"}, 400)
            return
        start = fm + len(filename_marker)
        end = body.find(b'"', start)
        filename = safe_filename(body[start:end].decode("utf-8", errors="replace"))
        # 找到文件内容开始位置（空行后）
        header_end = body.find(b"\r\n\r\n", end)
        if header_end == -1:
            self._send_json({"ok": False, "error": "文件内容格式错误"}, 400)
            return
        data_start = header_end + 4
        # 找下一个 boundary 作为结束
        next_boundary = body.find(boundary_b, data_start)
        if next_boundary == -1:
            self._send_json({"ok": False, "error": "文件结束符缺失"}, 400)
            return
        data_end = next_boundary - 2  # 跳过 \r\n
        file_data = body[data_start:data_end]
        if len(file_data) > MAX_UPLOAD_SIZE:
            self._send_json({"ok": False, "error": f"文件超过 {MAX_UPLOAD_SIZE // 1024 // 1024}MB 限制"}, 413)
            return
        target = UPLOAD_DIR / filename
        # 重名自动加序号
        if target.exists():
            stem = target.stem
            suffix = target.suffix
            n = 1
            while True:
                candidate = UPLOAD_DIR / f"{stem}_{n}{suffix}"
                if not candidate.exists():
                    target = candidate
                    break
                n += 1
        try:
            target.write_bytes(file_data)
            self._send_json({"ok": True, "name": target.name, "size": len(file_data)})
        except OSError as exc:
            self._send_json({"ok": False, "error": f"保存文件失败: {exc}"}, 500)

    def do_DELETE(self):
        path = self.path.split("?", 1)[0]
        if path != "/api/file-delete":
            self._send_error_silent(404)
            return
        query = parse_qs(urlparse(self.path).query)
        name = (query.get("name") or [""])[0]
        if not name:
            self._send_json({"ok": False, "error": "缺少文件名"}, 400)
            return
        target = UPLOAD_DIR / safe_filename(name)
        if not target.exists() or not target.is_file():
            self._send_json({"ok": False, "error": "文件不存在"}, 404)
            return
        try:
            target.unlink()
            self._send_json({"ok": True})
        except OSError as exc:
            self._send_json({"ok": False, "error": f"删除失败: {exc}"}, 500)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", PORT))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    local_ip = get_local_ip()
    print(f"监控大屏后端已启动: http://127.0.0.1:{port}")
    print(f"文件互传页面: http://{local_ip}:{port}/file-transfer.html")
    print("YOLO 模型按首次推理时单次加载；接口: GET /api/health, POST /api/analyze")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
