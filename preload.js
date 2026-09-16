const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Opens a native Save dialog, writes the file, returns the chosen path
  saveFile: (defaultName, data, filters) =>
    ipcRenderer.invoke('save-file', { defaultName, data, filters }),

  // Writes straight to the user's Documents folder, no dialog
  writeAppFile: (filename, content) =>
    ipcRenderer.invoke('write-app-file', { filename, content }),

  // Restarts the spawned backend process (used after a database import)
  restartBackend: () => ipcRenderer...invoke('restart-backend'),

  isElectron: true,
});
