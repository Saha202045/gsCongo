const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  appVersion: ipcRenderer.sendSync('get-app-version'),
  file: {
    save: (params) => ipcRenderer.invoke('file:save', params),
    open: (params) => ipcRenderer.invoke('file:open', params),
  },
  config: {
    get: () => ipcRenderer.sendSync('config:get-sync'),
    set: (config) => ipcRenderer.invoke('config:set', config),
  },
  restartApp: () => ipcRenderer.invoke('app:restart'),
});
