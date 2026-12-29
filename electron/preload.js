'use strict';
// Exposes a tiny, explicit API to the renderer. contextIsolation is on, so the page sees only these functions.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('singularityHost', {
  isElectron: true,
  readSave: () => ipcRenderer.sendSync('save:read'),
  writeSave: (json) => { if (typeof json === 'string' && json.length < 1_000_000) ipcRenderer.send('save:write', json); },
  unlockAchievement: (apiName) => { if (typeof apiName === 'string') ipcRenderer.send('steam:unlock', apiName); },
});
