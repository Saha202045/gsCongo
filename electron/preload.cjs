const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  appVersion: ipcRenderer.sendSync('get-app-version'),
  file: {
    save: (params) => ipcRenderer.invoke('file:save', params),
    open: (params) => ipcRenderer.invoke('file:open', params),
  }
});
