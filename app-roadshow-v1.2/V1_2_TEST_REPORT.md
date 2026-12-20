# V1.2 测试报告

## 测试边界

测试均在 `/Users/wang/Downloads/app-v1.2-work` 独立副本完成。合成帧测试使用空白 640×480 JPEG，没有访问摄像头、学校监控或保存人员视频。浏览器真实摄像头和声音没有自动化验证。

## 自动化测试

以下测试最终均通过：

| 测试 | 结果 |
|---|---|
| `node --check app.js` | PASS |
| `node --check monitor_logic.js` | PASS |
| Python `compile()` server/detector | PASS |
| ROI 内、ROI 外、ROI 边界 | PASS |
| 无效 ROI 配置 | PASS |
| 最近 5 次中位数（含 0） | PASS |
| 报警升级 2 秒、解除 3 秒、迟滞 | PASS |
| FAULT 状态覆盖与恢复规则 | PASS |
| person 类和检测框坐标转换 | PASS |
| 模型加载失败 | PASS |
| health/config/有效 JPEG/无效 JPEG | PASS |
| 8 并发请求模型保护 | PASS，1×200 + 7×429 |
| 前端 DOM 引用、脚本顺序和技术参数清理 | PASS |

命令：

```bash
node tests/v1_2_logic_test.js
/Users/wang/.pyenv/versions/3.11.5/bin/python tests/v1_2_backend_test.py http://127.0.0.1:5012
/Users/wang/.pyenv/versions/3.11.5/bin/python tests/v1_2_frontend_static_test.py
```

第一次并发接口回归中有一次客户端 `ConnectionResetError`；服务进程未退出、服务日志有完整 429/200 响应，随后重复运行通过。该现象已记录，不将第一次失败隐藏为成功。

## 连续运行

V1.2 服务在 5012 端口连续运行 600.01 秒，顺序提交合成 JPEG：

| 指标 | 实测结果 |
|---|---:|
| 请求数 | 16,320 |
| 成功 / 失败 | 16,320 / 0 |
| 最大在途请求 | 1 |
| 平均延迟 | 36.73 ms |
| P50 | 35.47 ms |
| P95 | 43.17 ms |
| 最大延迟 | 433.18 ms |
| RSS 最小 / 最大 | 105.91 / 120.89 MB |

这证明了合成后端输入下的连续推理稳定性，不代表真实摄像头 FPS 或人数准确率。没有完成 30 分钟测试，因此不声称 30 分钟通过。

## 未完成的实地验收

- 浏览器真实摄像头：未完成。
- 摄像头中断/恢复点击流程：未完成。
- 浏览器声音播放：未完成。
- 人工标注准确率：未测量，只有空白模板。
- 学校实际 ROI、正式阈值和学校授权：未确认。
- 未执行真实校园警报或疏散操作。
