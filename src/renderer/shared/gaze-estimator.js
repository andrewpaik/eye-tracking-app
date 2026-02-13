/**
 * Gaze estimator using polynomial regression with feature standardization.
 *
 * Input: [normIrisX, normIrisY, rawIrisX, rawIrisY, yaw, pitch]
 * Features are z-score standardized before polynomial expansion to prevent
 * ridge regression from killing small-variance features.
 *
 * Uses 1st-order + diagonal quadratic terms (13 terms) for stability
 * with 27 calibration points.
 */

class GazeEstimator {
  constructor() {
    this.betaX = null;
    this.betaY = null;
    this.calibrated = false;
    this.smoothAlpha = 0.15;
    this.lastGaze = null;
    this.recentPredictions = [];

    // Feature standardization params
    this.featureMeans = null;
    this.featureStds = null;
  }

  /**
   * Standardize raw 6D features using stored mean/std.
   */
  _standardize(normX, normY, rawX, rawY, yaw, pitch) {
    const raw = [normX, normY, rawX, rawY, yaw, pitch];
    return raw.map((v, i) => {
      const std = this.featureStds[i];
      return std > 1e-8 ? (v - this.featureMeans[i]) / std : 0;
    });
  }

  /**
   * Expand standardized features into polynomial terms.
   * 1 (bias) + 6 (linear) + 6 (squared) = 13 terms
   */
  _expand(std) {
    const terms = [1];
    // Linear
    for (let i = 0; i < std.length; i++) {
      terms.push(std[i]);
    }
    // Squared (diagonal only — captures nonlinearity without blowup)
    for (let i = 0; i < std.length; i++) {
      terms.push(std[i] * std[i]);
    }
    return terms;
  }

  /**
   * Calibrate from collected data points.
   */
  calibrate(points) {
    if (points.length < 9) {
      console.warn('Not enough calibration points:', points.length);
      return false;
    }

    const n = points.length;

    // Compute feature means and stds for standardization
    const rawFeatures = points.map((p) => [p.normX, p.normY, p.rawX, p.rawY, p.yaw, p.pitch]);
    const numF = 6;

    this.featureMeans = new Float64Array(numF);
    this.featureStds = new Float64Array(numF);

    for (let f = 0; f < numF; f++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += rawFeatures[i][f];
      this.featureMeans[f] = sum / n;

      let sqSum = 0;
      for (let i = 0; i < n; i++) {
        const d = rawFeatures[i][f] - this.featureMeans[f];
        sqSum += d * d;
      }
      this.featureStds[f] = Math.sqrt(sqSum / n);
    }

    // Build design matrix with standardized + expanded features
    const X = rawFeatures.map((rf) => {
      const std = rf.map((v, i) => {
        const s = this.featureStds[i];
        return s > 1e-8 ? (v - this.featureMeans[i]) / s : 0;
      });
      return this._expand(std);
    });

    const yX = points.map((p) => p.screenX);
    const yY = points.map((p) => p.screenY);

    // Use low ridge since features are now standardized
    this.betaX = solveLeastSquares(X, yX, 0.01);
    this.betaY = solveLeastSquares(X, yY, 0.01);
    this.calibrated = true;
    this.lastGaze = null;
    this.recentPredictions = [];

    // Log calibration quality: compute training error
    let errX = 0, errY = 0;
    for (let i = 0; i < n; i++) {
      let px = 0, py = 0;
      for (let j = 0; j < X[i].length; j++) {
        px += this.betaX[j] * X[i][j];
        py += this.betaY[j] * X[i][j];
      }
      errX += (px - yX[i]) ** 2;
      errY += (py - yY[i]) ** 2;
    }
    const rmseX = Math.sqrt(errX / n);
    const rmseY = Math.sqrt(errY / n);
    console.log(`Calibration RMSE: X=${rmseX.toFixed(1)}px, Y=${rmseY.toFixed(1)}px (${n} points)`);

    return true;
  }

  /**
   * Predict screen coordinates.
   */
  predict(normX, normY, rawX, rawY, yaw, pitch) {
    if (!this.calibrated) return null;

    const std = this._standardize(normX, normY, rawX, rawY, yaw, pitch);
    const features = this._expand(std);

    let rawGazeX = 0, rawGazeY = 0;
    for (let i = 0; i < features.length; i++) {
      rawGazeX += this.betaX[i] * features[i];
      rawGazeY += this.betaY[i] * features[i];
    }

    // Outlier rejection
    if (this.recentPredictions.length >= 3) {
      const avgX = this.recentPredictions.reduce((s, p) => s + p.x, 0) / this.recentPredictions.length;
      const avgY = this.recentPredictions.reduce((s, p) => s + p.y, 0) / this.recentPredictions.length;
      const dist = Math.sqrt((rawGazeX - avgX) ** 2 + (rawGazeY - avgY) ** 2);
      if (dist > 400) {
        rawGazeX = avgX + (rawGazeX - avgX) * 0.3;
        rawGazeY = avgY + (rawGazeY - avgY) * 0.3;
      }
    }

    this.recentPredictions.push({ x: rawGazeX, y: rawGazeY });
    if (this.recentPredictions.length > 5) {
      this.recentPredictions.shift();
    }

    // EMA smoothing
    let smoothX = rawGazeX;
    let smoothY = rawGazeY;
    if (this.lastGaze) {
      smoothX = this.smoothAlpha * rawGazeX + (1 - this.smoothAlpha) * this.lastGaze.x;
      smoothY = this.smoothAlpha * rawGazeY + (1 - this.smoothAlpha) * this.lastGaze.y;
    }

    this.lastGaze = { x: smoothX, y: smoothY };
    return { x: smoothX, y: smoothY };
  }

  resetSmoothing() {
    this.lastGaze = null;
    this.recentPredictions = [];
  }
}

/**
 * Solve ridge regression via normal equations.
 */
function solveLeastSquares(X, y, lambda = 0.01) {
  const n = X.length;
  const m = X[0].length;

  const XtX = Array.from({ length: m }, () => new Float64Array(m));
  for (let i = 0; i < m; i++) {
    for (let j = i; j < m; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) sum += X[k][i] * X[k][j];
      XtX[i][j] = sum;
      XtX[j][i] = sum;
    }
    if (i > 0) XtX[i][i] += lambda;
  }

  const Xty = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let k = 0; k < n; k++) sum += X[k][i] * y[k];
    Xty[i] = sum;
  }

  const aug = XtX.map((row, i) => {
    const r = new Float64Array(m + 1);
    r.set(row);
    r[m] = Xty[i];
    return r;
  });

  for (let col = 0; col < m; col++) {
    let maxVal = Math.abs(aug[col][col]);
    let maxRow = col;
    for (let row = col + 1; row < m; row++) {
      if (Math.abs(aug[row][col]) > maxVal) {
        maxVal = Math.abs(aug[row][col]);
        maxRow = row;
      }
    }
    if (maxRow !== col) [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];

    const pivot = aug[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let row = col + 1; row < m; row++) {
      const factor = aug[row][col] / pivot;
      for (let j = col; j <= m; j++) aug[row][j] -= factor * aug[col][j];
    }
  }

  const beta = new Float64Array(m);
  for (let i = m - 1; i >= 0; i--) {
    let sum = aug[i][m];
    for (let j = i + 1; j < m; j++) sum -= aug[i][j] * beta[j];
    beta[i] = Math.abs(aug[i][i]) > 1e-12 ? sum / aug[i][i] : 0;
  }

  return beta;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GazeEstimator };
}
