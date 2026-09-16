const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');

const isDev = !app.isPackaged;
let mainWindow;
let backendProcess;

// Prevent multiple instances of the app from opening
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// Kills any process already listening on the given port (Windows).
// Prevents EADDRINUSE crashes caused by orphaned backend processes
// left over from a previous run that didn't exit cleanly.
function freePort(port) {
  try {
    const output = execSync(`netstat -ano | findstr :${port}`).toString();
    const lines = output.split('\n').filter(Boolean);
    const pids = new Set();
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && pid !== '0') pids.add(pid);
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /PID ${pid} /F`);
        console.log(`Freed port ${port}: killed stale process ${pid}`);
      } catch (e) {
        // process may have already exited between netstat and taskkill — fine
      }
    }
  } catch (e) {
    // netstat/findstr returns non-zero when nothing is listening — nothing to clean up
  }
}

// --- Start your Express backend as a child process ---
let isQuitting = false; // suppresses "backend died" warnings during normal shutdown
let backendFailureShown = false; // only nag the user once per session

// Packaged GUI apps have no console, so `stdio: 'inherit'` would silently
// swallow backend output — which is exactly how a crash-at-startup bug
// (missing 'xlsx' package) went unnoticed. Always tee backend output to a
// log file so failures are diagnosable on end-user machines.
function openBackendLog() {
  const logDir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const logPath = path.join(logDir, 'backend.log');
  try {
    // Keep the log from growing unbounded.
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 5 * 1024 * 1024) {
      fs.writeFileSync(logPath, '');
    }
  } catch {
    // best effort — fall through and append anyway
  }
  return fs.openSync(logPath, 'a');
}

function reportBackendFailure(context, details) {
  console.error(`[backend] ${context}`, details);
  const logPath = path.join(app.getPath('userData'), 'logs', 'backend.log');
  if (!isDev && !backendFailureShown && !isQuitting) {
    backendFailureShown = true;
    dialog.showErrorBox(
      'IVVHOA AttendTrack',
      `The background service failed to start.\n\n${context}\n\nDetails were written to:\n${logPath}`
    );
  }
}

function startBackend() {
  freePort(4000); // clear any orphaned process before starting a fresh one

  const env = {
    ...process.env,
    PORT: '4000', // matches your Express PORT
  };

  if (!isDev) {
    // Keep the SQLite database and all writable runtime files (backups,
    // temp uploads) in a per-user writable location. The install dir
    // (e.g. Program Files) is read-only for normal users, and writes or
    // mkdirs there crash the backend with EPERM.
    const dataDir = path.join(app.getPath('userData'), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    env.DB_PATH = path.join(dataDir, 'ivgva.db');
    env.STORAGE_ROOT = path.join(dataDir, 'storage');
  }

  // Adjust this path to wherever your Express entry file lives,
  // e.g. backend/server.js or backend/index.js
  const backendEntry = isDev
    ? path.join(__dirname, 'backend', 'server.js')
    : path.join(process.resourcesPath, 'backend', 'server.js');

  // When packaged, use the portable Node runtime shipped as an extraResource
  // so end users don't need Node.js installed. Fall back to system Node in dev.
  const nodeExecutable = isDev
    ? 'node'
    : process.platform === 'win32'
      ? path.join(process.resourcesPath, 'runtime', 'node.exe')
      : path.join(process.resourcesPath, 'runtime', 'bin', 'node');

  const stdio = isDev ? 'inherit' : ['ignore', openBackendLog(), openBackendLog()];

  // --no-warnings suppresses native-module/experimental console warnings.
  // windowsHide stops Windows from allocating a visible console window for
  // the backend (node.exe is a console-subsystem executable).
  backendProcess = spawn(nodeExecutable, ['--no-warnings', backendEntry], {
    stdio,
    env,
    windowsHide: true,
  });

  backendProcess.on('error', (err) => {
    reportBackendFailure(`Failed to launch: ${err.message}`);
  });

  backendProcess.on('exit', (code, signal) => {
    if (signal || isQuitting || code === 0) return;
    reportBackendFailure(`Process exited unexpectedly with code ${code}`);
  });
}

// Kills the current backend process and starts a fresh one — used after a
// database import/restore, since the backend closes its SQLite connection
// as part of that and needs a clean process to reopen the new file.
function restartBackend() {
  return new Promise((resolve) => {
    if (backendProcess) {
      backendProcess.once('exit', () => {
        startBackend();
        resolve();
      });
      backendProcess.kill();
    } else {
      startBackend();
      resolve();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    icon: path...join(__dirname, 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    // Vite dev server (adjust port if yours differs)
    mainWindow.loadURL('http://localhost:5173');
    // DevTools auto-open disabled to keep the console clean.
    // Open manually with Ctrl+Shift+I when you need it.
    // mainWindow.webContents.openDevTools();
  } else {
    // Built React app — extraResources places frontend/dist under resources/,
    // which is process.resourcesPath when packaged (NOT next to main.js in the asar).
    const frontendIndex = path.join(process.resourcesPath, 'frontend', 'dist', 'index.html');
    mainWindow.loadFile(frontendIndex);
  }
}

if (gotLock) {
  app.whenReady().then(() => {
    startBackend();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  isQuitting = true;
  if (backendProcess) backendProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (backendProcess) backendProcess.kill();
});

// --- IPC: file creation / save dialog (e.g. for your reports.jsx PDF exports) ---
ipcMain.handle('save-file', async (event, { defaultName, data, filters }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName,
    filters: filters || [{ name: 'All Files', extensions: ['*'] }],
  });

  if (canceled || !filePath) return { success: false };

  // data is expected as a base64 string or plain text
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, 'base64');
  fs.writeFileSync(filePath, buffer);
  return { success: true, filePath };
});

// --- IPC: simple write to a known app folder (e.g. auto-export) ---
ipcMain.handle('write-app-file', async (event, { filename, content }) => {
  const dir = app.getPath('documents');
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, content);
  return filePath;
});

// --- IPC: restart the backend process (used after a database import) ---
ipcMain.handle('restart-backend', async () => {
  await restartBackend();
  return { success: true };
});
