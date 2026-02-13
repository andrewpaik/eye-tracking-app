const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.join(__dirname, '..', '..', 'output');

function getSessionDir(sessionId) {
  const dir = path.join(OUTPUT_DIR, sessionId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function saveSessionFiles(sessionData) {
  const { sessionId, points, metadata } = sessionData;
  const dir = getSessionDir(sessionId);

  // Write CSV — dynamically build header from first point's keys
  const fields = points.length > 0 ? Object.keys(points[0]) : ['timestamp', 'screen_x', 'screen_y'];
  const csvHeader = fields.join(',') + '\n';
  const csvRows = points
    .map((p) => fields.map((f) => p[f] ?? '').join(','))
    .join('\n');
  fs.writeFileSync(path.join(dir, 'session.csv'), csvHeader + csvRows, 'utf-8');

  // Write JSON
  const jsonData = {
    sessionId,
    metadata,
    pointCount: points.length,
    points,
  };
  fs.writeFileSync(
    path.join(dir, 'session.json'),
    JSON.stringify(jsonData, null, 2),
    'utf-8'
  );

  return dir;
}

function saveHeatmapFile(dataUrl, sessionDir) {
  const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
  const filePath = path.join(sessionDir, 'heatmap.png');
  fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
  return filePath;
}

module.exports = { saveSessionFiles, saveHeatmapFile };
