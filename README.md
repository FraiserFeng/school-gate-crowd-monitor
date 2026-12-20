# 🏫 School Gate Crowd Congestion Monitoring & Early-Warning System

> **Hackathon Team Project (November 2026) — Core Architecture & Base Implementation**  
> A real-time computer vision and web-based monitoring system designed to detect crowd density at school gates using YOLOv8, configurable Regions of Interest (ROI), and automated congestion alerts.

---

## 👥 Team Collaboration & My Contributions

This project was developed by a student team during a hackathon in November 2026.

- **Core Architecture & Base Implementation (My Role):** Each team member independently prototyped a solution; my implementation was selected by the team as the **final core codebase** for the system.
- **Team Refinements:** Following the selection of the base version, teammates contributed to subsequent polishing, testing, and presentation refinements.

---

## 1. Project Overview & Key Features

School gates often experience severe pedestrian congestion during drop-off and pick-up hours. This system provides an automated, lightweight monitoring solution:

- **Real-Time Crowd Detection (`detector.py`):** Powered by **YOLOv8** (`yolov8n` / `yolov8s`) to detect and count pedestrians in real time.
- **Configurable Region of Interest (`config/roi.json`):** Restricts detection and counting to specific school gate zones to eliminate background noise.
- **Web Dashboard & Early-Warning Logic (`server.py`, `index.html`, `app.js`, `monitor_logic.js`):** A full-stack web interface displaying live crowd counts, congestion status, and automated early warnings.
- **Engineering Rigor & Verification (`tests/`):** Includes backend smoke/integration tests, frontend static/logic tests, and a dedicated accuracy evaluation pipeline (`evaluate_accuracy.py`) benchmarked against ground-truth datasets.

---

## 2. Repository Structure

```text
school-gate-crowd-monitor/
├── detector.py              # YOLOv8 crowd detection & ROI counting module
├── server.py                # Backend web server & API
├── index.html               # Main monitoring dashboard UI
├── app.js                   # Frontend application logic
├── monitor_logic.js         # Crowd threshold & early-warning rules
├── styles.css               # Dashboard styling
├── config/
│   └── roi.json             # Region of Interest (ROI) coordinates
├── tests/                   # Backend, frontend, logic, and accuracy tests
├── test_data/               # Evaluation ground-truth data
├── requirements.txt         # Python dependencies
└── README.md
