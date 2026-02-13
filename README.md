# Eye Tracking App

A desktop eye tracking application built with Electron and MediaPipe Face Mesh. Tracks gaze position in real-time using your webcam and generates heatmap visualizations of where you look on screen.

![Electron](https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![MediaPipe](https://img.shields.io/badge/MediaPipe-0097A7?style=for-the-badge)

## Features

- **Real-Time Gaze Tracking** — Uses webcam and MediaPipe Face Mesh to estimate where you're looking on screen
- **Calibration System** — Multi-point calibration with polynomial regression for accurate gaze mapping
- **Screen Overlay** — Transparent always-on-top overlay displays a live gaze dot as you look around
- **Heatmap Generation** — Records sessions and generates heatmap visualizations showing gaze distribution
- **Session Logging** — Exports gaze data as CSV and JSON for further analysis

## Tech Stack

| Technology | Purpose |
|-----------|---------|
| Electron | Cross-platform desktop application framework |
| MediaPipe Face Mesh | Real-time facial landmark and iris detection |
| JavaScript | Core application logic and gaze estimation |
| simpleheat | Lightweight heatmap visualization library |

## Getting Started

```bash
# Clone the repository
git clone https://github.com/andrewpaik/eye-tracking-app.git
cd eye-tracking-app

# Install dependencies
npm install

# Run the app
npm start
```

## How It Works

1. **Launch the app** — Opens a control window and a transparent screen overlay
2. **Calibrate** — Follow on-screen dots through a multi-point calibration sequence
3. **Track** — Your gaze position is estimated in real-time using iris position and head pose
4. **Record & analyze** — Sessions are logged with timestamped gaze coordinates and exported as heatmaps

## Architecture

```
src/
├── main/           # Electron main process
├── preload/        # Context bridge scripts
└── renderer/
    ├── control/    # Control panel UI
    ├── overlay/    # Transparent gaze overlay
    └── shared/     # Gaze estimator, calibration, iris extraction, heatmap
```

## Built With AI

This project was built using AI-assisted development with **Claude** and **Cursor**, demonstrating the power of modern AI tools for rapid application development.

---

*Built by [Andrew Paik](https://andrewpaik.github.io)*
