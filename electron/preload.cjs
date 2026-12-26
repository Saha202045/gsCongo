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
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (callback) => {
      const listener = (event, data) => callback(data);
      ipcRenderer.on('update:status', listener);
      return () => ipcRenderer.removeListener('update:status', listener);
    },
  },
});
