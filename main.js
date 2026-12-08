const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');

// ─────────────────────────────────────────────────────────────────────────────
// Desktop shell. The Express backend (API + built web app) runs as a child
// process on a free localhost port, and the window simply loads it — so the
// desktop app and the website run exactly the same code.
// ─────────────────────────────────────────────────────────────────────────────

// Optional data folder override (testing, or a portable install on a USB
// drive). Must run before anything reads app.getPath('userData').
if (process.env.IVVHOA_DATA_DIR) app.setPath('userData', path.resolve(process.env.IVVHOA_DATA_DIR));

const isDev = !app.isPackaged;
const DEV_BACKEND_PORT = Number(process.env.BACKEND_PORT || 4000);
const VITE_URL = process.env.VITE_DEV_URL || 'http://localhost:5173';

let mainWindow = null;
let backendProcess = null;
let backendPort = null;
let isQuitting = false;
let backendFailureShown = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// Lets the OS pick an unused port instead of force-killing whatever already
// listens on a fixed one (the old freePort() did `taskkill /F` on port 4000).
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, '127.0.0.1', () => srv.close(() => resolve(true)));
  });
}

// The window's storage (sign-in, offline scan queue, unsaved drafts) belongs
// to its address, port included. A new random port on every launch would make
// all of it vanish after a restart or crash, so the first free port is
// remembered and reused; only if something else took it is a new one chosen.
async function getStablePort() {
  const file = path.join(app.getPath('userData'), 'backend-port.json');
  try {
    const saved = Number(JSON.parse(fs.readFileSync(file, 'utf8')).port);
    if (saved > 1024 && saved < 65536 && await isPortFree(saved)) return saved;
  } catch { /* first launch or unreadable */ }
  const port = await getFreePort();
  try { fs.writeFileSync(file, JSON.stringify({ port })); } catch { /* best effort */ }
  return port;
}

function waitForHealth(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 1500 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() > deadline) return reject(new Error('Backend did not become ready in time.'));
      if (!backendProcess) return reject(new Error('Backend process exited.'));
      setTimeout(attempt, 300);
    };
    attempt();
  });
}

function logPath() {
  return path.join(app.getPath('userData'), 'logs', 'backend.log');
}

// Packaged GUI apps have no console, so backend output goes to a log file.
function openBackendLog() {
  const file = logPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    if (fs.existsSync(file) && fs.statSync(file).size > 5 * 1024 * 1024) fs.writeFileSync(file, '');
  } catch { /* best effort */ }
  return fs.openSync(file, 'a');
}

function reportBackendFailure(context) {
  console.error(`[backend] ${context}`);
  if (!isDev && !backendFailureShown && !isQuitting) {
    backendFailureShown = true;
    dialog.showErrorBox(
      'IVVHOA AttendTrack',
      `The background service failed to start.\n\n${context}\n\nDetails were written to:\n${logPath()}`
    );
  }
}

async function startBackend() {
  if (isDev) backendPort = DEV_BACKEND_PORT;
  else if (!backendPort || !(await isPortFree(backendPort))) backendPort = await getStablePort();

  const dataRoot = app.getPath('userData');
  const env = {
    ...process.env,
    PORT: String(backendPort),
    HOST: '127.0.0.1', // desktop: never reachable from the network
    APP_MODE: 'desktop'
  };

  if (!isDev) {
    // Permanent data and backups live in a per-user writable folder; the
    // install directory (Program Files) is read-only for normal users.
    fs.mkdirSync(path.join(dataRoot, 'data'), { recursive: true });
    env.NODE_ENV = 'production';
    env.DB_PATH = path.join(dataRoot, 'data', 'ivgva.db');
    env.STORAGE_DIR = path.join(dataRoot, 'storage');
    env.FRONTEND_DIST = path.join(process.resourcesPath, 'frontend', 'dist');
  }

  const backendEntry = isDev
    ? path.join(__dirname, 'backend', 'server.js')
    : path.join(process.resourcesPath, 'backend', 'server.js');

  // Packaged builds use the bundled Node runtime so users don't need Node.
  const nodeExecutable = isDev
    ? 'node'
    : process.platform === 'win32'
      ? path.join(process.resourcesPath, 'runtime', 'node.exe')
      : path.join(process.resourcesPath, 'runtime', 'bin', 'node');

  const logFd = isDev ? null : openBackendLog();
  const stdio = isDev ? ['ignore', 'inherit', 'inherit', 'ipc'] : ['ignore', logFd, logFd, 'ipc'];

  backendProcess = spawn(nodeExecutable, ['--no-warnings', backendEntry], {
    cwd: path.dirname(backendEntry),
    stdio,
    env,
    windowsHide: true
  });

  backendProcess.on('error', (err) => reportBackendFailure(`Failed to launch: ${err.message}`));
  const thisProcess = backendProcess;
  backendProcess.on('exit', (code, signal) => {
    if (backendProcess === thisProcess) backendProcess = null;
    if (isQuitting || stoppingOnPurpose || code === 0) return;
    scheduleBackendRestart(`exited unexpectedly (${signal || `code ${code}`})`);
  });

  await waitForHealth(backendPort);
}

// If the background service crashes, start it again on the same port and
// reload the window (signed-in state and drafts are kept). Saved data is safe
// in the database; only after repeated crashes is the user told.
let restartTimes = [];
let restarting = false;
let stoppingOnPurpose = false;
function scheduleBackendRestart(reason) {
  console.error(`[backend] ${reason}`);
  if (restarting || isQuitting) return;
  const now = Date.now();
  restartTimes = restartTimes.filter((t) => now - t < 5 * 60 * 1000);
  if (restartTimes.length >= 5) {
    reportBackendFailure(`The background service keeps stopping (${reason}). Your saved data is safe; please restart the app.`);
    return;
  }
  restartTimes.push(now);
  restarting = true;
  setTimeout(async () => {
    try {
      await startBackend();
      if (mainWindow && !mainWindow.isDestroyed()) await mainWindow.loadURL(appUrl());
    } catch (err) {
      console.error(`[backend] restart failed: ${err.message}`);
    } finally {
      restarting = false;
    }
  }, 1000 * restartTimes.length);
}

// Asks the backend to flush pending cloud sync and close the database, then
// force-kills it if it doesn't exit in time.
function stopBackend(timeoutMs = 5000) {
  return new Promise((resolve) => {
    const proc = backendProcess;
    if (!proc) return resolve();
    const timer = setTimeout(() => {
      try { proc.kill(); } catch { /* already gone */ }
      resolve();
    }, timeoutMs);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      proc.send('shutdown');
    } catch {
      proc.kill();
    }
  });
}

async function restartBackend() {
  stoppingOnPurpose = true;
  try { await stopBackend(); } finally { stoppingOnPurpose = false; }
  await startBackend();
}

const LOADING_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`
<!doctype html><html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;
font-family:Segoe UI,system-ui,sans-serif;background:#f4f7f5;color:#1f3d2b">
<div style="text-align:center"><div style="width:42px;height:42px;border:4px solid #cfe3d6;border-top-color:#2f7d4f;
border-radius:50%;margin:0 auto 16px;animation:s 0.9s linear infinite"></div>Starting IVVHOA AttendTrack…</div>
<style>@keyframes s{to{transform:rotate(360deg)}}</style></body></html>`)}`;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      // The installed app has no developer tools at all.
      devTools: isDev,
      spellcheck: true
    }
  });

  if (!isDev) {
    // Belt and braces: block the DevTools / view-source / reload-cache shortcuts.
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const key = String(input.key || '').toUpperCase();
      const mod = input.control || input.meta;
      if (key === 'F12' || (mod && input.shift && ['I', 'J', 'C', 'K'].includes(key)) || (mod && key === 'U')) {
        event.preventDefault();
      }
    });
    mainWindow.webContents.on('devtools-opened', () => mainWindow.webContents.closeDevTools());
  }
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadURL(LOADING_HTML);

  // Links that open new windows go to the user's browser instead.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Keep in-app navigation on our own origin.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = [`http://127.0.0.1:${backendPort}`, VITE_URL];
    if (!allowed.some((origin) => url.startsWith(origin))) {
      event.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
  // A crashed or frozen page reloads instead of staying blank.
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    if (isQuitting || details.reason === 'clean-exit' || !backendPort) return;
    console.error(`[window] page ${details.reason}; reloading`);
    setTimeout(() => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(appUrl()); }, 500);
  });
  // Frozen for 20 s (and not recovering): restart the page.
  let frozenTimer = null;
  mainWindow.on('unresponsive', () => {
    clearTimeout(frozenTimer);
    frozenTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && backendPort) mainWindow.webContents.forcefullyCrashRenderer();
    }, 20000);
  });
  mainWindow.on('responsive', () => clearTimeout(frozenTimer));
  mainWindow.on('closed', () => { mainWindow = null; });
}

function appUrl() {
  return isDev ? VITE_URL : `http://127.0.0.1:${backendPort}`;
}

// Never let the app load anything into a <webview> or attach to new windows.
app.on('web-contents-created', (event, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
});

app.whenReady().then(async () => {
  if (!app.hasSingleInstanceLock()) return;
  // No File/Edit/View/Developer menu in the installed app.
  if (!isDev) Menu.setApplicationMenu(null);
  // Only the camera (QR scanner) and clipboard writes are ever granted.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    callback(['media', 'clipboard-sanitized-write', 'fullscreen'].includes(permission));
  });
  createWindow();
  try {
    await startBackend();
    if (mainWindow) await mainWindow.loadURL(appUrl());
  } catch (err) {
    reportBackendFailure(err.message);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      mainWindow.loadURL(appUrl());
    }
  });
});

app.on('before-quit', (event) => {
  if (isQuitting) return;
  isQuitting = true;
  if (backendProcess) {
    event.preventDefault();
    stopBackend().finally(() => app.quit());
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ── IPC ──────────────────────────────────────────────────────────────────────

// Native Save dialog for exports (PDF/Excel/CSV).
ipcMain.handle('save-file', async (event, { defaultName, data, filters }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: path.basename(String(defaultName || 'export')),
    filters: filters || [{ name: 'All Files', extensions: ['*'] }]
  });
  if (canceled || !filePath) return { success: false };
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'base64');
  fs.writeFileSync(filePath, buffer);
  return { success: true, filePath };
});

// Writes into Documents/IVVHOA AttendTrack. basename() blocks path traversal
// (e.g. "..\\..\\Windows\\file").
ipcMain.handle('write-app-file', async (event, { filename, content }) => {
  const dir = path.join(app.getPath('documents'), 'IVVHOA AttendTrack');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, path.basename(String(filename || 'export.txt')));
  fs.writeFileSync(filePath, content);
  return filePath;
});

ipcMain.handle('restart-backend', async () => {
  await restartBackend();
  return { success: true };
});

ipcMain.handle('open-data-folder', async () => {
  await shell.openPath(app.getPath('userData'));
  return { success: true };
});

ipcMain.handle('app-info', () => ({
  version: app.getVersion(),
  dataPath: app.getPath('userData'),
  isDev
}));
