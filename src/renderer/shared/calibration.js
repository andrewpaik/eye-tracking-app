/**
 * Multi-pose calibration logic.
 *
 * Runs calibration in 3 passes — head centered, head slightly left, head slightly right.
 * Each pass uses a 3x3 grid (9 points). This gives 27 data points with varied head poses,
 * allowing the polynomial regression to learn how iris position changes with head movement.
 */

const FRAMES_PER_POINT = 60; // ~2 seconds at 30fps
const POINT_DISPLAY_DELAY_MS = 1500; // 1.5s pause before collecting

const HEAD_POSES = [
  { name: 'CENTER', instruction: 'Keep your head centered, facing the screen normally.' },
  { name: 'LEFT', instruction: 'Turn your head slightly LEFT (just a little), keep looking at the dots with your eyes.' },
  { name: 'RIGHT', instruction: 'Turn your head slightly RIGHT (just a little), keep looking at the dots with your eyes.' },
];

/**
 * Generate calibration grid points.
 */
function generateCalibrationGrid(cols, rows, screenW, screenH, margin = 60) {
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

/**
 * Compute median of an array of numbers.
 */
function median(arr) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Compute median features from collected samples for one calibration point.
 */
function medianFeatures(samples) {
  // Trim first 20% of samples (user may still be finding the dot)
  const trimCount = Math.floor(samples.length * 0.2);
  const trimmed = samples.slice(trimCount);
  if (trimmed.length === 0) return medianOfAll(samples);
  return medianOfAll(trimmed);
}

function medianOfAll(samples) {
  return {
    normX: median(samples.map((s) => s.normX)),
    normY: median(samples.map((s) => s.normY)),
    rawX: median(samples.map((s) => s.rawX)),
    rawY: median(samples.map((s) => s.rawY)),
    yaw: median(samples.map((s) => s.yaw)),
    pitch: median(samples.map((s) => s.pitch)),
  };
}

class CalibrationSession {
  /**
   * @param {Object} opts
   * @param {number} opts.screenW
   * @param {number} opts.screenH
   * @param {Function} opts.onShowPoint - callback(x, y, index, total)
   * @param {Function} opts.onHidePoints - callback()
   * @param {Function} opts.onComplete - callback(calibrationData)
   * @param {Function} opts.onProgress - callback(pointIndex, frameIndex, totalFrames)
   * @param {Function} opts.onPoseChange - callback(poseName, instruction, poseIndex, totalPoses)
   */
  constructor(opts) {
    this.screenW = opts.screenW;
    this.screenH = opts.screenH;

    // 3x3 grid per pose pass
    this.gridPoints = generateCalibrationGrid(3, 3, this.screenW, this.screenH);

    this.onShowPoint = opts.onShowPoint || (() => {});
    this.onHidePoints = opts.onHidePoints || (() => {});
    this.onComplete = opts.onComplete || (() => {});
    this.onProgress = opts.onProgress || (() => {});
    this.onPoseChange = opts.onPoseChange || (() => {});

    this.currentPointIndex = 0;
    this.frameSamples = [];
    this.calibrationData = [];
    this.collecting = false;
    this.active = false;
  }

  /** Start multi-pose calibration sequence. */
  async start() {
    this.active = true;
    this.calibrationData = [];

    const totalPoints = HEAD_POSES.length * this.gridPoints.length;
    let globalPointIndex = 0;

    for (let poseIdx = 0; poseIdx < HEAD_POSES.length; poseIdx++) {
      if (!this.active) break;

      const pose = HEAD_POSES[poseIdx];
      this.onPoseChange(pose.name, pose.instruction, poseIdx, HEAD_POSES.length);

      // Give user 5 seconds to read instruction and adjust head position
      await sleep(5000);

      if (!this.active) break;

      for (let i = 0; i < this.gridPoints.length; i++) {
        if (!this.active) break;

        this.currentPointIndex = globalPointIndex;
        this.frameSamples = [];
        this.collecting = false;

        const pt = this.gridPoints[i];
        this.onShowPoint(pt.x, pt.y, globalPointIndex, totalPoints);

        // Wait for user to look at the point
        await sleep(POINT_DISPLAY_DELAY_MS);

        if (!this.active) break;

        // Start collecting frames
        this.collecting = true;

        // Wait for enough frames
        await this.waitForFrames(FRAMES_PER_POINT);

        if (!this.active) break;

        // Compute median features for this point
        if (this.frameSamples.length > 0) {
          const feat = medianFeatures(this.frameSamples);
          this.calibrationData.push({
            ...feat,
            screenX: pt.x,
            screenY: pt.y,
          });
        }

        globalPointIndex++;
      }
    }

    this.collecting = false;
    this.onHidePoints();

    if (this.active) {
      this.active = false;
      this.onComplete(this.calibrationData);
    }
  }

  /** Feed a frame sample during calibration. */
  addSample(normX, normY, rawX, rawY, yaw, pitch) {
    if (!this.collecting) return;
    this.frameSamples.push({ normX, normY, rawX, rawY, yaw, pitch });
    this.onProgress(this.currentPointIndex, this.frameSamples.length, FRAMES_PER_POINT);
  }

  /** Cancel calibration. */
  cancel() {
    this.active = false;
    this.collecting = false;
    this.onHidePoints();
  }

  /** Wait until enough frames collected or timeout. */
  waitForFrames(count) {
    return new Promise((resolve) => {
      const check = () => {
        if (!this.active || this.frameSamples.length >= count) {
          resolve();
        } else {
          setTimeout(check, 50);
        }
      };
      check();
    });
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CalibrationSession, generateCalibrationGrid };
}
