const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  onGazeUpdate: (callback) => ipcRenderer.on('gaze-update', (_event, data) => callback(data)),
  onCalibrationShowPoint: (callback) => ipcRenderer.on('calibration-show-point', (_event, data) => callback(data)),
  onCalibrationHidePoints: (callback) => ipcRenderer.on('calibration-hide-points', () => callback()),
  onCalibrationInstruction: (callback) => ipcRenderer.on('calibration-instruction', (_event, data) => callback(data)),
});
