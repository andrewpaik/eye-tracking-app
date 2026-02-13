/**
 * Heatmap generation using simpleheat.
 * Renders gaze points onto an offscreen canvas and exports as PNG data URL.
 */

/**
 * Generate a heatmap data URL from gaze points.
 * @param {Array<{screen_x: number, screen_y: number}>} points
 * @param {number} width - canvas width (screen width)
 * @param {number} height - canvas height (screen height)
 * @param {Object} [opts]
 * @param {number} [opts.radius=25]
 * @param {number} [opts.blur=15]
 * @param {number} [opts.maxOpacity=0.8]
 * @returns {string} data URL of the heatmap PNG
 */
function generateHeatmap(points, width, height, opts = {}) {
  const radius = opts.radius || 25;
  const blur = opts.blur || 15;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  // simpleheat is loaded as a global from the script tag
  const heat = simpleheat(canvas);
  heat.radius(radius, blur);

  // Add points with intensity 1
  const data = points.map((p) => [p.screen_x, p.screen_y, 1]);
  heat.data(data);

  // Draw a dark background so the heatmap is visible in the exported PNG
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, width, height);

  heat.draw();

  return canvas.toDataURL('image/png');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { generateHeatmap };
}
