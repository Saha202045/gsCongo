const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  db: {
    select: (params) => ipcRenderer.invoke('db:select', params),
    insert: (params) => ipcRenderer.invoke('db:insert', params),
    update: (params) => ipcRenderer.invoke('db:update', params),
    delete: (params) => ipcRenderer.invoke('db:delete', params),
    export: () => ipcRenderer.invoke('db:export'),
    import: () => ipcRenderer.invoke('db:import'),
  },
  appVersion: ipcRenderer.sendSync('get-app-version')
});