@echo off
chcp 65001 >nul
echo 正在启动 YOLOv8n 校园人流监测大屏...
:: YOLO_MODEL：模型文件，yolov8n.pt 最快，yolov8s.pt 更准，yolov8m.pt 精度最高但更慢
set YOLO_MODEL=yolov8s.pt
:: YOLO_CONF：置信度阈值，越小越灵敏（适合拥挤/背身场景），但误报也会增加；建议 0.05 ~ 0.2
set YOLO_CONF=0.1
:: YOLO_IOU：NMS 重叠阈值，越小越不容易把邻近的人合并成一个框；拥挤场景建议 0.4 ~ 0.5
set YOLO_IOU=0.5
:: YOLO_IMGSZ：推理分辨率，640 较快，1280 对小目标/密集人群更准但更慢
set YOLO_IMGSZ=640
"C:\Users\lisa\AppData\Local\Programs\Python\Python315\python.exe" server.py
pause
