// The only bridge between the game and the Windows app: news about updates.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('RanchApp', { on: (cb) => { ipcRenderer.on('update', (_, u) => cb(u)); }, free: ipcRenderer.sendSync('free-running'), check: () => ipcRenderer.send('update-check'), vsync: (on) => ipcRenderer.send('vsync', !!on), install: () => ipcRenderer.send('update-install') });
