const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chroniquesLauncher', {
  getState: () => ipcRenderer.invoke('launcher:get-state'),
  refresh: () => ipcRenderer.invoke('launcher:refresh'),
  setupGame: () => ipcRenderer.invoke('launcher:setup-game'),
  connectAccount: () => ipcRenderer.invoke('launcher:connect-account'),
  updateApp: () => ipcRenderer.invoke('launcher:update-app'),
  play: () => ipcRenderer.invoke('launcher:play'),
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('launcher:state', listener);
    return () => ipcRenderer.removeListener('launcher:state', listener);
  },
  onProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('launcher:progress', listener);
    return () => ipcRenderer.removeListener('launcher:progress', listener);
  },
});
