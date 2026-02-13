const { ipcMain, screen } = require('electron');
const { saveSessionFiles, saveHeatmapFile } = require('./file-logger');

function registerIpcHandlers(getControlWindow, getOverlayWindow) {
  // Relay gaze updates from control to overlay
  ipcMain.on('gaze-update', (_event, data) => {
    const overlay = getOverlayWindow();
    if (overlay && !overlay.isDestroyed()) {
      overlay.webContents.send('gaze-update', data);
    }
  });

  // Relay calibration point display
  ipcMain.on('calibration-show-point', (_event, data) => {
    const overlay = getOverlayWindow();
    if (overlay && !overlay.isDestroyed()) {
      overlay.webContents.send('calibration-show-point', data);
    }
  });

  // Relay calibration instruction
  ipcMain.on('calibration-instruction', (_event, data) => {
    const overlay = getOverlayWindow();
    if (overlay && !overlay.isDestroyed()) {
      overlay.webContents.send('calibration-instruction', data);
    }
  });

  // Relay calibration hide
  ipcMain.on('calibration-hide-points', () => {
    const overlay = getOverlayWindow();
    if (overlay && !overlay.isDestroyed()) {
      overlay.webContents.send('calibration-hide-points');
    }
  });

  // Return screen size to renderer
  ipcMain.handle('get-screen-size', () => {
    const primaryDisplay = screen.getPrimaryDisplay();
    return primaryDisplay.size;
  });

  // Save session data (CSV + JSON)
  ipcMain.handle('save-session-data', async (_event, sessionData) => {
    return saveSessionFiles(sessionData);
  });

  // Save heatmap PNG
  ipcMain.handle('save-heatmap', async (_event, { dataUrl, sessionDir }) => {
    return saveHeatmapFile(dataUrl, sessionDir);
  });
}

module.exports = { registerIpcHandlers };
