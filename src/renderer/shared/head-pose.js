/**
 * Head pose estimation from MediaPipe face landmarks.
 *
 * Key landmarks:
 *   Nose tip: 1
 *   Chin: 152
 *   Left ear tragion: 234
 *   Right ear tragion: 454
 *   Forehead: 10
 */

const NOSE_TIP = 1;
const CHIN = 152;
const LEFT_EAR = 234;
const RIGHT_EAR = 454;
const FOREHEAD = 10;

/**
 * Estimate head yaw and pitch from face landmarks.
 * @param {Array} landmarks - 478 face landmarks
 * @returns {Object} { yaw, pitch } in approximate radians
 */
function estimateHeadPose(landmarks) {
  if (!landmarks || landmarks.length < 468) {
    return { yaw: 0, pitch: 0 };
  }

  const nose = landmarks[NOSE_TIP];
  const chin = landmarks[CHIN];
  const leftEar = landmarks[LEFT_EAR];
  const rightEar = landmarks[RIGHT_EAR];
  const forehead = landmarks[FOREHEAD];

  // Yaw: nose position relative to ear midpoint (horizontal)
  const earMidX = (leftEar.x + rightEar.x) / 2;
  const earWidth = Math.abs(rightEar.x - leftEar.x);
  const yaw = earWidth > 1e-6 ? (nose.x - earMidX) / earWidth : 0;

  // Pitch: nose position relative to forehead-chin midpoint (vertical)
  const faceMidY = (forehead.y + chin.y) / 2;
  const faceHeight = Math.abs(chin.y - forehead.y);
  const pitch = faceHeight > 1e-6 ? (nose.y - faceMidY) / faceHeight : 0;

  return { yaw, pitch };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { estimateHeadPose };
}
