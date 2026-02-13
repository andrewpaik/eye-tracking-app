const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  sendGazeUpdate: (data) => ipcRenderer.send('gaze-update', data),
  showCalibrationPoint: (data) => ipcRenderer.send('calibration-show-point', data),
  hideCalibrationPoints: () => ipcRenderer.send('calibration-hide-points'),
  showCalibrationInstruction: (data) => ipcRenderer.send('calibration-instruction', data),
  getScreenSize: () => ipcRenderer.invoke('get-screen-size'),
  saveSessionData: (data) => ipcRenderer.invoke('save-session-data', data),
  saveHeatmap: (data) => ipcRenderer.invoke('save-heatmap', data),
});
