const canvas = document.getElementById('overlay-canvas');
const ctx = canvas.getContext('2d');

// Size canvas to window
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

let currentGaze = null;
let calibrationPoint = null;
let pulsePhase = 0;
let pulseAnimId = null;

// --- Gaze dot rendering ---
function drawGazeDot(x, y) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw calibration point if active
  if (calibrationPoint) {
    drawCalibrationDot(calibrationPoint.x, calibrationPoint.y, calibrationPoint.index, calibrationPoint.total);
  }

  // Gaze dot: semi-transparent circle with glow
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 200, 255, 0.6)';
  ctx.shadowColor = 'rgba(0, 200, 255, 0.8)';
  ctx.shadowBlur = 20;
  ctx.fill();
  ctx.restore();

  // Inner bright dot
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();
}

// --- Calibration dot rendering (colorblind-friendly, large, with guides) ---
function drawCalibrationDot(x, y, index, total) {
  const pulse = 0.7 + 0.3 * Math.sin(pulsePhase); // oscillates 0.7–1.0
  const outerRadius = 28 * pulse;

  // Full-screen guide lines pointing to the dot
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 100, 0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([8, 8]);

  // Horizontal line
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(canvas.width, y);
  ctx.stroke();

  // Vertical line
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, canvas.height);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.restore();

  // Outer pulsing ring — bright yellow
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, outerRadius, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255, 255, 0, ${0.9 * pulse})`;
  ctx.lineWidth = 4;
  ctx.shadowColor = 'rgba(255, 255, 0, 0.9)';
  ctx.shadowBlur = 25;
  ctx.stroke();
  ctx.restore();

  // Second ring — white for contrast
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, outerRadius + 8, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Center dot — bright white
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 1)';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
  ctx.shadowBlur = 15;
  ctx.fill();
  ctx.restore();

  // Inner yellow dot
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 0, 1)';
  ctx.fill();

  // Label — larger and brighter
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fillText(`${index + 1} / ${total}`, x + 40, y + 6);
}

// --- Pulse animation loop ---
function startPulseAnimation() {
  if (pulseAnimId) return;
  function animate() {
    pulsePhase += 0.08;
    if (calibrationPoint) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawCalibrationDot(calibrationPoint.x, calibrationPoint.y, calibrationPoint.index, calibrationPoint.total);
    }
    pulseAnimId = requestAnimationFrame(animate);
  }
  animate();
}

function stopPulseAnimation() {
  if (pulseAnimId) {
    cancelAnimationFrame(pulseAnimId);
    pulseAnimId = null;
  }
  pulsePhase = 0;
}

// --- Head pose instruction rendering ---
let currentInstruction = null;

function drawInstruction() {
  if (!currentInstruction) return;

  const { instruction, poseIdx, totalPoses } = currentInstruction;

  // Full-screen dark overlay for maximum contrast
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Large centered box
  const boxW = Math.min(900, canvas.width - 80);
  const boxH = 220;
  const boxX = (canvas.width - boxW) / 2;
  const boxY = (canvas.height - boxH) / 2;
  ctx.fillStyle = 'rgba(20, 20, 40, 1)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 20);
  ctx.fill();

  // Bright border
  ctx.strokeStyle = 'rgba(255, 255, 0, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 20);
  ctx.stroke();

  // Pass label — large
  ctx.font = 'bold 36px sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 0, 1)';
  ctx.textAlign = 'center';
  ctx.fillText(`Pass ${poseIdx + 1} of ${totalPoses}`, canvas.width / 2, boxY + 60);

  // Instruction text — large and high contrast
  ctx.font = 'bold 28px sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 1)';
  ctx.fillText(instruction, canvas.width / 2, boxY + 120);

  // Countdown hint
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(200, 200, 200, 0.8)';
  ctx.fillText('Get ready... dots will appear shortly.', canvas.width / 2, boxY + 170);

  ctx.restore();
}

// --- IPC listeners ---
window.electronAPI.onGazeUpdate((data) => {
  currentGaze = data;
  if (!calibrationPoint && !currentInstruction) {
    drawGazeDot(data.x, data.y);
  }
});

window.electronAPI.onCalibrationInstruction((data) => {
  currentInstruction = data;
  calibrationPoint = null;
  stopPulseAnimation();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawInstruction();
});

window.electronAPI.onCalibrationShowPoint((data) => {
  calibrationPoint = data;
  currentInstruction = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCalibrationDot(data.x, data.y, data.index, data.total);
  startPulseAnimation();
});

window.electronAPI.onCalibrationHidePoints(() => {
  calibrationPoint = null;
  stopPulseAnimation();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Redraw instruction if still active (between passes)
  if (currentInstruction) {
    drawInstruction();
  }
});
