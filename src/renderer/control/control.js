/* global webgazer, generateHeatmap, simpleheat */

// ---- DOM Elements ----
const statusText = document.getElementById('status-text');
const btnCalibrate = document.getElementById('btn-calibrate');
const btnStart = document.getElementById('btn-start');
const btnStop = document.getElementById('btn-stop');
const btnHeatmap = document.getElementById('btn-heatmap');
const gazeInfo = document.getElementById('gaze-info');
const sessionInfo = document.getElementById('session-info');
const heatmapPreview = document.getElementById('heatmap-preview');
const heatmapImg = document.getElementById('heatmap-img');
const calibrationControls = document.getElementById('calibration-controls');
const btnCancelCal = document.getElementById('btn-cancel-cal');
const btnRestartCal = document.getElementById('btn-restart-cal');

// ---- State ----
let screenSize = { width: 1920, height: 1080 };
let sessionActive = false;
let sessionPoints = [];
let sessionId = null;
let sessionDir = null;
let calibrating = false;
let calCancelled = false;
let calTarget = null;
let calCollecting = false;
let calRecordInterval = null;
let gazeReady = false;

// ---- Calibration Config ----
const HEAD_POSES = [
  { name: 'CENTER', instruction: 'Keep your head centered, facing the screen normally.' },
  { name: 'LEFT', instruction: 'Turn your head slightly LEFT, keep looking at dots with your eyes.' },
  { name: 'RIGHT', instruction: 'Turn your head slightly RIGHT, keep looking at dots with your eyes.' },
];
const CAL_SETTLE_MS = 1500;
const CAL_COLLECT_MS = 2000;
const POSE_SETTLE_MS = 5000;
const CAL_MARGIN = 80;

function generateGrid(cols, rows, screenW, screenH, margin) {
  const points = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      points.push({
        x: margin + (c / (cols - 1)) * (screenW - 2 * margin),
        y: margin + (r / (rows - 1)) * (screenH - 2 * margin),
      });
    }
  }
  return points;
}

// ---- Initialization ----
async function init() {
  setStatus('Getting screen size...');
  screenSize = await window.electronAPI.getScreenSize();

  setStatus('Initializing WebGazer (loading face model)...');

  try {
    // Configure WebGazer
    webgazer
      .setRegression('ridge')
      .showVideo(true)
      .showPredictionPoints(false)
      .showFaceOverlay(false)
      .showFaceFeedbackBox(false);

    await webgazer.begin();

    // Disable automatic mouse/click tracking — we feed explicit calibration data
    webgazer.removeMouseEventListeners();

    // Move WebGazer's video element into our container
    setupVideoDisplay();

    // Set up gaze prediction listener
    startGazeListener();

    setStatus('Ready. Click Calibrate to begin.');
    btnCalibrate.disabled = false;
  } catch (err) {
    setStatus(`WebGazer init error: ${err.message}`);
    console.error('WebGazer init error:', err);
  }
}

function setupVideoDisplay() {
  const container = document.getElementById('video-container');
  container.innerHTML = '';

  const wgVideo = document.getElementById('webgazerVideoFeed');
  if (wgVideo) {
    container.appendChild(wgVideo);
    wgVideo.style.width = '100%';
    wgVideo.style.height = '100%';
    wgVideo.style.objectFit = 'cover';
    wgVideo.style.position = 'relative';
    wgVideo.style.transform = 'scaleX(-1)';
  }

  // Move face overlay canvas if it exists
  const faceCanvas = document.getElementById('webgazerFaceOverlay');
  if (faceCanvas) {
    container.appendChild(faceCanvas);
    faceCanvas.style.position = 'absolute';
    faceCanvas.style.top = '0';
    faceCanvas.style.left = '0';
    faceCanvas.style.width = '100%';
    faceCanvas.style.height = '100%';
    faceCanvas.style.pointerEvents = 'none';
  }

  // Hide WebGazer's default UI elements
  const gazeDot = document.getElementById('webgazerGazeDot');
  if (gazeDot) gazeDot.style.display = 'none';
  const fbBox = document.getElementById('webgazerFaceFeedbackBox');
  if (fbBox) fbBox.style.display = 'none';
}

// ---- Gaze Prediction ----
function startGazeListener() {
  // WebGazer's setGazeListener is the proper async prediction API.
  // It fires on each video frame when a prediction is available.
  webgazer.setGazeListener((data, elapsedTime) => {
    if (!data) return;
    if (calibrating) return;
    if (!gazeReady) return;

    const x = Math.max(0, Math.min(screenSize.width, data.x));
    const y = Math.max(0, Math.min(screenSize.height, data.y));

    window.electronAPI.sendGazeUpdate({ x, y });
    gazeInfo.textContent = `Gaze: ${Math.round(x)}, ${Math.round(y)}`;

    if (sessionActive) {
      sessionPoints.push({
        timestamp: Date.now(),
        screen_x: x,
        screen_y: y,
      });
      sessionInfo.textContent = `Points: ${sessionPoints.length}`;
    }
  });
}

// ---- Calibration ----
async function startCalibration() {
  calibrating = true;
  calCancelled = false;
  gazeReady = false;
  btnCalibrate.disabled = true;
  btnStart.disabled = true;
  calibrationControls.style.display = 'grid';

  // Clear previous training data for fresh calibration
  webgazer.clearData();

  setStatus('Calibrating... Follow the instructions on screen.');

  const gridPoints = generateGrid(3, 3, screenSize.width, screenSize.height, CAL_MARGIN);
  const totalPoints = HEAD_POSES.length * gridPoints.length;
  let globalIdx = 0;

  for (let poseIdx = 0; poseIdx < HEAD_POSES.length; poseIdx++) {
    if (calCancelled) break;

    const pose = HEAD_POSES[poseIdx];

    // Show head position instruction on overlay
    window.electronAPI.showCalibrationInstruction({
      poseName: pose.name,
      instruction: pose.instruction,
      poseIdx,
      totalPoses: HEAD_POSES.length,
    });
    setStatus(`Pass ${poseIdx + 1}/${HEAD_POSES.length}: ${pose.instruction}`);

    await sleep(POSE_SETTLE_MS);
    if (calCancelled) break;

    for (let i = 0; i < gridPoints.length; i++) {
      if (calCancelled) break;

      const pt = gridPoints[i];

      // Show calibration dot on overlay
      window.electronAPI.showCalibrationPoint({
        x: pt.x,
        y: pt.y,
        index: globalIdx,
        total: totalPoints,
      });
      setStatus(`Point ${globalIdx + 1}/${totalPoints} — look at the dot`);

      // Wait for user to find and fixate on the dot
      await sleep(CAL_SETTLE_MS);
      if (calCancelled) break;

      // Collect training samples for this point
      setStatus(`Point ${globalIdx + 1}/${totalPoints} — collecting...`);
      startRecording(pt.x, pt.y);
      await sleep(CAL_COLLECT_MS);
      stopRecording();

      if (calCancelled) break;
      globalIdx++;
    }
  }

  // Hide overlay UI
  window.electronAPI.hideCalibrationPoints();

  if (!calCancelled) {
    gazeReady = true;
    calibrating = false;
    calibrationControls.style.display = 'none';
    btnCalibrate.disabled = false;
    btnStart.disabled = false;
    setStatus(`Calibration complete! ${globalIdx} points across ${HEAD_POSES.length} head poses. Ready.`);
  }
}

function startRecording(screenX, screenY) {
  calTarget = { x: screenX, y: screenY };
  calCollecting = true;

  // Feed samples to WebGazer at ~30fps
  calRecordInterval = setInterval(() => {
    if (calCollecting && calTarget) {
      webgazer.recordScreenPosition(calTarget.x, calTarget.y, 'click');
    }
  }, 33);
}

function stopRecording() {
  calCollecting = false;
  calTarget = null;
  if (calRecordInterval) {
    clearInterval(calRecordInterval);
    calRecordInterval = null;
  }
}

function stopCalibration() {
  calCancelled = true;
  calibrating = false;
  stopRecording();
  window.electronAPI.hideCalibrationPoints();
  calibrationControls.style.display = 'none';
  btnCalibrate.disabled = false;
  setStatus('Calibration stopped. Click Calibrate to try again.');
}

// ---- Session Management ----
function startSession() {
  if (!gazeReady) return;

  sessionActive = true;
  sessionPoints = [];
  sessionId = `session-${formatTimestamp(new Date())}`;
  sessionDir = null;

  btnStart.disabled = true;
  btnStop.disabled = false;
  btnHeatmap.disabled = true;
  setStatus('Session recording...');
}

async function stopSession() {
  sessionActive = false;
  btnStop.disabled = true;

  setStatus(`Saving session data (${sessionPoints.length} points)...`);

  try {
    sessionDir = await window.electronAPI.saveSessionData({
      sessionId,
      points: sessionPoints,
      metadata: {
        startTime: sessionPoints.length > 0 ? sessionPoints[0].timestamp : Date.now(),
        endTime: Date.now(),
        screenWidth: screenSize.width,
        screenHeight: screenSize.height,
        pointCount: sessionPoints.length,
      },
    });

    setStatus(`Session saved to ${sessionId}/`);
    btnHeatmap.disabled = false;
  } catch (err) {
    setStatus(`Error saving: ${err.message}`);
  }

  btnStart.disabled = false;
  btnCalibrate.disabled = false;
}

// ---- Heatmap ----
async function generateHeatmapAction() {
  if (sessionPoints.length === 0) {
    setStatus('No data to generate heatmap.');
    return;
  }

  setStatus('Generating heatmap...');

  const dataUrl = generateHeatmap(
    sessionPoints,
    screenSize.width,
    screenSize.height
  );

  heatmapImg.src = dataUrl;
  heatmapPreview.style.display = 'block';

  if (sessionDir) {
    try {
      const filePath = await window.electronAPI.saveHeatmap({
        dataUrl,
        sessionDir,
      });
      setStatus(`Heatmap saved: ${filePath}`);
    } catch (err) {
      setStatus(`Heatmap save error: ${err.message}`);
    }
  }
}

// ---- Helpers ----
function setStatus(msg) {
  statusText.textContent = msg;
}

function formatTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---- Button Listeners ----
btnCalibrate.addEventListener('click', startCalibration);
btnCancelCal.addEventListener('click', stopCalibration);
btnRestartCal.addEventListener('click', () => {
  stopCalibration();
  setTimeout(startCalibration, 300);
});
btnStart.addEventListener('click', startSession);
btnStop.addEventListener('click', stopSession);
btnHeatmap.addEventListener('click', generateHeatmapAction);

// ---- Start ----
init().catch((err) => {
  setStatus(`Init error: ${err.message}`);
  console.error(err);
});
