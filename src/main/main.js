const { app, BrowserWindow, screen } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');
const { registerIpcHandlers } = require('./ipc-handlers');

let controlWindow = null;
let overlayWindow = null;

function createOverlayWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.size;

  overlayWindow = new BrowserWindow({
    width,
    height,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload-overlay.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  overlayWindow.setVisibleOnAllWorkspaces(true);

  overlayWindow.loadFile(
    path.join(__dirname, '..', 'renderer', 'overlay', 'overlay.html')
  );

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });

  return overlayWindow;
}

function createControlWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenW } = primaryDisplay.size;

  controlWindow = new BrowserWindow({
    width: 400,
    height: 520,
    x: screenW - 420,
    y: 20,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload-control.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  controlWindow.loadURL(`http://localhost:${localServerPort}/control/control.html`);

  controlWindow.on('closed', () => {
    controlWindow = null;
    if (overlayWindow) overlayWindow.close();
  });

  return controlWindow;
}

// Local HTTP server to serve renderer files (needed for CDN dynamic imports)
let localServerPort = 0;

function startLocalServer() {
  return new Promise((resolve) => {
    const rendererDir = path.join(__dirname, '..', 'renderer');

    const MIME_TYPES = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.mjs': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.wasm': 'application/wasm',
    };

    const server = http.createServer((req, res) => {
      let filePath = path.join(rendererDir, req.url === '/' ? 'control/control.html' : req.url);
      filePath = decodeURIComponent(filePath);

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
      });
    });

    server.listen(0, 'localhost', () => {
      localServerPort = server.address().port;
      resolve(localServerPort);
    });
  });
}

app.whenReady().then(async () => {
  await startLocalServer();

  overlayWindow = createOverlayWindow();
  controlWindow = createControlWindow();

  registerIpcHandlers(() => controlWindow, () => overlayWindow);
});

app.on('window-all-closed', () => {
  app.quit();
});
