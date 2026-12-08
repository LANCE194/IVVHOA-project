const { contextBridge, ipcRenderer } = require('electron');

// The only bridge between the web app and the desktop shell. The web build
// checks `window.electronAPI` and simply skips these features in a browser.
contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  // Native Save dialog; returns { success, filePath }
  saveFile: (defaultName, data, filters) => ipcRenderer.invoke('save-file', { defaultName, data, filters }),
  // Writes into Documents/IVVHOA AttendTrack without a dialog
  writeAppFile: (filename, content) => ipcRenderer.invoke('write-app-file', { filename, content }),
  // Restarts the local backend (used after a database import)
  restartBackend: () => ipcRenderer.invoke('restart-backend'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  appInfo: () => ipcRenderer.invoke('app-info')
});
