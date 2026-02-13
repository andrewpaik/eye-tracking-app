/**
 * Extracts iris positions from MediaPipe Face Landmarker results.
 *
 * Returns both normalized iris (within eye) AND raw iris position in the
 * camera frame. The raw positions carry more signal for horizontal gaze
 * because the normalized range within the eye is very narrow.
 *
 * Landmark indices (478-point model with irises):
 *   Left iris center: 468, ring: 469-471
 *   Right iris center: 473, ring: 474-476
 *   Left eye corners: 33 (inner), 133 (outer)
 *   Right eye corners: 362 (inner), 263 (outer)
 *   Left eye top/bottom: 159 (top), 145 (bottom)
 *   Right eye top/bottom: 386 (top), 374 (bottom)
 *   Nose bridge: 168 (for reference point)
 */

const LEFT_IRIS = 468;
const RIGHT_IRIS = 473;
const LEFT_EYE_INNER = 33;
const LEFT_EYE_OUTER = 133;
const RIGHT_EYE_INNER = 362;
const RIGHT_EYE_OUTER = 263;
const LEFT_EYE_TOP = 159;
const LEFT_EYE_BOTTOM = 145;
const RIGHT_EYE_TOP = 386;
const RIGHT_EYE_BOTTOM = 374;
const NOSE_BRIDGE = 168;

/**
 * Normalize iris position relative to the eye bounding box.
 * Uses all 4 eye landmarks (inner, outer, top, bottom) for both axes.
 */
function normalizeIris(iris, inner, outer, top, bottom) {
  const eyeWidth = Math.sqrt((outer.x - inner.x) ** 2 + (outer.y - inner.y) ** 2);
  const eyeHeight = Math.sqrt((bottom.x - top.x) ** 2 + (bottom.y - top.y) ** 2);

  if (eyeWidth < 1e-6 || eyeHeight < 1e-6) return { x: 0.5, y: 0.5 };

  // Horizontal: project onto inner→outer axis
  const dx = outer.x - inner.x;
  const dy = outer.y - inner.y;
  const t = ((iris.x - inner.x) * dx + (iris.y - inner.y) * dy) / (eyeWidth * eyeWidth);

  // Vertical: project onto top→bottom axis
  const vdx = bottom.x - top.x;
  const vdy = bottom.y - top.y;
  const v = ((iris.x - top.x) * vdx + (iris.y - top.y) * vdy) / (eyeHeight * eyeHeight);

  return { x: t, y: v };
}

/**
 * Extract iris data from face landmarks.
 * Returns normalized iris positions, raw positions relative to nose bridge,
 * and per-eye data.
 */
function extractIrisData(landmarks) {
  if (!landmarks || landmarks.length < 478) {
    return null;
  }

  const leftIris = landmarks[LEFT_IRIS];
  const rightIris = landmarks[RIGHT_IRIS];
  const leftInner = landmarks[LEFT_EYE_INNER];
  const leftOuter = landmarks[LEFT_EYE_OUTER];
  const rightInner = landmarks[RIGHT_EYE_INNER];
  const rightOuter = landmarks[RIGHT_EYE_OUTER];
  const leftTop = landmarks[LEFT_EYE_TOP];
  const leftBottom = landmarks[LEFT_EYE_BOTTOM];
  const rightTop = landmarks[RIGHT_EYE_TOP];
  const rightBottom = landmarks[RIGHT_EYE_BOTTOM];
  const noseBridge = landmarks[NOSE_BRIDGE];

  // Normalized iris within eye socket
  const leftNorm = normalizeIris(leftIris, leftInner, leftOuter, leftTop, leftBottom);
  const rightNormRaw = normalizeIris(rightIris, rightInner, rightOuter, rightTop, rightBottom);

  // CRITICAL FIX: The left eye inner→outer axis points RIGHT in camera space,
  // but the right eye inner→outer axis points LEFT. When the user looks in one
  // direction, t increases in one eye but decreases in the other.
  // Flip the right eye's horizontal so both eyes agree on direction.
  const rightNorm = { x: 1 - rightNormRaw.x, y: rightNormRaw.y };

  // Raw iris position relative to nose bridge, normalized by inter-eye distance
  const interEyeDist = Math.sqrt(
    (rightIris.x - leftIris.x) ** 2 + (rightIris.y - leftIris.y) ** 2
  );
  const refScale = interEyeDist > 1e-6 ? interEyeDist : 0.1;

  // Average raw iris relative to nose bridge
  const avgRawX = ((leftIris.x + rightIris.x) / 2 - noseBridge.x) / refScale;
  const avgRawY = ((leftIris.y + rightIris.y) / 2 - noseBridge.y) / refScale;

  // Average normalized iris — now both eyes have consistent horizontal direction
  const avgNormX = (leftNorm.x + rightNorm.x) / 2;
  const avgNormY = (leftNorm.y + rightNorm.y) / 2;

  // Combined feature: blend of normalized (fine) and raw (wide range)
  const avgIris = {
    x: avgNormX,
    y: avgNormY,
    rawX: avgRawX,
    rawY: avgRawY,
  };

  return {
    leftIris: leftNorm,
    rightIris: rightNorm,
    avgIris,
    rawLeft: { x: leftIris.x, y: leftIris.y },
    rawRight: { x: rightIris.x, y: rightIris.y },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { extractIrisData };
}
